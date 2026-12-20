import type { NextRequest } from "next/server";
import { previewSync, runSync } from "@/lib/gsync";
import { googleContext, json, loadData, loadState, saveData, saveState } from "@/lib/server/context";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const ctx = await googleContext();
  if ("error" in ctx) return ctx.error;
  const { confirm } = (await req.json().catch(() => ({}))) as { confirm?: boolean };
  const state = await loadState(ctx.user.id);
  const { data } = await loadData(ctx.user.id);
  if (!data) return json({ error: "Brak danych w chmurze – odśwież aplikację, aby je wysłać." }, 400);
  const year = data.settings?.activeYear ?? new Date().getFullYear();
  const timeMin = new Date(Date.UTC(year - 1, 11, 1)).toISOString();

  if (!state.initialImportConfirmed && !confirm) {
    // podgląd przed pierwszym masowym importem – nic nie jest zapisywane
    return json({ preview: await previewSync(ctx.api, data, state, timeMin) });
  }
  try {
    const result = await runSync(ctx.api, data, { ...state, initialImportConfirmed: true }, { budget: 150, timeMin });
    const updated_at = await saveData(ctx.user.id, result.data);
    await saveState(ctx.user.id, result.state);
    return json({ data: result.data, updated_at, summary: result.summary, more: result.more, state: result.state });
  } catch (e) {
    await saveState(ctx.user.id, { ...state, lastError: (e as Error).message });
    return json({ error: (e as Error).message }, 502);
  }
}
