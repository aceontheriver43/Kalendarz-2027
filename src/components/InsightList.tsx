"use client";

import { AlertOctagon, AlertTriangle, Info, Lightbulb, X } from "lucide-react";
import { useMemo } from "react";
import { computeInsights, type Insight } from "@/lib/insights";
import { useApp } from "@/store/useApp";
import { useData } from "@/store/hooks";
import { useUi } from "@/store/useUi";
import { Empty, cx } from "./ui";

const ICON = { konflikt: AlertOctagon, ostrzezenie: AlertTriangle, sugestia: Lightbulb, info: Info };
const TONE = {
  konflikt: "text-red-600 bg-red-50 dark:bg-red-950/40",
  ostrzezenie: "text-amber-600 bg-amber-50 dark:bg-amber-950/40",
  sugestia: "text-accent bg-accent/10",
  info: "text-subtle bg-muted",
};

export function useInsights() {
  const data = useData();
  return useMemo(() => computeInsights(data), [data]);
}

export function InsightList({ items, limit }: { items: Insight[]; limit?: number }) {
  const applyPatches = useApp((s) => s.applyPatches);
  const dismiss = useApp((s) => s.dismissInsight);
  const undo = useApp((s) => s.undo);
  const { toast, openEdit } = useUi();
  const shown = limit ? items.slice(0, limit) : items;
  if (!shown.length) return <Empty>Brak konfliktów i ostrzeżeń. Dobry plan!</Empty>;
  return (
    <ul className="space-y-2">
      {shown.map((i) => {
        const Icon = ICON[i.level];
        return (
          <li key={i.id} className="flex gap-3 rounded-lg border border-border p-3">
            <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-lg", TONE[i.level])}><Icon size={16} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{i.title}</p>
              {i.detail && <p className="mt-0.5 text-xs text-subtle">{i.detail}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {i.actions?.map((a) => (
                  <button key={a.label} className="btn-primary px-2.5 py-1 text-xs" onClick={() => { applyPatches(a.patches, a.label); toast(`Zastosowano: ${a.label}`, { label: "Cofnij", run: () => undo() }); }}>{a.label}</button>
                ))}
                {i.eventIds?.[0] && <button className="btn-outline px-2.5 py-1 text-xs" onClick={() => openEdit(i.eventIds![0])}>Otwórz</button>}
              </div>
            </div>
            {i.level !== "info" || i.actions ? (
              <button className="btn-ghost h-7 w-7 p-0" title="Ukryj" onClick={() => dismiss(i.id)}><X size={14} /></button>
            ) : null}
          </li>
        );
      })}
      {limit && items.length > limit && <li className="text-center text-xs text-subtle">+ {items.length - limit} więcej w zakładce Statystyki → Asystent</li>}
    </ul>
  );
}
