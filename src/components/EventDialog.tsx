"use client";

import { DateTime } from "luxon";
import { AlertTriangle, Copy, CopyPlus, ExternalLink, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { TRAINING_TYPE_LABEL } from "@/lib/generators";
import { TZ, localToUtcIso, nowWarsaw, toWarsaw, uid } from "@/lib/time";
import type { CalEvent, EventStatus, Priority, TrainingType } from "@/lib/types";
import { useApp, type Scope } from "@/store/useApp";
import { useUi } from "@/store/useUi";
import { Field, Modal, cx } from "./ui";

export const STATUS_LABEL: Record<EventStatus, string> = {
  zaplanowany: "Zaplanowany", wykonany: "Wykonany", pominiety: "Pominięty", przelozony: "Przełożony", anulowany: "Anulowany",
};
export const PRIORITY_LABEL: Record<Priority, string> = { niski: "Niski", sredni: "Średni", wysoki: "Wysoki" };

type Repeat = "none" | "daily" | "weekdays" | "weekly" | "biweekly" | "monthly";
const REPEAT_LABEL: Record<Repeat, string> = {
  none: "Nie powtarzaj", daily: "Codziennie", weekdays: "Dni robocze (pon–pt)", weekly: "Co tydzień", biweekly: "Co 2 tygodnie", monthly: "Co miesiąc",
};

interface Form {
  title: string; categoryId: string; date: string; endDate: string; allDay: boolean; startTime: string; endTime: string;
  location: string; description: string; notes: string; url: string; color: string; priority: Priority; reminderMin: string;
  status: EventStatus; repeat: Repeat; until: string;
  tType: TrainingType; plannedKm: string; actualKm: string; durationMin: string; avgPace: string; avgHr: string; feeling: string; fatigue: string;
  lecturer: string; completed: boolean; grade: string; project: boolean;
}

function toForm(e: Partial<CalEvent> | undefined): Form {
  const n = nowWarsaw();
  const nextHour = n.plus({ hours: 1 }).startOf("hour");
  const s = e?.start ? toWarsaw(e.start) : nextHour;
  const en = e?.end ? toWarsaw(e.end) : s.plus({ hours: 1 });
  const allDay = !!e?.allDay;
  return {
    title: e?.title ?? "", categoryId: e?.categoryId ?? "osobiste",
    date: s.toISODate()!, endDate: allDay ? en.minus({ days: 1 }).toISODate()! : en.toISODate()!, allDay,
    startTime: allDay ? "09:00" : s.toFormat("HH:mm"), endTime: allDay ? "10:00" : en.toFormat("HH:mm"),
    location: e?.location ?? "", description: e?.description ?? "", notes: e?.notes ?? "", url: e?.url ?? "", color: e?.color ?? "",
    priority: e?.priority ?? "sredni", reminderMin: e?.reminderMin != null ? String(e.reminderMin) : "", status: e?.status ?? "zaplanowany",
    repeat: "none", until: `${s.year}-12-31`,
    tType: e?.training?.type ?? "spokojne", plannedKm: e?.training?.plannedKm?.toString() ?? "", actualKm: e?.training?.actualKm?.toString() ?? "",
    durationMin: e?.training?.durationMin?.toString() ?? "", avgPace: e?.training?.avgPace ?? "", avgHr: e?.training?.avgHr?.toString() ?? "",
    feeling: e?.training?.feeling?.toString() ?? "", fatigue: e?.training?.fatigue?.toString() ?? "",
    lecturer: e?.mba?.lecturer ?? "", completed: !!e?.mba?.completed, grade: e?.mba?.grade ?? "", project: !!e?.mba?.project,
  };
}

const num = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(",", ".")));

/** Średnie tempo z dystansu i czasu (min/km). */
export function paceFrom(km?: number, min?: number) {
  if (!km || !min) return "";
  const p = min / km;
  const m = Math.floor(p);
  const s = Math.round((p - m) * 60);
  return `${m}:${String(s === 60 ? 0 : s).padStart(2, "0")}`;
}

