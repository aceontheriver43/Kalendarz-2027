"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const cloudConfigured = !!(url && anon);

let client: SupabaseClient | null = null;
/** Klient Supabase w przeglądarce (tylko klucz publiczny „anon”; dostęp chroniony przez RLS). */
export function supabase(): SupabaseClient | null {
  if (!cloudConfigured) return null;
  if (!client) client = createBrowserClient(url!, anon!);
  return client;
}
