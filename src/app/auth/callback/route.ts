import { NextResponse, type NextRequest } from "next/server";
import { userClient } from "@/lib/server/supabase";

/** Powrót z logowania Google przez Supabase Auth (wymiana kodu na sesję). */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    const sb = await userClient();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL(`/ustawienia?login=error#integracje`, req.url));
  }
  return NextResponse.redirect(new URL("/", req.url));
}
