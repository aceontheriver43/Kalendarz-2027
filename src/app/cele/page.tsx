"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Card, Field, Modal, PageHeader, Progress, cx } from "@/components/ui";
import { goalValue } from "@/lib/stats";
import { uid } from "@/lib/time";
import type { Goal, GoalMetric, GoalPeriod } from "@/lib/types";
import { useData } from "@/store/hooks";
import { useApp } from "@/store/useApp";

const METRIC: Record<GoalMetric, string> = {
  manual: "Ręcznie", korona_finished: "Ukończone biegi Korony", yearly_km: "Roczny kilometraż (wykonany)",
  trainings_done: "Wykonane treningi", mba_exams: "Zdane egzaminy MBA", mba_classes: "Ukończone zajęcia MBA",
};
const PERIOD: Record<GoalPeriod, string> = { rok: "Roczne", kwartal: "Kwartalne", miesiac: "Miesięczne" };

export default function GoalsPage() {
  const data = useData();
  const { upsertGoal, deleteGoal } = useApp.getState();
  const [edit, setEdit] = useState<Goal | null>(null);
  const year = data.settings.activeYear;
  const goals = data.goals.filter((g) => g.year === year);

  return (
    <div className="space-y-5">
      <PageHeader title="Cele" subtitle={`Rok ${year}`} actions={<button className="btn-primary" onClick={() => setEdit({ id: uid(), title: "", period: "rok", year, metric: "manual", target: 1, manualValue: 0, milestones: [] })}><Plus size={16} /> Nowy cel</button>} />
      {(Object.keys(PERIOD) as GoalPeriod[]).map((p) => {
        const list = goals.filter((g) => g.period === p);
        if (!list.length) return null;
        return (
          <div key={p}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">{PERIOD[p]}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {list.map((g) => {
                const v = goalValue(g, data);
                const pct = (v / Math.max(1, g.target)) * 100;
                return (
                  <Card key={g.id}>
                    <button className="w-full text-left" onClick={() => setEdit(g)}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium">{g.title}</p>
                        <span className={cx("text-sm font-semibold", pct >= 100 && "text-green-600")}>{Math.round(pct)}%</span>
                      </div>
                      <p className="mb-2 text-xs text-subtle">{Math.round(v * 10) / 10} / {g.target} {g.unit} · {METRIC[g.metric]}{g.quarter ? ` · Q${g.quarter}` : ""}{g.month ? ` · miesiąc ${g.month}` : ""}</p>
                      <Progress value={pct} color={pct >= 100 ? "#22c55e" : undefined} />
                    </button>
                    {g.metric === "manual" && (
                      <div className="mt-3 flex items-center gap-2">
                        <button className="btn-outline px-2 py-1 text-xs" onClick={() => upsertGoal({ ...g, manualValue: Math.max(0, g.manualValue - 1) })}>−1</button>
                        <button className="btn-outline px-2 py-1 text-xs" onClick={() => upsertGoal({ ...g, manualValue: g.manualValue + 1 })}>+1</button>
                      </div>
                    )}
                    {g.milestones.length > 0 && (
                      <ul className="mt-3 space-y-1">
                        {g.milestones.map((m) => (
                          <li key={m.id} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={m.done} onChange={() => upsertGoal({ ...g, milestones: g.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) })} />
                            <span className={cx(m.done && "text-subtle line-through")}>{m.title}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
      {edit && (
        <GoalDialog goal={edit} onClose={() => setEdit(null)} onSave={(g) => { upsertGoal(g); setEdit(null); }} onDelete={(id) => { deleteGoal(id); setEdit(null); }} />
      )}
    </div>
  );
}

function GoalDialog({ goal, onClose, onSave, onDelete }: { goal: Goal; onClose: () => void; onSave: (g: Goal) => void; onDelete: (id: string) => void }) {
  const [g, setG] = useState(goal);
  const [ms, setMs] = useState("");
  return (
    <Modal open onClose={onClose} title={goal.title ? "Edytuj cel" : "Nowy cel"} footer={<>
      <button className="btn-danger mr-auto" onClick={() => onDelete(g.id)}>Usuń</button>
      <button className="btn-ghost" onClick={onClose}>Anuluj</button>
      <button className="btn-primary" disabled={!g.title.trim()} onClick={() => onSave(g)}>Zapisz</button>
    </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nazwa celu" className="sm:col-span-2"><input className="input" value={g.title} onChange={(e) => setG({ ...g, title: e.target.value })} /></Field>
        <Field label="Okres"><select className="input" value={g.period} onChange={(e) => setG({ ...g, period: e.target.value as GoalPeriod })}>{Object.entries(PERIOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {g.period === "kwartal" && <Field label="Kwartał"><select className="input" value={g.quarter ?? 1} onChange={(e) => setG({ ...g, quarter: Number(e.target.value) })}>{[1, 2, 3, 4].map((q) => <option key={q}>{q}</option>)}</select></Field>}
        {g.period === "miesiac" && <Field label="Miesiąc"><select className="input" value={g.month ?? 1} onChange={(e) => setG({ ...g, month: Number(e.target.value) })}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field>}
        <Field label="Pomiar postępu"><select className="input" value={g.metric} onChange={(e) => setG({ ...g, metric: e.target.value as GoalMetric })}>{Object.entries(METRIC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Wartość docelowa"><input inputMode="decimal" className="input" value={g.target} onChange={(e) => setG({ ...g, target: Number(e.target.value) || 0 })} /></Field>
        <Field label="Jednostka"><input className="input" value={g.unit ?? ""} onChange={(e) => setG({ ...g, unit: e.target.value })} /></Field>
        {g.metric === "manual" && <Field label="Aktualna wartość"><input inputMode="decimal" className="input" value={g.manualValue} onChange={(e) => setG({ ...g, manualValue: Number(e.target.value) || 0 })} /></Field>}
        <div className="sm:col-span-2">
          <span className="label">Kamienie milowe</span>
          <ul className="mb-2 space-y-1">{g.milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={m.done} onChange={() => setG({ ...g, milestones: g.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) })} /><span className="flex-1">{m.title}</span>
              <button className="text-subtle" onClick={() => setG({ ...g, milestones: g.milestones.filter((x) => x.id !== m.id) })}><Trash2 size={13} /></button></li>
          ))}</ul>
          <div className="flex gap-2"><input className="input" value={ms} onChange={(e) => setMs(e.target.value)} placeholder="Nowy kamień milowy" />
            <button className="btn-outline" onClick={() => { if (ms.trim()) { setG({ ...g, milestones: [...g.milestones, { id: uid(), title: ms.trim(), done: false }] }); setMs(""); } }}><Plus size={15} /></button></div>
        </div>
        <Field label="Notatki" className="sm:col-span-2"><textarea className="input" value={g.notes ?? ""} onChange={(e) => setG({ ...g, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
