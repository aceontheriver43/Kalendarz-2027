"use client";

import { CalendarPlus, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Card, Dot, Empty, PageHeader, cx } from "@/components/ui";
import { PRIORITY_LABEL } from "@/components/EventDialog";
import { findSlot } from "@/lib/insights";
import { fmtDate, nowWarsaw, uid } from "@/lib/time";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { useCategory } from "@/store/hooks";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

const STATUS: Record<TaskStatus, string> = { do_zrobienia: "Do zrobienia", w_toku: "W toku", zrobione: "Zrobione" };
const PRI_COLOR: Record<Priority, string> = { niski: "#9ca3af", sredni: "#3b82f6", wysoki: "#ef4444" };

export default function TasksPage() {
  const tasks = useApp((s) => s.tasks);
  const categories = useApp((s) => s.categories);
  const events = useApp((s) => s.events);
  const { upsertTask, deleteTask, scheduleTask } = useApp.getState();
  const cat = useCategory();
  const { toast, openEdit } = useUi();
  const [title, setTitle] = useState("");
  const [show, setShow] = useState<"otwarte" | "zrobione">("otwarte");
  const [open, setOpen] = useState<string | null>(null);
  const today = nowWarsaw().toISODate()!;

  const add = () => {
    if (!title.trim()) return;
    upsertTask({ id: uid(), title: title.trim(), categoryId: "osobiste", priority: "sredni", status: "do_zrobienia", subtasks: [], due: null, createdAt: new Date().toISOString(), estimateMin: 60 });
    setTitle("");
  };
  const list = tasks.filter((t) => (show === "zrobione" ? t.status === "zrobione" : t.status !== "zrobione"))
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || ["wysoki", "sredni", "niski"].indexOf(a.priority) - ["wysoki", "sredni", "niski"].indexOf(b.priority));

  /** Rezerwuje czas w pierwszym wolnym oknie (dziś lub w kolejnych dniach). */
  const autoSchedule = (t: Task) => {
    const now = nowWarsaw();
    for (let i = 0; i < 14; i++) {
      const d = now.plus({ days: i }).toISODate()!;
      const s = findSlot(events, d, t.estimateMin ?? 60, [], "evening");
      if (s && s.start > now) {
        scheduleTask(t.id, s.start.toUTC().toISO()!, s.end.toUTC().toISO()!);
        toast(`Zarezerwowano: ${fmtDate(s.start.toISO()!, "ccc d LLL")} ${s.start.toFormat("HH:mm")}`);
        return;
      }
    }
    toast("Brak wolnego okna w ciągu 14 dni");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Zadania" subtitle="Przeciągnij zadanie na kalendarz w zakładce Kalendarz lub zarezerwuj czas automatycznie." />
      <div className="card flex gap-2 p-3">
        <input className="input" placeholder="Nowe zadanie… (Enter)" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button className="btn-primary" onClick={add}><Plus size={16} /> Dodaj</button>
      </div>
      <div className="flex gap-1 text-sm">
        {(["otwarte", "zrobione"] as const).map((s) => <button key={s} onClick={() => setShow(s)} className={cx("rounded-lg px-3 py-1.5", show === s ? "bg-surface font-medium shadow-sm" : "text-subtle")}>{s === "otwarte" ? "Otwarte" : "Zrobione"} ({tasks.filter((t) => (s === "zrobione") === (t.status === "zrobione")).length})</button>)}
      </div>
      <Card>
        {list.length === 0 ? <Empty>Brak zadań</Empty> : (
          <ul className="divide-y divide-border">
            {list.map((t) => {
              const done = t.subtasks.filter((s) => s.done).length;
              const expanded = open === t.id;
              return (
                <li key={t.id} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={t.status === "zrobione"} onChange={() => upsertTask({ ...t, status: t.status === "zrobione" ? "do_zrobienia" : "zrobione" })} />
                    <button className="text-subtle" onClick={() => setOpen(expanded ? null : t.id)}>{expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
                    <span className="h-2 w-2 rounded-full" style={{ background: PRI_COLOR[t.priority] }} title={`Priorytet: ${PRIORITY_LABEL[t.priority]}`} />
                    <span className={cx("min-w-0 flex-1 truncate text-sm", t.status === "zrobione" && "text-subtle line-through")}>{t.title}</span>
                    {t.subtasks.length > 0 && <span className="text-xs text-subtle">{done}/{t.subtasks.length}</span>}
                    <span className="hidden items-center gap-1 text-xs text-subtle sm:flex"><Dot color={cat(t.categoryId).color} />{cat(t.categoryId).name}</span>
                    {t.due && <span className={cx("text-xs", t.due < today && t.status !== "zrobione" ? "text-red-500" : "text-subtle")}>{fmtDate(t.due, "d LLL")}</span>}
                    {t.eventId && events.some((e) => e.id === t.eventId)
                      ? <button className="chip bg-accent/10 text-accent" onClick={() => openEdit(t.eventId!)}>w kalendarzu</button>
                      : t.status !== "zrobione" && <button className="btn-ghost px-2 py-1 text-xs" title="Zarezerwuj czas" onClick={() => autoSchedule(t)}><CalendarPlus size={14} /></button>}
                  </div>
                  {expanded && (
                    <div className="ml-10 mt-3 space-y-3">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                        <input className="input sm:col-span-2" value={t.title} onChange={(e) => upsertTask({ ...t, title: e.target.value })} />
                        <select className="input" value={t.categoryId} onChange={(e) => upsertTask({ ...t, categoryId: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                        <input type="date" className="input" value={t.due ?? ""} onChange={(e) => upsertTask({ ...t, due: e.target.value || null })} />
                        <select className="input" value={t.priority} onChange={(e) => upsertTask({ ...t, priority: e.target.value as Priority })}>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <select className="input" value={t.status} onChange={(e) => upsertTask({ ...t, status: e.target.value as TaskStatus })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <label className="flex items-center gap-2 text-xs text-subtle">Czas (min) <input inputMode="numeric" className="input w-20" value={t.estimateMin ?? 60} onChange={(e) => upsertTask({ ...t, estimateMin: Number(e.target.value) || 60 })} /></label>
                        <label className="flex items-center gap-2 text-xs text-subtle sm:col-span-2">Przypomnienie <input type="datetime-local" className="input" value={t.reminder ?? ""} onChange={(e) => upsertTask({ ...t, reminder: e.target.value || null })} /></label>
                      </div>
                      <div>
                        <span className="label">Podzadania</span>
                        <ul className="space-y-1">
                          {t.subtasks.map((s) => (
                            <li key={s.id} className="flex items-center gap-2 text-sm">
                              <input type="checkbox" checked={s.done} onChange={() => upsertTask({ ...t, subtasks: t.subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })} />
                              <span className={cx("flex-1", s.done && "line-through text-subtle")}>{s.title}</span>
                              <button className="text-subtle" onClick={() => upsertTask({ ...t, subtasks: t.subtasks.filter((x) => x.id !== s.id) })}><Trash2 size={13} /></button>
                            </li>
                          ))}
                        </ul>
                        <input className="input mt-1" placeholder="Dodaj podzadanie (Enter)" onKeyDown={(e) => {
                          const v = (e.target as HTMLInputElement).value.trim();
                          if (e.key === "Enter" && v) { upsertTask({ ...t, subtasks: [...t.subtasks, { id: uid(), title: v, done: false }] }); (e.target as HTMLInputElement).value = ""; }
                        }} />
                      </div>
                      <button className="btn-danger text-xs" onClick={() => deleteTask(t.id)}><Trash2 size={13} /> Usuń zadanie</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
