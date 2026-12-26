import type { FileActivity } from "./activityFiles";
import type { Patch } from "./insights";
import { paceFrom } from "./pace";
import { localDate, uid } from "./time";
import type { CalEvent } from "./types";

/** Ten sam trening z zegarka i ze Stravy może mieć początek różny o kilka sekund. */
const SAME_START_MS = 2 * 60_000;
const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= SAME_START_MS;

export interface ImportRow { activity: FileActivity; match?: CalEvent }
export interface ImportPlan { rows: ImportRow[]; duplicates: number; otherSports: number }

/** Dopasowuje biegi do planu: ten sam dzień, najbliższy dystans, jeden bieg na jeden zaplanowany trening. */
export function planImport(activities: FileActivity[], events: CalEvent[]): ImportPlan {
  const known = events.map((e) => e.training?.importedStart).filter((x): x is string => !!x);
  const runs: FileActivity[] = [];
  let duplicates = 0, otherSports = 0;
  for (const a of activities) {
    if (a.isRun === false) otherSports++;
    else if (known.some((s) => near(s, a.start)) || runs.some((r) => near(r.start, a.start))) duplicates++;
    else runs.push(a);
  }

  const byDay = new Map<string, CalEvent[]>();
  for (const e of events) {
    if (!e.training || e.training.importedStart || e.status === "anulowany" || e.status === "przelozony") continue;
    const day = localDate(e.start);
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const pairs = runs
    .flatMap((a) => (byDay.get(localDate(a.start)) ?? []).map((e) => ({ a, e, diff: Math.abs(a.km - e.training!.plannedKm) })))
    .sort((x, y) => x.diff - y.diff);
  const matched = new Map<FileActivity, CalEvent>();
  const taken = new Set<string>();
  for (const { a, e } of pairs) {
    if (matched.has(a) || taken.has(e.id)) continue;
    matched.set(a, e);
    taken.add(e.id);
  }
  const rows = runs.map((activity) => ({ activity, match: matched.get(activity) })).sort((x, y) => y.activity.start.localeCompare(x.activity.start));
  return { rows, duplicates, otherSports };
}

/** Zmiany do zapisania. Zaplanowane godziny, samopoczucie i notatki pozostają bez zmian. */
export function importPatches(rows: ImportRow[]): Patch[] {
  const created: CalEvent[] = [];
  const patches: Patch[] = [];
  for (const { activity: a, match } of rows) {
    const done = { actualKm: a.km, durationMin: Math.round(a.durationMin), avgPace: paceFrom(a.km, a.durationMin) || undefined, importedStart: a.start };
    if (match) {
      patches.push({ type: "update", id: match.id, changes: { status: "wykonany", detached: match.seriesId ? true : match.detached, training: { ...match.training!, ...done, avgHr: a.avgHr ?? match.training!.avgHr } } });
    } else {
      created.push({
        id: uid(), title: `Bieg ${a.km.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} km`, categoryId: "trening", status: "wykonany", seriesKind: "custom",
        start: a.start, end: new Date(Date.parse(a.start) + Math.max(1, a.durationMin) * 60_000).toISOString(),
        training: { type: "spokojne", plannedKm: 0, ...done, avgHr: a.avgHr }, updatedAt: new Date().toISOString(),
      });
    }
  }
  if (created.length) patches.push({ type: "create", events: created });
  return patches;
}
