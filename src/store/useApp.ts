"use client";

import { DateTime } from "luxon";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { holidayEvents, raceEvents, seedYear, trainingEvents, workEvents } from "@/lib/generators";
import type { Patch } from "@/lib/insights";
import { DEFAULT_GOALS, emptyData } from "@/lib/seed";
import { TZ, eachDay, localDate, localTime, localToUtcIso, nowWarsaw, toWarsaw, uid } from "@/lib/time";
import type { AppData, CalEvent, Category, Goal, Race, Task, TrainingPlan, WorkSchedule, Settings } from "@/lib/types";

export type Scope = "one" | "future" | "series";

type Snapshot = Pick<AppData, "events" | "races" | "tasks" | "goals" | "workSchedule" | "trainingPlan" | "categories" | "googleDeletes">;

interface Actions {
  hydrated: boolean;
  history: { label: string; snap: Snapshot }[];
  ensureSeeded: () => void;
  undo: () => string | null;
  addEvent: (e: Omit<CalEvent, "id" | "updatedAt" | "status"> & Partial<Pick<CalEvent, "status">>) => CalEvent;
  updateEvent: (id: string, changes: Partial<CalEvent>, scope?: Scope) => void;
  deleteEvent: (id: string, scope?: Scope) => void;
  duplicateEvent: (id: string, days?: number) => void;
  applyPatches: (patches: Patch[], label: string) => void;
  dismissInsight: (id: string) => void;
  upsertCategory: (c: Category) => void;
  deleteCategory: (id: string) => void;
  toggleCategory: (id: string) => void;
  upsertRace: (r: Race) => void;
  deleteRace: (id: string) => void;
  upsertTask: (t: Task) => void;
  deleteTask: (id: string) => void;
  scheduleTask: (taskId: string, startIso: string, endIso: string) => void;
  upsertGoal: (g: Goal) => void;
  deleteGoal: (id: string) => void;
  setWorkSchedule: (ws: Partial<WorkSchedule>) => void;
  addLeave: (from: string, to: string, title?: string) => void;
  removeLeave: (seriesId: string) => void;
  setTrainingPlan: (p: Partial<TrainingPlan>) => void;
  setSettings: (s: Partial<Settings>) => void;
  setActiveYear: (year: number) => void;
  copyToYear: (year: number, opts: { work: boolean; training: boolean; categories?: boolean }) => void;
  importData: (data: AppData, mode: "replace" | "merge") => void;
  resetAll: () => void;
}

export type AppState = AppData & Actions;

const now = () => new Date().toISOString();
const MAX_HISTORY = 30;

/** Regeneruje serię dla przyszłości, zachowując przeszłość, zmienione ręcznie i nieplanowane instancje. */
function regenerate(events: CalEvent[], seriesId: string, fresh: CalEvent[]): CalEvent[] {
  const ref = nowWarsaw();
  const keep = (e: CalEvent) => e.detached || e.status !== "zaplanowany" || toWarsaw(e.start) < ref;
  const kept = events.filter((e) => e.seriesId !== seriesId || keep(e));
  const keptIds = new Set(kept.map((e) => e.id));
  return [...kept, ...fresh.filter((e) => toWarsaw(e.start) >= ref && !keptIds.has(e.id))];
}

/** Regenerowane instancje o tym samym id zachowują powiązanie z Google (brak duplikatów). */
function keepGoogleLinks(before: CalEvent[], after: CalEvent[]): CalEvent[] {
  const links = new Map(before.filter((e) => e.google).map((e) => [e.id, e.google]));
  return after.map((e) => (!e.google && links.has(e.id) ? { ...e, google: links.get(e.id) } : e));
}

