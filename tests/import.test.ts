import { gzipSync, strToU8, zipSync } from "fflate";
import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";
import { describe, expect, it } from "vitest";
import { readActivityFiles, type FileActivity } from "@/lib/activityFiles";
import { importPatches, planImport } from "@/lib/activityImport";
import { emptyData } from "@/lib/seed";
import { kmStats } from "@/lib/stats";
import { toWarsaw } from "@/lib/time";
import type { CalEvent } from "@/lib/types";

const TCX = `          <?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>2027-03-02T16:00:00Z</Id>
<Lap StartTime="2027-03-02T16:00:00Z"><TotalTimeSeconds>1500</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><AverageHeartRateBpm><Value>140</Value></AverageHeartRateBpm></Lap>
<Lap StartTime="2027-03-02T16:25:00Z"><TotalTimeSeconds>1440</TotalTimeSeconds><DistanceMeters>5020</DistanceMeters><AverageHeartRateBpm><Value>160</Value></AverageHeartRateBpm></Lap>
</Activity></Activities></TrainingCenterDatabase>`;
const pt = (lat: number, t: string, hr = 150) => `<trkpt lat="${lat}" lon="21"><time>2027-03-04T${t}Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
// 0,01° szerokości = 1112 m; w środku 10 min postoju
const GPX = `<?xml version="1.0"?><gpx xmlns:gpxtpx="x"><trk><type>running</type><trkseg>${pt(52, "16:00:00")}${pt(52.01, "16:05:00")}${pt(52.01, "16:15:00")}${pt(52.02, "16:20:00", 156)}</trkseg></trk></gpx>`;

const act = (over: Partial<FileActivity> = {}): FileActivity => ({ start: "2027-03-02T16:02:00.000Z", isRun: true, km: 10.02, durationMin: 49, avgHr: 150, ...over });
const ev = (id: string, km: number, over: Partial<CalEvent> = {}): CalEvent => ({
  id, title: id, categoryId: "trening", start: "2027-03-02T16:00:00.000Z", end: "2027-03-02T17:00:00.000Z", status: "zaplanowany", seriesId: "s", training: { type: "spokojne", plannedKm: km }, updatedAt: "2027-01-01T00:00:00.000Z", ...over,
});

describe("odczyt plików", () => {
  it("TCX: sumuje okrążenia, tętno ważone czasem, spacje na początku pliku", async () => {
    const r = await readActivityFiles([{ name: "a.tcx", bytes: strToU8(TCX) }]);
    expect(r).toEqual({ failed: [], activities: [{ start: "2027-03-02T16:00:00.000Z", isRun: true, km: 10.02, durationMin: 49, avgHr: 150 }] });
  });
  it("GPX: dystans z punktów, czas bez postoju", async () => {
    const [a] = (await readActivityFiles([{ name: "a.gpx", bytes: strToU8(GPX) }])).activities;
    expect(a.km).toBeCloseTo(2.22, 1);
    expect(a).toMatchObject({ isRun: true, durationMin: 10, avgHr: 152 });
  });
  it("FIT: podsumowanie sesji", async () => {
    const enc = new FitEncoder();
    const t = Date.parse("2027-03-02T16:00:00Z") / 1000 - 631065600;
    enc.writeMessage(0, [{ number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 }]);
    enc.writeMessage(18, [
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: t },
      { number: 5, size: 1, baseType: FitBaseType.Enum, value: 1 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 2940000 },
      { number: 9, size: 4, baseType: FitBaseType.Uint32, value: 1002000 },
      { number: 16, size: 1, baseType: FitBaseType.Uint8, value: 150 },
    ]);
    const r = await readActivityFiles([{ name: "a.fit", bytes: enc.close() }]);
    expect(r).toEqual({ failed: [], activities: [{ start: "2027-03-02T16:00:00.000Z", isRun: true, km: 10.02, durationMin: 49, avgHr: 150 }] });
  });
  it("ZIP i GZ; błędne pliki nie blokują pozostałych", async () => {
    const zip = zipSync({ "activities/1.tcx.gz": gzipSync(strToU8(TCX)), "activities.csv": strToU8("x"), "activities/2.fit": strToU8("zepsuty") });
    const r = await readActivityFiles([{ name: "e.zip", bytes: zip }, { name: "x.zip", bytes: strToU8("nie zip") }, { name: "foto.jpg", bytes: strToU8("x") }]);
    expect(r.activities).toHaveLength(1);
    expect(r.failed.sort()).toEqual(["activities/2.fit", "foto.jpg", "x.zip"]);
  });
});

describe("dopasowanie do planu", () => {
  it("wybiera trening z tego dnia o najbliższym dystansie, resztę dodaje jako nową", () => {
    const p = planImport([act(), act({ start: "2027-03-02T06:00:00.000Z", km: 3 }), act({ start: "2027-03-03T06:00:00.000Z" })], [ev("dziesiec", 10), ev("dwa", 2)]);
    expect(p.rows.map((r) => r.match?.id)).toEqual([undefined, "dziesiec", "dwa"]);
  });
  it("dzień liczy w czasie warszawskim", () => {
    const e = ev("nocny", 10, { start: "2027-03-02T23:30:00.000Z", end: "2027-03-03T00:30:00.000Z" });
    expect(planImport([act({ start: "2027-03-03T17:00:00.000Z" })], [e]).rows[0].match?.id).toBe("nocny");
  });
  it("pomija duplikaty, także z drugiego źródła, i inne sporty", () => {
    const old = ev("a", 10, { training: { type: "spokojne", plannedKm: 10, importedStart: "2027-03-02T16:02:20.000Z" } });
    const p = planImport([act(), act({ start: "2027-03-05T06:00:00.000Z" }), act({ start: "2027-03-05T06:00:05.000Z" }), act({ isRun: false })], [old]);
    expect(p).toMatchObject({ duplicates: 2, otherSports: 1 });
    expect(p.rows).toHaveLength(1);
  });
  it("zapisuje wykonanie, zachowuje samopoczucie i liczy kilometry", () => {
    const planned = ev("a", 10, { training: { type: "tempo", plannedKm: 10, feeling: 4 } });
    const patches = importPatches(planImport([act(), act({ start: "2027-03-03T06:00:00.000Z", km: 5 })], [planned]).rows);
    let events = [planned];
    for (const p of patches) events = p.type === "update" ? events.map((e) => (e.id === p.id ? { ...e, ...p.changes } : e)) : [...events, ...p.events];
    expect(events[0]).toMatchObject({ status: "wykonany", detached: true, start: planned.start, training: { type: "tempo", plannedKm: 10, feeling: 4, actualKm: 10.02, durationMin: 49, avgPace: "4:53", avgHr: 150 } });
    expect(kmStats({ ...emptyData(), events }, toWarsaw("2027-03-01"), toWarsaw("2027-03-08"))).toMatchObject({ planned: 10, done: 15 });
    expect(planImport([act()], events).rows).toHaveLength(0);
  });
});
