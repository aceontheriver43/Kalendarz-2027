import { DateTime } from "luxon";
import { TRAINING_TYPE_LABEL } from "./generators";
import { isActive, isTraining, round, weekKm } from "./stats";
import { TZ, eventDurationH, eventEnd, eventStart, eventsOnDay, fmtDate, localDate, nowWarsaw, uid, WEEKDAYS_PL } from "./time";
import type { AppData, CalEvent } from "./types";

/**
 * Deterministyczny asystent planowania. Każda propozycja to „patch”, który zostanie
 * zastosowany WYŁĄCZNIE po kliknięciu przez użytkownika.
 */
export type Patch =
  | { type: "update"; id: string; changes: Partial<CalEvent> }
  | { type: "create"; events: CalEvent[] };

export interface InsightAction { label: string; patches: Patch[] }

export interface Insight {
  id: string;
  level: "konflikt" | "ostrzezenie" | "sugestia" | "info";
  title: string;
  detail?: string;
  date?: string;
  eventIds?: string[];
  actions?: InsightAction[];
}

const DAY_START = "06:30";
const DAY_END = "21:00";

/** Czy wydarzenie blokuje czas (całodniowe urlopy/święta nie blokują godzin). */
const blocks = (e: CalEvent) => !e.allDay && isActive(e);

export interface Slot { start: DateTime; end: DateTime }

/** Wolne przedziały danego dnia, z pominięciem wskazanych wydarzeń. */
export function freeSlots(events: CalEvent[], date: string, minMinutes = 30, ignoreIds: string[] = [], dayStart = DAY_START, dayEnd = DAY_END): Slot[] {
  const from = DateTime.fromISO(`${date}T${dayStart}`, { zone: TZ });
  const to = DateTime.fromISO(`${date}T${dayEnd}`, { zone: TZ });
  const busy = eventsOnDay(events, date)
    .filter((e) => blocks(e) && !ignoreIds.includes(e.id))
    .map((e) => ({ s: eventStart(e), e: eventEnd(e) }))
    .sort((a, b) => a.s.toMillis() - b.s.toMillis());
  const slots: Slot[] = [];
  let cur = from;
  for (const b of busy) {
    if (b.s > cur) slots.push({ start: cur, end: b.s < to ? b.s : to });
    if (b.e > cur) cur = b.e;
    if (cur >= to) break;
  }
  if (cur < to) slots.push({ start: cur, end: to });
  return slots.filter((s) => s.end.diff(s.start, "minutes").minutes >= minMinutes);
}

/** Pierwszy wolny termin o zadanej długości (z buforem 15 min po poprzednim wydarzeniu). */
export function findSlot(events: CalEvent[], date: string, minutes: number, ignoreIds: string[] = [], prefer: "morning" | "evening" = "morning"): Slot | null {
  const dayStart = DateTime.fromISO(`${date}T${DAY_START}`, { zone: TZ });
  const dayEnd = DateTime.fromISO(`${date}T${DAY_END}`, { zone: TZ });
  const slots = freeSlots(events, date, minutes, ignoreIds);
  const ordered = prefer === "morning" ? slots : [...slots].reverse();
  for (const s of ordered) {
    // 15 min buforu od sąsiednich wydarzeń (dojazd, przebranie się)
    const lo = s.start.equals(dayStart) ? s.start : s.start.plus({ minutes: 15 });
    const hi = s.end.equals(dayEnd) ? s.end : s.end.minus({ minutes: 15 });
    let start = prefer === "morning" ? ceil15(lo) : floor15(hi.minus({ minutes }));
    if (prefer === "evening" && start < lo) start = ceil15(lo);
    const end = start.plus({ minutes });
    if (start >= lo && end <= hi) return { start, end };
  }
  return null;
}

const ceil15 = (d: DateTime) => (d.minute % 15 || d.second ? d.set({ second: 0, millisecond: 0 }).plus({ minutes: 15 - (d.minute % 15) }) : d);
const floor15 = (d: DateTime) => d.set({ minute: d.minute - (d.minute % 15), second: 0, millisecond: 0 });

const iso = (d: DateTime) => d.toUTC().toISO()!;
const overlap = (a: CalEvent, b: CalEvent) => eventStart(a) < eventEnd(b) && eventStart(b) < eventEnd(a);

