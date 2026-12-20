import { describe, it, expect } from "vitest";
import { DateTime } from "luxon";
import { easterSunday, polishHolidays } from "@/lib/holidays";
import { workEvents, trainingEvents, mbaEvents, seedYear, raceEvents } from "@/lib/generators";
import { DEFAULT_TRAINING, DEFAULT_WORK, SEED_RACES_2027, emptyData, MBA_SCHEDULE } from "@/lib/seed";
import { computeInsights, freeSlots, findSlot } from "@/lib/insights";
import { koronaProgress, kmStats } from "@/lib/stats";
import { localToUtcIso, TZ } from "@/lib/time";
import { toICS, parseICS } from "@/lib/exporters";
import type { AppData } from "@/lib/types";

const at = (s: string) => DateTime.fromISO(s, { zone: TZ });

function data2027(): AppData {
  const d = emptyData();
  const { events, races } = seedYear(2027, d.workSchedule, d.trainingPlan);
  return { ...d, events, races };
}

describe("święta", () => {
  it("Wielkanoc 2027 = 28 marca", () => expect(easterSunday(2027).toISODate()).toBe("2027-03-28"));
  it("Boże Ciało 2027 = 27 maja, Wigilia wolna", () => {
    const h = polishHolidays(2027).map((x) => x.date);
    expect(h).toContain("2027-05-27");
    expect(h).toContain("2027-12-24");
    expect(h).toHaveLength(14);
  });
});

describe("harmonogram pracy", () => {
  const ev = workEvents(2027, DEFAULT_WORK);
  it("pomija święta i weekendy", () => {
    const dates = ev.map((e) => DateTime.fromISO(e.start).setZone(TZ).toISODate());
    expect(dates).not.toContain("2027-01-01");
    expect(dates).not.toContain("2027-03-29"); // Poniedziałek Wielkanocny
    expect(dates).not.toContain("2027-01-02"); // sobota
    // 261 dni roboczych pon–pt w 2027 minus święta przypadające w dni robocze
    expect(ev.length).toBe(253); // 261 dni pon–pt − 8 świąt w dni robocze
  });
  it("zmiana czasu: 7:30 lokalnie przed i po 28.03.2027", () => {
    const fri = ev.find((e) => e.id === "work-2027-03-26")!;
    const tue = ev.find((e) => e.id === "work-2027-03-30")!;
    expect(fri.start).toBe("2027-03-26T06:30:00.000Z"); // CET (UTC+1)
    expect(tue.start).toBe("2027-03-30T05:30:00.000Z"); // CEST (UTC+2)
    const oct = ev.find((e) => e.id === "work-2027-11-02")!;
    expect(oct.start).toBe("2027-11-02T06:30:00.000Z"); // po powrocie na CET 31.10
  });
  it("urlop – skipDates usuwa blok", () => {
    const e2 = workEvents(2027, { ...DEFAULT_WORK, skipDates: ["2027-07-05"] });
    expect(e2.find((e) => e.id === "work-2027-07-05")).toBeUndefined();
    expect(e2.length).toBe(252);
  });
});

describe("treningi", () => {
  const ev = trainingEvents(2027, DEFAULT_TRAINING);
  it("3 treningi tygodniowo, 35 km", () => {
    expect(ev.length).toBe(52 * 3 + 0); // 2027: 52 wt, 52 czw, 52 nd
    const wk = ev.filter((e) => e.start >= "2027-03-01" && e.start < "2027-03-08T00");
    expect(wk.reduce((s, e) => s + e.training!.plannedKm, 0)).toBe(35);
  });
  it("niedziela 9:00 lokalnie po zmianie czasu", () => {
    const sun = ev.find((e) => e.id.startsWith("training-2027-04-04"))!;
    expect(sun.start).toBe("2027-04-04T07:00:00.000Z");
  });
});

