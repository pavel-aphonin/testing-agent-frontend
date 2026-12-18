/**
 * Strip trailing parenthetical clarification (e.g. "Только AI (LLM на каждом шаге)" -> "Только AI")
 * for compact tag/badge display while remaining 100% bound to the dictionary entry's name.
 */
export function compactDictLabel(fullLabel: string | null | undefined): string {
  const raw = (fullLabel ?? "").trim();
  if (!raw) return "";
  return raw.replace(/\s*\([^)]*\)\s*$/, "").trim() || raw;
}

/**
 * Format byte sizes consistently using binary 1024 units across all pages in RU / EN.
 */
export function formatBytes(
  bytes: number | null | undefined,
  lang: string = "ru",
): string {
  if (bytes == null || Number.isNaN(bytes) || bytes < 0) return "—";
  const isEn = lang.toLowerCase().startsWith("en");
  const units = isEn ? ["B", "KB", "MB", "GB", "TB"] : ["Б", "КБ", "МБ", "ГБ", "ТБ"];
  if (bytes < 1024) return `${bytes} ${units[0]}`;
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  const decimals = val >= 100 || idx <= 1 ? 0 : 1;
  return `${val.toFixed(decimals)} ${units[idx]}`;
}
