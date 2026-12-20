import { DateTime } from "luxon";
import { KORONA_2027 } from "./seed";
import { TZ, eventDurationH, eventStart, nowWarsaw, overlapsRange, weekRange } from "./time";
import type { AppData, CalEvent, Goal, Race } from "./types";

export const isTraining = (e: CalEvent) => e.categoryId === "trening" || (!!e.training && e.categoryId !== "zawody");
export const isActive = (e: CalEvent) => e.status !== "anulowany" && e.status !== "pominiety" && e.status !== "przelozony";

export function inRange(events: CalEvent[], from: DateTime, to: DateTime) {
  return events.filter((e) => overlapsRange(e, from, to));
}

/** Kilometry: planowane (aktywne treningi + starty) i wykonane (status „wykonany”). */
export function kmStats(data: AppData, from: DateTime, to: DateTime) {
  const runs = inRange(data.events, from, to).filter((e) => e.training);
  const planned = runs.filter(isActive).reduce((s, e) => s + (e.training!.plannedKm || 0), 0);
  const done = runs
    .filter((e) => e.status === "wykonany")
    .reduce((s, e) => s + (e.training!.actualKm ?? e.training!.plannedKm ?? 0), 0);
  // ukończone zawody wpisane tylko w kartach zawodów (bez wydarzenia)
  const raceKm = data.races
    .filter((r) => r.status === "ukonczony" && r.date && r.distanceKm)
    .filter((r) => {
      const d = DateTime.fromISO(r.date!, { zone: TZ });
      return d >= from && d < to && !runs.some((e) => e.raceId === r.id && e.status === "wykonany");
    })
    .reduce((s, r) => s + (r.distanceKm ?? 0), 0);
  const trainingsPlanned = runs.filter((e) => isActive(e) && isTraining(e)).length;
  const trainingsDone = runs.filter((e) => e.status === "wykonany" && isTraining(e)).length;
  return { planned: round(planned), done: round(done + raceKm), trainingsPlanned, trainingsDone };
}

export const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function weekKm(data: AppData, ref = nowWarsaw()) {
  const { from, to } = weekRange(ref);
  return kmStats(data, from, to);
}
export function monthKm(data: AppData, ref = nowWarsaw()) {
  const from = ref.startOf("month");
  return kmStats(data, from, from.plus({ months: 1 }));
}
export function yearKm(data: AppData, year = data.settings.activeYear) {
  const from = DateTime.fromObject({ year }, { zone: TZ }).startOf("year");
  return kmStats(data, from, from.plus({ years: 1 }));
}

/** Godziny w tygodniu wg obszaru (plan vs wykonane dla treningów). */
export function weekHours(data: AppData, ref = nowWarsaw()) {
  const { from, to } = weekRange(ref);
  const evs = inRange(data.events, from, to).filter((e) => !e.allDay && isActive(e));
  const sum = (f: (e: CalEvent) => boolean) => round(evs.filter(f).reduce((s, e) => s + eventDurationH(e), 0));
  return {
    praca: sum((e) => e.categoryId === "praca"),
    nauka: sum((e) => e.categoryId === "mba" || e.categoryId === "egzamin" || e.categoryId === "nauka"),
    trening: sum((e) => e.categoryId === "trening" || e.categoryId === "zawody"),
  };
}

export function upcoming(events: CalEvent[], pred: (e: CalEvent) => boolean, ref = nowWarsaw()) {
  return events
    .filter((e) => pred(e) && isActive(e) && toEnd(e) > ref)
    .sort((a, b) => eventStart(a).toMillis() - eventStart(b).toMillis());
}
const toEnd = (e: CalEvent) => DateTime.fromISO(e.end, { zone: e.allDay ? TZ : "utc" });

export function daysUntil(iso: string, ref = nowWarsaw()) {
  const d = DateTime.fromISO(iso, { zone: iso.length === 10 ? TZ : "utc" }).setZone(TZ).startOf("day");
  return Math.round(d.diff(ref.startOf("day"), "days").days);
}

const REGISTERED: Race["status"][] = ["zapisany", "oplacony", "ukonczony"];

export function koronaProgress(races: Race[]) {
  const qualifyingDates = new Set(KORONA_2027.events.map((e) => e.raceId).filter(Boolean));
  const korona = races.filter((r) => r.series === "Korona Półmaratonów Polskich" || qualifyingDates.has(r.id));
  const registered = korona.filter((r) => REGISTERED.includes(r.status));
  const finished = korona.filter((r) => r.status === "ukonczony");
  const awaiting = korona.filter((r) => r.status === "oczekuje_zapisy" || r.status === "oczekuje_losowanie");
  return {
    required: KORONA_2027.required,
    korona,
    registered,
    finished,
    awaiting,
    registeredPct: Math.min(100, (registered.length / KORONA_2027.required) * 100),
    finishedPct: Math.min(100, (finished.length / KORONA_2027.required) * 100),
  };
}

export function mbaProgress(events: CalEvent[]) {
  const classes = events.filter((e) => e.mba && !e.mba.isExam);
  const exams = events.filter((e) => e.mba?.isExam);
  return {
    classes: classes.length,
    classesDone: classes.filter((e) => e.mba!.completed).length,
    exams: exams.length,
    examsPassed: exams.filter((e) => e.mba!.completed).length,
  };
}

export function goalValue(g: Goal, data: AppData): number {
  switch (g.metric) {
    case "korona_finished":
      return koronaProgress(data.races).finished.length;
    case "yearly_km":
      return yearKm(data, g.year).done;
    case "trainings_done":
      return yearKm(data, g.year).trainingsDone;
    case "mba_exams":
      return mbaProgress(data.events).examsPassed;
    case "mba_classes":
      return mbaProgress(data.events).classesDone;
    default:
      return g.manualValue;
  }
}

/** Kilometraż tygodniowy (plan vs wykonanie) dla wykresów. */
export function weeklySeries(data: AppData, year = data.settings.activeYear) {
  const out: { week: string; plan: number; wykonane: number }[] = [];
  let w = DateTime.fromObject({ year, month: 1, day: 4 }, { zone: TZ }).startOf("week");
  while (w.year <= year && (w.year === year || w.plus({ days: 6 }).year === year)) {
    const s = kmStats(data, w, w.plus({ weeks: 1 }));
    out.push({ week: `T${w.weekNumber}`, plan: s.planned, wykonane: s.done });
    w = w.plus({ weeks: 1 });
    if (out.length > 53) break;
  }
  return out;
}

export function monthlySeries(data: AppData, year = data.settings.activeYear) {
  return Array.from({ length: 12 }, (_, i) => {
    const from = DateTime.fromObject({ year, month: i + 1 }, { zone: TZ });
    const s = kmStats(data, from, from.plus({ months: 1 }));
    return { month: from.setLocale("pl").toFormat("LLL"), plan: s.planned, wykonane: s.done };
  });
}

export function parseDuration(t?: string): number | null {
  if (!t) return null;
  const p = t.split(":").map(Number);
  if (p.some(isNaN)) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
}

export function personalBests(races: Race[]) {
  const done = races.filter((r) => r.status === "ukonczony" && r.resultTime && r.distanceKm);
  const byDist = new Map<number, Race>();
  for (const r of done) {
    const cur = byDist.get(r.distanceKm!);
    if (!cur || (parseDuration(r.resultTime)! < parseDuration(cur.resultTime)!)) byDist.set(r.distanceKm!, r);
  }
  return [...byDist.values()];
}
