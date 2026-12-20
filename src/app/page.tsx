"use client";

import { DateTime } from "luxon";
import { BookOpen, CalendarClock, Clock, Flag, Footprints, GraduationCap, Medal, Plus, Route, Timer, Trophy } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { InsightList, useInsights } from "@/components/InsightList";
import { Card, Dot, Empty, Progress, Stat, cx } from "@/components/ui";
import { freeSlots } from "@/lib/insights";
import { daysUntil, goalValue, isActive, koronaProgress, monthKm, upcoming, weekHours, weekKm, yearKm } from "@/lib/stats";
import { TZ, eventStart, eventsOnDay, fmtDate, fmtTime, nowWarsaw, toWarsaw } from "@/lib/time";
import type { CalEvent } from "@/lib/types";
import { useCategory, useData } from "@/store/hooks";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

function greeting(h: number) {
  if (h < 5) return "Dobrej nocy";
  if (h < 12) return "Dzień dobry";
  if (h < 18) return "Miłego popołudnia";
  return "Dobry wieczór";
}

export default function Dashboard() {
  const data = useData();
  const cat = useCategory();
  const { openNew, openEdit } = useUi();
  const upsertTask = useApp((s) => s.upsertTask);
  const insights = useInsights();
  const now = nowWarsaw();
  const today = now.toISODate()!;

  const m = useMemo(() => {
    const ev = data.events;
    const wk = weekKm(data, now);
    const mo = monthKm(data, now);
    const yr = yearKm(data, now.year);
    const korona = koronaProgress(data.races);
    const nextRace = data.races.filter((r) => r.date && r.date >= today && r.status !== "zrezygnowalem").sort((a, b) => a.date!.localeCompare(b.date!))[0];
    const nextMba = upcoming(ev, (e) => e.categoryId === "mba", now)[0];
    const nextExam = upcoming(ev, (e) => e.categoryId === "egzamin", now)[0];
    const nextEvent = upcoming(ev, (e) => !e.allDay && e.categoryId !== "praca", now)[0];
    const plannedHalfs = data.races.filter((r) => r.distanceKm && Math.abs(r.distanceKm - 21.0975) < 0.01 && r.status !== "zrezygnowalem").length;
    const finishedRaces = data.races.filter((r) => r.status === "ukonczony").length;
    const hours = weekHours(data, now);
    const todayEvents = eventsOnDay(ev, today);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = now.plus({ days: i + 1 }).toISODate()!;
      return { date: d, events: eventsOnDay(ev, d).filter((e) => e.categoryId !== "praca" || e.status !== "zaplanowany" || e.detached) };
    });
    const important = upcoming(ev, (e) => ["zawody", "egzamin"].includes(e.categoryId) || e.priority === "wysoki", now).slice(0, 6);
    const free = freeSlots(ev, today, 45).filter((s) => s.end > now).map((s) => ({ ...s, start: s.start < now ? now : s.start }));
    return { wk, mo, yr, korona, nextRace, nextMba, nextExam, nextEvent, plannedHalfs, finishedRaces, hours, todayEvents, week, important, free };
  }, [data, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const tasks = data.tasks.filter((t) => t.status !== "zrobione").sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999")).slice(0, 6);
  const goals = data.goals.filter((g) => g.year === data.settings.activeYear && g.period === "rok").slice(0, 5);
  const urgent = insights.filter((i) => i.level !== "info");

  return (
    <div className="space-y-5">
      {/* Górna sekcja */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm first-letter:uppercase text-subtle">{now.setLocale("pl").toFormat("cccc, d LLLL yyyy")}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">{greeting(now.hour)}, {data.settings.userName}</h1>
          {m.nextEvent && (
            <button onClick={() => openEdit(m.nextEvent.id)} className="mt-1 flex items-center gap-1.5 text-sm text-subtle hover:text-fg">
              <CalendarClock size={14} /> Najbliżej: <span className="font-medium text-fg">{m.nextEvent.title}</span> · {relDay(m.nextEvent.start)} {fmtTime(m.nextEvent.start)}
            </button>
          )}
        </div>
        <button className="btn-primary" onClick={() => openNew()}><Plus size={16} /> Szybkie dodawanie</button>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Km w tym tygodniu" icon={<Footprints size={16} />} accent="#22c55e"
          value={<>{m.wk.done}<span className="text-base font-normal text-subtle"> / {m.wk.planned} km</span></>}
          sub={<><Progress value={(m.wk.done / Math.max(1, data.trainingPlan.weeklyGoalKm)) * 100} color="#22c55e" className="mb-1 mt-1" />cel tygodniowy: {data.trainingPlan.weeklyGoalKm} km</>} />
        <Stat label="Km w miesiącu" icon={<Route size={16} />} accent="#22c55e" value={<>{m.mo.done} <span className="text-base font-normal text-subtle">km</span></>} sub={`plan: ${m.mo.planned} km`} />
        <Stat label={`Km w ${now.year}`} icon={<Route size={16} />} accent="#22c55e" value={<>{m.yr.done} <span className="text-base font-normal text-subtle">km</span></>}
          sub={<><Progress value={(m.yr.done / Math.max(1, data.trainingPlan.yearlyGoalKm)) * 100} color="#22c55e" className="mb-1 mt-1" />cel: {data.trainingPlan.yearlyGoalKm} km</>} />
        <Stat label="Treningi (tydzień)" icon={<Timer size={16} />} accent="#22c55e" value={<>{m.wk.trainingsDone}<span className="text-base font-normal text-subtle"> / {m.wk.trainingsPlanned}</span></>} sub={`w roku wykonane: ${m.yr.trainingsDone}`} />
        <Stat label="Korona Półmaratonów" icon={<Medal size={16} />} accent="#f97316"
          value={<>{m.korona.finished.length}<span className="text-base font-normal text-subtle"> / {m.korona.required}</span></>}
          sub={<><Progress value={m.korona.finishedPct} color="#f97316" className="mb-1 mt-1" />zapisany: {m.korona.registered.length} / {m.korona.required}</>} />
        <Stat label="Półmaratony" icon={<Trophy size={16} />} accent="#f97316" value={m.plannedHalfs} sub={`zaplanowane · ukończone zawody: ${m.finishedRaces}`} />
        <Link href="/zawody" className="contents"><Stat label="Najbliższy start" icon={<Flag size={16} />} accent="#f97316"
          value={m.nextRace ? <>{daysUntil(m.nextRace.date!)} <span className="text-base font-normal text-subtle">dni</span></> : "–"}
          sub={m.nextRace ? `${m.nextRace.name} · ${fmtDate(m.nextRace.date!, "d LLL")}` : "brak zaplanowanych"} /></Link>
        <Link href="/mba" className="contents"><Stat label="Najbliższy zjazd MBA" icon={<GraduationCap size={16} />} accent="#8b5cf6"
          value={m.nextMba ? fmtDate(m.nextMba.start, "d LLL") : "–"} sub={m.nextMba ? `${daysUntil(m.nextMba.start)} dni · ${m.nextMba.mba?.subject ?? m.nextMba.title}` : "brak"} /></Link>
        <Link href="/mba" className="contents"><Stat label="Najbliższy egzamin" icon={<BookOpen size={16} />} accent="#ef4444"
          value={m.nextExam ? <>{daysUntil(m.nextExam.start)} <span className="text-base font-normal text-subtle">dni</span></> : "–"} sub={m.nextExam ? `${m.nextExam.title} · ${fmtDate(m.nextExam.start, "d LLL")}` : "brak"} /></Link>
        <Stat label="Godziny w tygodniu" icon={<Clock size={16} />} accent="#3b82f6"
          value={<span className="text-lg">{m.hours.praca}h · {m.hours.nauka}h · {m.hours.trening}h</span>} sub="praca · nauka · trening (plan)" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Plan na dziś" className="lg:col-span-1" action={<button className="btn-ghost px-2 py-1 text-xs" onClick={() => openNew()}><Plus size={14} /> Dodaj</button>}>
          {m.todayEvents.length === 0 ? <Empty>Nic nie zaplanowano. Czas na odpoczynek?</Empty> : <EventRows events={m.todayEvents} cat={cat} onOpen={openEdit} />}
        </Card>
        <Card title="Ostrzeżenia i sugestie" className="lg:col-span-2" action={<Link href="/statystyki#asystent" className="text-xs text-accent">Wszystkie</Link>}>
          <InsightList items={urgent.length ? urgent : insights} limit={4} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Najbliższe 7 dni" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {m.week.map((d) => (
              <div key={d.date} className="rounded-lg border border-border p-2.5">
                <p className="mb-1.5 text-xs font-semibold first-letter:uppercase">{fmtDate(d.date, "ccc d LLL")}</p>
                {d.events.length === 0 ? <p className="text-xs text-subtle">wolne</p> : (
                  <ul className="space-y-1">
                    {d.events.slice(0, 5).map((e) => (
                      <li key={e.id}><button onClick={() => openEdit(e.id)} className={cx("flex w-full items-center gap-1.5 text-left text-xs", !isActive(e) && "line-through opacity-50")}>
                        <Dot color={e.color ?? cat(e.categoryId).color} /><span className="truncate">{e.allDay ? "" : `${fmtTime(e.start)} `}{e.title}</span>
                      </button></li>
                    ))}
                    {d.events.length > 5 && <li className="text-[11px] text-subtle">+{d.events.length - 5}</li>}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-subtle">Standardowe bloki pracy są pominięte dla czytelności.</p>
        </Card>
        <Card title="Dostępny czas dziś">
          {m.free.length === 0 ? <Empty>Brak wolnych okien ≥ 45 min.</Empty> : (
            <ul className="space-y-1.5">
              {m.free.map((s) => (
                <li key={s.start.toISO()} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                  <span>{s.start.toFormat("HH:mm")}–{s.end.toFormat("HH:mm")}</span>
                  <span className="text-xs text-subtle">{fmtDur(s.end.diff(s.start, "minutes").minutes)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Ważne wydarzenia">
          {m.important.length === 0 ? <Empty>Brak</Empty> : (
            <ul className="space-y-2">
              {m.important.map((e) => (
                <li key={e.id}><button onClick={() => openEdit(e.id)} className="flex w-full items-center gap-3 text-left">
                  <div className="w-12 shrink-0 rounded-lg bg-muted py-1 text-center"><div className="text-[10px] uppercase text-subtle">{fmtDate(e.start, "LLL")}</div><div className="text-sm font-semibold">{fmtDate(e.start, "d")}</div></div>
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{e.needsVerification && <span className="text-amber-500">! </span>}{e.title}</p><p className="text-xs text-subtle">za {daysUntil(e.start)} dni</p></div>
                </button></li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Cele na rok" action={<Link href="/cele" className="text-xs text-accent">Zarządzaj</Link>}>
          <ul className="space-y-3">
            {goals.map((g) => {
              const v = goalValue(g, data);
              return (
                <li key={g.id}>
                  <div className="mb-1 flex justify-between text-sm"><span className="truncate">{g.title}</span><span className="shrink-0 text-xs text-subtle">{Math.round(v * 10) / 10} / {g.target} {g.unit}</span></div>
                  <Progress value={(v / Math.max(1, g.target)) * 100} />
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title="Zadania" action={<Link href="/zadania" className="text-xs text-accent">Wszystkie</Link>}>
          {tasks.length === 0 ? <Empty>Brak zadań. <Link className="text-accent" href="/zadania">Dodaj pierwsze</Link></Empty> : (
            <ul className="space-y-1.5">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" onChange={() => upsertTask({ ...t, status: "zrobione" })} />
                  <span className="flex-1 truncate">{t.title}</span>
                  {t.due && <span className={cx("text-xs", t.due < today ? "text-red-500" : "text-subtle")}>{fmtDate(t.due, "d LLL")}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Podsumowanie tygodnia">
        <div className="grid gap-4 text-sm sm:grid-cols-4">
          <div><p className="text-subtle">Bieganie</p><p className="text-lg font-semibold">{m.wk.done} / {m.wk.planned} km</p></div>
          <div><p className="text-subtle">Praca (plan)</p><p className="text-lg font-semibold">{m.hours.praca} h</p></div>
          <div><p className="text-subtle">Nauka / MBA (plan)</p><p className="text-lg font-semibold">{m.hours.nauka} h</p></div>
          <div><p className="text-subtle">Konflikty</p><p className="text-lg font-semibold">{insights.filter((i) => i.level === "konflikt").length}</p></div>
        </div>
      </Card>
    </div>
  );
}

function EventRows({ events, cat, onOpen }: { events: CalEvent[]; cat: ReturnType<typeof useCategory>; onOpen: (id: string) => void }) {
  return (
    <ul className="space-y-1">
      {events.map((e) => (
        <li key={e.id}>
          <button onClick={() => onOpen(e.id)} className={cx("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted", !isActive(e) && "opacity-50 line-through")}>
            <span className="h-8 w-1 rounded-full" style={{ background: e.color ?? cat(e.categoryId).color }} />
            <span className="w-20 shrink-0 text-xs text-subtle">{e.allDay ? "cały dzień" : `${fmtTime(e.start)}–${fmtTime(e.end)}`}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{e.title}</span>
            {e.status === "wykonany" && <span className="text-xs text-green-600">✓</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function relDay(iso: string) {
  const d = daysUntil(iso);
  if (d === 0) return "dziś";
  if (d === 1) return "jutro";
  return toWarsaw(iso).setLocale("pl").toFormat("ccc d LLL");
}
const fmtDur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60) ? `${Math.round(min % 60)} min` : ""}` : `${Math.round(min)} min`);