export function computeInsights(data: AppData, ref: DateTime = nowWarsaw(), horizonDays = 21): Insight[] {
  const out: Insight[] = [];
  const events = data.events;
  const today = ref.startOf("day");
  const horizon = today.plus({ days: horizonDays });
  const inHorizon = events.filter((e) => eventEnd(e) > today && eventStart(e) < horizon);

  // --- 1. Konflikty (nakładające się wydarzenia) ---
  const timed = inHorizon.filter(blocks).sort((a, b) => eventStart(a).toMillis() - eventStart(b).toMillis());
  const seen = new Set<string>();
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length && eventStart(timed[j]) < eventEnd(timed[i]); j++) {
      const a = timed[i], b = timed[j];
      if (!overlap(a, b)) continue;
      const tr = isTraining(a) ? a : isTraining(b) ? b : null;
      if (tr) continue; // treningi obsługujemy osobno – z propozycją nowego terminu
      const key = [a.id, b.id].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `conflict-${key}`,
        level: "konflikt",
        title: `Konflikt: „${a.title}” i „${b.title}”`,
        detail: `${fmtDate(a.start, "cccc d LLL")}, ${eventStart(a).toFormat("HH:mm")}–${eventEnd(a).toFormat("HH:mm")} nakłada się z ${eventStart(b).toFormat("HH:mm")}–${eventEnd(b).toFormat("HH:mm")}.`,
        date: localDate(a.start),
        eventIds: [a.id, b.id],
      });
    }
  }

  // --- 2. Zawody: zastąpienie długiego wybiegania, tapering, regeneracja ---
  const races = inHorizon.filter((e) => e.categoryId === "zawody" && e.raceId && !e.id.startsWith("race-reg") && isActive(e));
  const trainings = events.filter((e) => isTraining(e) && e.status === "zaplanowany");
  const handled = new Set<string>();
  for (const race of races) {
    const rDay = eventStart(race).startOf("day");
    const rLabel = `${WEEKDAYS_PL[rDay.weekday]} ${rDay.setLocale("pl").toFormat("d LLL")}`;
    const wkFrom = rDay.startOf("week"), wkTo = wkFrom.plus({ weeks: 1 });
    for (const t of trainings) {
      const tDay = eventStart(t).startOf("day");
      const diff = Math.round(tDay.diff(rDay, "days").days);
      if (handled.has(t.id)) continue;
      if (diff === 0 || (t.training?.type === "dlugie" && tDay >= wkFrom && tDay < wkTo)) {
        handled.add(t.id);
        out.push({
          id: `race-replace-${t.id}`,
          level: "sugestia",
          title: diff === 0 ? `W dniu startu masz trening` : `Start zastąpi długie wybieganie`,
          detail: `${race.title} (${rLabel}). Proponuję anulować „${t.title}” (${fmtDate(t.start, "ccc d LLL")}) – zawody będą Twoim długim biegiem.`,
          date: localDate(t.start), eventIds: [t.id, race.id],
          actions: [{ label: "Zastąp startem", patches: [{ type: "update", id: t.id, changes: { status: "anulowany", notes: `Zastąpione: ${race.title}` } }] }],
        });
      } else if (diff >= -6 && diff <= -1) {
        handled.add(t.id);
        const km = t.training!.plannedKm;
        const reduced = diff >= -2 ? Math.min(5, km) : Math.round(km * 0.7);
        if (reduced >= km) continue;
        out.push({
          id: `taper-${t.id}`,
          level: "sugestia",
          title: `Zmniejsz obciążenie przed startem`,
          detail: `${diff === -1 ? "Dzień" : `${-diff} dni`} przed: ${race.title}. Proponuję skrócić „${t.title}” z ${km} do ${reduced} km${diff >= -2 ? " (luźny rozruch)" : ""}.`,
          date: localDate(t.start), eventIds: [t.id],
          actions: [{ label: `Skróć do ${reduced} km`, patches: [{ type: "update", id: t.id, changes: {
            title: `${diff >= -2 ? "Rozruch" : TRAINING_TYPE_LABEL[t.training!.type]} ${reduced} km`,
            training: { ...t.training!, plannedKm: reduced, type: diff >= -2 ? "regeneracyjny" : t.training!.type },
          } }] }],
        });
      } else if (diff >= 1 && diff <= 3) {
        handled.add(t.id);
        out.push({
          id: `recovery-${t.id}`,
          level: "sugestia",
          title: `Regeneracja po starcie`,
          detail: `${diff} ${diff === 1 ? "dzień" : "dni"} po: ${race.title}. Zamień „${t.title}” na lekki trening regeneracyjny lub odpocznij.`,
          date: localDate(t.start), eventIds: [t.id],
          actions: [
            { label: "Regeneracyjny 5 km", patches: [{ type: "update", id: t.id, changes: { title: "Trening regeneracyjny 5 km", training: { ...t.training!, type: "regeneracyjny", plannedKm: 5 } } }] },
            { label: "Odpoczynek", patches: [{ type: "update", id: t.id, changes: { status: "anulowany", notes: "Regeneracja po zawodach" } }] },
          ],
        });
      }
    }
  }

  // --- 3. Trening koliduje z MBA / pracą / innym wydarzeniem -> propozycja nowego terminu ---
  for (const t of inHorizon.filter((e) => isTraining(e) && e.status === "zaplanowany" && !handled.has(e.id))) {
    const clash = timed.find((o) => o.id !== t.id && !isTraining(o) && overlap(o, t));
    if (!clash) continue;
    const minutes = eventEnd(t).diff(eventStart(t), "minutes").minutes;
    const day = eventStart(t).startOf("day");
    const isLong = t.training?.type === "dlugie";
    const candidates = isLong
      ? [day.minus({ days: 1 }), day, day.plus({ days: 1 })]
      : [day, day.plus({ days: 1 }), day.minus({ days: 1 })];
    let proposal: Slot | null = null;
    for (const c of candidates) {
      const d = c.toISODate()!;
      const othersSameDay = eventsOnDay(events, d).some((e) => isTraining(e) && e.id !== t.id && isActive(e));
      if (c.toISODate() !== day.toISODate() && othersSameDay) continue;
      proposal = findSlot(events, d, minutes, [t.id], c.equals(day) ? "evening" : "morning");
      if (proposal && proposal.start < ref) proposal = null;
      if (proposal) break;
    }
    const clashLabel = clash.categoryId === "mba" ? "zajęcia MBA" : clash.categoryId === "praca" ? "pracę" : `„${clash.title}”`;
    out.push({
      id: `train-clash-${t.id}`,
      level: "konflikt",
      title: `${WEEKDAYS_PL[day.weekday][0].toUpperCase() + WEEKDAYS_PL[day.weekday].slice(1)}: trening koliduje z ${clashLabel}`,
      detail: proposal
        ? `Czy chcesz przenieść „${t.title}” na ${WEEKDAYS_PL[proposal.start.weekday]} ${proposal.start.setLocale("pl").toFormat("d LLL, HH:mm")}–${proposal.end.toFormat("HH:mm")}?`
        : `Nie znalazłem wolnego terminu w sąsiednich dniach – przenieś trening ręcznie.`,
      date: day.toISODate()!, eventIds: [t.id, clash.id],
      actions: proposal ? [{ label: "Przenieś", patches: [{ type: "update", id: t.id, changes: { start: iso(proposal.start), end: iso(proposal.end), detached: true } }] }] : undefined,
    });
  }

  // --- 4. Start i egzamin w sąsiednich dniach ---
  const exams = inHorizon.filter((e) => e.categoryId === "egzamin" && isActive(e));
  for (const race of races) for (const ex of exams) {
    const d = Math.round(eventStart(ex).startOf("day").diff(eventStart(race).startOf("day"), "days").days);
    if (Math.abs(d) <= 1) {
      out.push({
        id: `race-exam-${race.id}-${ex.id}`, level: "ostrzezenie",
        title: d === 0 ? "Start i egzamin tego samego dnia" : d === 1 ? "Egzamin dzień po starcie" : "Egzamin dzień przed startem",
        detail: `${fmtDate(race.start, "cccc d LLL")}: ${race.title}; ${fmtDate(ex.start, "cccc d LLL")}: ${ex.title}. Zaplanuj naukę wcześniej i logistykę powrotu.`,
        date: localDate(race.start), eventIds: [race.id, ex.id],
      });
    }
  }

  // --- 5. Zapisy na zawody ---
  for (const r of data.races) {
    if (!r.registrationOpens || !["planowany", "oczekuje_zapisy"].includes(r.status)) continue;
    const opens = DateTime.fromISO(r.registrationOpens).setZone(TZ);
    const days = Math.round(opens.startOf("day").diff(today, "days").days);
    if (days < 0 || days > 14) continue;
    const when = days === 0 ? "Dziś" : days === 1 ? "Jutro" : `Za ${days} dni (${opens.setLocale("pl").toFormat("d LLL")})`;
    out.push({
      id: `reg-${r.id}`, level: days <= 1 ? "ostrzezenie" : "info",
      title: `${when} o ${opens.toFormat("HH:mm")} rozpoczynają się zapisy: ${r.name}`,
      detail: r.needsVerification ? "Termin wymaga potwierdzenia na stronie organizatora." : undefined,
    });
  }

  // --- 6. Egzaminy: odliczanie + bloki nauki ---
  for (const ex of events.filter((e) => e.categoryId === "egzamin" && isActive(e))) {
    const days = Math.round(eventStart(ex).startOf("day").diff(today, "days").days);
    if (days < 0 || days > 14) continue;
    const blocksProposed: Slot[] = [];
    for (let i = 1; i < days && blocksProposed.length < 3; i++) {
      const d = today.plus({ days: i }).toISODate()!;
      const s = findSlot([...events, ...blocksProposed.map((b) => fakeBusy(b))], d, 90, [], "evening");
      if (s && s.start > ref) blocksProposed.push(s);
    }
    const free = Array.from({ length: Math.max(0, days - 1) }, (_, i) => freeSlots(events, today.plus({ days: i + 1 }).toISODate()!, 90).length).reduce((a, b) => a + b, 0);
    out.push({
      id: `exam-${ex.id}`, level: days <= 3 ? "ostrzezenie" : "info",
      title: `Do egzaminu pozostało ${days} ${days === 1 ? "dzień" : "dni"}: ${ex.title}`,
      detail: `Masz ${free} wolnych przedziałów (≥ 1,5 h) na naukę.${blocksProposed.length ? ` Proponuję ${blocksProposed.length} bloki nauki.` : ""}`,
      date: localDate(ex.start), eventIds: [ex.id],
      actions: blocksProposed.length ? [{ label: `Dodaj ${blocksProposed.length} bloki nauki`, patches: [{ type: "create", events: blocksProposed.map((b) => ({
        id: uid(), title: `Nauka: ${ex.title.replace("Egzamin zaliczający – ", "")}`, categoryId: "nauka",
        start: iso(b.start), end: iso(b.end), status: "zaplanowany" as const, seriesKind: "custom" as const, updatedAt: new Date().toISOString(),
      })) }] }] : undefined,
    });
  }

  // --- 7. Przeciążone dni + brak odpoczynku ---
  let restDays = 0;
  for (let i = 0; i < 14; i++) {
    const d = today.plus({ days: i }).toISODate()!;
    const dayEvents = eventsOnDay(events, d).filter(blocks);
    const hours = round(dayEvents.reduce((s, e) => s + eventDurationH(e), 0));
    if (hours > data.settings.maxDailyHours) {
      out.push({ id: `overload-${d}`, level: "ostrzezenie", title: `Przeciążony dzień: ${fmtDate(d, "cccc d LLL")}`, detail: `Zaplanowano ${hours} h zajęć (limit: ${data.settings.maxDailyHours} h).`, date: d });
    }
    const nonWork = dayEvents.filter((e) => e.categoryId !== "rodzina" && e.categoryId !== "regeneracja");
    if (nonWork.length === 0 || eventsOnDay(events, d).some((e) => e.categoryId === "regeneracja" || e.categoryId === "urlop")) restDays++;
  }
  if (restDays === 0) {
    out.push({ id: `norest-${today.toISODate()}`, level: "ostrzezenie", title: "Brak dnia odpoczynku w ciągu 2 tygodni", detail: "Każdy dzień ma zaplanowane zajęcia. Zarezerwuj czas na regenerację lub dla rodziny." });
  }

  // --- 8. Treningi bez statusu (minione) ---
  const missed = events.filter((e) => isTraining(e) && e.status === "zaplanowany" && eventEnd(e) < ref && eventEnd(e) > ref.minus({ days: 14 }));
  if (missed.length) {
    out.push({ id: `missed-${today.toISODate()}`, level: "info", title: `${missed.length} ${missed.length === 1 ? "trening czeka" : "treningi czekają"} na uzupełnienie statusu`, detail: "Oznacz jako wykonany (z dystansem) lub pominięty. Pominięte kilometry nie są przenoszone na kolejne treningi.", eventIds: missed.map((m) => m.id) });
  }

  // --- 9. Podsumowanie tygodnia ---
  const wk = weekKm(data, ref);
  if (wk.planned > 0) {
    out.push({ id: `week-${today.toISODate()}`, level: "info", title: `W tym tygodniu zrealizowałeś ${wk.done} z ${wk.planned} zaplanowanych km`, detail: `Treningi: ${wk.trainingsDone}/${wk.trainingsPlanned}. Cel ${data.trainingPlan.weeklyGoalKm} km traktuj elastycznie – zdrowie i regeneracja są ważniejsze.` });
  }

  // --- 10. Dane do weryfikacji ---
  const unverified = events.filter((e) => e.needsVerification && eventEnd(e) > today).length + data.races.filter((r) => r.needsVerification && !r.date).length;
  if (unverified) out.push({ id: "verify", level: "info", title: `${unverified} pozycji wymaga weryfikacji lub uzupełnienia`, detail: "Godziny egzaminów, godziny startów, data Walencji i wizyty w Maspex. Znajdziesz je oznaczone ikoną „!”." });

  const order = { konflikt: 0, ostrzezenie: 1, sugestia: 2, info: 3 };
  return out
    .filter((i) => !data.settings.dismissedInsights.includes(i.id))
    .sort((a, b) => order[a.level] - order[b.level] || (a.date ?? "").localeCompare(b.date ?? ""));
}

function fakeBusy(s: Slot): CalEvent {
  return { id: "tmp", title: "", categoryId: "nauka", start: iso(s.start), end: iso(s.end), status: "zaplanowany", updatedAt: "" };
}
