"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { fontSize: 11, fill: "rgb(var(--subtle))" };

export function PlanVsDoneChart({ data, xKey, height = 240 }: { data: { plan: number; wykonane: number; [k: string]: string | number }[]; xKey: string; height?: number }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="rgb(var(--border))" />
          <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={axis} tickLine={false} axisLine={false} unit=" km" width={60} />
          <Tooltip cursor={{ fill: "rgb(var(--muted))" }} contentStyle={{ background: "rgb(var(--surface))", border: "1px solid rgb(var(--border))", borderRadius: 8, fontSize: 12 }} formatter={(v) => `${v} km`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="plan" name="Plan" fill="#22c55e" fillOpacity={0.25} radius={[4, 4, 0, 0]} />
          <Bar dataKey="wykonane" name="Wykonane" fill="#22c55e" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
