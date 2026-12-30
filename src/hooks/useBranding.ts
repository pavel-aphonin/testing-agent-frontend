import { useQuery } from "@tanstack/react-query";
import i18next from "i18next";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { brandingAssetUrl, getBranding } from "@/api/branding";
import { getMySettings } from "@/api/settings";
import { useAuthStore } from "@/store/auth";
import type { BrandingRead, ThemeModeTokens, ThemeTokens } from "@/types";

/** Original Markov brand mark red — preserved exclusively for logos and brand marks. */
export { BRAND_MARK_RED } from "@/components/BrandMark";

/** WCAG 2.2 AA compliant interactive primary red (>= 5.1:1 contrast on #FFFFFF). */
export const DEFAULT_PRIMARY = "#D42416";

/**
 * Per-mode defaults — WCAG 2.2 AA contrast tokens + 4-tier surface elevation.
 * Any gap in admin-supplied tokens is filled from here so the UI always has valid,
 * high-contrast colors.
 */
export type DefaultModeTokens = {
  [K in Exclude<
    keyof ThemeModeTokens,
    "sidebarBg" | "sidebarItemHoverBg" | "sidebarItemSelectedBg"
  >]-?: string;
};

export const DEFAULTS: Record<"light" | "dark", DefaultModeTokens> = {
  light: {
    colorPrimary: "#D42416",
    colorLink: "#174EBF",
    colorLinkHover: "#123993",
    colorBgContainer: "#ffffff",
    colorBgLayout: "#f5f5f5",
    colorBgElevated: "#ffffff",
    colorBgSpotlight: "#ffffff",
  },
  dark: {
    colorPrimary: "#E03021",
    colorLink: "#A4C4FF",
    colorLinkHover: "#C3D7FF",
    colorBgContainer: "#19191c",
    colorBgLayout: "#0d0d0f",
    colorBgElevated: "#222226",
    colorBgSpotlight: "#2A2A30",
  },
};

/**
 * 4-step Dark Mode surface elevation defaults:
 *  - Base canvas (`colorBgLayout`): `#111113`
 *  - Cards & tables (`colorBgContainer`): `#18181B`
 *  - Modals, drawers, popovers, dropdowns (`colorBgElevated`): `#222226`
 *  - Tooltips (`colorBgSpotlight`): `#2A2A30`
 */
export const DARK_ELEVATION_DEFAULTS = {
  colorBgLayout: "#0d0d0f",
  colorBgContainer: "#19191c",
  colorBgElevated: "#222226",
  colorBgSpotlight: "#2A2A30",
} as const;

/**
 * Dark-mode WCAG 2.2 AA primary text overrides when default `#E03021` primary is active:
 * `#FF6B5C` achieves 6.34:1 contrast on `#18181B` for active tab labels, ghost buttons, and links,
 * while solid buttons keep `colorPrimary: "#E03021"` (4.55:1 with `#FFFFFF`).
 */
export const DARK_PRIMARY_TEXT_TOKENS = {
  colorPrimaryText: "#FF6B5C",
  colorPrimaryTextHover: "#FF8A7E",
  colorPrimaryTextActive: "#FF5242",
} as const;

/** Sidebar chrome defaults — shared across both modes because the
 *  sidebar stays "always dark" unless the admin opts in. */
export const SIDEBAR_DEFAULTS = {
  sidebarBg: "#0B0B0B",
  sidebarItemHoverBg: "#1c1c1c",
  sidebarItemSelectedBg: "#D42416",
};

export const DEFAULT_BRANDING = {
  productName: "Марков",
  shortName: "Марков",
  logoUrl: null as string | null,
  logoBackUrl: null as string | null,
  faviconUrl: null as string | null,
  systemTokens: null as ThemeTokens | null,
  loaded: false as boolean,
};

export type BrandingView = typeof DEFAULT_BRANDING;

function resolveDefaultBrandName(lang?: string): string {
  const active =
    lang ??
    (i18next.isInitialized
      ? i18next.resolvedLanguage || i18next.language
      : "ru") ??
    "ru";
  return active.toLowerCase().startsWith("en") ? "Markov" : "Марков";
}

function localizeBrandField(raw: string | null | undefined, defaultName: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === DEFAULT_BRANDING.productName) {
    return defaultName;
  }
  return trimmed;
}

export function useBranding(): BrandingView {
  const { i18n } = useTranslation();
  const activeLang = i18n.resolvedLanguage || i18n.language || "ru";
  const isEn = activeLang.toLowerCase().startsWith("en");

  const q = useQuery({
    queryKey: ["system-branding"],
    queryFn: getBranding,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const view = toView(q.data, !!q.data, activeLang);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const cur = document.title || "";
    const sepIdx = cur.lastIndexOf(" — ");
    if (sepIdx > 0) {
      document.title = `${cur.slice(0, sepIdx)} — ${view.productName}`;
    } else {
      document.title = view.productName;
    }
    document.documentElement.lang = isEn ? "en" : "ru";
  }, [view.productName, isEn]);

  return view;
}

