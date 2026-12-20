import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!;

/** Klucz serwisowy: nazwa klasyczna albo ta ustawiana przez integrację Supabase–Vercel. */
export const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

/** Klient działający w imieniu zalogowanego użytkownika (ciasteczka sesji Supabase). */
export async function userClient() {
  const store = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* wywołanie z komponentu serwerowego – ignorujemy */
        }
      },
    },
  });
}

export async function currentUser() {
  const sb = await userClient();
  const { data } = await sb.auth.getUser();
  return data.user;
}

/** Klient z kluczem serwisowym – TYLKO po stronie serwera (tokeny Google). */
export function adminClient() {
  const key = serviceKey();
  if (!key) throw new Error("Brak SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY");
  return createClient(url, key, { auth: { persistSession: false } });
}
