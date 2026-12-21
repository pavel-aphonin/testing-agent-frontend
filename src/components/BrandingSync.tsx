import { useEffect } from "react";

import {
  composeTokens,
  DEFAULTS,
  useBranding,
  useUserThemeOverrides,
} from "@/hooks/useBranding";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";

/**
 * Side-effect-only component that keeps `<title>`, the favicon, and the
 * `--ta-color-primary` CSS custom property / `ta-brand-primary` storage key
 * in sync with the current branding & theme. Mounted once at the App root so
 * it runs on every route including `/login`.
 */
export function BrandingSync() {
  const branding = useBranding();
  const resolvedTheme = useResolvedTheme();
  const userOverrides = useUserThemeOverrides();
  const tokens = composeTokens(resolvedTheme, branding.systemTokens, userOverrides);
  const primaryColor =
    (typeof tokens.antd.colorPrimary === "string" && tokens.antd.colorPrimary.trim()) ||
    DEFAULTS[resolvedTheme].colorPrimary;

  useEffect(() => {
    document.title = branding.shortName;
  }, [branding.shortName]);

  useEffect(() => {
    document.documentElement.style.setProperty("--ta-color-primary", primaryColor);
    try {
      localStorage.setItem("ta-brand-primary", primaryColor);
    } catch {
      // ignore storage quota / private mode errors
    }
  }, [primaryColor]);

  useEffect(() => {
    // Built-in Markov favicon lives in `public/markov.svg`. When admin
    // branding is reset we go back to it; otherwise we point the single
    // `<link rel="icon">` to the uploaded file.
    const DEFAULT_HREF = "/markov.svg?v=focus1";
    const DEFAULT_TYPE = "image/svg+xml";
    const link: HTMLLinkElement =
      document.querySelector("link[rel~='icon']") ??
      Object.assign(document.createElement("link"), { rel: "icon" });
    if (!link.isConnected) document.head.appendChild(link);

    if (branding.faviconUrl) {
      link.href = branding.faviconUrl;
      const ext = branding.faviconUrl.split(".").pop()?.toLowerCase();
      link.type =
        ext === "svg"
          ? "image/svg+xml"
          : ext === "png"
          ? "image/png"
          : ext === "ico"
          ? "image/x-icon"
          : ext === "webp"
          ? "image/webp"
          : "";
    } else {
      link.href = DEFAULT_HREF;
      link.type = DEFAULT_TYPE;
    }
  }, [branding.faviconUrl]);

  return null;
}