export function toView(
  data: BrandingRead | undefined,
  loaded: boolean,
  lang?: string,
): BrandingView {
  const defaultName = resolveDefaultBrandName(lang);
  if (!data) {
    return {
      ...DEFAULT_BRANDING,
      productName: defaultName,
      shortName: defaultName,
      loaded,
    };
  }
  const productName = localizeBrandField(data.product_name, defaultName);
  const rawShort = (data.short_name ?? "").trim();
  const shortName = rawShort
    ? localizeBrandField(rawShort, defaultName)
    : productName;

  return {
    productName,
    shortName,
    logoUrl: brandingAssetUrl(data.logo_path),
    logoBackUrl: brandingAssetUrl(data.logo_back_path),
    faviconUrl: brandingAssetUrl(data.favicon_path),
    systemTokens: data.theme_tokens,
    loaded,
  };
}

export function useUserThemeOverrides(): ThemeTokens | null {
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  const q = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
    enabled: isAuthed,
    staleTime: 60_000,
  });
  return q.data?.theme_overrides ?? null;
}

/**
 * Compose the final token set shown to the user. Layering, top wins:
 *
 *   1. User personal overrides
 *   2. System branding tokens
 *   3. Markov WCAG 2.2 AA defaults
 *
 * Returns a flat object ready for Ant Design's ConfigProvider + extra
 * keys the caller uses for the non-AntD sidebar (`sidebarBg` etc.).
 */
export function composeTokens(
  mode: "light" | "dark",
  system: ThemeTokens | null | undefined,
  user: ThemeTokens | null | undefined,
): {
  antd: Record<string, unknown>;
  sidebar: {
    bg: string;
    itemHoverBg: string;
    itemSelectedBg: string;
  };
} {
  const base = DEFAULTS[mode];
  const sysMode = (system?.[mode] ?? {}) as ThemeModeTokens & Record<string, unknown>;
  const usrMode = (user?.[mode] ?? {}) as ThemeModeTokens & Record<string, unknown>;
  const baseMap = base as Record<string, string>;
  const pick = <K extends keyof ThemeModeTokens>(k: K, fallback: string): string =>
    ((usrMode[k] as string | undefined) ||
      (sysMode[k] as string | undefined) ||
      baseMap[k as string] ||
      fallback) as string;

  const pickOptional = (key: string): string | undefined => {
    const u = usrMode[key];
    if (typeof u === "string" && u.trim()) return u.trim();
    const s = sysMode[key];
    if (typeof s === "string" && s.trim()) return s.trim();
    return undefined;
  };

  const borderRadius =
    typeof user?.borderRadius === "number"
      ? user.borderRadius
      : typeof system?.borderRadius === "number"
      ? system.borderRadius
      : 6;
  const fontFamily = user?.fontFamily || system?.fontFamily || '"SF Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  const fontSize =
    typeof user?.fontSize === "number" && user.fontSize >= 12 && user.fontSize <= 18
      ? user.fontSize
      : typeof system?.fontSize === "number"
      ? system.fontSize
      : 14;

  const resolvedPrimary = pick("colorPrimary", base.colorPrimary);
  const hasCustomPrimary = Boolean(
    pickOptional("colorPrimary") &&
      pickOptional("colorPrimary")!.toLowerCase() !== base.colorPrimary.toLowerCase(),
  );

  const colorBgElevated =
    pickOptional("colorBgElevated") ??
    (mode === "dark" ? DARK_ELEVATION_DEFAULTS.colorBgElevated : "#FFFFFF");
  const colorBgSpotlight =
    pickOptional("colorBgSpotlight") ??
    (mode === "dark" ? DARK_ELEVATION_DEFAULTS.colorBgSpotlight : "rgba(0, 0, 0, 0.85)");

  if (typeof document !== "undefined" && document.documentElement?.style) {
    document.documentElement.style.setProperty("--ant-color-bg-elevated", colorBgElevated);
    document.documentElement.style.setProperty("--ant-color-bg-spotlight", colorBgSpotlight);
  }

  return {
    antd: {
      colorPrimary: resolvedPrimary,
      ...(mode === "dark" && !hasCustomPrimary ? DARK_PRIMARY_TEXT_TOKENS : {}),
      colorError: mode === "dark" ? "#ff7875" : "#d9363e",
      colorLink: pick("colorLink", base.colorLink),
      colorLinkHover: pick("colorLinkHover", base.colorLinkHover),
      colorBgContainer: pick("colorBgContainer", base.colorBgContainer),
      colorBgLayout: pick("colorBgLayout", base.colorBgLayout),
      colorBgElevated,
      colorBgSpotlight,
      borderRadius,
      fontSize,
      ...(fontFamily ? { fontFamily } : {}),
    },
    sidebar: {
      bg: pick("sidebarBg", SIDEBAR_DEFAULTS.sidebarBg),
      itemHoverBg: pick("sidebarItemHoverBg", SIDEBAR_DEFAULTS.sidebarItemHoverBg),
      itemSelectedBg: pick("sidebarItemSelectedBg", SIDEBAR_DEFAULTS.sidebarItemSelectedBg),
    },
  };
}