export function EventDialog() {
  const { dialog, close, toast } = useUi();
  const events = useApp((s) => s.events);
  const categories = useApp((s) => s.categories);
  const { addEvent, updateEvent, deleteEvent, duplicateEvent, undo } = useApp.getState();
  const existing = useMemo(() => (dialog.eventId ? events.find((e) => e.id === dialog.eventId) : undefined), [dialog.eventId, events]);
  const [f, setF] = useState<Form>(() => toForm(undefined));
  const [scope, setScope] = useState<Scope>("one");
  const [confirmDel, setConfirmDel] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (dialog.open) {
      setF(toForm(existing ?? dialog.defaults));
      setScope("one");
      setConfirmDel(false);
      setMore(!!existing);
    }
  }, [dialog.open, existing, dialog.defaults]);

  if (!dialog.open) return null;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const isRun = f.categoryId === "trening" || f.categoryId === "zawody" || !!existing?.training;
  const isMba = f.categoryId === "mba" || f.categoryId === "egzamin" || !!existing?.mba;
  const inSeries = !!existing?.seriesId && existing.seriesKind !== "holiday";

  function build(): Partial<CalEvent> | null {
    if (!f.title.trim()) { toast("Podaj nazwę wydarzenia"); return null; }
    let start: string, end: string;
    if (f.allDay) {
      start = f.date;
      end = DateTime.fromISO(f.endDate < f.date ? f.date : f.endDate, { zone: TZ }).plus({ days: 1 }).toISODate()!;
    } else {
      start = localToUtcIso(f.date, f.startTime);
      const endDay = f.endDate < f.date ? f.date : f.endDate;
      end = localToUtcIso(endDay, f.endTime);
      if (end <= start) { toast("Koniec musi być po początku"); return null; }
    }
    const planned = num(f.plannedKm), actual = num(f.actualKm), dur = num(f.durationMin);
    return {
      title: f.title.trim(), categoryId: f.categoryId, start, end, allDay: f.allDay,
      location: f.location || undefined, description: f.description || undefined, notes: f.notes || undefined, url: f.url || undefined,
      color: f.color || undefined, priority: f.priority, reminderMin: f.reminderMin ? Number(f.reminderMin) : null, status: f.status,
      training: isRun ? {
        ...(existing?.training ?? {}), type: f.tType, plannedKm: planned ?? 0, actualKm: actual, durationMin: dur,
        avgPace: f.avgPace || paceFrom(actual ?? planned, dur) || undefined, avgHr: num(f.avgHr), feeling: num(f.feeling), fatigue: num(f.fatigue),
      } : existing?.training,
      mba: isMba ? { ...(existing?.mba ?? { subject: f.title }), lecturer: f.lecturer || undefined, completed: f.completed, grade: f.grade || undefined, project: f.project } : existing?.mba,
      needsVerification: existing?.needsVerification && !(existing.allDay && !f.allDay) ? existing.needsVerification : false,
    };
  }

  function save() {
    const data = build();
    if (!data) return;
    if (existing) {
      updateEvent(existing.id, data, inSeries ? scope : "one");
      toast("Zapisano zmiany", { label: "Cofnij", run: () => undo() });
    } else if (f.repeat === "none") {
      addEvent(data as CalEvent);
      toast("Dodano wydarzenie", { label: "Cofnij", run: () => undo() });
    } else {
      const seriesId = `custom-${uid()}`;
      const first = addEvent({ ...(data as CalEvent), seriesId, seriesKind: "custom" });
      const until = DateTime.fromISO(f.until, { zone: TZ }).endOf("day");
      const s0 = toWarsaw(first.start);
      const durMin = f.allDay ? 0 : toWarsaw(first.end).diff(s0, "minutes").minutes;
      const instances: CalEvent[] = [];
      for (let i = 1; i < 800; i++) {
        let d: DateTime;
        if (f.repeat === "daily") d = s0.plus({ days: i });
        else if (f.repeat === "weekly") d = s0.plus({ weeks: i });
        else if (f.repeat === "biweekly") d = s0.plus({ weeks: 2 * i });
        else if (f.repeat === "monthly") d = s0.plus({ months: i });
        else { d = s0.plus({ days: i }); if (d.weekday > 5) continue; }
        if (d > until) break;
        const date = d.toISODate()!;
        const start = f.allDay ? date : localToUtcIso(date, f.startTime);
        const end = f.allDay ? d.plus({ days: 1 }).toISODate()! : DateTime.fromISO(start).plus({ minutes: durMin }).toUTC().toISO()!;
        instances.push({ ...first, id: uid(), start, end });
      }
      useApp.getState().applyPatches([{ type: "create", events: instances }], "Dodanie serii");
      toast(`Dodano serię: ${instances.length + 1} wydarzeń`, { label: "Cofnij", run: () => { undo(); undo(); } });
    }
    close();
  }

  function remove() {
    if (!existing) return;
    if (!confirmDel) { setConfirmDel(true); return; }
    deleteEvent(existing.id, inSeries ? scope : "one");
    toast("Usunięto", { label: "Cofnij", run: () => undo() });
    close();
  }

  const cat = categories.find((c) => c.id === f.categoryId);

  return (
    <Modal
      open
      onClose={close}
      wide={more}
      title={existing ? "Edytuj wydarzenie" : "Nowe wydarzenie"}
      footer={
        <>
          {existing && (
            <div className="mr-auto flex flex-wrap gap-1">
              <button className="btn-danger" onClick={remove}><Trash2 size={15} /> {confirmDel ? "Na pewno usunąć?" : "Usuń"}</button>
              <button className="btn-ghost" title="Duplikuj" onClick={() => { duplicateEvent(existing.id, 0); toast("Zduplikowano"); close(); }}><Copy size={15} /> Duplikuj</button>
              <button className="btn-ghost" title="Kopiuj na następny tydzień" onClick={() => { duplicateEvent(existing.id, 7); toast("Skopiowano na następny tydzień"); close(); }}><CopyPlus size={15} /> +7 dni</button>
            </div>
          )}
          <button className="btn-ghost" onClick={close}>Anuluj</button>
          <button className="btn-primary" onClick={save}>Zapisz</button>
        </>
      }
    >
      {existing?.google?.readOnly && (
        <div className="mb-4 rounded-lg bg-muted p-3 text-sm text-subtle">To wydarzenie pochodzi z Twojego kalendarza Google (tylko do odczytu). Zmiany zapiszą się wyłącznie w aplikacji – w Google edytuj je bezpośrednio.</div>
      )}
      {existing?.needsVerification && (
        <div className="mb-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>Wymaga weryfikacji: {existing.verificationNote ?? "dane niepotwierdzone"}</span>
        </div>
      )}
      <div className="space-y-3">
        <input autoFocus className="input text-base font-medium" placeholder="Nazwa, np. Kolacja z rodziną" value={f.title} onChange={(e) => set("title", e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        <div className="flex flex-wrap gap-1.5">
          {categories.filter((c) => c.id !== "swieto").map((c) => (
            <button key={c.id} type="button" onClick={() => set("categoryId", c.id)}
              className={cx("chip border transition", f.categoryId === c.id ? "border-transparent text-white" : "border-border text-subtle hover:text-fg")}
              style={f.categoryId === c.id ? { background: c.color } : undefined}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Data"><input type="date" className="input" value={f.date} onChange={(e) => { const v = e.target.value; setF((p) => ({ ...p, date: v, endDate: p.endDate < v || p.endDate === p.date ? v : p.endDate })); }} /></Field>
          {!f.allDay && <Field label="Od"><input type="time" className="input" value={f.startTime} step={300} onChange={(e) => set("startTime", e.target.value)} /></Field>}
          {!f.allDay && <Field label="Do"><input type="time" className="input" value={f.endTime} step={300} onChange={(e) => set("endTime", e.target.value)} /></Field>}
          <Field label="Do dnia"><input type="date" className="input" value={f.endDate} min={f.date} onChange={(e) => set("endDate", e.target.value)} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.allDay} onChange={(e) => set("allDay", e.target.checked)} /> Całodniowe</label>

        {inSeries && (
          <div className="rounded-lg bg-muted p-3">
            <span className="label">Zastosuj zmiany do</span>
            <div className="flex flex-wrap gap-3 text-sm">
              {(["one", "future", "series"] as Scope[]).map((s) => (
                <label key={s} className="flex items-center gap-1.5"><input type="radio" checked={scope === s} onChange={() => setScope(s)} />
                  {s === "one" ? "Tylko tego wydarzenia" : s === "future" ? "Tego i następnych" : "Całej serii"}</label>
              ))}
            </div>
          </div>
        )}

        {isRun && (
          <div className="rounded-lg border border-border p-3">
            <span className="label">Trening</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Rodzaj"><select className="input" value={f.tType} onChange={(e) => set("tType", e.target.value as TrainingType)}>{Object.entries(TRAINING_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field label="Plan (km)"><input inputMode="decimal" className="input" value={f.plannedKm} onChange={(e) => set("plannedKm", e.target.value)} /></Field>
              <Field label="Wykonane (km)"><input inputMode="decimal" className="input" value={f.actualKm} onChange={(e) => set("actualKm", e.target.value)} /></Field>
              <Field label="Czas (min)"><input inputMode="decimal" className="input" value={f.durationMin} onChange={(e) => set("durationMin", e.target.value)} /></Field>
              <Field label="Tempo (min/km)"><input className="input" placeholder={paceFrom(num(f.actualKm) ?? num(f.plannedKm), num(f.durationMin)) || "4:50"} value={f.avgPace} onChange={(e) => set("avgPace", e.target.value)} /></Field>
              <Field label="Śr. tętno"><input inputMode="numeric" className="input" value={f.avgHr} onChange={(e) => set("avgHr", e.target.value)} /></Field>
              <Field label="Samopoczucie (1–5)"><select className="input" value={f.feeling} onChange={(e) => set("feeling", e.target.value)}><option value="">–</option>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
              <Field label="Zmęczenie (1–5)"><select className="input" value={f.fatigue} onChange={(e) => set("fatigue", e.target.value)}><option value="">–</option>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
            </div>
            {existing && f.status === "zaplanowany" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-outline text-green-600" onClick={() => setF((p) => ({ ...p, status: "wykonany", actualKm: p.actualKm || p.plannedKm }))}>Oznacz jako wykonany</button>
                <button className="btn-outline" onClick={() => set("status", "pominiety")}>Pominięty</button>
              </div>
            )}
          </div>
        )}

        {isMba && (
          <div className="rounded-lg border border-border p-3">
            <span className="label">MBA</span>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prowadzący"><input className="input" value={f.lecturer} onChange={(e) => set("lecturer", e.target.value)} /></Field>
              <Field label="Ocena / wynik"><input className="input" value={f.grade} onChange={(e) => set("grade", e.target.value)} /></Field>
            </div>
            <div className="mt-2 flex gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.completed} onChange={(e) => set("completed", e.target.checked)} /> {existing?.mba?.isExam ? "Zdany" : "Ukończone"}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.project} onChange={(e) => set("project", e.target.checked)} /> Zajęcia projektowe</label>
            </div>
          </div>
        )}

        {!more ? (
          <button className="text-sm font-medium text-accent" onClick={() => setMore(true)}>Więcej opcji (lokalizacja, cykliczność, przypomnienie…)</button>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Lokalizacja"><input className="input" value={f.location} onChange={(e) => set("location", e.target.value)} /></Field>
            <Field label="Link (strona, dokument)">
              <div className="flex gap-1"><input className="input" value={f.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" />
                {f.url.startsWith("http") && <a className="btn-ghost px-2" href={f.url} target="_blank" rel="noreferrer"><ExternalLink size={15} /></a>}</div>
            </Field>
            <Field label="Status"><select className="input" value={f.status} onChange={(e) => set("status", e.target.value as EventStatus)}>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Priorytet"><select className="input" value={f.priority} onChange={(e) => set("priority", e.target.value as Priority)}>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Przypomnienie">
              <select className="input" value={f.reminderMin} onChange={(e) => set("reminderMin", e.target.value)}>
                <option value="">Brak</option><option value="10">10 min przed</option><option value="30">30 min przed</option><option value="60">1 h przed</option><option value="1440">1 dzień przed</option><option value="10080">1 tydzień przed</option>
              </select>
            </Field>
            <Field label="Kolor (opcjonalnie)">
              <div className="flex items-center gap-2"><input type="color" className="h-9 w-12 rounded border border-border" value={f.color || cat?.color || "#6b7280"} onChange={(e) => set("color", e.target.value)} />
                {f.color && <button className="text-xs text-subtle underline" onClick={() => set("color", "")}>kolor kategorii</button>}</div>
            </Field>
            {!existing && (
              <>
                <Field label="Cykliczność"><select className="input" value={f.repeat} onChange={(e) => set("repeat", e.target.value as Repeat)}>{Object.entries(REPEAT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                {f.repeat !== "none" && <Field label="Powtarzaj do"><input type="date" className="input" value={f.until} onChange={(e) => set("until", e.target.value)} /></Field>}
              </>
            )}
            <Field label="Opis" className="sm:col-span-2"><textarea className="input min-h-[60px]" value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
            <Field label="Notatki" className="sm:col-span-2"><textarea className="input min-h-[60px]" value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}
