"use client";

import { Briefcase, Plane, Plus, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { Card, Empty, Field, PageHeader, Stat } from "@/components/ui";
import { polishHolidays } from "@/lib/holidays";
import { weekHours } from "@/lib/stats";
import { TZ, eachDay, fmtDate, isoWeekday, localToUtcIso, nowWarsaw, WEEKDAYS_PL, WEEKDAYS_SHORT } from "@/lib/time";
import { useData } from "@/store/hooks";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";
import { DateTime } from "luxon";

export default function WorkPage() {
  const data = useData();
  const { setWorkSchedule, addLeave, removeLeave } = useApp.getState();
  const { openNew, toast } = useUi();
  const ws = data.workSchedule;
  const [draft, setDraft] = useState(ws);
  const [leave, setLeave] = useState({ from: "", to: "", title: "Urlop" });
  const year = data.settings.activeYear;
  const leaves = data.events.filter((e) => e.seriesKind === "leave").sort((a, b) => a.start.localeCompare(b.start));
  const leaveDays = leaves.reduce((s, l) => s + eachDay(l.start, DateTime.fromISO(l.end, { zone: TZ }).minus({ days: 1 }).toISODate()!).filter((d) => isoWeekday(d) <= 5 && !polishHolidays(year).some((h) => h.date === d)).length, 0);
  const holidays = polishHolidays(year);
  const satHolidays = holidays.filter((h) => isoWeekday(h.date) === 6);
  const hours = weekHours(data, nowWarsaw());
  const dirty = JSON.stringify(draft) !== JSON.stringify(ws);
  const toggleDay = (key: "weekdays" | "remoteWeekdays", d: number) => setDraft((p) => ({ ...p, [key]: p[key].includes(d) ? p[key].filter((x) => x !== d) : [...p[key], d].sort() }));
  const today = nowWarsaw().toISODate()!;

  const quick = (title: string, workMode: "delegacja" | "spotkanie" | "biuro", allDay = false) =>
    openNew({ title, categoryId: "praca", workMode, allDay, ...(allDay ? { start: today, end: today } : {}) });

  return (
    <div className="space-y-5">
      <PageHeader title="Praca" subtitle={`Harmonogram ${year}: ${WEEKDAYS_SHORT.filter((_, i) => ws.weekdays.includes(i)).join(", ")} · ${ws.start}–${ws.end}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Praca w tym tygodniu" icon={<Briefcase size={16} />} accent="#3b82f6" value={`${hours.praca} h`} />
        <Stat label="Dni urlopu (zaplanowane)" icon={<Plane size={16} />} accent="#eab308" value={leaveDays} sub="dni robocze" />
        <Stat label="Święta w dni robocze" value={holidays.filter((h) => isoWeekday(h.date) <= 5).length} sub={`w ${year} r.`} />
        <Stat label="Status harmonogramu" value={ws.enabled ? "Aktywny" : "Wyłączony"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Standardowy harmonogram" action={<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} /> aktywny</label>}>
          <div className="space-y-3">
            <div>
              <span className="label">Dni pracy</span>
              <div className="flex flex-wrap gap-1.5">{[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <button key={d} onClick={() => toggleDay("weekdays", d)} className={`chip border ${draft.weekdays.includes(d) ? "border-transparent bg-blue-500 text-white" : "border-border text-subtle"}`}>{WEEKDAYS_SHORT[d]}</button>
              ))}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Od"><input type="time" className="input" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} /></Field>
              <Field label="Do"><input type="time" className="input" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} /></Field>
            </div>
            <div>
              <span className="label">Praca zdalna (stałe dni)</span>
              <div className="flex flex-wrap gap-1.5">{draft.weekdays.map((d) => (
                <button key={d} onClick={() => toggleDay("remoteWeekdays", d)} className={`chip border ${draft.remoteWeekdays.includes(d) ? "border-transparent bg-sky-500 text-white" : "border-border text-subtle"}`}>{WEEKDAYS_SHORT[d]}</button>
              ))}</div>
            </div>
            <p className="text-xs text-subtle">Zmiana obejmuje przyszłe bloki pracy (bez świąt, urlopów i dni zmienionych ręcznie). Pojedynczy dzień zmienisz, klikając blok w kalendarzu.</p>
            <div className="flex justify-end gap-2">
              {dirty && <button className="btn-ghost" onClick={() => setDraft(ws)}>Odrzuć</button>}
              <button className="btn-primary" disabled={!dirty} onClick={() => { setWorkSchedule(draft); toast("Zaktualizowano harmonogram pracy"); }}>Zapisz</button>
            </div>
          </div>
        </Card>

        <Card title="Urlopy i dni wolne">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <Field label="Od"><input type="date" className="input" value={leave.from} onChange={(e) => setLeave({ ...leave, from: e.target.value, to: leave.to < e.target.value ? e.target.value : leave.to })} /></Field>
            <Field label="Do"><input type="date" className="input" value={leave.to} min={leave.from} onChange={(e) => setLeave({ ...leave, to: e.target.value })} /></Field>
            <Field label="Nazwa"><input className="input" value={leave.title} onChange={(e) => setLeave({ ...leave, title: e.target.value })} /></Field>
            <button className="btn-primary self-end" onClick={() => { if (!leave.from) return toast("Wybierz daty"); addLeave(leave.from, leave.to || leave.from, leave.title || "Urlop"); setLeave({ from: "", to: "", title: "Urlop" }); toast("Dodano urlop – bloki pracy w tych dniach usunięte"); }}><Plus size={15} /> Dodaj</button>
          </div>
          <ul className="mt-3 space-y-1.5">
            {leaves.length === 0 && <Empty>Brak zaplanowanych urlopów</Empty>}
            {leaves.map((l) => (
              <li key={l.id} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                <span><b>{l.title}</b> · {fmtDate(l.start, "d LLL")} – {fmtDate(DateTime.fromISO(l.end, { zone: TZ }).minus({ days: 1 }).toISODate()!, "d LLL yyyy")}</span>
                <button className="text-subtle hover:text-red-600" onClick={() => { removeLeave(l.seriesId!); toast("Usunięto urlop – przywrócono bloki pracy"); }}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-outline text-xs" onClick={() => quick("Delegacja", "delegacja", true)}><Plane size={14} /> Delegacja</button>
            <button className="btn-outline text-xs" onClick={() => quick("Spotkanie służbowe", "spotkanie")}><Users size={14} /> Spotkanie</button>
            <button className="btn-outline text-xs" onClick={() => {
              const sat = nowWarsaw().plus({ days: (6 - nowWarsaw().weekday + 7) % 7 || 7 }).toISODate()!;
              openNew({ title: "Praca (weekend)", categoryId: "praca", start: localToUtcIso(sat, ws.start), end: localToUtcIso(sat, ws.end) });
            }}><Briefcase size={14} /> Praca w weekend</button>
          </div>
        </Card>
      </div>

      <Card title={`Dni ustawowo wolne ${year}`}>
        <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {holidays.map((h) => <li key={h.date} className="flex justify-between border-b border-border py-1.5"><span>{h.name}</span><span className="first-letter:uppercase text-subtle">{fmtDate(h.date, "ccc d LLL")}</span></li>)}
        </ul>
        {satHolidays.length > 0 && <p className="mt-3 text-xs text-subtle">Święta w sobotę ({satHolidays.map((h) => fmtDate(h.date, "d LLL")).join(", ")}) dają prawo do innego dnia wolnego – dodaj go jako urlop, gdy pracodawca go wyznaczy.</p>}
      </Card>
      <p className="hidden">{WEEKDAYS_PL[1]}</p>
    </div>
  );
}
