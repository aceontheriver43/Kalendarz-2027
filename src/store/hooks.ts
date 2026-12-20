"use client";

import { useShallow } from "zustand/react/shallow";
import { selectData, useApp } from "./useApp";
import { useUi } from "./useUi";

export const useData = () => useApp(useShallow(selectData));

export const useCategory = () => {
  const cats = useApp((s) => s.categories);
  return (id: string) => cats.find((c) => c.id === id) ?? { id, name: id, color: "#6b7280", visible: true };
};

/** Cofnięcie ostatniej operacji z komunikatem. */
export const useUndo = () => {
  const undo = useApp((s) => s.undo);
  const toast = useUi((s) => s.toast);
  return () => {
    const label = undo();
    toast(label ? `Cofnięto: ${label}` : "Brak operacji do cofnięcia");
  };
};

/** Wykonuje akcję i pokazuje toast z przyciskiem „Cofnij”. */
export const useWithUndo = () => {
  const toast = useUi((s) => s.toast);
  const undo = useApp((s) => s.undo);
  return (text: string, fn: () => void) => {
    fn();
    toast(text, { label: "Cofnij", run: () => undo() });
  };
};
