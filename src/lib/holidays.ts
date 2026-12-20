import { DateTime } from "luxon";

/** Wielkanoc (algorytm Meeusa/Jonesa/Butchera) – data w kalendarzu gregoriańskim. */
export function easterSunday(year: number): DateTime {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return DateTime.fromObject({ year, month, day }, { zone: "Europe/Warsaw" });
}

export interface Holiday { date: string; name: string }

/**
 * Dni ustawowo wolne od pracy w Polsce (ustawa z 18.01.1951 r. o dniach wolnych od pracy,
 * z Wigilią jako dniem wolnym od 2025 r.).
 */
export function polishHolidays(year: number): Holiday[] {
  const e = easterSunday(year);
  const fixed: [number, number, string][] = [
    [1, 1, "Nowy Rok"],
    [1, 6, "Święto Trzech Króli"],
    [5, 1, "Święto Pracy"],
    [5, 3, "Święto Konstytucji 3 Maja"],
    [8, 15, "Wniebowzięcie NMP"],
    [11, 1, "Wszystkich Świętych"],
    [11, 11, "Narodowe Święto Niepodległości"],
    [12, 25, "Boże Narodzenie (1. dzień)"],
    [12, 26, "Boże Narodzenie (2. dzień)"],
  ];
  if (year >= 2025) fixed.push([12, 24, "Wigilia Bożego Narodzenia"]);
  const list: Holiday[] = fixed.map(([m, d, name]) => ({
    date: DateTime.fromObject({ year, month: m, day: d }).toISODate()!,
    name,
  }));
  list.push(
    { date: e.toISODate()!, name: "Wielkanoc" },
    { date: e.plus({ days: 1 }).toISODate()!, name: "Poniedziałek Wielkanocny" },
    { date: e.plus({ days: 49 }).toISODate()!, name: "Zielone Świątki" },
    { date: e.plus({ days: 60 }).toISODate()!, name: "Boże Ciało" },
  );
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export const holidaySet = (year: number) => new Set(polishHolidays(year).map((h) => h.date));
