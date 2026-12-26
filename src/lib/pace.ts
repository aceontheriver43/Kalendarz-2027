/** Średnie tempo z dystansu i czasu (min/km). */
export function paceFrom(km?: number, min?: number) {
  if (!km || !min) return "";
  const sec = Math.round((min / km) * 60);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
