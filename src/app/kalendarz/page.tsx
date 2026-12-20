"use client";

import { Draggable } from "@fullcalendar/interaction";
import { GripVertical, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CalendarView, type CalView } from "@/components/CalendarView";
import { Dot, cx } from "@/components/ui";
import { useApp } from "@/store/useApp";

const VIEWS: { id: CalView; label: string }[] = [
  { id: "timeGridDay", label: "Dzień" },
  { id: "timeGridWeek", label: "Tydzień" },
  { id: "dayGridMonth", label: "Miesiąc" },
  { id: "multiMonthYear", label: "Rok" },
  { id: "listAgenda", label: "Agenda" },
];

export default function CalendarPage() {
  const [view, setView] = useState<CalView>("timeGridWeek");
  const [search, setSearch] = useState("");
  const categories = useApp((s) => s.categories);
  const toggleCategory = useApp((s) => s.toggleCategory);
  const tasks = useApp((s) => s.tasks).filter((t) => t.status !== "zrobione" && !t.eventId);
  const dragRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dragRef.current) return;
    const d = new Draggable(dragRef.current, { itemSelector: "[data-task-id]", eventData: (el) => ({ title: el.dataset.title, duration: { minutes: Number(el.dataset.minutes || 60) }, create: false }) });
    return () => d.destroy();
  }, [tasks.length]);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_240px]">
      <div className="card p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-muted p-0.5">
            {VIEWS.map((v) => (
              <button key={v.id} onClick={() => setView(v.id)} className={cx("rounded-md px-2.5 py-1 text-xs font-medium sm:text-sm", view === v.id ? "bg-surface shadow-sm" : "text-subtle")}>{v.label}</button>
            ))}
          </div>
          <div className="relative ml-auto w-full sm:w-56">
            <Search size={15} className="absolute left-2.5 top-2.5 text-subtle" />
            <input className="input pl-8" placeholder="Szukaj wydarzeń…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <CalendarView view={view} search={search} onViewChange={(v) => setView(v)} />
        <p className="mt-3 text-xs text-subtle">Kliknij lub przeciągnij po wolnym miejscu, aby dodać. Przeciągaj wydarzenia i ich krawędzie, aby zmienić termin. Na telefonie przytrzymaj wydarzenie, by je przesunąć – albo otwórz je i zmień datę w formularzu.</p>
      </div>
      <aside className="space-y-4">
        <div className="card p-4">
          <h2 className="h-section mb-2">Kategorie</h2>
          <ul className="space-y-1">
            {categories.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-muted">
                  <input type="checkbox" checked={c.visible} onChange={() => toggleCategory(c.id)} />
                  <Dot color={c.color} /> {c.name}
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-4">
          <h2 className="h-section mb-1">Zadania do zaplanowania</h2>
          <p className="mb-2 text-xs text-subtle">Przeciągnij zadanie na kalendarz (widok dnia lub tygodnia).</p>
          <div ref={dragRef} className="space-y-1.5">
            {tasks.length === 0 && <p className="text-xs text-subtle">Brak otwartych zadań.</p>}
            {tasks.map((t) => (
              <div key={t.id} data-task-id={t.id} data-title={t.title} data-minutes={t.estimateMin ?? 60} className="flex cursor-grab items-center gap-2 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm">
                <GripVertical size={14} className="text-subtle" /> <span className="truncate">{t.title}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
