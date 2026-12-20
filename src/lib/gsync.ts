import { DateTime } from "luxon";
import { TZ } from "./time";
import type { AppData, CalEvent } from "./types";

/** Dwukierunkowa synchronizacja z Google Calendar – logika niezależna od transportu (testowalna). */

export interface GCalendar { id: string; summary: string; accessRole?: string; primary?: boolean; backgroundColor?: string }
export interface GEvent {
  id?: string;
  status?: "confirmed" | "tentative" | "cancelled";
  summary?: string;
  description?: string;
  location?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  updated?: string;
  etag?: string;
  recurringEventId?: string;
  extendedProperties?: { private?: Record<string, string> };
  reminders?: { useDefault: boolean; overrides?: { method: string; minutes: number }[] };
}

export interface GoogleApi {
  listCalendars(): Promise<GCalendar[]>;
  createCalendar(summary: string): Promise<GCalendar>;
  listEvents(calendarId: string, opts: { syncToken?: string; timeMin?: string }): Promise<{ items: GEvent[]; nextSyncToken?: string; expired: boolean }>;
  insertEvent(calendarId: string, ev: GEvent): Promise<GEvent>;
  patchEvent(calendarId: string, id: string, ev: GEvent): Promise<GEvent>;
  deleteEvent(calendarId: string, id: string): Promise<void>;
}

export interface SyncConflict { at: string; title: string; winner: "aplikacja" | "google"; detail: string }

export interface SyncState {
  /** kategoria -> id kalendarza MY LIFE (zapis dwukierunkowy) */
  calendarMap: Record<string, string>;
  /** kalendarze tylko do odczytu (import do aplikacji) */
  importCalendars: string[];
  syncTokens: Record<string, string>;
  lastSync?: string;
  initialImportConfirmed?: boolean;
  conflicts: SyncConflict[];
  lastError?: string;
}

export const emptySyncState = (): SyncState => ({ calendarMap: {}, importCalendars: [], syncTokens: {}, conflicts: [] });

export const MYLIFE_CALENDARS: { name: string; categories: string[] }[] = [
  { name: "MY LIFE – Praca", categories: ["praca"] },
  { name: "MY LIFE – Sport", categories: ["trening", "regeneracja"] },
  { name: "MY LIFE – Zawody", categories: ["zawody"] },
  { name: "MY LIFE – MBA", categories: ["mba", "egzamin", "nauka"] },
  { name: "MY LIFE – Rodzina", categories: ["rodzina"] },
  { name: "MY LIFE – Osobiste", categories: ["osobiste", "urlop"] },
];

const SKIP_STATUSES = new Set(["anulowany", "pominiety", "przelozony"]);
const nowIso = () => new Date().toISOString();

export function toGoogle(e: CalEvent): GEvent {
  const allDay = !!e.allDay;
  return {
    summary: e.title,
    location: e.location ?? "",
    description: [e.description, e.url].filter(Boolean).join("\n\n"),
    start: allDay ? { date: e.start } : { dateTime: e.start, timeZone: TZ },
    end: allDay ? { date: e.end } : { dateTime: e.end, timeZone: TZ },
    reminders: e.reminderMin ? { useDefault: false, overrides: [{ method: "popup", minutes: Math.min(e.reminderMin, 40320) }] } : { useDefault: true },
    extendedProperties: { private: { mylifeId: e.id } },
  };
}

/** Pola z Google nadpisujące wydarzenie lokalne. */
export function fromGoogle(g: GEvent): Pick<CalEvent, "title" | "start" | "end" | "allDay" | "location" | "description"> {
  const allDay = !!g.start?.date;
  const iso = (x?: { date?: string; dateTime?: string }) =>
    x?.date ?? DateTime.fromISO(x!.dateTime!, { setZone: true }).toUTC().toISO()!;
  return {
    title: g.summary ?? "(bez tytułu)",
    start: iso(g.start),
    end: g.end ? iso(g.end) : iso(g.start),
    allDay,
    location: g.location || undefined,
    description: g.description || undefined,
  };
}

const sameTime = (a: string, b: string) => (a.length === 10 || b.length === 10 ? a === b : Date.parse(a) === Date.parse(b));

export interface SyncPlan {
  creates: { calendarId: string; event: CalEvent }[];
  updates: { calendarId: string; event: CalEvent; move?: string }[];
  removals: { calendarId: string; eventId: string; localId?: string }[];
}

