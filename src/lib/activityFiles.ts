import { XMLParser } from "fast-xml-parser";
import { gunzipSync, unzipSync } from "fflate";
import FitParser from "fit-file-parser";

/** Odczyt plików treningów (FIT, TCX, GPX, także .gz i .zip) – w całości w przeglądarce. */
export interface FileActivity {
  start: string; // ISO UTC
  /** Bieg; false = inny sport; undefined = plik nie podaje sportu. */
  isRun?: boolean;
  km: number;
  durationMin: number;
  avgHr?: number;
}

export interface ReadResult { activities: FileActivity[]; failed: string[] }

const round2 = (n: number) => Math.round(n * 100) / 100;
const list = <T,>(x: T | T[] | undefined): T[] => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);
const text = (x: unknown): string | undefined => (x && typeof x === "object" ? text((x as Record<string, unknown>)["#text"]) : x === undefined || x === "" ? undefined : String(x));
const number = (x: unknown) => { const n = Number(text(x)); return Number.isFinite(n) ? n : 0; };
const isRunning = (sport?: string) => (sport ? /run/i.test(sport) : undefined);

function build(start: string | Date | undefined, meters: number, seconds: number, hr: number, sport?: string): FileActivity {
  const d = new Date(start ?? NaN);
  if (isNaN(d.getTime())) throw new Error("Brak daty treningu");
  return { start: d.toISOString(), isRun: isRunning(sport), km: round2(meters / 1000), durationMin: round2(seconds / 60), avgHr: hr > 0 ? Math.round(hr) : undefined };
}

async function readFit(bytes: Uint8Array): Promise<FileActivity[]> {
  const fit = await new FitParser().parseAsync(bytes.slice().buffer as ArrayBuffer);
  return list(fit.sessions).map((s) => build(s.start_time, s.total_distance ?? 0, s.total_timer_time ?? s.total_elapsed_time ?? 0, s.avg_heart_rate ?? 0, !s.sport || s.sport === "generic" ? undefined : String(s.sport)));
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, parseTagValue: false });
/* eslint-disable @typescript-eslint/no-explicit-any */

function readTcx(doc: any): FileActivity[] {
  return list<any>(doc.TrainingCenterDatabase?.Activities?.Activity).map((a) => {
    const laps = list<any>(a.Lap);
    const sum = (f: (l: any) => number) => laps.reduce((s, l) => s + f(l), 0);
    const time = (l: any) => number(l.TotalTimeSeconds);
    const hr = (l: any) => number(l.AverageHeartRateBpm?.Value);
    const hrTime = sum((l) => (hr(l) ? time(l) : 0));
    return build(laps[0]?.["@StartTime"] ?? text(a.Id), sum((l) => number(l.DistanceMeters)), sum(time), hrTime ? sum((l) => hr(l) * time(l)) / hrTime : 0, a["@Sport"] === "Other" ? undefined : a["@Sport"]);
  });
}

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** GPX nie zawiera podsumowania: dystans liczymy z punktów, a czas bez postojów (poniżej 0,5 m/s). */
function readGpx(doc: any): FileActivity[] {
  return list<any>(doc.gpx?.trk).map((trk) => {
    let meters = 0, seconds = 0, hrSum = 0, hrCount = 0;
    let first: string | undefined;
    for (const seg of list<any>(trk.trkseg)) {
      let prev: { lat: number; lon: number; t: number } | undefined;
      for (const p of list<any>(seg.trkpt)) {
        const iso = text(p.time);
        const cur = { lat: Number(p["@lat"]), lon: Number(p["@lon"]), t: Date.parse(iso ?? "") };
        first ??= iso;
        if (prev) {
          const d = haversine(prev, cur);
          const dt = (cur.t - prev.t) / 1000;
          meters += d;
          if (dt > 0 && d / dt >= 0.5) seconds += dt;
        }
        prev = cur;
        const hr = list<any>(p.extensions?.TrackPointExtension).map((e) => number(e.hr)).find(Boolean) ?? 0;
        if (hr) { hrSum += hr; hrCount++; }
      }
    }
    return build(first, meters, seconds, hrCount ? hrSum / hrCount : 0, text(trk.type));
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const SUPPORTED = /\.(fit|tcx|gpx)(\.gz)?$/i;

async function readOne(name: string, bytes: Uint8Array): Promise<FileActivity[]> {
  if (/\.gz$/i.test(name)) return readOne(name.slice(0, -3), gunzipSync(bytes));
  if (/\.fit$/i.test(name)) return readFit(bytes);
  const doc = xml.parse(new TextDecoder().decode(bytes).trimStart()); // eksport TCX ze Stravy bywa poprzedzony spacjami
  return /\.tcx$/i.test(name) ? readTcx(doc) : readGpx(doc);
}

/** Czyta wybrane pliki; uszkodzone i nieobsługiwane trafiają do `failed`, reszta jest importowana dalej. */
export async function readActivityFiles(files: { name: string; bytes: Uint8Array }[]): Promise<ReadResult> {
  const out: ReadResult = { activities: [], failed: [] };
  const queue: { name: string; bytes: Uint8Array }[] = [];
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) { queue.push(f); continue; }
    try {
      const inner = Object.entries(unzipSync(f.bytes, { filter: (x) => SUPPORTED.test(x.name) && !x.name.startsWith("__MACOSX/") }));
      if (!inner.length) out.failed.push(f.name);
      queue.push(...inner.map(([name, bytes]) => ({ name, bytes })));
    } catch {
      out.failed.push(f.name);
    }
  }
  for (const [i, f] of queue.entries()) {
    if (i && i % 20 === 0) await new Promise((r) => setTimeout(r)); // duże archiwum nie blokuje ekranu
    try {
      if (!SUPPORTED.test(f.name)) throw new Error("Nieobsługiwany format");
      const found = await readOne(f.name, f.bytes);
      if (!found.length) throw new Error("Brak treningu w pliku");
      out.activities.push(...found);
    } catch {
      out.failed.push(f.name);
    }
  }
  return out;
}
