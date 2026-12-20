import { json, loadState, serverConfigured } from "@/lib/server/context";
import { loadTokens } from "@/lib/server/google";
import { currentUser } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!serverConfigured()) return json({ configured: false });
  const user = await currentUser();
  if (!user) return json({ configured: true, user: false });
  const tokens = await loadTokens(user.id).catch(() => null);
  const state = await loadState(user.id);
  return json({ configured: true, user: true, connected: !!tokens, email: tokens?.email, state });
}
