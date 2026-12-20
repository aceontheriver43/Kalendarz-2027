"use client";

import type { User } from "@supabase/supabase-js";
import { useEffect } from "react";
import { create } from "zustand";
import { selectData, useApp } from "@/store/useApp";
import type { AppData } from "../types";
import { cloudConfigured, supabase } from "./client";
import { mergeData } from "./merge";

type Status = "idle" | "syncing" | "ok" | "error";

interface SyncState {
  configured: boolean;
  user: User | null;
  status: Status;
  error?: string;
  lastSync?: string;
  google: { connected: boolean; email?: string; lastSync?: string; error?: string };
}

export const useSyncStore = create<SyncState>(() => ({ configured: cloudConfigured, user: null, status: "idle", google: { connected: false } }));

const LS_BASE = "mylife-cloud-base"; // updated_at ostatnio znanej wersji w chmurze
let applyingRemote = false;
const LS_DIRTY = "mylife-cloud-dirty"; // lokalne zmiany jeszcze niewysłane do chmury
const isDirty = () => localStorage.getItem(LS_DIRTY) === "1";
let pushTimer: ReturnType<typeof setTimeout> | null = null;

/** Pobiera dokument z chmury i łączy z danymi lokalnymi. */
export async function pullAndMerge() {
  const sb = supabase();
  const user = useSyncStore.getState().user;
  if (!sb || !user) return;
  useSyncStore.setState({ status: "syncing" });
  const { data, error } = await sb.from("user_data").select("data, updated_at").eq("user_id", user.id).maybeSingle();
  if (error) return useSyncStore.setState({ status: "error", error: error.message });
  const local = selectData(useApp.getState());
  const base = localStorage.getItem(LS_BASE);
  if (data?.data) {
    const remoteNewer = !base || data.updated_at > base;
    if (remoteNewer) {
      applyingRemote = true;
      // brak niewysłanych zmian -> chmura jest źródłem prawdy (z usunięciami); inaczej łączymy po updatedAt
      const remote = data.data as AppData;
      useApp.setState(isDirty() ? mergeData(local, remote, true) : { ...remote, googleDeletes: remote.googleDeletes ?? [] });
      applyingRemote = false;
      localStorage.setItem(LS_BASE, data.updated_at);
    }
  }
  await push();
}

export async function push() {
  const sb = supabase();
  const user = useSyncStore.getState().user;
  if (!sb || !user) return;
  useSyncStore.setState({ status: "syncing" });
  const payload = selectData(useApp.getState());
  const updated_at = new Date().toISOString();
  const pushedState = useApp.getState();
  const { error } = await sb.from("user_data").upsert({ user_id: user.id, data: payload, updated_at });
  if (error) return useSyncStore.setState({ status: "error", error: error.message });
  localStorage.setItem(LS_BASE, updated_at);
  if (useApp.getState().events === pushedState.events && useApp.getState().settings === pushedState.settings) localStorage.removeItem(LS_DIRTY);
  useSyncStore.setState({ status: "ok", error: undefined, lastSync: updated_at });
}

/** Inicjalizacja: sesja, nasłuch zmian lokalnych (debounce) i odświeżanie przy powrocie do karty. */
export function useSyncBootstrap() {
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => {
      useSyncStore.setState({ user: data.user });
      if (data.user) pullAndMerge();
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      const prev = useSyncStore.getState().user;
      useSyncStore.setState({ user: session?.user ?? null });
      if (session?.user && session.user.id !== prev?.id) pullAndMerge();
    });
    const unsub = useApp.subscribe((s, p) => {
      if (applyingRemote || !useSyncStore.getState().user) return;
      if (s.events === p.events && s.races === p.races && s.tasks === p.tasks && s.goals === p.goals && s.settings === p.settings && s.categories === p.categories && s.workSchedule === p.workSchedule && s.trainingPlan === p.trainingPlan) return;
      localStorage.setItem(LS_DIRTY, "1");
      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(push, 1500);
    });
    const onFocus = () => document.visibilityState === "visible" && pullAndMerge();
    document.addEventListener("visibilitychange", onFocus);
    const interval = setInterval(pullAndMerge, 5 * 60 * 1000);
    return () => { sub.subscription.unsubscribe(); unsub(); document.removeEventListener("visibilitychange", onFocus); clearInterval(interval); };
  }, []);
}

export async function signInWithGoogle() {
  const sb = supabase();
  if (!sb) return;
  await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback` } });
}

export async function signOut() {
  await supabase()?.auth.signOut();
  useSyncStore.setState({ user: null, status: "idle" });
}

export const useSync = () => useSyncStore();

// ---------------- Google Calendar ----------------

export interface GooglePreview { toGoogle: Record<string, number>; fromGoogle: Record<string, number>; updates: number; removals: number }

/** Uruchamia synchronizację z Google (w pętli, aż wszystkie operacje zostaną wysłane). */
export async function syncGoogle(confirm = false): Promise<{ preview?: GooglePreview; error?: string; summary?: Record<string, number> }> {
  const s = useSyncStore.getState();
  if (!s.user) return { error: "Zaloguj się" };
  await push();
  const startTs = new Date().toISOString();
  const total: Record<string, number> = {};
  for (let i = 0; i < 20; i++) {
    useSyncStore.setState({ status: "syncing" });
    const r = await fetch("/api/google/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm }) });
    const body = await r.json();
    if (!r.ok) {
      useSyncStore.setState({ status: "error", google: { ...useSyncStore.getState().google, error: body.error, connected: !body.reconnect && useSyncStore.getState().google.connected } });
      return { error: body.error };
    }
    if (body.preview) { useSyncStore.setState({ status: "ok" }); return { preview: body.preview }; }
    applyingRemote = true;
    // serwer jest źródłem prawdy; zachowujemy tylko zmiany lokalne wykonane w trakcie synchronizacji
    const server = body.data as AppData;
    const local = useApp.getState().events;
    const serverIds = new Map(server.events.map((e) => [e.id, e]));
    const recent = local.filter((e) => e.updatedAt > startTs && (!serverIds.has(e.id) || e.updatedAt > serverIds.get(e.id)!.updatedAt));
    const recentIds = new Set(recent.map((e) => e.id));
    useApp.setState({ events: [...server.events.filter((e) => !recentIds.has(e.id)), ...recent], googleDeletes: server.googleDeletes ?? [] });
    applyingRemote = false;
    localStorage.setItem(LS_BASE, body.updated_at);
    for (const [k, v] of Object.entries(body.summary as Record<string, number>)) total[k] = (total[k] ?? 0) + v;
    useSyncStore.setState({ status: "ok", lastSync: body.updated_at, google: { ...useSyncStore.getState().google, connected: true, lastSync: body.state.lastSync, error: undefined } });
    if (!body.more) break;
  }
  return { summary: total };
}

/** Automatyczna synchronizacja z Google co 10 min (gdy aplikacja jest otwarta) i po powrocie do karty. */
export function useGoogleAutoSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    const run = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try { await syncGoogle(false); } finally { busy = false; }
    };
    const t = setInterval(run, 10 * 60 * 1000);
    document.addEventListener("visibilitychange", run);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", run); };
  }, [enabled]);
}
