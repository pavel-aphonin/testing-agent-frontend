/**
 * PER-39: derive per-node visual overrides for the StateGraph data
 * overlays. Each function accepts the source data and returns a
 * Map<screen_id_hash, NodeOverlayStyle> the renderers consume.
 *
 * Kept side-effect-free + dependency-free so tests / storybook can
 * exercise the colour rules without spinning up a full graph.
 */

import type { DefectRead } from "@/api/defects";
import type { RunDiffPayload } from "@/api/runs";
import type {
  NodeOverlayStyle,
  RunEdgeSummary,
  RunScreenSummary,
} from "@/types";

/** AntD-aligned palette so overlays look at home next to the rest of
 *  the UI. Colours roughly map to the priority-Tag colours used in
 *  DefectsPanel. */
const PRIORITY_COLOR: Record<string, string> = {
  urgent: "#cf1322", // red-7
  high: "#fa8c16", // orange-6
  medium: "#faad14", // gold-6
  low: "#bfbfbf", // gray-6
  P0: "#cf1322",
  P1: "#fa8c16",
  P2: "#faad14",
  P3: "#bfbfbf",
};

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  P0: 0,
  P1: 1,
  P2: 2,
  P3: 3,
};

export interface DefectAggregate {
  total: number;
  /** Most critical priority code present (lowest sort_order wins). */
  worst: string;
  worstColor: string;
  worstOrder: number;
  byPriority: Record<string, number>;
}

/** Group defects by screen using dynamic dictionary priority sort_order + color. */
export function aggregateDefectsByScreen(
  defects: DefectRead[],
): Map<string, DefectAggregate> {
  const out = new Map<string, DefectAggregate>();
  for (const d of defects) {
    if (!d.screen_id_hash) continue;
    const prev = out.get(d.screen_id_hash);
    const code = d.priority_ref?.code ?? d.priority;
    const order = d.priority_ref?.sort_order ?? PRIORITY_RANK[code] ?? 99;
    const color = d.priority_ref?.color ?? PRIORITY_COLOR[code] ?? "#cf1322";
    const byPriority = { ...(prev?.byPriority ?? {}) };
    byPriority[code] = (byPriority[code] ?? 0) + 1;
    const isWorse = !prev || order < prev.worstOrder;
    out.set(d.screen_id_hash, {
      total: (prev?.total ?? 0) + 1,
      worst: isWorse ? code : prev.worst,
      worstColor: isWorse ? color : prev.worstColor,
      worstOrder: isWorse ? order : prev.worstOrder,
      byPriority,
    });
  }
  return out;
}

const PRESET_COLOR_HEX: Record<string, string> = {
  red: "#cf1322",
  error: "#cf1322",
  volcano: "#d4380d",
  orange: "#fa8c16",
  warning: "#fa8c16",
  gold: "#faad14",
  yellow: "#faad14",
  lime: "#7cb305",
  green: "#52c41a",
  success: "#52c41a",
  cyan: "#13c2c2",
  blue: "#1677ff",
  processing: "#1677ff",
  geekblue: "#2f54eb",
  purple: "#722ed1",
  magenta: "#eb2f96",
  pink: "#eb2f96",
  gray: "#8c8c8c",
  grey: "#8c8c8c",
  default: "#8c8c8c",
};

