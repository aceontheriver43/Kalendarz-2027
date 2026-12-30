"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { importPatches, planImport, type ImportPlan } from "@/lib/activityImport";
import { paceFrom } from "@/lib/pace";
import { fmtDate, fmtTime, nowWarsaw } from "@/lib/time";
import { useWithUndo } from "@/store/hooks";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";
import { Modal } from "./ui";

/** Starsze biegi są w podglądzie odznaczone, żeby archiwum z wielu lat nie zapełniło kalendarza. */
const PRESELECT_DAYS = 60;

export function ActivityImport() {
  const input = useRef<HTMLInputElement>(null);
  const toast = useUi((s) => s.toast);
  const withUndo = useWithUndo();
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<(ImportPlan & { failed: string[] }) | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  async function read(files: File[]) {
    setBusy(true);
    try {
      const { readActivityFiles } = await import("@/lib/activityFiles");
      const { activities, failed } = await readActivityFiles(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))));
      const p = planImport(activities, useApp.getState().events);
      const from = nowWarsaw().minus({ days: PRESELECT_DAYS }).toUTC().toISO()!;
      setSelected(new Set(p.rows.filter((r) => r.activity.start >= from).map((r) => r.activity.start)));
      setPlan({ ...p, failed });
    } catch {
      toast("Nie udało się odczytać plików. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = plan?.rows.filter((r) => selected.has(r.activity.start)) ?? [];
  const allSelected = !!plan?.rows.length && chosen.length === plan.rows.length;

  function save() {
    withUndo(`Zapisano treningi: ${chosen.length}`, () => useApp.getState().applyPatches(importPatches(chosen), "Import treningów"));
    setPlan(null);
  }

  return (
    <>
      <button className="btn-outline" disabled={busy} onClick={() => input.current?.click()}><Upload size={16} /> {busy ? "Czytam pliki…" : "Importuj treningi"}</button>
      {/* bez „accept”: telefony blokują wtedy wybór plików .fit */}
      <input ref={input} type="file" multiple hidden aria-label="Pliki treningów" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) read(files); }} />
      {plan && (
        <Modal open wide onClose={() => setPlan(null)} title="Podgląd importu treningów" footer={<>
          <button className="btn-ghost" onClick={() => setPlan(null)}>Anuluj</button>
          <button className="btn-primary" disabled={!chosen.length} onClick={save}>Zapisz wybrane ({chosen.length})</button>
        </>}>
          <div className="space-y-3 text-sm">
            {plan.rows.length === 0 ? <p>Nie znaleziono nowych biegów w wybranych plikach.</p> : (
              <>
                <label className="flex items-center gap-2 text-xs text-subtle">
                  <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(plan.rows.map((r) => r.activity.start)))} />
                  Zaznacz wszystkie ({plan.rows.length}). Biegi starsze niż {PRESELECT_DAYS} dni są na początku odznaczone.
                </label>
                <ul className="divide-y divide-border">
                  {plan.rows.map(({ activity: a, match }) => (
                    <li key={a.start}>
                      <label className="flex cursor-pointer items-start gap-3 py-2">
                        <input type="checkbox" className="mt-1" checked={selected.has(a.start)} onChange={(e) => setSelected((p) => { const n = new Set(p); if (e.target.checked) n.add(a.start); else n.delete(a.start); return n; })} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{fmtDate(a.start, "ccc d LLL yyyy")}, {fmtTime(a.start)} · {[`${a.km.toLocaleString("pl-PL")} km`, `${Math.round(a.durationMin)} min`, paceFrom(a.km, a.durationMin) && `${paceFrom(a.km, a.durationMin)} /km`, a.avgHr && `tętno ${a.avgHr}`].filter(Boolean).join(" · ")}</span>
                          <span className="block text-xs text-subtle">{match ? `Uzupełni trening: ${match.title}` : "Brak treningu w planie tego dnia – doda nowy bieg"}{a.isRun === undefined && " · plik nie podaje sportu, sprawdź, czy to bieg"}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {plan.duplicates > 0 && <p className="text-xs text-subtle">Pominięto już zaimportowane lub powtórzone: {plan.duplicates}.</p>}
            {plan.otherSports > 0 && <p className="text-xs text-subtle">Pominięto inne sporty (nie wliczają się do kilometrów biegowych): {plan.otherSports}.</p>}
            {plan.failed.length > 0 && <p className="text-xs text-red-600">Nie udało się odczytać: {plan.failed.slice(0, 5).join(", ")}{plan.failed.length > 5 && ` i ${plan.failed.length - 5} innych`}. Obsługiwane pliki: FIT, TCX, GPX i ZIP.</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
