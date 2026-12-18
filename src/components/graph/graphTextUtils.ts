import i18n from "@/i18n";
import type { RunEdgeSummary, RunScreenSummary } from "@/types";

export function normalizeGraphActionDetail(e: RunEdgeSummary): unknown {
  const d = (e.action_details_json ?? null) as Record<string, unknown> | null;
  if (!d) return undefined;
  const code = (e.action_type ?? "").trim().toLowerCase();
  const el =
    (typeof d.label === "string" && d.label.trim()) ||
    (typeof d.element_label === "string" && d.element_label.trim()) ||
    (typeof d.element === "string" && d.element.trim()) ||
    (typeof d.target_label === "string" && d.target_label.trim()) ||
    (typeof d.target_test_id === "string" && d.target_test_id.trim()) ||
    (typeof d.target === "string" && d.target.trim()) ||
    "";
  const val =
    (typeof d.value === "string" && d.value.trim()) ||
    (typeof d.input_text === "string" && d.input_text.trim()) ||
    (typeof d.text === "string" && d.text.trim()) ||
    "";
  if ((code === "input" || code === "type") && val) {
    return { ...d, label: val };
  }
  return { ...d, label: el || val };
}

export function formatGraphEdgeLabel(
  e: RunEdgeSummary,
  formatAction?: (actionType?: string | null, actionDetail?: unknown) => string,
): string {
  if (formatAction) {
    const full = formatAction(e.action_type, normalizeGraphActionDetail(e));
    return full.length > 34 ? `${full.slice(0, 33)}…` : full;
  }
  const d = (e.action_details_json ?? {}) as Record<string, unknown>;
  const rawEl = String(d.element ?? d.target_label ?? d.target_test_id ?? "").trim();
  const rawVal = String(d.value ?? d.input_text ?? "").trim();
  const short = (s: string, n = 22) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const at = e.action_type.toLowerCase();
  if (at === "input") {
    if (rawVal) {
      return i18n.t("graphText.inputValue", {
        val: short(rawVal),
        defaultValue: `Ввод: «${short(rawVal)}»`,
      });
    }
    if (rawEl) {
      return i18n.t("graphText.inputValue", {
        val: short(rawEl),
        defaultValue: `Ввод: «${short(rawEl)}»`,
      });
    }
    return i18n.t("graphText.textInput", { defaultValue: "Ввод текста" });
  }
  if (at === "tap") {
    return rawEl
      ? i18n.t("graphText.tapOn", {
          el: short(rawEl),
          defaultValue: `Нажатие на «${short(rawEl)}»`,
        })
      : i18n.t("graphText.tap", { defaultValue: "Нажатие" });
  }
  if (at === "back") {
    return i18n.t("graphText.back", { defaultValue: "Назад" });
  }
  if (at === "swipe") {
    return i18n.t("graphText.swipe", { defaultValue: "Свайп" });
  }
  return rawEl ? short(rawEl) : e.action_type;
}

export interface ScreenNameLike {
  screen_id_hash: string;
  name?: string | null;
}

export function buildDisambiguatedScreenNames(
  screens: readonly ScreenNameLike[] | RunScreenSummary[],
  options?: { untitledFallback?: string; variantPrefix?: string },
): Map<string, string> {
  const untitled =
    options?.untitledFallback ??
    i18n.t("runProgress.untitledScreen", { defaultValue: "Без названия" });
  const variantPrefix = options?.variantPrefix ?? "#";
  const counts = new Map<string, number>();
  for (const s of screens) {
    const base = (s.name || untitled).trim() || untitled;
    counts.set(base, (counts.get(base) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const s of screens) {
    const base = (s.name || untitled).trim() || untitled;
    if ((counts.get(base) ?? 0) > 1) {
      const idx = (seen.get(base) ?? 0) + 1;
      seen.set(base, idx);
      out.set(s.screen_id_hash, `${base} · ${variantPrefix}${idx}`);
    } else {
      out.set(s.screen_id_hash, base);
    }
  }
  return out;
}