/** Przenosi godzinę zmiany (start/koniec) z jednej instancji na inną zachowując jej datę. */
function shiftTimes(target: CalEvent, source: CalEvent, changes: Partial<CalEvent>): Partial<CalEvent> {
  if (target.allDay || (!changes.start && !changes.end)) return {};
  const newStart = changes.start ?? source.start;
  const newEnd = changes.end ?? source.end;
  const dayShift = Math.round(toWarsaw(newStart).startOf("day").diff(toWarsaw(source.start).startOf("day"), "days").days);
  const date = toWarsaw(target.start).plus({ days: dayShift }).toISODate()!;
  const durMin = toWarsaw(newEnd).diff(toWarsaw(newStart), "minutes").minutes;
  const start = localToUtcIso(date, localTime(newStart));
  return { start, end: DateTime.fromISO(start).plus({ minutes: durMin }).toUTC().toISO()! };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      const snap = (label: string) => {
        const s = get();
        const snapshot: Snapshot = { events: s.events, races: s.races, tasks: s.tasks, goals: s.goals, workSchedule: s.workSchedule, trainingPlan: s.trainingPlan, categories: s.categories, googleDeletes: s.googleDeletes };
        set({ history: [...s.history.slice(-MAX_HISTORY + 1), { label, snap: snapshot }] });
      };
      const setEvents = (fn: (ev: CalEvent[]) => CalEvent[]) => set((s) => ({ events: fn(s.events) }));
      const queueGoogleDeletes = (evs: CalEvent[]) => {
        const add = evs.filter((e) => e.google && !e.google.readOnly).map((e) => ({ calendarId: e.google!.calendarId, eventId: e.google!.eventId }));
        if (add.length) set((s) => ({ googleDeletes: [...(s.googleDeletes ?? []), ...add] }));
      };

      return {
        ...emptyData(),
        hydrated: false,
        history: [],

        ensureSeeded: () => {
          const s = get();
          const year = s.settings.activeYear;
          if (s.settings.seededYears.includes(year)) return;
          const { events, races } = seedYear(year, s.workSchedule, s.trainingPlan);
          const existing = new Set(s.events.map((e) => e.id));
          set({
            events: [...s.events, ...events.filter((e) => !existing.has(e.id))],
            races: [...s.races, ...races.filter((r) => !s.races.some((x) => x.id === r.id))],
            goals: s.goals.length ? s.goals : DEFAULT_GOALS(year),
            settings: { ...s.settings, seededYears: [...s.settings.seededYears, year] },
          });
        },

        undo: () => {
          const h = get().history;
          if (!h.length) return null;
          const last = h[h.length - 1];
          set({ ...last.snap, history: h.slice(0, -1) });
          return last.label;
        },

        addEvent: (e) => {
          snap("Dodanie wydarzenia");
          const ev: CalEvent = { status: "zaplanowany", seriesKind: "custom", ...e, id: uid(), updatedAt: now() };
          setEvents((list) => [...list, ev]);
          return ev;
        },

        updateEvent: (id, changes, scope = "one") => {
          const src = get().events.find((e) => e.id === id);
          if (!src) return;
          snap("Edycja wydarzenia");
          if (scope === "one" || !src.seriesId) {
            setEvents((list) => list.map((e) => (e.id === id ? { ...e, ...changes, detached: e.seriesId ? true : e.detached, updatedAt: now() } : e)));
            return;
          }
          const { start: _s, end: _e, id: _i, training, mba, ...rest } = changes;
          setEvents((list) =>
            list.map((e) => {
              if (e.seriesId !== src.seriesId) return e;
              if (scope === "future" && toWarsaw(e.start) < toWarsaw(src.start)) return e;
              if (e.id === id) return { ...e, ...changes, updatedAt: now() };
              return {
                ...e,
                ...rest,
                ...shiftTimes(e, src, changes),
                ...(training && e.training ? { training: { ...e.training, type: training.type, plannedKm: training.plannedKm } } : {}),
                updatedAt: now(),
              };
            }),
          );
        },

        deleteEvent: (id, scope = "one") => {
          const src = get().events.find((e) => e.id === id);
          if (!src) return;
          snap("Usunięcie wydarzenia");
          const removed = (e: CalEvent) => {
            if (e.id === id) return true;
            if (scope === "one" || !src.seriesId || e.seriesId !== src.seriesId) return false;
            if (scope === "future") return toWarsaw(e.start) >= toWarsaw(src.start);
            return true;
          };
          queueGoogleDeletes(get().events.filter(removed));
          setEvents((list) => list.filter((e) => !removed(e)));
          // usunięty dzień pracy nie wraca przy regeneracji
          if (src.seriesKind === "work") {
            const ws = get().workSchedule;
            set({ workSchedule: { ...ws, skipDates: [...new Set([...ws.skipDates, localDate(src.start)])] } });
          }
        },

        duplicateEvent: (id, days = 0) => {
          const src = get().events.find((e) => e.id === id);
          if (!src) return;
          snap("Duplikowanie wydarzenia");
          const shift = (iso: string) =>
            iso.length === 10
              ? DateTime.fromISO(iso, { zone: TZ }).plus({ days }).toISODate()!
              : DateTime.fromISO(iso).setZone(TZ).plus({ days }).toUTC().toISO()!;
          const copy: CalEvent = {
            ...src, id: uid(), title: days === 0 ? `${src.title} (kopia)` : src.title, start: shift(src.start), end: shift(src.end),
            seriesId: undefined, seriesKind: "custom", detached: false, google: undefined, status: "zaplanowany", updatedAt: now(),
            training: src.training ? { type: src.training.type, plannedKm: src.training.plannedKm } : undefined,
          };
          setEvents((list) => [...list, copy]);
        },

        applyPatches: (patches, label) => {
          snap(label);
          for (const p of patches) {
            if (p.type === "update") setEvents((list) => list.map((e) => (e.id === p.id ? { ...e, ...p.changes, updatedAt: now() } : e)));
            else setEvents((list) => [...list, ...p.events]);
          }
        },

        dismissInsight: (id) => set((s) => ({ settings: { ...s.settings, dismissedInsights: [...s.settings.dismissedInsights, id] } })),

        upsertCategory: (c) => {
          snap("Zmiana kategorii");
          set((s) => ({ categories: s.categories.some((x) => x.id === c.id) ? s.categories.map((x) => (x.id === c.id ? c : x)) : [...s.categories, c] }));
        },
        deleteCategory: (id) => {
          const c = get().categories.find((x) => x.id === id);
          if (!c || c.system) return;
          snap("Usunięcie kategorii");
          set((s) => ({
            categories: s.categories.filter((x) => x.id !== id),
            events: s.events.map((e) => (e.categoryId === id ? { ...e, categoryId: "osobiste" } : e)),
            tasks: s.tasks.map((t) => (t.categoryId === id ? { ...t, categoryId: "osobiste" } : t)),
          }));
        },
        toggleCategory: (id) => set((s) => ({ categories: s.categories.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)) })),

        upsertRace: (r) => {
          snap("Zmiana zawodów");
          set((s) => {
            const races = s.races.some((x) => x.id === r.id) ? s.races.map((x) => (x.id === r.id ? r : x)) : [...s.races, r];
            // odśwież wydarzenia tego startu (zachowując wynik/status wydarzenia)
            const old = s.events.filter((e) => e.raceId === r.id);
            const fresh = raceEvents([r]).map((e) => {
              const prev = old.find((o) => o.id === e.id);
              const status = r.status === "ukonczony" && !e.id.startsWith("race-reg") ? "wykonany" : r.status === "zrezygnowalem" ? "anulowany" : prev?.status ?? e.status;
              return { ...e, status, google: prev?.google, notes: prev?.notes } as CalEvent;
            });
            return { races, events: [...s.events.filter((e) => e.raceId !== r.id), ...fresh] };
          });
        },
        deleteRace: (id) => {
          snap("Usunięcie zawodów");
          queueGoogleDeletes(get().events.filter((e) => e.raceId === id));
          set((s) => ({ races: s.races.filter((r) => r.id !== id), events: s.events.filter((e) => e.raceId !== id) }));
        },

        upsertTask: (t) => set((s) => ({ tasks: s.tasks.some((x) => x.id === t.id) ? s.tasks.map((x) => (x.id === t.id ? t : x)) : [...s.tasks, t] })),
        deleteTask: (id) => {
          snap("Usunięcie zadania");
          set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
        },
        scheduleTask: (taskId, startIso, endIso) => {
          const t = get().tasks.find((x) => x.id === taskId);
          if (!t) return;
          snap("Rezerwacja czasu na zadanie");
          const ev: CalEvent = { id: uid(), title: t.title, categoryId: t.categoryId, start: startIso, end: endIso, status: "zaplanowany", taskId, priority: t.priority, seriesKind: "custom", updatedAt: now() };
          set((s) => ({ events: [...s.events, ev], tasks: s.tasks.map((x) => (x.id === taskId ? { ...x, eventId: ev.id } : x)) }));
        },

        upsertGoal: (g) => set((s) => ({ goals: s.goals.some((x) => x.id === g.id) ? s.goals.map((x) => (x.id === g.id ? g : x)) : [...s.goals, g] })),
        deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),

        setWorkSchedule: (changes) => {
          snap("Zmiana harmonogramu pracy");
          const s = get();
          const ws = { ...s.workSchedule, ...changes };
          const year = s.settings.activeYear;
          let events = regenerate(s.events, `work-${year}`, workEvents(year, ws));
          if (!ws.enabled) events = events.filter((e) => !(e.seriesId === `work-${year}` && e.status === "zaplanowany" && !e.detached && toWarsaw(e.start) >= nowWarsaw()));
          events = keepGoogleLinks(s.events, events);
          queueGoogleDeletes(s.events.filter((e) => !events.some((x) => x.id === e.id)));
          set({ workSchedule: ws, events });
        },

        addLeave: (from, to, title = "Urlop") => {
          snap("Dodanie urlopu");
          const s = get();
          const days = eachDay(from, to);
          const seriesId = `leave-${uid()}`;
          const leave: CalEvent = {
            id: uid(), title, categoryId: "urlop", start: from, end: DateTime.fromISO(to, { zone: TZ }).plus({ days: 1 }).toISODate()!,
            allDay: true, status: "zaplanowany", seriesId, seriesKind: "leave", updatedAt: now(),
          };
          const daySet = new Set(days);
          queueGoogleDeletes(s.events.filter((e) => e.seriesKind === "work" && daySet.has(localDate(e.start))));
          set({
            workSchedule: { ...s.workSchedule, skipDates: [...new Set([...s.workSchedule.skipDates, ...days])] },
            // urlop zastępuje standardowy blok pracy
            events: [...s.events.filter((e) => !(e.seriesKind === "work" && daySet.has(localDate(e.start)))), leave],
          });
        },

        removeLeave: (seriesId) => {
          snap("Usunięcie urlopu");
          const s = get();
          const leave = s.events.find((e) => e.seriesId === seriesId);
          if (!leave) return;
          const days = new Set(eachDay(leave.start, DateTime.fromISO(leave.end, { zone: TZ }).minus({ days: 1 }).toISODate()!));
          const ws = { ...s.workSchedule, skipDates: s.workSchedule.skipDates.filter((d) => !days.has(d)) };
          const restored = workEvents(s.settings.activeYear, ws).filter((e) => days.has(localDate(e.start)));
          set({ workSchedule: ws, events: [...s.events.filter((e) => e.seriesId !== seriesId), ...restored] });
        },

        setTrainingPlan: (changes) => {
          snap("Zmiana planu treningowego");
          const s = get();
          const plan = { ...s.trainingPlan, ...changes };
          const year = s.settings.activeYear;
          let events = regenerate(s.events, `training-${year}`, trainingEvents(year, plan));
          if (!plan.enabled) events = events.filter((e) => !(e.seriesId === `training-${year}` && e.status === "zaplanowany" && !e.detached && toWarsaw(e.start) >= nowWarsaw()));
          events = keepGoogleLinks(s.events, events);
          queueGoogleDeletes(s.events.filter((e) => !events.some((x) => x.id === e.id)));
          set({ trainingPlan: plan, events, goals: s.goals.map((g) => (g.metric === "yearly_km" && g.year === year ? { ...g, target: plan.yearlyGoalKm } : g)) });
        },

        setSettings: (changes) => set((s) => ({ settings: { ...s.settings, ...changes } })),

        setActiveYear: (year) => set((s) => ({ settings: { ...s.settings, activeYear: year } })),

        copyToYear: (year, opts) => {
          snap(`Kopiowanie harmonogramów na ${year}`);
          const s = get();
          const add: CalEvent[] = [];
          const ids = new Set(s.events.map((e) => e.id));
          if (!s.events.some((e) => e.seriesId === `holidays-${year}`)) add.push(...holidayEvents(year));
          if (opts.work) add.push(...workEvents(year, { ...s.workSchedule, skipDates: [] }));
          if (opts.training) add.push(...trainingEvents(year, s.trainingPlan));
          set({
            events: [...s.events, ...add.filter((e) => !ids.has(e.id))],
            settings: { ...s.settings, activeYear: year, seededYears: [...new Set([...s.settings.seededYears, year])] },
            goals: [...s.goals, ...DEFAULT_GOALS(year).filter((g) => !s.goals.some((x) => x.id === g.id))],
          });
        },

        importData: (data, mode) => {
          snap("Import danych");
          if (mode === "replace") {
            set({ ...emptyData(), ...data });
            return;
          }
          set((s) => {
            const merge = <T extends { id: string }>(a: T[], b: T[]) => [...a.filter((x) => !b.some((y) => y.id === x.id)), ...b];
            return {
              events: merge(s.events, data.events ?? []),
              races: merge(s.races, data.races ?? []),
              tasks: merge(s.tasks, data.tasks ?? []),
              goals: merge(s.goals, data.goals ?? []),
              categories: merge(s.categories, data.categories ?? []),
            };
          });
        },

        resetAll: () => {
          snap("Reset danych");
          const gd = get().events.filter((e) => e.google && !e.google.readOnly).map((e) => ({ calendarId: e.google!.calendarId, eventId: e.google!.eventId }));
          set({ ...emptyData(), googleDeletes: [...(get().googleDeletes ?? []), ...gd] });
          get().ensureSeeded();
        },
      };
    },
    {
      name: "mylife-data-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        version: s.version, categories: s.categories, events: s.events, races: s.races, tasks: s.tasks, goals: s.goals,
        workSchedule: s.workSchedule, trainingPlan: s.trainingPlan, settings: s.settings, googleDeletes: s.googleDeletes,
      }),
    },
  ),
);

/** Dane w formie AppData (bez akcji) – do eksportu i obliczeń. */
export const selectData = (s: AppState): AppData => ({
  version: s.version, categories: s.categories, events: s.events, races: s.races, tasks: s.tasks, goals: s.goals,
  workSchedule: s.workSchedule, trainingPlan: s.trainingPlan, settings: s.settings, googleDeletes: s.googleDeletes,
});

export { localDate, localToUtcIso };
