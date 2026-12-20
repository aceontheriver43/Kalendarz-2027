import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, saveTokens } from "@/lib/server/google";
import { currentUser } from "@/lib/server/supabase";

export async function GET(req: NextRequest) {
  const back = (q: string) => {
    const res = NextResponse.redirect(new URL(`/ustawienia?google=${q}#integracje`, req.url));
    res.cookies.delete({ name: "g_oauth_state", path: "/api/google" });
    return res;
  };
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (req.nextUrl.searchParams.get("error")) return back("denied");
  if (!code || !state || state !== req.cookies.get("g_oauth_state")?.value) return back("invalid-state");
  const user = await currentUser();
  if (!user) return back("login-required");
  try {
    const t = await exchangeCode(code, req.nextUrl.origin);
    if (!t.refresh_token) return back("no-refresh-token");
    let email: string | undefined;
    if (t.id_token) {
      try { email = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString()).email; } catch { /* brak e-maila */ }
    }
    await saveTokens(user.id, t.refresh_token, t.scope, email);
    return back("connected");
  } catch (e) {
    console.error("Google callback", e);
    return back("error");
  }
}
