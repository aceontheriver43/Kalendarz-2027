"use client";

import { AlertTriangle, BookOpen, ExternalLink, GraduationCap, Link2, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Card, Empty, PageHeader, Progress, Stat, cx } from "@/components/ui";
import { MBA_UNDATED } from "@/lib/seed";
import { daysUntil, mbaProgress } from "@/lib/stats";
import { fmtDate, fmtTime, nowWarsaw, toWarsaw, uid } from "@/lib/time";
import type { CalEvent } from "@/lib/types";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";

export default function MbaPage() {
  const events = useApp((s) => s.events);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const updateEvent = useApp((s) => s.updateEvent);
  const applyPatches = useApp((s) => s.applyPatches);
  const undo = useApp((s) => s.undo);
  const { openEdit, openNew, toast } = useUi();
  const [link, setLink] = useState({ title: "", url: "" });
  const now = nowWarsaw();

  const mba = useMemo(() => events.filter((e) => e.mba).sort((a, b) => a.start.localeCompare(b.start)), [events]);
  const study = events.filter((e) => e.categoryId === "nauka").sort((a, b) => a.start.localeCompare(b.start)).filter((e) => toWarsaw(e.end) > now);
  const p = mbaProgress(events);
  const exams = mba.filter((e) => e.mba!.isExam);
  const nextExam = exams.find((e) => toWarsaw(e.end) > now);
  const nextClass = mba.find((e) => !e.mba!.isExam && toWarsaw(e.end) > now);
  const bySem = [1, 2, 3].map((s) => ({ sem: s, items: mba.filter((e) => e.mba!.semester === s) }));
  const lecturers = [...new Map(mba.filter((e) => e.mba!.lecturer).map((e) => [e.mba!.lecturer!, e.mba!])).values()];
  const subjects = [...new Set(mba.filter((e) => !e.mba!.isExam).map((e) => e.mba!.subject.replace(/ \(cz\. \d\)$/, "")))];
  const pastOpen = mba.filter((e) => !e.mba!.isExam && !e.mba!.completed && toWarsaw(e.end) < now);

  const toggle = (e: CalEvent) => updateEvent(e.id, { mba: { ...e.mba!, completed: !e.mba!.completed }, status: !e.mba!.completed ? "wykonany" : "zaplanowany" });

  return (
    <div className="space-y-5">
      <PageHeader title="Studia MBA" subtitle="MBA z EY – Akademia WSB (online, Dąbrowa Górnicza)"
        actions={<button className="btn-primary" onClick={() => openNew({ categoryId: "nauka", title: "Nauka MBA" })}><Plus size={16} /> Sesja nauki</button>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Najbliższy egzamin" icon={<BookOpen size={16} />} accent="#ef4444" value={nextExam ? `${daysUntil(nextExam.start)} dni` : "–"} sub={nextExam ? `${nextExam.title} · ${fmtDate(nextExam.start, "d LLL")}` : "brak"} />
        <Stat label="Najbliższy zjazd" icon={<GraduationCap size={16} />} accent="#8b5cf6" value={nextClass ? fmtDate(nextClass.start, "d LLL") : "–"} sub={nextClass?.mba?.subject} />
        <Stat label="Ukończone zajęcia" value={`${p.classesDone} / ${p.classes}`} sub={<Progress value={(p.classesDone / Math.max(1, p.classes)) * 100} color="#8b5cf6" className="mt-1" />} />
        <Stat label="Zaliczone egzaminy" value={`${p.examsPassed} / ${p.exams}`} sub={<Progress value={(p.examsPassed / Math.max(1, p.exams)) * 100} color="#ef4444" className="mt-1" />} />
      </div>

      {pastOpen.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
          <span>{pastOpen.length} minionych zajęć nie jest oznaczonych jako ukończone.</span>
          <button className="btn-outline" onClick={() => { applyPatches(pastOpen.map((e) => ({ type: "update" as const, id: e.id, changes: { status: "wykonany" as const, mba: { ...e.mba!, completed: true } } })), "Oznaczenie zajęć jako ukończone"); toast("Oznaczono minione zajęcia", { label: "Cofnij", run: () => undo() }); }}>Oznacz wszystkie jako ukończone</button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {bySem.map(({ sem, items }) => (
            <Card key={sem} title={`Semestr ${sem}`} action={<span className="text-xs text-subtle">{items.filter((e) => e.mba!.completed).length} / {items.length}</span>}>
              <ul className="divide-y divide-border">
                {items.map((e) => {
                  const past = toWarsaw(e.end) < now;
                  return (
                    <li key={e.id} className="flex items-start gap-3 py-2.5">
                      <input type="checkbox" className="mt-1" checked={!!e.mba!.completed} onChange={() => toggle(e)} title={e.mba!.isExam ? "Zdany" : "Ukończone"} />
                      <button className="min-w-0 flex-1 text-left" onClick={() => openEdit(e.id)}>
                        <p className={cx("text-sm font-medium", e.mba!.completed && "text-subtle line-through", e.mba!.isExam && "text-red-600")}>
                          {e.needsVerification && <AlertTriangle size={13} className="mr-1 inline text-amber-500" />}{e.mba!.subject}
                        </p>
                        <p className="text-xs first-letter:uppercase text-subtle">
                          {fmtDate(e.start, "ccc d LLL yyyy")} · {e.allDay ? "godzina do uzupełnienia" : `${fmtTime(e.start)}–${fmtTime(e.end)}`}
                          {e.mba!.lecturer && <span className="normal-case"> · {e.mba!.lecturer}</span>}
                        </p>
                        {e.verificationNote && <p className="text-[11px] text-amber-600">{e.verificationNote}</p>}
                      </button>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {e.mba!.project && <span className="chip bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">projekt</span>}
                        {e.mba!.grade && <span className="chip bg-muted">ocena: {e.mba!.grade}</span>}
                        {!past && !e.mba!.isExam && <span className="text-[11px] text-subtle">za {daysUntil(e.start)} dni</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
          <Card title="Do uzupełnienia (bez daty)">
            {MBA_UNDATED.map((u) => (
              <div key={u.title} className="flex items-start justify-between gap-3 rounded-lg border border-dashed border-amber-400 p-3 text-sm">
                <div><p className="font-medium">{u.title}</p><p className="text-xs text-subtle">{u.when} · {u.hours} · {u.lecturer}</p><p className="text-[11px] text-amber-600">{u.note}</p></div>
                <button className="btn-outline shrink-0 text-xs" onClick={() => openNew({ title: u.title, categoryId: "mba", mba: { subject: u.title, lecturer: u.lecturer, semester: 3 }, start: undefined })}>Dodaj z datą</button>
              </div>
            ))}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Odliczanie do egzaminów">
            <ul className="space-y-2">{exams.map((e) => (
              <li key={e.id} className="flex items-center justify-between text-sm">
                <span className={cx(e.mba!.completed && "line-through text-subtle")}>{e.title.replace("Egzamin zaliczający – ", "Egzamin ")}</span>
                <span className="font-semibold">{toWarsaw(e.end) > now ? `${daysUntil(e.start)} dni` : e.mba!.grade ?? (e.mba!.completed ? "zdany" : "–")}</span>
              </li>
            ))}</ul>
          </Card>
          <Card title="Sesje nauki">
            {study.length === 0 ? <Empty>Brak zaplanowanych. Asystent zaproponuje bloki nauki na 14 dni przed egzaminem.</Empty> : (
              <ul className="space-y-1 text-sm">{study.slice(0, 8).map((e) => <li key={e.id}><button onClick={() => openEdit(e.id)} className="text-left">{fmtDate(e.start, "d LLL")} {fmtTime(e.start)} · {e.title}</button></li>)}</ul>
            )}
          </Card>
          <Card title="Materiały i linki">
            <ul className="mb-3 space-y-1.5">
              {settings.mbaLinks.map((l) => (
                <li key={l.id} className="flex items-center gap-2 text-sm">
                  <Link2 size={14} className="text-subtle" />
                  <a href={l.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-accent hover:underline">{l.title}</a>
                  <button className="text-subtle" onClick={() => setSettings({ mbaLinks: settings.mbaLinks.filter((x) => x.id !== l.id) })}><Trash2 size={13} /></button>
                </li>
              ))}
            </ul>
            <div className="space-y-1.5">
              <input className="input" placeholder="Nazwa (np. Dysk Google – semestr II)" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} />
              <div className="flex gap-1.5">
                <input className="input" placeholder="https://drive.google.com/…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
                <button className="btn-outline" onClick={() => { if (!link.url.startsWith("http")) return toast("Podaj poprawny link"); setSettings({ mbaLinks: [...settings.mbaLinks, { id: uid(), title: link.title || link.url, url: link.url }] }); setLink({ title: "", url: "" }); }}><Plus size={15} /></button>
              </div>
            </div>
          </Card>
          <Card title="Notatki">
            <textarea className="input min-h-[120px]" value={settings.mbaNotes} onChange={(e) => setSettings({ mbaNotes: e.target.value })} placeholder="Zadania projektowe, zaliczenia, uwagi…" />
          </Card>
          <Card title={`Wykładowcy (${lecturers.length})`}>
            <ul className="space-y-1.5 text-sm">{lecturers.map((l) => <li key={l.lecturer}><p className="font-medium">{l.lecturer}</p>{l.lecturerInfo && <p className="text-xs text-subtle">{l.lecturerInfo}</p>}</li>)}</ul>
          </Card>
          <Card title={`Przedmioty (${subjects.length})`}>
            <ul className="list-disc space-y-1 pl-4 text-xs text-subtle">{subjects.map((s) => <li key={s}>{s}</li>)}</ul>
          </Card>
        </div>
      </div>
      <p className="text-xs text-subtle"><ExternalLink size={11} className="inline" /> Źródło: plik „MBA z EY Dąbrowa Górnicza online” przesłany 20.12.2026.</p>
    </div>
  );
}
