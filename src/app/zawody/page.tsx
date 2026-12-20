"use client";

import { AlertTriangle, CalendarPlus, Check, ExternalLink, MapPin, Medal, Plus } from "lucide-react";
import { useState } from "react";
import { Badge, Card, Empty, Field, Modal, PageHeader, Progress, cx } from "@/components/ui";
import { KORONA_2027 } from "@/lib/seed";
import { daysUntil, koronaProgress } from "@/lib/stats";
import { fmtDate, localDate, localTime, localToUtcIso, uid } from "@/lib/time";
import type { Race, RaceStatus } from "@/lib/types";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

const RACE_STATUS: Record<RaceStatus, { label: string; color: string }> = {
  planowany: { label: "Planowany", color: "#6b7280" },
  oczekuje_zapisy: { label: "Oczekuję na zapisy", color: "#eab308" },
  oczekuje_losowanie: { label: "Oczekuję na losowanie", color: "#a855f7" },
  zapisany: { label: "Zapisany", color: "#3b82f6" },
  oplacony: { label: "Opłacony", color: "#0ea5e9" },
  ukonczony: { label: "Ukończony", color: "#22c55e" },
  zrezygnowalem: { label: "Zrezygnowałem", color: "#ef4444" },
};

const HM = 21.0975;
const blank = (): Race => ({ id: `race-${uid()}`, name: "", date: null, location: "", distanceKm: HM, status: "planowany" });