/** Lista operacji „aplikacja -> Google”. */
export function planOutbound(data: AppData, state: SyncState): SyncPlan {
  const plan: SyncPlan = { creates: [], updates: [], removals: [] };
  for (const d of data.googleDeletes ?? []) plan.removals.push({ calendarId: d.calendarId, eventId: d.eventId });
  for (const e of data.events) {
    if (e.google?.readOnly) continue;
    const target = state.calendarMap[e.categoryId];
    const skip = SKIP_STATUSES.has(e.status) || !target;
    if (!e.google) {
      if (!skip) plan.creates.push({ calendarId: target, event: e });
      continue;
    }
    if (skip) {
      plan.removals.push({ calendarId: e.google.calendarId, eventId: e.google.eventId, localId: e.id });
      continue;
    }
    const changed = !e.google.syncedAt || e.updatedAt > e.google.syncedAt;
    if (target !== e.google.calendarId) plan.updates.push({ calendarId: e.google.calendarId, event: e, move: target });
    else if (changed) plan.updates.push({ calendarId: target, event: e });
  }
  return plan;
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

export interface SyncSummary {
  created: number; updated: number; removed: number; imported: number; importedUpdated: number; importedDeleted: number; conflicts: number; remaining: number;
}

export interface SyncResult { data: AppData; state: SyncState; summary: SyncSummary; more: boolean }

/**
 * Jeden przebieg synchronizacji:
 *  1. pobranie zmian z Google (syncToken) i zastosowanie ich lokalnie (konflikt: wygrywa nowsza zmiana),
 *  2. wysłanie zmian lokalnych (maks. `budget` operacji zapisu na przebieg – reszta w kolejnym).
 * Kalendarze tylko do odczytu nigdy nie są modyfikowane.
 */
export async function runSync(api: GoogleApi, input: AppData, st: SyncState, opts: { budget?: number; timeMin?: string } = {}): Promise<SyncResult> {
  const budget = opts.budget ?? 150;
  const state: SyncState = { ...st, syncTokens: { ...st.syncTokens }, conflicts: [...st.conflicts] };
  const events = new Map(input.events.map((e) => [e.id, { ...e }]));
  const byGoogle = new Map<string, string>(); // calendarId|eventId -> localId
  for (const e of events.values()) if (e.google) byGoogle.set(`${e.google.calendarId}|${e.google.eventId}`, e.id);
  const summary: SyncSummary = { created: 0, updated: 0, removed: 0, imported: 0, importedUpdated: 0, importedDeleted: 0, conflicts: 0, remaining: 0 };
  const writableCals = new Set(Object.values(state.calendarMap));
  const catForCal = (cal: string) => Object.entries(state.calendarMap).find(([, c]) => c === cal)?.[0] ?? "osobiste";
  const pendingDeletes = new Set((input.googleDeletes ?? []).map((d) => `${d.calendarId}|${d.eventId}`));

  // --- 1. Google -> aplikacja ---
  const calendars = [...new Set([...writableCals, ...state.importCalendars])];
  for (const cal of calendars) {
    let res = await api.listEvents(cal, state.syncTokens[cal] ? { syncToken: state.syncTokens[cal] } : { timeMin: opts.timeMin });
    if (res.expired) {
      delete state.syncTokens[cal];
      res = await api.listEvents(cal, { timeMin: opts.timeMin });
    }
    const readOnly = !writableCals.has(cal);
    for (const g of res.items) {
      if (!g.id) continue;
      const key = `${cal}|${g.id}`;
      if (pendingDeletes.has(key)) continue;
      const mylifeId = g.extendedProperties?.private?.mylifeId;
      const localId = byGoogle.get(key) ?? (mylifeId && events.has(mylifeId) ? mylifeId : undefined);
      const local = localId ? events.get(localId) : undefined;
      if (g.status === "cancelled") {
        if (local && local.google?.calendarId === cal) {
          events.delete(local.id);
          summary.importedDeleted++;
        }
        continue;
      }
      if (!local) {
        const id = mylifeId && !events.has(mylifeId) && !readOnly ? mylifeId : `g-${cal.slice(0, 8)}-${g.id}`;
        if (events.has(id)) continue;
        events.set(id, {
          id, ...fromGoogle(g), categoryId: readOnly ? "osobiste" : catForCal(cal), status: "zaplanowany", seriesKind: "custom",
          google: { calendarId: cal, eventId: g.id, etag: g.etag, updated: g.updated, syncedAt: nowIso(), readOnly, recurringEventId: g.recurringEventId },
          updatedAt: nowIso(),
        });
        byGoogle.set(key, id);
        summary.imported++;
        continue;
      }
      // znane wydarzenie: czy zmieniło się w Google?
      if (local.google?.updated && g.updated && g.updated <= local.google.updated) continue;
      if (local.google && local.google.calendarId !== cal) continue; // w trakcie przenoszenia
      const localChanged = !!local.google?.syncedAt && local.updatedAt > local.google.syncedAt;
      const remote = fromGoogle(g);
      const differs = remote.title !== local.title || !sameTime(remote.start, local.start) || !sameTime(remote.end, local.end) || (remote.location ?? "") !== (local.location ?? "");
      if (localChanged && differs) {
        const googleNewer = (g.updated ?? "") > local.updatedAt;
        state.conflicts = [{ at: nowIso(), title: local.title, winner: (googleNewer ? "google" : "aplikacja") as SyncConflict["winner"], detail: googleNewer ? "Zmiana w Google była nowsza – zastąpiła zmianę w aplikacji." : "Zmiana w aplikacji była nowsza – zostanie wysłana do Google." }, ...state.conflicts].slice(0, 20);
        summary.conflicts++;
        if (!googleNewer) {
          local.google = { ...local.google!, updated: g.updated, etag: g.etag };
          continue;
        }
      }
      const ts = nowIso();
      Object.assign(local, differs ? remote : {}, { updatedAt: ts, google: { ...local.google!, calendarId: cal, eventId: g.id, updated: g.updated, etag: g.etag, syncedAt: ts } });
      if (differs) {
        local.detached = local.seriesId ? true : local.detached;
        summary.importedUpdated++;
      }
    }
    if (res.nextSyncToken) state.syncTokens[cal] = res.nextSyncToken;
  }

  // --- 2. aplikacja -> Google ---
  const work: AppData = { ...input, events: [...events.values()] };
  const plan = planOutbound(work, state);
  let ops = 0;
  const remainingDeletes: { calendarId: string; eventId: string }[] = [];
  const take = <T>(list: T[]) => {
    const room = Math.max(0, budget - ops);
    const now = list.slice(0, room);
    ops += now.length;
    return { now, later: list.slice(room) };
  };

  const rem = take(plan.removals);
  await pool(rem.now, 6, async (r) => {
    await api.deleteEvent(r.calendarId, r.eventId);
    if (r.localId) {
      const e = events.get(r.localId);
      if (e) e.google = undefined;
    }
    summary.removed++;
  });
  for (const r of rem.later) if (!r.localId) remainingDeletes.push({ calendarId: r.calendarId, eventId: r.eventId });

  const upd = take(plan.updates);
  await pool(upd.now, 6, async ({ calendarId, event, move }) => {
    const e = events.get(event.id)!;
    let g: GEvent;
    if (move) {
      await api.deleteEvent(calendarId, e.google!.eventId);
      g = await api.insertEvent(move, toGoogle(e));
    } else {
      try {
        g = await api.patchEvent(calendarId, e.google!.eventId, toGoogle(e));
      } catch (err) {
        if ((err as { status?: number }).status !== 404 && (err as { status?: number }).status !== 410) throw err;
        g = await api.insertEvent(calendarId, toGoogle(e)); // usunięte w Google w międzyczasie – odtwarzamy
      }
    }
    const ts = nowIso();
    e.updatedAt = ts;
    e.google = { calendarId: move ?? calendarId, eventId: g.id!, etag: g.etag, updated: g.updated, syncedAt: ts };
    summary.updated++;
  });

  const cr = take(plan.creates);
  await pool(cr.now, 6, async ({ calendarId, event }) => {
    const g = await api.insertEvent(calendarId, toGoogle(event));
    const e = events.get(event.id)!;
    const ts = nowIso();
    e.updatedAt = ts;
    e.google = { calendarId, eventId: g.id!, etag: g.etag, updated: g.updated, syncedAt: ts };
    summary.created++;
  });

  summary.remaining = rem.later.length + upd.later.length + cr.later.length;
  state.lastSync = nowIso();
  state.lastError = undefined;
  return { data: { ...input, events: [...events.values()], googleDeletes: remainingDeletes }, state, summary, more: summary.remaining > 0 };
}

/** Podgląd przed pierwszą synchronizacją: ile wydarzeń trafi do Google, ile zostanie zaimportowanych. */
export async function previewSync(api: GoogleApi, data: AppData, state: SyncState, timeMin?: string) {
  const plan = planOutbound(data, state);
  const perCalendar: Record<string, number> = {};
  for (const c of plan.creates) perCalendar[c.calendarId] = (perCalendar[c.calendarId] ?? 0) + 1;
  const imports: Record<string, number> = {};
  for (const cal of state.importCalendars) {
    const r = await api.listEvents(cal, { timeMin });
    imports[cal] = r.items.filter((g) => g.status !== "cancelled").length;
  }
  return { toGoogle: perCalendar, fromGoogle: imports, updates: plan.updates.length, removals: plan.removals.length };
}
