import { json, saveState } from "@/lib/server/context";
import { emptySyncState } from "@/lib/gsync";
import { deleteTokens } from "@/lib/server/google";
import { currentUser } from "@/lib/server/supabase";

export async function POST() {
  const user = await currentUser();
  if (!user) return json({ error: "Zaloguj się." }, 401);
  await deleteTokens(user.id);
  await saveState(user.id, emptySyncState());
  return json({ ok: true });
}
