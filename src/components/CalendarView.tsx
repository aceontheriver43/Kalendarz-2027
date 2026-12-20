"use client";

import type { EventChangeArg, EventClickArg, EventContentArg, EventInput } from "@fullcalendar/core";
import plLocale from "@fullcalendar/core/locales/pl";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import luxonPlugin from "@fullcalendar/luxon3";
import multiMonthPlugin from "@fullcalendar/multimonth";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { DateTime } from "luxon";
import { useEffect, useMemo, useRef, useState } from "react";
import { TZ } from "@/lib/time";
import type { CalEvent } from "@/lib/types";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

export type CalView = "timeGridDay" | "timeGridWeek" | "dayGridMonth" | "multiMonthYear" | "listAgenda";

function toInput(e: CalEvent, color: string): EventInput {
  const c = e.color ?? color;
  return {
    id: e.id,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: !!e.allDay,
    backgroundColor: `${c}26`,
    borderColor: c,
    textColor: "rgb(var(--fg))",
    editable: e.seriesKind !== "holiday" && !e.google?.readOnly,
    classNames: [
      e.status === "anulowany" || e.status === "pominiety" ? "ev-cancelled" : "",
      e.status === "wykonany" ? "ev-done" : "",
      e.needsVerification ? "ev-verify" : "",
    ].filter(Boolean),
    extendedProps: { status: e.status, km: e.training?.actualKm ?? e.training?.plannedKm, location: e.location },
  };
}

export function CalendarView({ view, onViewChange, search, height }: { view: CalView; onViewChange?: (v: CalView, date: Date) => void; search: string; height?: string }) {
  const scheduleTask = useApp((s) => s.scheduleTask);
  const events = useApp((s) => s.events);
  const categories = useApp((s) => s.categories);
  const updateEvent = useApp((s) => s.updateEvent);
  const undo = useApp((s) => s.undo);
  const { openEdit, openNew, toast } = useUi();
  const ref = useRef<FullCalendar>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = matchMedia("(max-width: 640px)");
    setIsMobile(mq.matches);
    const h = () => setIsMobile(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  // na telefonie widok „tydzień” pokazuje 3 dni – czytelniej i łatwiej przeciągać
  const effective = isMobile && view === "timeGridWeek" ? "timeGrid3Day" : view;
  useEffect(() => {
    ref.current?.getApi().changeView(effective);
  }, [effective]);

  const inputs = useMemo(() => {
    const visible = new Map(categories.map((c) => [c.id, c]));
    const q = search.trim().toLowerCase();
    return events
      .filter((e) => visible.get(e.categoryId)?.visible !== false)
      .filter((e) => !q || e.title.toLowerCase().includes(q) || e.location?.toLowerCase().includes(q) || e.notes?.toLowerCase().includes(q))
      .map((e) => toInput(e, visible.get(e.categoryId)?.color ?? "#6b7280"));
  }, [events, categories, search]);

  function onChange(arg: EventChangeArg) {
    const ev = arg.event;
    let start: string, end: string;
    if (ev.allDay) {
      start = ev.startStr.slice(0, 10);
      end = ev.endStr ? ev.endStr.slice(0, 10) : DateTime.fromISO(start, { zone: TZ }).plus({ days: 1 }).toISODate()!;
    } else {
      start = ev.start!.toISOString();
      end = (ev.end ?? new Date(ev.start!.getTime() + 60 * 60 * 1000)).toISOString();
    }
    updateEvent(ev.id, { start, end, allDay: ev.allDay }, "one");
    toast("Przeniesiono wydarzenie", { label: "Cofnij", run: () => undo() });
  }

  function onClick(arg: EventClickArg) {
    arg.jsEvent.preventDefault();
    openEdit(arg.event.id);
  }

  return (
    <FullCalendar
      ref={ref}
      plugins={[luxonPlugin, dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin, multiMonthPlugin]}
      timeZone={TZ}
      locale={plLocale}
      initialView={view}
      firstDay={1}
      height={height ?? "auto"}
      nowIndicator
      editable
      selectable
      selectMirror
      eventResizableFromStart
      longPressDelay={350}
      eventLongPressDelay={350}
      selectLongPressDelay={350}
      dayMaxEvents={isMobile ? 2 : 4}
      slotMinTime="06:00:00"
      slotMaxTime="23:00:00"
      scrollTime="07:00:00"
      slotDuration="00:30:00"
      snapDuration="00:15:00"
      allDayText="cały dzień"
      events={inputs}
      eventChange={onChange}
      droppable
      drop={(info) => {
        // zadanie przeciągnięte z listy zadań -> rezerwacja czasu
        const taskId = info.draggedEl.dataset.taskId;
        const minutes = Number(info.draggedEl.dataset.minutes || 60);
        if (!taskId) return;
        const start = info.allDay ? DateTime.fromJSDate(info.date).setZone(TZ).set({ hour: 9, minute: 0 }) : DateTime.fromJSDate(info.date);
        scheduleTask(taskId, start.toUTC().toISO()!, start.plus({ minutes }).toUTC().toISO()!);
        toast("Zarezerwowano czas na zadanie", { label: "Cofnij", run: () => undo() });
      }}
      eventClick={onClick}
      select={(s) => {
        const allDay = s.allDay;
        openNew({
          start: allDay ? s.startStr.slice(0, 10) : s.start.toISOString(),
          end: allDay ? s.endStr.slice(0, 10) : s.end.toISOString(),
          allDay,
        });
        ref.current?.getApi().unselect();
      }}
      dateClick={(d: DateClickArg) => {
        if (d.view.type === "multiMonthYear") {
          ref.current?.getApi().changeView("timeGridDay", d.date);
          onViewChange?.("timeGridDay", d.date);
        }
      }}
      headerToolbar={{ left: "prev,next today", center: "title", right: "" }}
      buttonText={{ today: "Dziś" }}
      views={{
        timeGrid3Day: { type: "timeGrid", duration: { days: 3 }, dayHeaderFormat: { weekday: "short", day: "numeric" } },
        listAgenda: { type: "list", duration: { days: 60 }, buttonText: "Agenda", noEventsText: "Brak wydarzeń" },
        timeGridWeek: { dayHeaderFormat: isMobile ? { weekday: "narrow", day: "numeric" } : { weekday: "short", day: "numeric", month: "numeric" } },
        multiMonthYear: { multiMonthMaxColumns: isMobile ? 1 : 3, dayMaxEvents: 1 },
      }}
      eventContent={(arg: EventContentArg) => {
        const km = arg.event.extendedProps.km as number | undefined;
        const isList = arg.view.type.startsWith("list");
        if (isList) return undefined;
        return (
          <div className="overflow-hidden leading-tight">
            {arg.timeText && !arg.event.allDay && <div className="text-[10px] opacity-70">{arg.timeText}</div>}
            <div className="truncate font-medium">{arg.event.title}</div>
            {km && arg.view.type === "timeGridDay" ? <div className="text-[10px] opacity-70">{km} km</div> : null}
          </div>
        );
      }}
    />
  );
}
