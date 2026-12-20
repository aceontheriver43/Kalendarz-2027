import type { AppData } from "../types";

/**
 * Łączy dane lokalne i z chmury. Elementy z polem updatedAt wygrywa nowsza wersja;
 * dla ustawień i harmonogramów wygrywa nowszy dokument.
 */
export function mergeData(local: AppData, remote: AppData, remoteIsNewer: boolean): AppData {
  const byId = <T extends { id: string; updatedAt?: string }>(a: T[], b: T[]) => {
    const map = new Map<string, T>();
    for (const x of a) map.set(x.id, x);
    for (const y of b) {
      const x = map.get(y.id);
      if (!x || (y.updatedAt ?? "") > (x.updatedAt ?? "") || (!y.updatedAt && remoteIsNewer)) map.set(y.id, y);
    }
    return [...map.values()];
  };
  const base = remoteIsNewer ? remote : local;
  return {
    ...base,
    events: byId(local.events, remote.events),
    races: byId(local.races, remote.races),
    tasks: byId(local.tasks, remote.tasks),
    goals: byId(local.goals, remote.goals),
    categories: byId(local.categories, remote.categories),
    googleDeletes: dedupe([...(local.googleDeletes ?? []), ...(remote.googleDeletes ?? [])]),
    settings: { ...base.settings, seededYears: [...new Set([...local.settings.seededYears, ...remote.settings.seededYears])] },
  };
}

const dedupe = (l: { calendarId: string; eventId: string }[]) => [...new Map(l.map((d) => [`${d.calendarId}|${d.eventId}`, d])).values()];
