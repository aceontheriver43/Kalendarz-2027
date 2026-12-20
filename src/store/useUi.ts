"use client";

import { create } from "zustand";
import type { CalEvent } from "@/lib/types";

interface Toast { id: number; text: string; action?: { label: string; run: () => void } }

interface UiState {
  dialog: { open: boolean; eventId?: string; defaults?: Partial<CalEvent> };
  openNew: (defaults?: Partial<CalEvent>) => void;
  openEdit: (id: string) => void;
  close: () => void;
  toasts: Toast[];
  toast: (text: string, action?: Toast["action"]) => void;
  dismissToast: (id: number) => void;
  search: string;
  setSearch: (s: string) => void;
}

export const useUi = create<UiState>((set, get) => ({
  dialog: { open: false },
  openNew: (defaults) => set({ dialog: { open: true, defaults } }),
  openEdit: (id) => set({ dialog: { open: true, eventId: id } }),
  close: () => set({ dialog: { open: false } }),
  toasts: [],
  toast: (text, action) => {
    const id = Date.now() + Math.random();
    set({ toasts: [...get().toasts, { id, text, action }] });
    setTimeout(() => get().dismissToast(id), 5000);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  search: "",
  setSearch: (search) => set({ search }),
}));
