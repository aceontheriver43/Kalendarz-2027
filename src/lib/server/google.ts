import "server-only";
import { adminClient } from "./supabase";
import { decrypt, encrypt } from "./crypto";
import type { GoogleApi, GEvent, GCalendar } from "../gsync";

/**
 * Minimalny zakres uprawnień:
 *  - calendar.app.created – tworzenie i pełne zarządzanie WYŁĄCZNIE kalendarzami utworzonymi przez aplikację (MY LIFE – …),
 *  - calendar.calendarlist.readonly – lista Twoich kalendarzy (do wyboru),
 *  - calendar.events.readonly – odczyt wydarzeń z wybranych kalendarzy (bez prawa ich zmiany).
 */
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.events.readonly",
];

const CLIENT_ID = () => process.env.GOOGLE_CLIENT_ID!;
const CLIENT_SECRET = () => process.env.GOOGLE_CLIENT_SECRET!;
export const redirectUri = (origin: string) => `${process.env.NEXT_PUBLIC_SITE_URL ?? origin}/api/google/callback`;

export function authUrl(origin: string, state: string) {
  const p = new URLSearchParams({
    client_id: CLIENT_ID(),
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

export async function exchangeCode(code: string, origin: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: CLIENT_ID(), client_secret: CLIENT_SECRET(), redirect_uri: redirectUri(origin), grant_type: "authorization_code" }),
  });
  if (!r.ok) throw new Error(`Google token: ${r.status} ${await r.text()}`);
  return (await r.json()) as { access_token: string; refresh_token?: string; scope: string; id_token?: string; expires_in: number };
}

export async function saveTokens(userId: string, refreshToken: string, scope: string, email?: string) {
  const { error } = await adminClient().from("google_tokens").upsert({
    user_id: userId, refresh_token_enc: encrypt(refreshToken), scope, email, updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function loadTokens(userId: string) {
  const { data } = await adminClient().from("google_tokens").select("refresh_token_enc, scope, email").eq("user_id", userId).maybeSingle();
  if (!data) return null;
  return { refreshToken: decrypt(data.refresh_token_enc), scope: data.scope as string, email: data.email as string | undefined };
}

export async function deleteTokens(userId: string) {
  const t = await loadTokens(userId);
  if (t) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t.refreshToken)}`, { method: "POST" }).catch(() => {});
  await adminClient().from("google_tokens").delete().eq("user_id", userId);
}

export async function accessToken(refreshToken: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: CLIENT_ID(), client_secret: CLIENT_SECRET(), grant_type: "refresh_token" }),
  });
  if (!r.ok) {
    const body = await r.text();
    if (body.includes("invalid_grant")) throw new Error("RECONNECT: dostęp Google wygasł lub został odwołany – połącz konto ponownie.");
    throw new Error(`Google refresh: ${r.status} ${body}`);
  }
  return ((await r.json()) as { access_token: string }).access_token;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Implementacja interfejsu GoogleApi na REST API Google Calendar v3 (z ponawianiem przy limitach). */
export function calendarApi(token: string): GoogleApi {
  const base = "https://www.googleapis.com/calendar/v3";
  async function call<T>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if ((r.status === 429 || r.status === 403 || r.status >= 500) && attempt < 4) {
      const text = await r.clone().text();
      if (r.status !== 403 || /rateLimit|userRateLimit|quota/i.test(text)) {
        await sleep(500 * 2 ** attempt + Math.random() * 300);
        return call(method, path, body, attempt + 1);
      }
    }
    if (r.status === 204) return undefined as T;
    if (!r.ok) {
      const err = new Error(`Google API ${method} ${path}: ${r.status} ${await r.text()}`) as Error & { status?: number };
      err.status = r.status;
      throw err;
    }
    return (await r.json()) as T;
  }
  const enc = encodeURIComponent;
  return {
    async listCalendars() {
      const out: GCalendar[] = [];
      let pageToken: string | undefined;
      do {
        const r = await call<{ items: GCalendar[]; nextPageToken?: string }>("GET", `/users/me/calendarList?maxResults=250${pageToken ? `&pageToken=${pageToken}` : ""}`);
        out.push(...r.items);
        pageToken = r.nextPageToken;
      } while (pageToken);
      return out;
    },
    async createCalendar(summary) {
      return call<GCalendar>("POST", `/calendars`, { summary, timeZone: "Europe/Warsaw", description: "Kalendarz utworzony przez MY LIFE – Personal Dashboard" });
    },
    async listEvents(calendarId, opts) {
      const items: GEvent[] = [];
      let pageToken: string | undefined;
      let nextSyncToken: string | undefined;
      do {
        const p = new URLSearchParams({ singleEvents: "true", maxResults: "2500", showDeleted: "true" });
        if (opts.syncToken) p.set("syncToken", opts.syncToken);
        else if (opts.timeMin) p.set("timeMin", opts.timeMin);
        if (pageToken) p.set("pageToken", pageToken);
        try {
          const r = await call<{ items: GEvent[]; nextPageToken?: string; nextSyncToken?: string }>("GET", `/calendars/${enc(calendarId)}/events?${p}`);
          items.push(...r.items);
          pageToken = r.nextPageToken;
          nextSyncToken = r.nextSyncToken;
        } catch (e) {
          if ((e as { status?: number }).status === 410) return { items: [], nextSyncToken: undefined, expired: true };
          throw e;
        }
      } while (pageToken);
      return { items, nextSyncToken, expired: false };
    },
    insertEvent: (calendarId, ev) => call<GEvent>("POST", `/calendars/${enc(calendarId)}/events`, ev),
    patchEvent: (calendarId, id, ev) => call<GEvent>("PATCH", `/calendars/${enc(calendarId)}/events/${enc(id)}`, ev),
    async deleteEvent(calendarId, id) {
      try {
        await call("DELETE", `/calendars/${enc(calendarId)}/events/${enc(id)}`);
      } catch (e) {
        const s = (e as { status?: number }).status;
        if (s !== 404 && s !== 410) throw e; // już usunięte
      }
    },
  };
}