describe("MBA", () => {
  const ev = mbaEvents();
  it("importuje wszystkie pozycje z datą", () => {
    expect(ev.length).toBe(MBA_SCHEDULE.length);
    expect(ev.filter((e) => e.start.startsWith("2027") || e.start.startsWith("2027-")).length).toBeGreaterThan(25);
  });
  it("dwa przedmioty jednego dnia = osobne wydarzenia z godzinami", () => {
    const d = ev.filter((e) => e.id.startsWith("mba-2027-02-06"));
    expect(d).toHaveLength(2);
    expect(d[1].start).toBe(localToUtcIso("2027-02-06", "13:50"));
  });
  it("egzaminy bez godzin są całodniowe i wymagają uzupełnienia", () => {
    const ex = ev.filter((e) => e.mba?.isExam);
    expect(ex).toHaveLength(3);
    expect(ex.every((e) => e.allDay && e.needsVerification)).toBe(true);
  });
});

describe("zawody i Korona", () => {
  it("Walencja bez daty nie trafia do kalendarza", () => {
    const ev = raceEvents(SEED_RACES_2027);
    expect(ev.some((e) => e.raceId === "race-walencja-2027")).toBe(false);
    expect(ev.find((e) => e.id === "race-reg-race-wroclaw-2027")!.start).toBe("2027-01-01T11:00:00.000Z");
  });
  it("zapisanie ≠ ukończenie", () => {
    const k = koronaProgress(SEED_RACES_2027);
    expect(k.registered.length).toBe(3);
    expect(k.finished.length).toBe(0);
    expect(k.required).toBe(5);
  });
});

describe("asystent planowania", () => {
  const d = data2027();
  it("wolne sloty uwzględniają MBA", () => {
    const s = freeSlots(d.events, "2027-03-06", 60);
    expect(s.some((x) => x.start.hour === 13)).toBe(true);
  });
  it("niedziela z MBA -> propozycja przeniesienia długiego biegu na sobotę", () => {
    const ins = computeInsights(d, at("2027-03-01T08:00"));
    const i = ins.find((x) => x.id === "train-clash-training-2027-03-07-7-09:00")!;
    expect(i).toBeTruthy();
    const p = i.actions![0].patches[0] as any;
    expect(DateTime.fromISO(p.changes.start).setZone(TZ).toISODate()).toBe("2027-03-06");
  });
  it("start w niedzielę zastępuje długie wybieganie, tapering przed startem", () => {
    const ins = computeInsights(d, at("2027-03-08T08:00"));
    expect(ins.some((x) => x.id === "race-replace-training-2027-03-14-7-09:00")).toBe(true);
    expect(ins.some((x) => x.id.startsWith("taper-training-2027-03-11"))).toBe(true);
    expect(ins.some((x) => x.id.startsWith("recovery-training-2027-03-16"))).toBe(true);
  });
  it("półmaraton w sobotę i egzamin w niedzielę", () => {
    const ins = computeInsights(d, at("2027-06-01T08:00"));
    expect(ins.some((x) => x.title === "Egzamin dzień po starcie")).toBe(true);
  });
  it("przypomnienie o zapisach dzień wcześniej", () => {
    const ins = computeInsights(d, at("2026-12-31T10:00"));
    expect(ins.some((x) => x.title.startsWith("Jutro o 12:00 rozpoczynają się zapisy"))).toBe(true);
  });
  it("nie zmienia danych bez akceptacji", () => {
    const before = JSON.stringify(d.events);
    computeInsights(d, at("2027-03-01T08:00"));
    expect(JSON.stringify(d.events)).toBe(before);
  });
});

describe("statystyki", () => {
  it("plan vs wykonanie", () => {
    const d = data2027();
    const from = at("2027-03-01"), to = from.plus({ weeks: 1 });
    const id = d.events.find((e) => e.id === "training-2027-03-02-2-17:00")!.id;
    d.events = d.events.map((e) => (e.id === id ? { ...e, status: "wykonany", training: { ...e.training!, actualKm: 11 } } : e));
    const s = kmStats(d, from, to);
    expect(s.planned).toBe(35);
    expect(s.done).toBe(11);
  });
});

describe("ICS", () => {
  it("eksport i import zachowują czas", () => {
    const ev = workEvents(2027, DEFAULT_WORK).slice(60, 62);
    const back = parseICS(toICS(ev));
    expect(back[0].start).toBe(ev[0].start);
    expect(back[0].title).toBe(ev[0].title);
  });
});

describe("findSlot", () => {
  it("bufor 15 min", () => {
    const d = data2027();
    const s = findSlot(d.events, "2027-03-06", 90)!;
    expect(s.start.toFormat("HH:mm")).toBe("13:15");
  });
});
