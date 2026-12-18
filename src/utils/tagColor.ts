import type { TagProps } from "antd";
import type React from "react";

import { useThemeStore } from "@/store/theme";

const ANTD_PRESETS = new Set([
  "default",
  "processing",
  "success",
  "error",
  "warning",
  "magenta",
  "red",
  "volcano",
  "orange",
  "gold",
  "lime",
  "green",
  "cyan",
  "blue",
  "geekblue",
  "purple",
]);

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * Converts a dictionary color string (AntD preset name or `#hex`) into
 * high-contrast, theme-aware `<Tag>` props.
 *
 * Ant Design's `<Tag color="#hex">` applies a solid background with
 * white text (`#fff`), which breaks completely on pastel hex values
 * (e.g. `#f6ffed`, `#fffbe6`) and looks jarring in Dark Mode.
 * Converting hex colors into subtle tinted backgrounds + crisp borders
 * and theme-adapted foreground text gives every tag WCAG-compliant
 * contrast in both Light and Dark themes.
 */
export function resolveTagProps(
  color?: string | null,
  isDark = false,
  extraStyle?: React.CSSProperties,
): Pick<TagProps, "color" | "style"> {
  const raw = (color ?? "").trim();
  if (!raw) {
    return extraStyle ? { style: extraStyle } : {};
  }
  if (ANTD_PRESETS.has(raw.toLowerCase())) {
    return {
      color: raw.toLowerCase(),
      ...(extraStyle ? { style: extraStyle } : {}),
    };
  }
  const rgb = parseHex(raw);
  if (!rgb) {
    return {
      color: raw,
      ...(extraStyle ? { style: extraStyle } : {}),
    };
  }

  const [h, sRaw, lRaw] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const isAchromatic = sRaw < 8;
  const s = isAchromatic ? 0 : Math.max(sRaw, 58);

  if (isDark) {
    const fgL = isAchromatic ? 82 : Math.min(Math.max(lRaw, 68), 80);
    const bgAlpha = isAchromatic ? 0.16 : 0.18;
    const borderAlpha = isAchromatic ? 0.35 : 0.45;
    return {
      style: {
        backgroundColor: `hsla(${h}, ${s}%, 52%, ${bgAlpha})`,
        borderColor: `hsla(${h}, ${s}%, 58%, ${borderAlpha})`,
        color: `hsl(${h}, ${isAchromatic ? 0 : Math.min(s + 10, 92)}%, ${fgL}%)`,
        ...extraStyle,
      },
    };
  }

  const fgL = isAchromatic ? 28 : Math.min(Math.max(lRaw > 65 ? 32 : lRaw - 12, 24), 40);
  const bgAlpha = isAchromatic ? 0.08 : 0.11;
  const borderAlpha = isAchromatic ? 0.28 : 0.36;
  return {
    style: {
      backgroundColor: `hsla(${h}, ${s}%, 48%, ${bgAlpha})`,
      borderColor: `hsla(${h}, ${s}%, 45%, ${borderAlpha})`,
      color: `hsl(${h}, ${isAchromatic ? 0 : s}%, ${fgL}%)`,
      ...extraStyle,
    },
  };
}

export function useTagColorProps() {
  const isDark = useThemeStore((s) => s.resolved === "dark");
  return (color?: string | null, extraStyle?: React.CSSProperties) =>
    resolveTagProps(color, isDark, extraStyle);
}
