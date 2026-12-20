"use client";

import { useMemo } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { PlanVsDoneChart } from "@/components/Charts";
import { InsightList, useInsights } from "@/components/InsightList";
import { Card, Dot, PageHeader, Stat } from "@/components/ui";
import { inRange, isActive, koronaProgress, mbaProgress, monthlySeries, round, yearKm } from "@/lib/stats";
import { TZ, eventDurationH } from "@/lib/time";
import { useCategory, useData } from "@/store/hooks";
import { DateTime } from "luxon";

export default function StatsPage() {
  const data = useData();
  const cat = useCategory();
  const insights = useInsights();
  const year = data.settings.activeYear;
  const s = useMemo(() => {
    const from = DateTime.fromObject({ year }, { zone: TZ }).startOf("year");
    const evs = inRange(data.events, from, from.plus({ years: 1 })).filter((e) => !e.allDay && isActive(e));
    const byCat = new Map<string, number>();
    for (const e of evs) byCat.set(e.categoryId, (byCat.get(e.categoryId) ?? 0) + eventDurationH(e));
    return {
      km: yearKm(data, year), monthly: monthlySeries(data, year), korona: koronaProgress(data.races), mba: mbaProgress(data.events),
      hours: [...byCat.entries()].map(([id, h]) => ({ id, name: cat(id).name, value: round(h), color: cat(id).color })).sort((a, b) => b.value - a.value),
    };
  }, [data, year]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <PageHeader title="Statystyki" subtitle={`Rok ${year} – plan i wykonanie`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Km wykonane / plan" value={`${s.km.done} / ${s.km.planned}`} />
        <Stat label="Treningi wykonane" value={`${s.km.trainingsDone} / ${s.km.trainingsPlanned}`} />
        <Stat label="Korona – ukończone" value={`${s.korona.finished.length} / ${s.korona.required}`} />
        <Stat label="MBA – zajęcia" value={`${s.mba.classesDone} / ${s.mba.classes}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Kilometraż miesięczny" className="lg:col-span-2"><PlanVsDoneChart data={s.monthly} xKey="month" height={260} /></Card>
        <Card title="Zaplanowany czas wg obszarów (h)">
          <div className="h-44">
            <ResponsiveContainer><PieChart><Pie data={s.hours} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={2}>
              {s.hours.map((h) => <Cell key={h.id} fill={h.color} />)}</Pie>
              <Tooltip contentStyle={{ background: "rgb(var(--surface))", border: "1px solid rgb(var(--border))", borderRadius: 8, fontSize: 12 }} /></PieChart></ResponsiveContainer>
          </div>
          <ul className="mt-2 space-y-1 text-sm">{s.hours.map((h) => <li key={h.id} className="flex items-center gap-2"><Dot color={h.color} /><span className="flex-1">{h.name}</span><span className="text-subtle">{h.value} h</span></li>)}</ul>
        </Card>
      </div>
      <div id="asystent">
        <Card title={`Asystent planowania – najbliższe 3 tygodnie (${insights.length})`}><InsightList items={insights} /></Card>
      </div>
    </div>
  );
}
