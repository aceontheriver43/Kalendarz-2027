import { describe, it, expect } from "vitest";
import { runSync, emptySyncState, type GoogleApi, type GEvent } from "@/lib/gsync";
import { emptyData } from "@/lib/seed";
import type { AppData, CalEvent } from "@/lib/types";

/** Atrapa Google Calendar w pamięci (z syncTokenami). */
function mockGoogle() {
  const cals: Record<string, Map<string, GEvent>> = { mylife: new Map(), primary: new Map() };
  let clock = 1000;
  let seq = 0;
  const changes: { cal: string; id: string; t: number }[] = [];
  const touch = (cal: string, ev: GEvent) => { ev.updated = new Date(Date.UTC(2027, 0, 1) + ++clock * 1000).toISOString(); changes.push({ cal, id: ev.id!, t: clock }); };
  const calls = { insert: 0, patch: 0, del: 0 };
  const api: GoogleApi = {
    listCalendars: async () => [{ id: "mylife", summary: "MY LIFE – Sport" }, { id: "primary", summary: "Prywatny", primary: true }],
    createCalendar: async (s) => ({ id: s, summary: s }),
    async listEvents(cal, opts) {
      const since = opts.syncToken ? Number(opts.syncToken) : 0;
      const ids = since ? [...new Set(changes.filter((c) => c.cal === cal && c.t > since).map((c) => c.id))] : [...cals[cal].keys()];
      return { items: ids.map((id) => ({ ...cals[cal].get(id)! })), nextSyncToken: String(clock), expired: false };
    },
    async insertEvent(cal, ev) { calls.insert++; const e = { ...ev, id: `g${++seq}`, status: "confirmed" as const }; cals[cal].set(e.id, e); touch(cal, e); return { ...e }; },
    async patchEvent(cal, id, ev) { calls.patch++; const e = { ...cals[cal].get(id)!, ...ev }; cals[cal].set(id, e); touch(cal, e); return { ...e }; },
    async deleteEvent(cal, id) { calls.del++; const e = cals[cal].get(id); if (e) { e.status = "cancelled"; touch(cal, e); } },
  };
  return { api, cals, calls, touch };
}

const ev = (id: string, over: Partial<CalEvent> = {}): CalEvent => ({
  id, title: `Trening ${id}`, categoryId: "trening", start: "2027-03-02T16:00:00.000Z", end: "2027-03-02T17:00:00.000Z", status: "zaplanowany", updatedAt: "2027-01-01T00:00:00.000Z", ...over,
});

function setup(events: CalEvent[]) {
  const data: AppData = { ...emptyData(), events };
  const state = { ...emptySyncState(), calendarMap: { trening: "mylife" }, importCalendars: ["primary"], initialImportConfirmed: true };
  return { data, state };
}