export default function RacesPage() {
  const races = useApp((s) => s.races);
  const upsertRace = useApp((s) => s.upsertRace);
  const toast = useUi((s) => s.toast);
  const [edit, setEdit] = useState<Race | null>(null);
  const k = koronaProgress(races);
  const sorted = [...races].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  const mine = new Set(races.map((r) => r.id));
  const others = KORONA_2027.events.filter((e) => !e.raceId || !mine.has(e.raceId)).filter((e) => !races.some((r) => r.date === e.date && r.location === e.city));

  return (
    <div className="space-y-5">
      <PageHeader title="Zawody" subtitle="Centrum zarządzania startami" actions={<button className="btn-primary" onClick={() => setEdit(blank())}><Plus size={16} /> Dodaj zawody</button>} />

      {/* Korona */}
      <Card title={<span className="flex items-center gap-2"><Medal size={16} className="text-orange-500" /> Korona Półmaratonów Polskich 2027</span>}>
        <div className="grid gap-5 md:grid-cols-3">
          <ProgressBlock label="Postęp zapisów" value={k.registered.length} total={k.required} color="#3b82f6" hint="zapisany / opłacony / ukończony" />
          <ProgressBlock label="Ukończone starty" value={k.finished.length} total={k.required} color="#22c55e" hint="liczy się tylko ukończenie" />
          <ProgressBlock label="Wymagania oficjalne" value={Math.min(k.finished.length, KORONA_2027.required)} total={KORONA_2027.required} color="#f97316" hint={`min. ${KORONA_2027.required} z ${KORONA_2027.total} biegów cyklu w 2027 r. + zgłoszenie do Korony do ${fmtDate(KORONA_2027.deadline)}`} />
        </div>
        <div className="mt-4 rounded-lg bg-muted p-3 text-xs text-subtle">
          <p><b className="text-fg">Regulamin 2027 (zweryfikowany 20.12.2026):</b> ukończ co najmniej {KORONA_2027.required} z {KORONA_2027.total} wyznaczonych półmaratonów w 2027 r. Zgłoszenie do Korony jest osobne od zapisów na biegi – możliwe do 15.11.2027 ({KORONA_2027.fee}).{" "}
            <a className="text-accent underline" href={KORONA_2027.registrationUrl} target="_blank" rel="noreferrer">Zgłoszenie do Korony</a> ·{" "}
            {KORONA_2027.sources.map((s, i) => <a key={s} className="text-accent underline" href={s} target="_blank" rel="noreferrer">źródło {i + 1}</a>).reduce<React.ReactNode[]>((a, el, i) => (i ? [...a, " · ", el] : [el]), [])}
          </p>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">Oczekujące na zapisy</h3>
            {k.awaiting.length === 0 ? <p className="text-sm text-subtle">Brak</p> : k.awaiting.map((r) => (
              <div key={r.id} className="mb-1.5 flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                <span>{r.name}</span>
                <span className="text-xs text-subtle">{r.registrationOpens ? `zapisy: ${fmtDate(r.registrationOpens, "d LLL, HH:mm")}` : "termin zapisów nieznany"}</span>
              </div>
            ))}
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">Pozostałe kwalifikujące się biegi</h3>
            {others.map((e) => (
              <div key={e.name} className="mb-1.5 flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{fmtDate(e.date, "d LLL")} · {e.name}</span>
                <button className="btn-ghost shrink-0 px-2 py-1 text-xs" onClick={() => { upsertRace({ ...blank(), name: e.name, date: e.date, location: e.city, series: "Korona Półmaratonów Polskich", status: "planowany", needsVerification: true, verificationNote: "Godzina startu i zapisy do sprawdzenia u organizatora.", sources: KORONA_2027.sources }); toast(`Dodano: ${e.name}`); }}>
                  <CalendarPlus size={14} /> Dodaj
                </button>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Karty zawodów */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sorted.length === 0 && <Empty>Brak zawodów</Empty>}
        {sorted.map((r) => {
          const st = RACE_STATUS[r.status];
          const d = r.date ? daysUntil(r.date) : null;
          return (
            <button key={r.id} onClick={() => setEdit(r)} className="card p-4 text-left transition hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{r.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-subtle"><MapPin size={12} /> {r.location}</p>
                </div>
                {d != null && d >= 0 && r.status !== "ukonczony" && <div className="shrink-0 text-right"><div className="text-xl font-semibold">{d}</div><div className="text-[10px] text-subtle">dni</div></div>}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge color={st.color}>{st.label}</Badge>
                {r.series && <Badge color="#f97316">{r.series}</Badge>}
                {r.needsVerification && <Badge color="#d97706"><AlertTriangle size={11} /> do weryfikacji</Badge>}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
                <dt className="text-subtle">Data</dt><dd>{r.date ? fmtDate(r.date, "ccc, d LLL yyyy") : "do ustalenia"}{r.startTime ? `, ${r.startTime}` : ""}</dd>
                <dt className="text-subtle">Dystans</dt><dd>{r.distanceKm ? `${r.distanceKm.toLocaleString("pl-PL", { maximumFractionDigits: 4 })} km` : "zmienny"}</dd>
                {r.targetTime && <><dt className="text-subtle">Cel</dt><dd>{r.targetTime}</dd></>}
                {r.resultTime && <><dt className="text-subtle">Wynik</dt><dd className="font-semibold">{r.resultTime}{r.isPb ? " · PB" : ""}</dd></>}
              </dl>
            </button>
          );
        })}
      </div>

      {edit && <RaceDialog race={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ProgressBlock({ label, value, total, color, hint }: { label: string; value: number; total: number; color: string; hint: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between"><span className="text-sm font-medium">{label}</span><span className="text-lg font-semibold">{value}<span className="text-sm text-subtle"> / {total}</span></span></div>
      <Progress value={(value / total) * 100} color={color} className="h-2.5" />
      <p className="mt-1 text-[11px] text-subtle">{hint}</p>
    </div>
  );
}

function RaceDialog({ race, onClose }: { race: Race; onClose: () => void }) {
  const upsertRace = useApp((s) => s.upsertRace);
  const deleteRace = useApp((s) => s.deleteRace);
  const exists = useApp((s) => s.races.some((r) => r.id === race.id));
  const toast = useUi((s) => s.toast);
  const [r, setR] = useState<Race>(race);
  const [del, setDel] = useState(false);
  const set = <K extends keyof Race>(k: K, v: Race[K]) => setR((p) => ({ ...p, [k]: v }));
  const regDate = r.registrationOpens ? localDate(r.registrationOpens) : "";
  const regTime = r.registrationOpens ? localTime(r.registrationOpens) : "12:00";

  return (
    <Modal open wide onClose={onClose} title={exists ? r.name || "Zawody" : "Nowe zawody"} footer={
      <>
        {exists && <button className="btn-danger mr-auto" onClick={() => { if (!del) return setDel(true); deleteRace(r.id); onClose(); }}>{del ? "Na pewno usunąć?" : "Usuń"}</button>}
        <button className="btn-ghost" onClick={onClose}>Anuluj</button>
        <button className="btn-primary" onClick={() => { if (!r.name.trim()) return toast("Podaj nazwę"); upsertRace(r); toast("Zapisano zawody"); onClose(); }}>Zapisz</button>
      </>
    }>
      {r.needsVerification && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div className="flex-1">{r.verificationNote}
            <button className="ml-2 inline-flex items-center gap-1 text-xs font-semibold underline" onClick={() => set("needsVerification", false)}><Check size={12} /> Zweryfikowane</button>
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nazwa" className="sm:col-span-2"><input className="input" value={r.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Data"><input type="date" className="input" value={r.date ?? ""} onChange={(e) => set("date", e.target.value || null)} /></Field>
        <Field label="Godzina startu"><input type="time" className="input" value={r.startTime ?? ""} onChange={(e) => set("startTime", e.target.value || null)} /></Field>
        <Field label="Lokalizacja"><input className="input" value={r.location} onChange={(e) => set("location", e.target.value)} /></Field>
        <Field label="Dystans (km, puste = zmienny)"><input inputMode="decimal" className="input" value={r.distanceKm ?? ""} onChange={(e) => set("distanceKm", e.target.value ? Number(e.target.value.replace(",", ".")) : null)} /></Field>
        <Field label="Status zapisów">
          <select className="input" value={r.status} onChange={(e) => set("status", e.target.value as RaceStatus)}>{Object.entries(RACE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        </Field>
        <Field label="Cykl / kategoria"><input className="input" value={r.series ?? ""} onChange={(e) => set("series", e.target.value || undefined)} placeholder="np. Korona Półmaratonów Polskich" /></Field>
        <Field label="Otwarcie zapisów – data"><input type="date" className="input" value={regDate} onChange={(e) => set("registrationOpens", e.target.value ? localToUtcIso(e.target.value, regTime) : null)} /></Field>
        <Field label="Otwarcie zapisów – godzina"><input type="time" className="input" value={regTime} disabled={!regDate} onChange={(e) => set("registrationOpens", localToUtcIso(regDate, e.target.value))} /></Field>
        <Field label="Opłata startowa"><input className="input" value={r.fee ?? ""} onChange={(e) => set("fee", e.target.value)} /></Field>
        <Field label="Cel czasowy"><input className="input" placeholder="1:29:59" value={r.targetTime ?? ""} onChange={(e) => set("targetTime", e.target.value)} /></Field>
        <Field label="Link do rejestracji"><UrlInput value={r.registrationUrl} onChange={(v) => set("registrationUrl", v)} /></Field>
        <Field label="Oficjalna strona"><UrlInput value={r.officialUrl} onChange={(v) => set("officialUrl", v)} /></Field>
        <Field label="Uzyskany wynik"><input className="input" placeholder="1:32:10" value={r.resultTime ?? ""} onChange={(e) => set("resultTime", e.target.value)} /></Field>
        <label className="flex items-center gap-2 pt-5 text-sm"><input type="checkbox" checked={!!r.isPb} onChange={(e) => set("isPb", e.target.checked)} /> Rekord życiowy</label>
        <Field label="Nocleg"><input className="input" value={r.accommodation ?? ""} onChange={(e) => set("accommodation", e.target.value)} /></Field>
        <Field label="Transport"><input className="input" value={r.transport ?? ""} onChange={(e) => set("transport", e.target.value)} /></Field>
        <Field label="Dodatkowe koszty" className="sm:col-span-2"><input className="input" value={r.extraCosts ?? ""} onChange={(e) => set("extraCosts", e.target.value)} /></Field>
        <Field label="Notatki" className="sm:col-span-2"><textarea className="input min-h-[70px]" value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
      {r.status !== "ukonczony" && exists && (
        <button className={cx("btn-outline mt-4 w-full text-green-600")} onClick={() => set("status", "ukonczony")}><Check size={15} /> Oznacz jako ukończone (wpisz wynik powyżej)</button>
      )}
      {r.sources?.length ? <p className="mt-3 text-xs text-subtle">Źródła: {r.sources.map((s) => <a key={s} href={s} target="_blank" rel="noreferrer" className="mr-2 text-accent underline">{new URL(s).hostname}</a>)}</p> : null}
    </Modal>
  );
}

function UrlInput({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1">
      <input className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="https://" />
      {value?.startsWith("http") && <a className="btn-ghost px-2" href={value} target="_blank" rel="noreferrer"><ExternalLink size={15} /></a>}
    </div>
  );
}
