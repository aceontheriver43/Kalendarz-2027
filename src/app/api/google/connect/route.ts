import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authUrl } from "@/lib/server/google";
import { serverConfigured } from "@/lib/server/context";
import { currentUser } from "@/lib/server/supabase";

export async function GET(req: NextRequest) {
  if (!serverConfigured()) return NextResponse.redirect(new URL("/ustawienia?google=not-configured", req.url));
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/ustawienia?google=login-required", req.url));
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(req.nextUrl.origin, state));
  res.cookies.set("g_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/google" });
  return res;
}
