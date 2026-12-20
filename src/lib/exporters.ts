import { DateTime } from "luxon";
import { TZ, uid } from "./time";
import type { AppData, CalEvent } from "./types";

const esc = (s = "") => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line: string) => {
  const out: string[] = [];
  let l = line;
  while (l.length > 74) {
    out.push(l.slice(0, 74));
    l = " " + l.slice(74);
  }
  out.push(l);
  return out.join("\r\n");
};
const utc = (iso: string) => DateTime.fromISO(iso).toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
const dateOnly = (d: string) => d.replace(/-/g, "");

export function toICS(events: CalEvent[], calName = "MY LIFE"): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MY LIFE//Personal Dashboard//PL", "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(calName)}`, `X-WR-TIMEZONE:${TZ}`,
  ];
  const stamp = utc(new Date().toISOString());
  for (const e of events) {
    if (e.status === "anulowany") continue;
    lines.push("BEGIN:VEVENT", `UID:${e.id}@mylife`, `DTSTAMP:${stamp}`);
    if (e.allDay) lines.push(`DTSTART;VALUE=DATE:${dateOnly(e.start)}`, `DTEND;VALUE=DATE:${dateOnly(e.end)}`);
    else lines.push(`DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`);
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    const desc = [e.description, e.notes, e.url].filter(Boolean).join("\n");
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push(`CATEGORIES:${esc(e.categoryId)}`);
    if (e.reminderMin) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.reminderMin}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Prosty parser ICS (VEVENT: SUMMARY, DTSTART, DTEND, LOCATION, DESCRIPTION, UID). */
export function parseICS(text: string, categoryId = "osobiste"): CalEvent[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const unesc = (s: string) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
  const out: CalEvent[] = [];
  for (const b of blocks) {
    const get = (key: string) => {
      const m = b.match(new RegExp(`^${key}(;[^:\\n]*)?:(.*)$`, "m"));
      return m ? { params: m[1] ?? "", value: m[2].trim() } : null;
    };
    const s = get("DTSTART");
    const e = get("DTEND");
    const summary = get("SUMMARY");
    if (!s) continue;
    const parse = (p: { params: string; value: string }) => {
      if (/VALUE=DATE/.test(p.params) || /^\d{8}$/.test(p.value)) {
        return { allDay: true, iso: `${p.value.slice(0, 4)}-${p.value.slice(4, 6)}-${p.value.slice(6, 8)}` };
      }
      const tz = p.params.match(/TZID=([^;]+)/)?.[1];
      const z = p.value.endsWith("Z") ? "utc" : tz ?? TZ;
      const dt = DateTime.fromFormat(p.value.replace("Z", ""), "yyyyMMdd'T'HHmmss", { zone: z });
      return { allDay: false, iso: dt.toUTC().toISO()! };
    };
    const ps = parse(s);
    const pe = e ? parse(e) : ps.allDay
      ? { allDay: true, iso: DateTime.fromISO(ps.iso).plus({ days: 1 }).toISODate()! }
      : { allDay: false, iso: DateTime.fromISO(ps.iso).plus({ hours: 1 }).toUTC().toISO()! };
    out.push({
      id: `ics-${get("UID")?.value ?? uid()}`,
      title: summary ? unesc(summary.value) : "(bez tytułu)",
      categoryId,
      start: ps.iso,
      end: pe.iso,
      allDay: ps.allDay,
      location: get("LOCATION") ? unesc(get("LOCATION")!.value) : undefined,
      description: get("DESCRIPTION") ? unesc(get("DESCRIPTION")!.value) : undefined,
      status: "zaplanowany",
      seriesKind: "custom",
      updatedAt: new Date().toISOString(),
    });
  }
  return out;
}

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function eventsToCSV(data: AppData): string {
  const cat = (id: string) => data.categories.find((c) => c.id === id)?.name ?? id;
  const fmt = (e: CalEvent, which: "start" | "end") =>
    e.allDay ? e[which] : DateTime.fromISO(e[which]).setZone(TZ).toFormat("yyyy-MM-dd HH:mm");
  const header = ["Tytuł", "Kategoria", "Początek", "Koniec", "Całodniowe", "Status", "Lokalizacja", "Plan km", "Wykonane km", "Czas (min)", "Tempo", "Tętno", "Notatki"];
  const rows = data.events
    .slice()
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((e) => [e.title, cat(e.categoryId), fmt(e, "start"), fmt(e, "end"), e.allDay ? "tak" : "nie", e.status, e.location, e.training?.plannedKm, e.training?.actualKm, e.training?.durationMin, e.training?.avgPace, e.training?.avgHr, e.notes]);
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\n");
}

export function racesToCSV(data: AppData): string {
  const header = ["Zawody", "Data", "Miejsce", "Dystans km", "Status", "Cel", "Wynik", "Opłata", "Notatki"];
  const rows = data.races.map((r) => [r.name, r.date ?? "do ustalenia", r.location, r.distanceKm ?? "zmienny", r.status, r.targetTime, r.resultTime, r.fee, r.notes]);
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\n");
}

export function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
