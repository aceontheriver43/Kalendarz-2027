import type { NextRequest } from "next/server";
import { MYLIFE_CALENDARS } from "@/lib/gsync";
import { googleContext, json, loadState, saveState } from "@/lib/server/context";

export const dynamic = "force-dynamic";

/** GET: lista kalendarzy. POST: utworzenie kalendarzy MY LIFE i zapis mapowania / kalendarzy do importu. */
export async function GET() {
  const ctx = await googleContext();
  if ("error" in ctx) return ctx.error;
  const calendars = await ctx.api.listCalendars();
  return json({ calendars, state: await loadState(ctx.user.id) });
}

export async function POST(req: NextRequest) {
  const ctx = await googleContext();
  if ("error" in ctx) return ctx.error;
  const body = (await req.json()) as { create?: string[]; importCalendars?: string[]; calendarMap?: Record<string, string> };
  const state = await loadState(ctx.user.id);
  const existing = await ctx.api.listCalendars();
  for (const name of body.create ?? []) {
    const def = MYLIFE_CALENDARS.find((c) => c.name === name);
    if (!def) continue;
    const cal = existing.find((c) => c.summary === name && c.accessRole === "owner") ?? (await ctx.api.createCalendar(name));
    for (const cat of def.categories) state.calendarMap[cat] = cal.id;
  }
  if (body.calendarMap) {
    // zapis dozwolony tylko do kalendarzy utworzonych przez aplikację (zakres calendar.app.created)
    const own = new Set(existing.filter((c) => c.summary.startsWith("MY LIFE")).map((c) => c.id).concat(Object.values(state.calendarMap)));
    for (const [cat, cal] of Object.entries(body.calendarMap)) {
      if (!cal) delete state.calendarMap[cat];
      else if (own.has(cal)) state.calendarMap[cat] = cal;
    }
  }
  if (body.importCalendars) state.importCalendars = body.importCalendars.filter((id) => !Object.values(state.calendarMap).includes(id));
  await saveState(ctx.user.id, state);
  return json({ state, calendars: await ctx.api.listCalendars() });
}
