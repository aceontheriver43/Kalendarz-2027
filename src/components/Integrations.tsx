"use client";

import { AlertTriangle, CalendarCheck, Cloud, LogIn, LogOut, RefreshCw, Unplug } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cloudConfigured } from "@/lib/cloud/client";
import { pullAndMerge, signInWithGoogle, signOut, syncGoogle, useGoogleAutoSync, useSync, type GooglePreview } from "@/lib/cloud/useSync";
import { MYLIFE_CALENDARS, type GCalendar, type SyncState } from "@/lib/gsync";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";
import { Card, Modal } from "./ui";

interface Status { configured: boolean; user?: boolean; connected?: boolean; email?: string; state?: SyncState }

export function Integrations() {
  const { user, status, lastSync, error } = useSync();
  const toast = useUi((s) => s.toast);
  const categories = useApp((s) => s.categories);
  const [g, setG] = useState<Status | null>(null);
  const [cals, setCals] = useState<GCalendar[] | null>(null);
  const [create, setCreate] = useState<string[]>(MYLIFE_CALENDARS.map((c) => c.name));
  const [imports, setImports] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<GooglePreview | null>(null);
  const [auto, setAuto] = useState(false);

  useEffect(() => setAuto(localStorage.getItem("mylife-google-auto") !== "0"), []);
  useGoogleAutoSync(!!g?.connected && !!g.state?.initialImportConfirmed && auto);

  const refresh = useCallback(async () => {
    if (!cloudConfigured || !user) return;
    const r = await fetch("/api/google/status").then((x) => x.json()).catch(() => null);
    setG(r);
    if (r?.connected) {
      const c = await fetch("/api/google/calendars").then((x) => x.json()).catch(() => null);
      if (c?.calendars) {
        setCals(c.calendars);
        setImports(c.state.importCalendars ?? []);
      }
    }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("google");
    const msg: Record<string, string> = {
      connected: "Połączono z Google Calendar", denied: "Odmówiono dostępu Google", "invalid-state": "Błąd zabezpieczenia logowania – spróbuj ponownie",
      "no-refresh-token": "Google nie zwrócił tokenu odświeżania – usuń dostęp aplikacji na myaccount.google.com/permissions i połącz ponownie",
      "login-required": "Najpierw zaloguj się do aplikacji", "not-configured": "Integracja nie jest skonfigurowana na serwerze", error: "Błąd połączenia z Google",
    };
    if (q && msg[q]) toast(msg[q]);
  }, [toast]);

  const mylife = cals?.filter((c) => c.summary.startsWith("MY LIFE")) ?? [];
  const others = cals?.filter((c) => !c.summary.startsWith("MY LIFE")) ?? [];
  const calName = (id?: string) => cals?.find((c) => c.id === id)?.summary ?? "—";

  async function saveSetup() {
    setBusy(true);
    const r = await fetch("/api/google/calendars", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ create, importCalendars: imports }) });
    const body = await r.json();
    setBusy(false);
    if (!r.ok) return toast(body.error);
    setCals(body.calendars);
    setG((p) => (p ? { ...p, state: body.state } : p));
    toast("Zapisano ustawienia kalendarzy");
  }

  async function runSync(confirm = false) {
    setBusy(true);
    const r = await syncGoogle(confirm);
    setBusy(false);
    if (r.error) return toast(`Błąd: ${r.error}`);
    if (r.preview) return setPreview(r.preview);
    const s = r.summary!;
    toast(`Synchronizacja: +${s.created} do Google, ${s.updated} zmian, ${s.imported} z Google${s.conflicts ? `, konflikty: ${s.conflicts}` : ""}`);
    setPreview(null);
    refresh();
  }

  return (
    <div id="integracje" className="grid gap-4 lg:grid-cols-2">
      <Card title={<span className="flex items-center gap-2"><Cloud size={16} /> Konto i synchronizacja między urządzeniami</span>}>
        {!cloudConfigured ? (
          <div className="space-y-2 text-sm">
            <p>Dane są zapisywane trwale <b>w tej przeglądarce</b>. Aby korzystać z nich na telefonie i komputerze jednocześnie, skonfiguruj bazę Supabase i logowanie Google (instrukcja w pliku <code>docs/WDROZENIE.md</code>).</p>
            <p className="text-xs text-subtle">Do tego czasu rób regularnie kopię zapasową JSON (niżej).</p>
          </div>
        ) : !user ? (
          <div className="space-y-3 text-sm">
            <p>Zaloguj się kontem Google, aby zapisywać dane w chmurze i synchronizować je między urządzeniami.</p>
            <button className="btn-primary" onClick={signInWithGoogle}><LogIn size={16} /> Zaloguj przez Google</button>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p>Zalogowano jako <b>{user.email}</b></p>
            <p className="text-xs text-subtle">Status: {status === "error" ? <span className="text-red-600">błąd – {error}</span> : status === "syncing" ? "synchronizacja…" : "zsynchronizowano"}{lastSync && ` · ostatnio ${new Date(lastSync).toLocaleString("pl-PL")}`}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-outline" onClick={() => pullAndMerge()}><RefreshCw size={15} /> Synchronizuj teraz</button>
              <button className="btn-ghost" onClick={signOut}><LogOut size={15} /> Wyloguj</button>
            </div>
          </div>
        )}
      </Card>

      <Card title={<span className="flex items-center gap-2"><CalendarCheck size={16} /> Google Calendar</span>}>
        {!cloudConfigured || !user ? (
          <p className="text-sm text-subtle">Dostępne po zalogowaniu (wymaga konfiguracji chmury).</p>
        ) : g && !g.configured ? (
          <p className="text-sm text-subtle">Serwer nie ma jeszcze kluczy Google (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY, SUPABASE_SERVICE_ROLE_KEY). Zobacz instrukcję.</p>
        ) : !g?.connected ? (
          <div className="space-y-3 text-sm">
            <p>Połącz kalendarz Google. Aplikacja poprosi tylko o: tworzenie <b>własnych</b> kalendarzy „MY LIFE – …”, listę Twoich kalendarzy i <b>odczyt</b> wybranych kalendarzy. Twojego prywatnego kalendarza nie będzie mogła zmieniać.</p>
            {g?.state?.lastError && <p className="text-xs text-red-600">{g.state.lastError}</p>}
            <a className="btn-primary" href="/api/google/connect"><CalendarCheck size={16} /> Połącz Google Calendar</a>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <p>Połączono: <b>{g.email ?? "konto Google"}</b>{g.state?.lastSync && <span className="text-xs text-subtle"> · ostatnia synchronizacja {new Date(g.state.lastSync).toLocaleString("pl-PL")}</span>}</p>
            {g.state?.lastError && <p className="flex items-start gap-1 text-xs text-red-600"><AlertTriangle size={13} className="mt-0.5" /> {g.state.lastError}</p>}

            <div>
              <span className="label">Kalendarze MY LIFE (zapis dwukierunkowy)</span>
              <div className="grid gap-1 sm:grid-cols-2">
                {MYLIFE_CALENDARS.map((c) => {
                  const exists = mylife.some((m) => m.summary === c.name);
                  return (
                    <label key={c.name} className="flex items-center gap-2">
                      <input type="checkbox" disabled={exists} checked={exists || create.includes(c.name)} onChange={(e) => setCreate((p) => (e.target.checked ? [...p, c.name] : p.filter((x) => x !== c.name)))} />
                      {c.name} {exists && <span className="text-xs text-green-600">✓</span>}
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="label">Importuj z kalendarzy (tylko odczyt)</span>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {others.map((c) => (
                  <label key={c.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={imports.includes(c.id)} onChange={(e) => setImports((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} />
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.backgroundColor }} /> {c.summary}{c.primary && " (główny)"}
                  </label>
                ))}
              </div>
            </div>
            <button className="btn-outline" disabled={busy} onClick={saveSetup}>Zapisz wybór kalendarzy</button>

            {g.state && Object.keys(g.state.calendarMap).length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-subtle">Która kategoria trafia do którego kalendarza</summary>
                <ul className="mt-1 space-y-0.5">{categories.map((c) => <li key={c.id}>{c.name} → {g.state!.calendarMap[c.id] ? calName(g.state!.calendarMap[c.id]) : "nie synchronizowana"}</li>)}</ul>
              </details>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <button className="btn-primary" disabled={busy || !Object.keys(g.state?.calendarMap ?? {}).length} onClick={() => runSync(false)}>
                <RefreshCw size={15} className={busy ? "animate-spin" : ""} /> {g.state?.initialImportConfirmed ? "Synchronizuj teraz" : "Pierwsza synchronizacja…"}
              </button>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); localStorage.setItem("mylife-google-auto", e.target.checked ? "1" : "0"); }} /> automatycznie co 10 min</label>
              <a className="btn-ghost text-xs" href="/api/google/connect">Połącz ponownie</a>
              <button className="btn-ghost text-xs text-red-600" onClick={async () => { if (!confirm("Rozłączyć Google Calendar? Wydarzenia w Google pozostaną.")) return; await fetch("/api/google/disconnect", { method: "POST" }); refresh(); }}><Unplug size={13} /> Rozłącz</button>
            </div>

            {!!g.state?.conflicts.length && (
              <details className="text-xs">
                <summary className="cursor-pointer text-amber-600">Rozwiązane konflikty ({g.state.conflicts.length})</summary>
                <ul className="mt-1 space-y-1">{g.state.conflicts.map((c, i) => <li key={i}><b>{c.title}</b> – {c.detail} <span className="text-subtle">({new Date(c.at).toLocaleString("pl-PL")})</span></li>)}</ul>
              </details>
            )}
          </div>
        )}
      </Card>

      {preview && (
        <Modal open onClose={() => setPreview(null)} title="Podgląd pierwszej synchronizacji" footer={<>
          <button className="btn-ghost" onClick={() => setPreview(null)}>Anuluj</button>
          <button className="btn-primary" disabled={busy} onClick={() => runSync(true)}>{busy ? "Synchronizuję…" : "Potwierdzam – synchronizuj"}</button>
        </>}>
          <div className="space-y-3 text-sm">
            <p>Zostaną utworzone wydarzenia w Twoich kalendarzach MY LIFE:</p>
            <ul className="space-y-1">{Object.entries(preview.toGoogle).map(([id, n]) => <li key={id} className="flex justify-between rounded bg-muted px-3 py-1.5"><span>{calName(id)}</span><b>{n}</b></li>)}</ul>
            {Object.keys(preview.fromGoogle).length > 0 && <>
              <p>Zostaną zaimportowane (tylko do odczytu):</p>
              <ul className="space-y-1">{Object.entries(preview.fromGoogle).map(([id, n]) => <li key={id} className="flex justify-between rounded bg-muted px-3 py-1.5"><span>{calName(id)}</span><b>{n}</b></li>)}</ul>
            </>}
            <p className="text-xs text-subtle">Wydarzenia w Twoich istniejących kalendarzach nie zostaną zmienione. Duża liczba wydarzeń jest wysyłana partiami – może to potrwać do kilku minut. Kategorie niepotrzebne w Google (np. Praca) możesz wyłączyć, odznaczając kalendarz przed synchronizacją.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
