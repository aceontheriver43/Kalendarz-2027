"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { ActivityImport } from "@/components/ActivityImport";
import { PlanVsDoneChart } from "@/components/Charts";
import { STATUS_LABEL } from "@/components/EventDialog";
import { Card, Empty, Field, PageHeader, Progress, Stat, cx } from "@/components/ui";
import { TRAINING_TYPE_LABEL } from "@/lib/generators";
import { daysUntil, isTraining, monthKm, personalBests, weekKm, weeklySeries, yearKm, monthlySeries } from "@/lib/stats";
import { fmtDate, fmtTime, nowWarsaw, toWarsaw, WEEKDAYS_PL } from "@/lib/time";
import type { EventStatus, TrainingPlan, TrainingSlot, TrainingType } from "@/lib/types";
import { useData } from "@/store/hooks";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

export default function SportPage() {
  const data = useData();
  const updateEvent = useApp((s) => s.updateEvent);
  const { openEdit, openNew, toast } = useUi();
  const [tab, setTab] = useState<"tydzien" | "miesiac">("tydzien");
  const [filter, setFilter] = useState<"wszystkie" | EventStatus>("wszystkie");
  const now = nowWarsaw();
  const s = useMemo(() => ({ wk: weekKm(data, now), mo: monthKm(data, now), yr: yearKm(data, now.year), weekly: weeklySeries(data, now.year), monthly: monthlySeries(data, now.year) }), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const runs = data.events.filter((e) => isTraining(e)).sort((a, b) => a.start.localeCompare(b.start));
  const past = runs.filter((e) => toWarsaw(e.end) < now).reverse().filter((e) => filter === "wszystkie" || e.status === filter).slice(0, 40);
  const next = runs.filter((e) => toWarsaw(e.end) >= now && e.status === "zaplanowany").slice(0, 6);
  const races = data.races.filter((r) => r.date && r.date >= now.toISODate()! && r.status !== "zrezygnowalem").sort((a, b) => a.date!.localeCompare(b.date!));
  const pbs = personalBests(data.races);

  return (
    <div className="space-y-5">
      <PageHeader title="Sport i treningi" subtitle={`Cel główny: półmaraton poniżej ${data.trainingPlan.goalHalfTime.replace(/:59$/, ":59")} (sub 1:30)`}
        actions={<><ActivityImport /><button className="btn-primary" onClick={() => openNew({ categoryId: "trening", title: "Trening", training: { type: "spokojne", plannedKm: 10 } })}><Plus size={16} /> Dodaj trening</button></>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tydzień" value={`${s.wk.done} / ${s.wk.planned} km`} sub={<Progress value={(s.wk.done / Math.max(1, data.trainingPlan.weeklyGoalKm)) * 100} color="#22c55e" className="mt-1" />} />
        <Stat label="Miesiąc" value={`${s.mo.done} km`} sub={`plan: ${s.mo.planned} km`} />
        <Stat label={`Rok ${now.year}`} value={`${s.yr.done} km`} sub={<><Progress value={(s.yr.done / Math.max(1, data.trainingPlan.yearlyGoalKm)) * 100} color="#22c55e" className="my-1" />cel {data.trainingPlan.yearlyGoalKm} km</>} />
        <Stat label="Wykonane treningi (rok)" value={`${s.yr.trainingsDone} / ${s.yr.trainingsPlanned}`} sub={`realizacja ${s.yr.trainingsPlanned ? Math.round((s.yr.trainingsDone / s.yr.trainingsPlanned) * 100) : 0}% planu rocznego`} />
      </div>

      <Card title="Plan vs wykonanie" action={
        <div className="flex rounded-lg bg-muted p-0.5 text-xs">{(["tydzien", "miesiac"] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={cx("rounded-md px-2 py-1", tab === t && "bg-surface shadow-sm")}>{t === "tydzien" ? "Tygodnie" : "Miesiące"}</button>)}</div>}>
        {tab === "tydzien" ? <PlanVsDoneChart data={s.weekly} xKey="week" /> : <PlanVsDoneChart data={s.monthly} xKey="month" />}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <PlanEditor />
        <div className="space-y-4">
          <Card title="Najbliższe treningi">
            {next.length === 0 ? <Empty>Brak zaplanowanych treningów</Empty> : (
              <ul className="divide-y divide-border">
                {next.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2">
                    <button onClick={() => openEdit(e.id)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-sm font-medium">{e.title}</p>
                      <p className="text-xs first-letter:uppercase text-subtle">{fmtDate(e.start, "cccc d LLL")} · {fmtTime(e.start)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Odliczanie do zawodów">
            {races.length === 0 ? <Empty>Brak</Empty> : (
              <ul className="space-y-2">{races.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-center justify-between text-sm"><span className="truncate">{r.name}</span><span className="shrink-0 font-semibold">{daysUntil(r.date!)} dni</span></li>
              ))}</ul>
            )}
          </Card>
          <Card title="Rekordy życiowe">
            {pbs.length === 0 ? <Empty>Wpisz wynik w karcie ukończonych zawodów, aby zobaczyć rekordy.</Empty> : (
              <ul className="space-y-1 text-sm">{pbs.map((r) => <li key={r.id} className="flex justify-between"><span>{r.distanceKm === 21.0975 ? "Półmaraton" : `${r.distanceKm} km`} · {r.name}</span><span className="font-semibold">{r.resultTime}</span></li>)}</ul>
            )}
          </Card>
        </div>
      </div>

      <Card title="Historia treningów" action={
        <select className="input w-auto py-1 text-xs" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="wszystkie">Wszystkie</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>}>
        {past.length === 0 ? <Empty>Historia pojawi się po pierwszych treningach.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-subtle"><tr><th className="py-2 pr-3">Data</th><th className="pr-3">Trening</th><th className="pr-3">Plan</th><th className="pr-3">Wykonane</th><th className="pr-3">Tempo</th><th className="pr-3">Tętno</th><th>Status</th></tr></thead>
              <tbody className="divide-y divide-border">
                {past.map((e) => (
                  <tr key={e.id} className="cursor-pointer hover:bg-muted" onClick={() => openEdit(e.id)}>
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(e.start, "d LLL")}</td>
                    <td className="pr-3">{TRAINING_TYPE_LABEL[e.training?.type ?? "spokojne"]}</td>
                    <td className="pr-3">{e.training?.plannedKm} km</td>
                    <td className="pr-3">{e.training?.actualKm != null ? `${e.training.actualKm} km` : "–"}</td>
                    <td className="pr-3">{e.training?.avgPace ?? "–"}</td>
                    <td className="pr-3">{e.training?.avgHr ?? "–"}</td>
                    <td onClick={(ev) => ev.stopPropagation()}>
                      {e.status === "zaplanowany" ? (
                        <span className="flex gap-1">
                          <button className="btn-outline px-2 py-0.5 text-xs text-green-600" onClick={() => { updateEvent(e.id, { status: "wykonany", training: { ...e.training!, actualKm: e.training!.actualKm ?? e.training!.plannedKm } }); toast("Oznaczono jako wykonany"); }}>✓ Wykonany</button>
                          <button className="btn-outline px-2 py-0.5 text-xs" onClick={() => updateEvent(e.id, { status: "pominiety" })}>Pominięty</button>
                        </span>
                      ) : <span className={cx("chip", e.status === "wykonany" ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400" : "bg-muted text-subtle")}>{STATUS_LABEL[e.status]}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function PlanEditor() {
  const plan = useApp((s) => s.trainingPlan);
  const setTrainingPlan = useApp((s) => s.setTrainingPlan);
  const toast = useUi((s) => s.toast);
  const [draft, setDraft] = useState<TrainingPlan>(plan);
  const dirty = JSON.stringify(draft) !== JSON.stringify(plan);
  const setSlot = (i: number, ch: Partial<TrainingSlot>) => setDraft((d) => ({ ...d, slots: d.slots.map((s, j) => (j === i ? { ...s, ...ch } : s)) }));
  const total = draft.slots.reduce((a, s) => a + Number(s.km || 0), 0);
  return (
    <Card title="Stały plan treningowy" action={<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} /> aktywny</label>}>
      <div className="space-y-2">
        {draft.slots.map((s, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto_auto] items-end gap-2 rounded-lg border border-border p-2 sm:grid-cols-[1.2fr_0.8fr_0.8fr_0.6fr_1.2fr_auto]">
            <Field label="Dzień"><select className="input" value={s.weekday} onChange={(e) => setSlot(i, { weekday: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{WEEKDAYS_PL[d]}</option>)}</select></Field>
            <Field label="Od"><input type="time" className="input" value={s.start} onChange={(e) => setSlot(i, { start: e.target.value })} /></Field>
            <Field label="Do"><input type="time" className="input" value={s.end} onChange={(e) => setSlot(i, { end: e.target.value })} /></Field>
            <Field label="Km"><input inputMode="decimal" className="input" value={s.km} onChange={(e) => setSlot(i, { km: Number(e.target.value.replace(",", ".")) || 0 })} /></Field>
            <Field label="Rodzaj"><select className="input" value={s.type} onChange={(e) => setSlot(i, { type: e.target.value as TrainingType })}>{Object.entries(TRAINING_TYPE_LABEL).filter(([k]) => k !== "zawody").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <button className="btn-ghost mb-0.5 p-2 text-subtle" onClick={() => setDraft((d) => ({ ...d, slots: d.slots.filter((_, j) => j !== i) }))} aria-label="Usuń"><Trash2 size={15} /></button>
          </div>
        ))}
        <button className="btn-outline w-full" onClick={() => setDraft((d) => ({ ...d, slots: [...d.slots, { weekday: 6, start: "09:00", end: "10:00", km: 8, type: "spokojne" }] }))}><Plus size={15} /> Dodaj dzień treningowy</button>
        <div className="grid grid-cols-3 gap-2 pt-2">
          <Field label="Cel tygodniowy (km)"><input inputMode="decimal" className="input" value={draft.weeklyGoalKm} onChange={(e) => setDraft({ ...draft, weeklyGoalKm: Number(e.target.value) || 0 })} /></Field>
          <Field label="Cel roczny (km)"><input inputMode="decimal" className="input" value={draft.yearlyGoalKm} onChange={(e) => setDraft({ ...draft, yearlyGoalKm: Number(e.target.value) || 0 })} /></Field>
          <Field label="Cel w półmaratonie"><input className="input" value={draft.goalHalfTime} onChange={(e) => setDraft({ ...draft, goalHalfTime: e.target.value })} /></Field>
        </div>
        <p className="text-xs text-subtle">Suma planu: {total} km/tydz. Zmiana dotyczy przyszłych, niezmienionych ręcznie treningów – wykonane i przesunięte zostają.</p>
        <div className="flex justify-end gap-2">
          {dirty && <button className="btn-ghost" onClick={() => setDraft(plan)}>Odrzuć</button>}
          <button className="btn-primary" disabled={!dirty} onClick={() => { setTrainingPlan(draft); toast("Zaktualizowano plan treningowy"); }}>Zapisz plan</button>
        </div>
      </div>
    </Card>
  );
}
