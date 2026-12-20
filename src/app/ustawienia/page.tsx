"use client";

import { Download, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Integrations } from "@/components/Integrations";
import { Card, Field, PageHeader } from "@/components/ui";
import { download, eventsToCSV, parseICS, racesToCSV, toICS } from "@/lib/exporters";
import { nowWarsaw, uid } from "@/lib/time";
import type { AppData } from "@/lib/types";
import { useData } from "@/store/hooks";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

export default function SettingsPage() {
  const data = useData();
  const s = useApp.getState();
  const toast = useUi((x) => x.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const icsRef = useRef<HTMLInputElement>(null);
  const [newCat, setNewCat] = useState({ name: "", color: "#0ea5e9" });
  const [confirmReset, setConfirmReset] = useState(false);
  const [copy, setCopy] = useState({ year: data.settings.activeYear + 1, work: true, training: true });
  const stamp = nowWarsaw().toFormat("yyyy-MM-dd");

  const importJson = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as AppData;
      if (!Array.isArray(parsed.events)) throw new Error("Nieprawidłowy plik kopii");
      const replace = confirm("Zastąpić wszystkie obecne dane kopią? (Anuluj = połącz z obecnymi)");
      s.importData(parsed, replace ? "replace" : "merge");
      toast("Przywrócono dane z kopii", { label: "Cofnij", run: () => s.undo() });
    } catch (e) {
      toast(`Błąd importu: ${(e as Error).message}`);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Ustawienia" />

      <Integrations />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Ogólne">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Imię"><input className="input" value={data.settings.userName} onChange={(e) => s.setSettings({ userName: e.target.value })} /></Field>
            <Field label="Motyw">
              <select className="input" value={data.settings.theme} onChange={(e) => s.setSettings({ theme: e.target.value as "light" | "dark" | "system" })}>
                <option value="system">Systemowy</option><option value="light">Jasny</option><option value="dark">Ciemny</option>
              </select>
            </Field>
            <Field label="Limit godzin zajęć dziennie (ostrzeżenie)"><input inputMode="numeric" className="input" value={data.settings.maxDailyHours} onChange={(e) => s.setSettings({ maxDailyHours: Number(e.target.value) || 12 })} /></Field>
            <Field label="Aktywny rok">
              <select className="input" value={data.settings.activeYear} onChange={(e) => s.setActiveYear(Number(e.target.value))}>
                {[...new Set([...data.settings.seededYears, data.settings.activeYear])].sort().map((y) => <option key={y}>{y}</option>)}
              </select>
            </Field>
          </div>
          {data.settings.dismissedInsights.length > 0 && <button className="btn-ghost mt-3 text-xs" onClick={() => s.setSettings({ dismissedInsights: [] })}>Przywróć ukryte podpowiedzi ({data.settings.dismissedInsights.length})</button>}
        </Card>

        <Card title="Nowy rok kalendarzowy">
          <p className="mb-3 text-sm text-subtle">Skopiuj stałe harmonogramy na kolejny rok. Święta zostaną policzone automatycznie, dane z poprzednich lat pozostają.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rok"><input inputMode="numeric" className="input" value={copy.year} onChange={(e) => setCopy({ ...copy, year: Number(e.target.value) })} /></Field>
            <div className="space-y-1 pt-5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={copy.work} onChange={(e) => setCopy({ ...copy, work: e.target.checked })} /> Harmonogram pracy</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={copy.training} onChange={(e) => setCopy({ ...copy, training: e.target.checked })} /> Plan treningowy</label>
            </div>
          </div>
          <button className="btn-primary mt-3" onClick={() => { if (copy.year < 2020 || copy.year > 2100) return toast("Nieprawidłowy rok"); s.copyToYear(copy.year, copy); toast(`Utworzono harmonogramy na ${copy.year}`); }}>Utwórz rok {copy.year}</button>
        </Card>
      </div>

      <Card title="Kategorie">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
              <input type="color" className="h-8 w-9 shrink-0 rounded border border-border" value={c.color} onChange={(e) => s.upsertCategory({ ...c, color: e.target.value })} />
              <input className="input py-1.5" value={c.name} onChange={(e) => s.upsertCategory({ ...c, name: e.target.value })} />
              {!c.system && <button className="text-subtle hover:text-red-600" onClick={() => s.deleteCategory(c.id)} title="Usuń"><Trash2 size={15} /></button>}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <input type="color" className="h-9 w-10 rounded border border-border" value={newCat.color} onChange={(e) => setNewCat({ ...newCat, color: e.target.value })} />
          <input className="input max-w-xs" placeholder="Nowa kategoria" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          <button className="btn-outline" onClick={() => { if (!newCat.name.trim()) return; s.upsertCategory({ id: `cat-${uid()}`, name: newCat.name.trim(), color: newCat.color, visible: true }); setNewCat({ name: "", color: "#0ea5e9" }); }}><Plus size={15} /> Dodaj</button>
        </div>
      </Card>

      <Card title="Dane: eksport, kopia zapasowa, import">
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => download(`mylife-kopia-${stamp}.json`, JSON.stringify(data, null, 2), "application/json")}><Download size={15} /> Kopia zapasowa (JSON)</button>
          <button className="btn-outline" onClick={() => download(`mylife-${stamp}.ics`, toICS(data.events), "text/calendar")}><Download size={15} /> Kalendarz (ICS)</button>
          <button className="btn-outline" onClick={() => download(`mylife-wydarzenia-${stamp}.csv`, eventsToCSV(data), "text/csv")}><Download size={15} /> Wydarzenia (CSV)</button>
          <button className="btn-outline" onClick={() => download(`mylife-zawody-${stamp}.csv`, racesToCSV(data), "text/csv")}><Download size={15} /> Zawody (CSV)</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => fileRef.current?.click()}><Upload size={15} /> Przywróć z kopii (JSON)</button>
          <button className="btn-outline" onClick={() => icsRef.current?.click()}><Upload size={15} /> Importuj wydarzenia (ICS)</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          <input ref={icsRef} type="file" accept=".ics,text/calendar" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const evs = parseICS(await f.text());
            if (!evs.length) return toast("Nie znaleziono wydarzeń w pliku");
            if (!confirm(`Zaimportować ${evs.length} wydarzeń? Istniejące o tym samym UID zostaną zaktualizowane.`)) return;
            s.importData({ ...data, events: evs, races: [], tasks: [], goals: [], categories: [] }, "merge");
            toast(`Zaimportowano ${evs.length} wydarzeń`, { label: "Cofnij", run: () => s.undo() });
          }} />
        </div>
        <p className="mt-3 text-xs text-subtle">Bez logowania dane są zapisywane trwale w tej przeglądarce. Po skonfigurowaniu chmury (Supabase) synchronizują się między urządzeniami. Rób kopię JSON raz w miesiącu.</p>
        <div className="mt-4 border-t border-border pt-4">
          <button className="btn-danger" onClick={() => { if (!confirmReset) return setConfirmReset(true); s.resetAll(); setConfirmReset(false); toast("Przywrócono dane początkowe", { label: "Cofnij", run: () => s.undo() }); }}>
            <Trash2 size={15} /> {confirmReset ? "Kliknij ponownie, aby usunąć wszystkie dane i wczytać dane początkowe" : "Usuń moje dane i zacznij od nowa"}
          </button>
        </div>
      </Card>
    </div>
  );
}
