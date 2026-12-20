import { DateTime } from "luxon";
import type { CalEvent } from "./types";

/** Wszystkie obliczenia kalendarzowe w strefie Europe/Warsaw (z obsługą zmiany czasu). */
export const TZ = "Europe/Warsaw";

export const nowWarsaw = () => DateTime.now().setZone(TZ);

/** Data lokalna (YYYY-MM-DD) + godzina (HH:mm) w Warszawie -> ISO UTC. */
export function localToUtcIso(date: string, time: string): string {
  const dt = DateTime.fromISO(`${date}T${time}`, { zone: TZ });
  if (!dt.isValid) throw new Error(`Nieprawidłowa data: ${date} ${time}`);
  return dt.toUTC().toISO({ suppressMilliseconds: false })!;
}

export function toWarsaw(iso: string): DateTime {
  // Daty całodniowe (YYYY-MM-DD) traktujemy jako północ w Warszawie.
  return DateTime.fromISO(iso, { zone: iso.length === 10 ? TZ : "utc" }).setZone(TZ);
}

export const fmtDate = (iso: string, fmt = "d LLL yyyy") => toWarsaw(iso).setLocale("pl").toFormat(fmt);
export const fmtTime = (iso: string) => toWarsaw(iso).toFormat("HH:mm");
export const localDate = (iso: string) => toWarsaw(iso).toISODate()!;
export const localTime = (iso: string) => toWarsaw(iso).toFormat("HH:mm");

export function eventStart(e: CalEvent): DateTime {
  return toWarsaw(e.start);
}
export function eventEnd(e: CalEvent): DateTime {
  return toWarsaw(e.end);
}
export function eventDurationH(e: CalEvent): number {
  if (e.allDay) return 0;
  return eventEnd(e).diff(eventStart(e), "hours").hours;
}

/** Czy wydarzenie zachodzi (choćby częściowo) w przedziale [from, to). */
export function overlapsRange(e: CalEvent, from: DateTime, to: DateTime) {
  return eventStart(e) < to && eventEnd(e) > from;
}

export function eventsOnDay(events: CalEvent[], date: string) {
  const from = DateTime.fromISO(date, { zone: TZ }).startOf("day");
  const to = from.plus({ days: 1 });
  return events
    .filter((e) => overlapsRange(e, from, to))
    .sort((a, b) => eventStart(a).toMillis() - eventStart(b).toMillis());
}

export function weekRange(ref: DateTime = nowWarsaw()) {
  const from = ref.setZone(TZ).startOf("week"); // luxon: tydzień od poniedziałku
  return { from, to: from.plus({ weeks: 1 }) };
}

/** Kolejne dni (YYYY-MM-DD) w przedziale [from, to]. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  let d = DateTime.fromISO(from, { zone: TZ });
  const end = DateTime.fromISO(to, { zone: TZ });
  while (d <= end) {
    out.push(d.toISODate()!);
    d = d.plus({ days: 1 });
  }
  return out;
}

export const isoWeekday = (date: string) => DateTime.fromISO(date, { zone: TZ }).weekday;

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const WEEKDAYS_PL = ["", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota", "niedziela"];
export const WEEKDAYS_SHORT = ["", "pon", "wt", "śr", "czw", "pt", "sob", "nd"];