describe("synchronizacja Google", () => {
  it("tworzy wydarzenia raz – kolejna synchronizacja nie robi duplikatów", async () => {
    const g = mockGoogle();
    let { data, state } = setup([ev("a"), ev("b"), ev("x", { categoryId: "praca" })]);
    let r = await runSync(g.api, data, state);
    expect(r.summary.created).toBe(2); // praca nie jest zmapowana
    expect(g.cals.mylife.size).toBe(2);
    r = await runSync(g.api, r.data, r.state);
    expect(r.summary.created).toBe(0);
    expect(r.summary.imported).toBe(0);
    expect(g.cals.mylife.size).toBe(2);
    expect(r.data.events.length).toBe(3);
  });

  it("zmiana lokalna -> patch w Google; zmiana w Google -> aktualizacja w aplikacji", async () => {
    const g = mockGoogle();
    let { data, state } = setup([ev("a")]);
    let r = await runSync(g.api, data, state);
    const local = r.data.events[0];
    r.data.events = [{ ...local, title: "Interwały", updatedAt: new Date(Date.now() + 1000).toISOString() }];
    r = await runSync(g.api, r.data, r.state);
    expect(g.calls.patch).toBe(1);
    expect(g.cals.mylife.get(local.google!.eventId)!.summary).toBe("Interwały");
    // zmiana w Google
    const gev = g.cals.mylife.get(local.google!.eventId)!;
    gev.summary = "Długie 18 km"; gev.start = { dateTime: "2027-03-02T15:00:00Z" }; g.touch("mylife", gev);
    r = await runSync(g.api, r.data, r.state);
    expect(r.data.events[0].title).toBe("Długie 18 km");
    expect(r.data.events[0].start).toBe("2027-03-02T15:00:00.000Z");
    expect(g.calls.patch).toBe(1); // bez odbijania zmiany z powrotem
  });

  it("usunięcie w aplikacji usuwa w Google; usunięcie w Google usuwa w aplikacji", async () => {
    const g = mockGoogle();
    let { data, state } = setup([ev("a"), ev("b")]);
    let r = await runSync(g.api, data, state);
    const [a, b] = r.data.events;
    r.data = { ...r.data, events: [b], googleDeletes: [{ calendarId: "mylife", eventId: a.google!.eventId }] };
    r = await runSync(g.api, r.data, r.state);
    expect(g.cals.mylife.get(a.google!.eventId)!.status).toBe("cancelled");
    expect(r.data.googleDeletes).toEqual([]);
    await g.api.deleteEvent("mylife", b.google!.eventId);
    r = await runSync(g.api, r.data, r.state);
    expect(r.data.events.length).toBe(0);
  });

  it("wydarzenia z prywatnego kalendarza są importowane tylko do odczytu i nigdy nie są zmieniane", async () => {
    const g = mockGoogle();
    const p: GEvent = { id: "p1", status: "confirmed", summary: "Urodziny", start: { date: "2027-05-01" }, end: { date: "2027-05-02" } };
    g.cals.primary.set("p1", p); g.touch("primary", p);
    let { data, state } = setup([]);
    let r = await runSync(g.api, data, state);
    expect(r.summary.imported).toBe(1);
    const imp = r.data.events[0];
    expect(imp.google!.readOnly).toBe(true);
    expect(imp.allDay).toBe(true);
    r.data.events = [{ ...imp, title: "zmiana lokalna", updatedAt: new Date(Date.now() + 5000).toISOString() }];
    r = await runSync(g.api, r.data, r.state);
    expect(g.calls.patch + g.calls.insert + g.calls.del).toBe(0);
  });

  it("konflikt: nowsza zmiana wygrywa i jest zapisana w historii", async () => {
    const g = mockGoogle();
    let { data, state } = setup([ev("a")]);
    let r = await runSync(g.api, data, state);
    const local = r.data.events[0];
    const gev = g.cals.mylife.get(local.google!.eventId)!;
    gev.summary = "Zmiana w Google"; g.touch("mylife", gev); // updated ~2027-01-01T00:17
    r.data.events = [{ ...local, title: "Zmiana w aplikacji", updatedAt: "2030-01-01T00:00:00.000Z" }];
    r = await runSync(g.api, r.data, r.state);
    expect(r.summary.conflicts).toBe(1);
    expect(r.state.conflicts[0].winner).toBe("aplikacja");
    expect(g.cals.mylife.get(local.google!.eventId)!.summary).toBe("Zmiana w aplikacji");
  });

  it("limit operacji na przebieg – reszta w kolejnym (bez duplikatów)", async () => {
    const g = mockGoogle();
    let { data, state } = setup(Array.from({ length: 25 }, (_, i) => ev(`e${i}`)));
    let r = await runSync(g.api, data, state, { budget: 10 });
    expect(r.more).toBe(true);
    while (r.more) r = await runSync(g.api, r.data, r.state, { budget: 10 });
    expect(g.cals.mylife.size).toBe(25);
    expect(r.data.events.every((e) => e.google)).toBe(true);
  });

  it("anulowany trening znika z Google, ale zostaje w aplikacji", async () => {
    const g = mockGoogle();
    let { data, state } = setup([ev("a")]);
    let r = await runSync(g.api, data, state);
    r.data.events = [{ ...r.data.events[0], status: "anulowany", updatedAt: new Date(Date.now() + 1000).toISOString() }];
    r = await runSync(g.api, r.data, r.state);
    expect(r.data.events.length).toBe(1);
    expect(r.data.events[0].google).toBeUndefined();
    r = await runSync(g.api, r.data, r.state);
    expect(r.data.events.length).toBe(1);
  });
});
