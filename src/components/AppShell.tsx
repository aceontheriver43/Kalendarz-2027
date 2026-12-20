"use client";

import {
  BarChart3, Briefcase, CalendarDays, CheckSquare, Footprints, GraduationCap, LayoutDashboard, Menu, Moon, Plus, Settings, Sun, Target, Trophy, Undo2, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "@/store/useApp";
import { useUi } from "@/store/useUi";
import { useUndo } from "@/store/hooks";
import { useSyncBootstrap } from "@/lib/cloud/useSync";
import { EventDialog } from "./EventDialog";
import { SyncBadge } from "./SyncBadge";
import { cx } from "./ui";

export const NAV = [
  { href: "/", label: "Dashboard", short: "Start", icon: LayoutDashboard },
  { href: "/kalendarz", label: "Kalendarz", icon: CalendarDays },
  { href: "/sport", label: "Sport i treningi", short: "Sport", icon: Footprints },
  { href: "/zawody", label: "Zawody", icon: Trophy },
  { href: "/mba", label: "MBA", icon: GraduationCap },
  { href: "/praca", label: "Praca", icon: Briefcase },
  { href: "/zadania", label: "Zadania", icon: CheckSquare },
  { href: "/cele", label: "Cele", icon: Target },
  { href: "/statystyki", label: "Statystyki", icon: BarChart3 },
  { href: "/ustawienia", label: "Ustawienia", icon: Settings },
];

function useTheme() {
  const theme = useApp((s) => s.settings.theme);
  const setSettings = useApp((s) => s.setSettings);
  useEffect(() => {
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  return { toggle: () => setSettings({ theme: isDark ? "light" : "dark" }), isDark };
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const hydrated = useApp((s) => s.hydrated);
  const openNew = useUi((s) => s.openNew);
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  const undo = useUndo();
  const { toggle, isDark } = useTheme();
  const [more, setMore] = useState(false);
  useSyncBootstrap();

  useEffect(() => {
    // po wczytaniu danych z pamięci przeglądarki: uzupełnij dane początkowe i pokaż aplikację
    const init = () => {
      useApp.getState().ensureSeeded();
      useApp.setState({ hydrated: true });
    };
    if (useApp.persist.hasHydrated()) init();
    const unsub = useApp.persist.onFinishHydration(init);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    return unsub;
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input,textarea,select,[contenteditable]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
      else if (e.key === "n" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openNew(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [undo, openNew]);

  useEffect(() => setMore(false), [path]);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className="min-h-screen">
      {/* Panel boczny – komputer */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-surface px-3 py-4 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-2 px-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-sm font-bold text-white">ML</span>
          <span className="font-semibold tracking-tight">MY LIFE <span className="text-subtle">2027</span></span>
        </Link>
        <nav className="flex-1 space-y-0.5">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cx("flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors", active(n.href) ? "bg-muted font-medium text-fg" : "text-subtle hover:bg-muted hover:text-fg")}>
              <n.icon size={17} /> {n.label}
            </Link>
          ))}
        </nav>
        <button className="btn-primary w-full" onClick={() => openNew()}><Plus size={16} /> Dodaj wydarzenie</button>
      </aside>

      {/* Górny pasek */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-bg/80 px-4 backdrop-blur lg:ml-60" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <Link href="/" className="flex items-center gap-2 lg:hidden">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-xs font-bold text-white">ML</span>
        </Link>
        <div className="flex-1" />
        <SyncBadge />
        <button className="btn-ghost p-2" onClick={undo} title="Cofnij (Ctrl+Z)" aria-label="Cofnij"><Undo2 size={18} /></button>
        <button className="btn-ghost p-2" onClick={toggle} title="Motyw" aria-label="Przełącz motyw">{isDark ? <Sun size={18} /> : <Moon size={18} />}</button>
        <button className="btn-primary hidden sm:inline-flex lg:hidden" onClick={() => openNew()}><Plus size={16} /> Dodaj</button>
      </header>

      <main className="px-4 pb-28 pt-5 lg:ml-60 lg:px-8 lg:pb-10">
        <div className="mx-auto max-w-7xl">{hydrated ? children : <Loading />}</div>
      </main>

      {/* Dolny pasek – telefon */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {[NAV[0], NAV[1]].map((n) => <MobileLink key={n.href} {...n} label={n.short ?? n.label} active={active(n.href)} />)}
        <button onClick={() => openNew()} className="flex flex-col items-center justify-center py-2" aria-label="Dodaj">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent text-white shadow-lg"><Plus size={22} /></span>
        </button>
        <MobileLink {...NAV[2]} label="Sport" active={active("/sport")} />
        <button onClick={() => setMore(true)} className={cx("flex flex-col items-center justify-center gap-0.5 py-2 text-[11px]", more ? "text-accent" : "text-subtle")}>
          <Menu size={20} /> Więcej
        </button>
      </nav>

      {more && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMore(false)}>
          <div className="animate-in absolute inset-x-0 bottom-0 rounded-t-2xl bg-surface p-4 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><span className="font-semibold">Więcej</span><button className="btn-ghost p-1" onClick={() => setMore(false)}><X size={18} /></button></div>
            <div className="grid grid-cols-3 gap-2">
              {NAV.slice(3).map((n) => (
                <Link key={n.href} href={n.href} className="flex flex-col items-center gap-1.5 rounded-xl border border-border p-3 text-xs">
                  <n.icon size={20} /> {n.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <EventDialog />

      <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2 lg:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} className="animate-in flex items-center gap-3 rounded-lg bg-fg px-4 py-2.5 text-sm text-bg shadow-lg">
            {t.text}
            {t.action && <button className="font-semibold underline" onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

function MobileLink({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Plus; active: boolean }) {
  return (
    <Link href={href} className={cx("flex flex-col items-center justify-center gap-0.5 py-2 text-[11px]", active ? "text-accent" : "text-subtle")}>
      <Icon size={20} /> {label}
    </Link>
  );
}

function Loading() {
  return <div className="grid h-64 place-items-center text-sm text-subtle">Wczytywanie danych…</div>;
}
