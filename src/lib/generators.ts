import { DateTime } from "luxon";
import { polishHolidays } from "./holidays";
import { MBA_SCHEDULE, SEED_RACES_2027 } from "./seed";
import { TZ, localToUtcIso, uid } from "./time";
import type { CalEvent, Race, TrainingPlan, WorkSchedule } from "./types";

const stamp = () => new Date().toISOString();
const nextDay = (date: string) => DateTime.fromISO(date, { zone: TZ }).plus({ days: 1 }).toISODate()!;

export const TRAINING_TYPE_LABEL: Record<string, string> = {
  spokojne: "Spokojne wybieganie",
  dlugie: "Długie wybieganie",
  interwaly: "Interwały",
  progowy: "Trening progowy",
  tempo: "Tempo startowe",
  regeneracyjny: "Trening regeneracyjny",
  zawody: "Zawody",
};

export function yearDays(year: number): string[] {
  const out: string[] = [];
  let d = DateTime.fromObject({ year, month: 1, day: 1 }, { zone: TZ });
  while (d.year === year) {
    out.push(d.toISODate()!);
    d = d.plus({ days: 1 });
  }
  return out;
}

export function holidayEvents(year: number): CalEvent[] {
  return polishHolidays(year).map((h) => ({
    id: `holiday-${h.date}`,
    title: h.name,
    categoryId: "swieto",
    start: h.date,
    end: nextDay(h.date),
    allDay: true,
    status: "zaplanowany",
    seriesId: `holidays-${year}`,
    seriesKind: "holiday",
    updatedAt: stamp(),
  }));
}

/** Blok pracy pon–pt (lub wg ustawień) z pominięciem świąt i dni w skipDates (urlopy itp.). */
export function workEvents(year: number, ws: WorkSchedule): CalEvent[] {
  if (!ws.enabled) return [];
  const hol = new Set(polishHolidays(year).map((h) => h.date));
  const skip = new Set(ws.skipDates);
  return yearDays(year)
    .filter((d) => ws.weekdays.includes(DateTime.fromISO(d).weekday) && !hol.has(d) && !skip.has(d))
    .map((d) => {
      const remote = ws.remoteWeekdays.includes(DateTime.fromISO(d).weekday);
      return {
        id: `work-${d}`,
        title: remote ? "Praca (zdalnie)" : "Praca",
        categoryId: "praca",
        start: localToUtcIso(d, ws.start),
        end: localToUtcIso(d, ws.end),
        status: "zaplanowany",
        seriesId: `work-${year}`,
        seriesKind: "work",
        workMode: remote ? "zdalnie" : "biuro",
        updatedAt: stamp(),
      } satisfies CalEvent;
    });
}

export function trainingEvents(year: number, plan: TrainingPlan): CalEvent[] {
  if (!plan.enabled) return [];
  const out: CalEvent[] = [];
  for (const d of yearDays(year)) {
    const wd = DateTime.fromISO(d).weekday;
    for (const slot of plan.slots.filter((s) => s.weekday === wd)) {
      out.push({
        id: `training-${d}-${slot.weekday}-${slot.start}`,
        title: `${TRAINING_TYPE_LABEL[slot.type]} ${slot.km} km`,
        categoryId: "trening",
        start: localToUtcIso(d, slot.start),
        end: localToUtcIso(d, slot.end),
        status: "zaplanowany",
        seriesId: `training-${year}`,
        seriesKind: "training",
        training: { type: slot.type, plannedKm: slot.km },
        updatedAt: stamp(),
      });
    }
  }
  return out;
}

export function mbaEvents(): CalEvent[] {
  return MBA_SCHEDULE.map((m, i) => {
    const base = {
      id: `mba-${m.date}-${m.start ?? "x"}-${i}`,
      title: m.exam ? m.subject : `MBA: ${m.subject}`,
      categoryId: m.exam ? "egzamin" : "mba",
      status: "zaplanowany" as const,
      seriesId: "mba",
      seriesKind: "mba" as const,
      location: "Online – Akademia WSB (MBA z EY)",
      description: m.lecturerInfo ? `${m.lecturer} – ${m.lecturerInfo}` : undefined,
      notes: m.note,
      needsVerification: !!m.note,
      verificationNote: m.note,
      mba: {
        subject: m.subject,
        lecturer: m.lecturer,
        lecturerInfo: m.lecturerInfo,
        semester: m.semester,
        project: m.project,
        isExam: m.exam,
        completed: false,
      },
      updatedAt: stamp(),
    };
    if (m.start && m.end) {
      return { ...base, start: localToUtcIso(m.date, m.start), end: localToUtcIso(m.date, m.end) };
    }
    return { ...base, start: m.date, end: nextDay(m.date), allDay: true };
  });
}

export function raceEvent(r: Race): CalEvent | null {
  if (!r.date) return null;
  const common = {
    id: `race-ev-${r.id}`,
    title: `🏁 ${r.name}`,
    categoryId: "zawody",
    location: r.location,
    url: r.officialUrl,
    status: "zaplanowany" as const,
    seriesKind: "race" as const,
    raceId: r.id,
    needsVerification: r.needsVerification,
    verificationNote: r.verificationNote,
    training: r.distanceKm ? { type: "zawody" as const, plannedKm: r.distanceKm } : undefined,
    updatedAt: stamp(),
  };
  if (r.startTime) {
    const start = localToUtcIso(r.date, r.startTime);
    const dur = r.distanceKm ? 2.5 : 3;
    return { ...common, start, end: DateTime.fromISO(start).plus({ hours: dur }).toUTC().toISO()! };
  }
  return { ...common, start: r.date, end: nextDay(r.date), allDay: true };
}

export function registrationReminder(r: Race): CalEvent | null {
  if (!r.registrationOpens) return null;
  return {
    id: `race-reg-${r.id}`,
    title: `Zapisy: ${r.name}`,
    categoryId: "zawody",
    start: r.registrationOpens,
    end: DateTime.fromISO(r.registrationOpens).plus({ minutes: 30 }).toUTC().toISO()!,
    status: "zaplanowany",
    priority: "wysoki",
    reminderMin: 60 * 24,
    url: r.registrationUrl ?? r.officialUrl,
    seriesKind: "race",
    raceId: r.id,
    needsVerification: r.needsVerification,
    verificationNote: r.verificationNote,
    updatedAt: stamp(),
  };
}

export function raceEvents(races: Race[]): CalEvent[] {
  return races.flatMap((r) => [raceEvent(r), registrationReminder(r)].filter(Boolean) as CalEvent[]);
}

/** Zastępuje wygenerowane instancje serii, zachowując instancje zmienione ręcznie (detached). */
export function replaceSeries(events: CalEvent[], seriesId: string, fresh: CalEvent[]): CalEvent[] {
  const kept = events.filter((e) => e.seriesId !== seriesId || e.detached);
  const detachedIds = new Set(events.filter((e) => e.seriesId === seriesId && e.detached).map((e) => e.id));
  return [...kept, ...fresh.filter((e) => !detachedIds.has(e.id))];
}

export function seedYear(year: number, ws: WorkSchedule, plan: TrainingPlan) {
  const events: CalEvent[] = [
    ...holidayEvents(year),
    ...workEvents(year, ws),
    ...trainingEvents(year, plan),
  ];
  let races: Race[] = [];
  if (year === 2027) {
    races = SEED_RACES_2027;
    events.push(...mbaEvents(), ...raceEvents(races));
  }
  return { events, races };
}

export { uid };