/** Resolve #RRGGBB, #RGB, or preset color name into canonical #rrggbb hex. */
export function resolveOverlayHex(
  color: string | null | undefined,
  fallback = "#cf1322",
): string {
  if (!color) return fallback;
  const trimmed = color.trim().toLowerCase();
  if (PRESET_COLOR_HEX[trimmed]) return PRESET_COLOR_HEX[trimmed]!;
  const m6 = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (m6) return `#${m6[1]}`;
  const m3 = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (m3) {
    const [r, g, b] = m3[1]!.split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = resolveOverlayHex(hex, "#ffffff").slice(1);
  const n = parseInt(clean, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/**
 * Compute WCAG 2.2 AA high-contrast badge foreground color:
 * `#111113` on light amber/orange/gray fills, `#ffffff` on dark red/green/blue fills.
 */
export function getAccessibleBadgeTextColor(
  bgColor: string | null | undefined,
): "#111113" | "#ffffff" {
  const [r, g, b] = parseHexRgb(resolveOverlayHex(bgColor, "#cf1322"));
  const toLinear = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  const whiteContrast = 1.05 / (lum + 0.05);
  const darkContrast = (lum + 0.05) / 0.0556;
  return whiteContrast >= darkContrast ? "#ffffff" : "#111113";
}

/** Defects overlay — colour the node by the dictionary colour of its worst
 *  defect, badge with total count. */
export function defectsOverlay(
  defects: DefectRead[],
): Map<string, NodeOverlayStyle> {
  const agg = aggregateDefectsByScreen(defects);
  const out = new Map<string, NodeOverlayStyle>();
  for (const [hash, a] of agg) {
    const color = resolveOverlayHex(a.worstColor, "#cf1322");
    out.set(hash, {
      borderColor: color,
      bgColor: hexAlpha(color, 0.12),
      badgeText: String(a.total),
      badgeColor: color,
    });
  }
  return out;
}

/** Spec overlay — green if every edge into the screen matched its
 *  RAG snippet, red if any didn't, yellow if data is partial /
 *  mixed. Screens nobody verified stay neutral. */
export function specOverlay(
  edges: RunEdgeSummary[],
): Map<string, NodeOverlayStyle> {
  const verdicts = new Map<string, { matched: number; missed: number }>();
  for (const e of edges) {
    const v = e.rag_verdict_json;
    if (!v) continue;
    const prev = verdicts.get(e.target_screen_hash) ?? { matched: 0, missed: 0 };
    if (v.matched) prev.matched += 1; else prev.missed += 1;
    verdicts.set(e.target_screen_hash, prev);
  }
  const out = new Map<string, NodeOverlayStyle>();
  for (const [hash, v] of verdicts) {
    if (v.missed === 0) {
      out.set(hash, { borderColor: "#52c41a", bgColor: hexAlpha("#52c41a", 0.1) });
    } else if (v.matched === 0) {
      out.set(hash, { borderColor: "#cf1322", bgColor: hexAlpha("#cf1322", 0.1) });
    } else {
      out.set(hash, { borderColor: "#faad14", bgColor: hexAlpha("#faad14", 0.1) });
    }
  }
  return out;
}

/** Visits overlay — heatmap from pale to saturated blue. Normalised
 *  by the run's max visit_count so the contrast stays useful even on
 *  short runs where everything was visited 1–2 times. */
export function visitsOverlay(
  screens: RunScreenSummary[],
): Map<string, NodeOverlayStyle> {
  const max = screens.reduce((m, s) => Math.max(m, s.visit_count ?? 0), 0);
  const out = new Map<string, NodeOverlayStyle>();
  if (max <= 0) return out;
  for (const s of screens) {
    const v = s.visit_count ?? 0;
    if (v <= 0) continue;
    // 0..1 normalised intensity; clamp the floor so 1-visit screens
    // still get a visible tint instead of disappearing into white.
    const t = Math.max(0.15, v / max);
    out.set(s.screen_id_hash, {
      borderColor: "#1677ff",
      bgColor: hexAlpha("#1677ff", t * 0.5),
    });
  }
  return out;
}

/** Diff overlay — green for screens new vs baseline, dashed grey
 *  for screens missing in current. The "removed" screens don't
 *  exist in the current screens[] so RunResults must inject
 *  ghost nodes if it wants to render them; this overlay just
 *  styles the ones it can see. */
export function diffOverlay(
  diff: RunDiffPayload | null | undefined,
): Map<string, NodeOverlayStyle> {
  const out = new Map<string, NodeOverlayStyle>();
  if (!diff) return out;
  for (const s of diff.screens_added) {
    out.set(s.hash, {
      borderColor: "#237804",
      bgColor: hexAlpha("#52c41a", 0.12),
      badgeText: "+",
      badgeColor: "#237804",
    });
  }
  for (const s of diff.screens_removed) {
    out.set(s.hash, {
      borderColor: "#8c8c8c",
      bgColor: hexAlpha("#8c8c8c", 0.16),
      badgeText: "−",
      badgeColor: "#8c8c8c",
    });
  }
  return out;
}

/** Append an alpha channel to a #RRGGBB, #RGB, or preset color name.
 *  Returns rgba() string for ReactFlow / DOM inline styles. */
export function hexAlpha(color: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(color);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/** Blend an overlay bgColor (`rgba(r, g, b, a)`, `#RRGGBB`, `#RGB`, or preset name)
 *  against the theme's solid node surface (`#1f1f1f` in dark, `#ffffff` in light).
 *  Cytoscape.js ignores alpha in `"background-color": "rgba(...)"`, so pre-blending
 *  yields a crisp, readable 12% tint behind `token.colorText` without neon fills. */
export function blendOverlayBg(
  bgOrColor: string | undefined,
  surfaceHex: string,
  fallbackAlpha = 0.12,
): string {
  const [sr, sg, sb] = parseHexRgb(surfaceHex);
  if (!bgOrColor) return resolveOverlayHex(surfaceHex, "#ffffff");

  let r = sr;
  let g = sg;
  let b = sb;
  let a = fallbackAlpha;

  const rgbaMatch =
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(
      bgOrColor.trim(),
    );
  if (rgbaMatch) {
    r = Number(rgbaMatch[1]);
    g = Number(rgbaMatch[2]);
    b = Number(rgbaMatch[3]);
    a = rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1;
  } else {
    [r, g, b] = parseHexRgb(bgOrColor);
  }

  const clampedA = Math.max(0, Math.min(1, a));
  const br = Math.round(r * clampedA + sr * (1 - clampedA));
  const bg = Math.round(g * clampedA + sg * (1 - clampedA));
  const bb = Math.round(b * clampedA + sb * (1 - clampedA));
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");
  return `#${toHex(br)}${toHex(bg)}${toHex(bb)}`;
}
