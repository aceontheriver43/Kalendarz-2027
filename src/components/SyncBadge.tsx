"use client";

import { Cloud, CloudOff } from "lucide-react";
import Link from "next/link";
import { useSync } from "@/lib/cloud/useSync";

/** Status synchronizacji (chmura + Google Calendar). */
export function SyncBadge() {
  const { configured, user, status, lastSync } = useSync();
  if (!configured) {
    return (
      <Link href="/ustawienia#integracje" className="chip border border-border text-subtle hover:text-fg" title="Dane zapisywane lokalnie w przeglądarce">
        <CloudOff size={13} /> <span className="hidden sm:inline">Tylko to urządzenie</span>
      </Link>
    );
  }
  if (!user) {
    return <Link href="/ustawienia#integracje" className="chip border border-amber-400 text-amber-600"><CloudOff size={13} /> Zaloguj się</Link>;
  }
  const color = status === "error" ? "text-red-600 border-red-300" : status === "syncing" ? "text-accent border-accent/40" : "text-green-600 border-green-300";
  return (
    <Link href="/ustawienia#integracje" className={`chip border ${color}`} title={lastSync ? `Ostatnia synchronizacja: ${new Date(lastSync).toLocaleString("pl-PL")}` : ""}>
      <Cloud size={13} /> <span className="hidden sm:inline">{status === "syncing" ? "Synchronizacja…" : status === "error" ? "Błąd synchronizacji" : "Zsynchronizowano"}</span>
    </Link>
  );
}
