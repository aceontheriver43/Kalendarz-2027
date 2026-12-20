import "server-only";
import { NextResponse } from "next/server";
import { emptySyncState, type SyncState } from "../gsync";
import type { AppData } from "../types";
import { accessToken, calendarApi, loadTokens } from "./google";
import { adminClient, currentUser } from "./supabase";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export function serverConfigured() {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.TOKEN_ENCRYPTION_KEY);
}

export async function loadState(userId: string): Promise<SyncState> {
  const { data } = await adminClient().from("google_sync").select("state").eq("user_id", userId).maybeSingle();
  return { ...emptySyncState(), ...(data?.state ?? {}) };
}

export async function saveState(userId: string, state: SyncState) {
  const { error } = await adminClient().from("google_sync").upsert({ user_id: userId, state, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function loadData(userId: string): Promise<{ data: AppData | null; updated_at?: string }> {
  const { data } = await adminClient().from("user_data").select("data, updated_at").eq("user_id", userId).maybeSingle();
  return { data: (data?.data as AppData) ?? null, updated_at: data?.updated_at };
}

export async function saveData(userId: string, data: AppData) {
  const updated_at = new Date().toISOString();
  const { error } = await adminClient().from("user_data").upsert({ user_id: userId, data, updated_at });
  if (error) throw new Error(error.message);
  return updated_at;
}

/** Zalogowany użytkownik + klient Google API (albo odpowiedź z błędem). */
export async function googleContext() {
  if (!serverConfigured()) return { error: json({ error: "Integracja nie jest skonfigurowana na serwerze (zmienne środowiskowe)." }, 501) };
  const user = await currentUser();
  if (!user) return { error: json({ error: "Zaloguj się." }, 401) };
  const tokens = await loadTokens(user.id);
  if (!tokens) return { error: json({ error: "Połącz konto Google.", reconnect: true }, 409) };
  try {
    const api = calendarApi(await accessToken(tokens.refreshToken));
    return { user, api, tokens };
  } catch (e) {
    const msg = (e as Error).message;
    return { error: json({ error: msg.replace("RECONNECT: ", ""), reconnect: msg.startsWith("RECONNECT") }, 409) };
  }
}
