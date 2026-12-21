import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { BRAND_MARK_RED } from "@/hooks/useBranding";

/**
 * Product logo — renders one of three modes depending on custom branding:
 *
 *   1. No custom images → clean built-in Markov "М" ("M" in EN) mark on brand red
 *   2. Only `logoUrl` set → static <img> with the admin-uploaded logo
 *   3. Both `logoUrl` and `logoBackUrl` set → hover crossfade between the two
 *
 * Respects `prefers-reduced-motion: reduce` (disabling custom hover crossfade)
 * and keeps back-face elements hidden from assistive technologies (`alt=""` and
 * `aria-hidden="true"`) so screen readers never announce the brand twice.
 */

interface Props {
  /** Pixel size of the outer square. Default 32 (sidebar size). */
  size?: number;
  /** Kept for backward compatibility with existing callers. */
  durationSec?: number;
  /** Optional className for layout overrides. */
  className?: string;
  /** Admin-uploaded front-face logo URL. Falls back to the built-in Markov mark. */
  logoUrl?: string | null;
  /**
   * Optional back-face image. Only used when `logoUrl` is also set.
   * When omitted, a set `logoUrl` renders as a static image.
   */
  logoBackUrl?: string | null;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function MarkovLogo({
  size = 32,
  className,
  logoUrl,
  logoBackUrl,
}: Props) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const markGlyph = isEn ? "M" : "М";
  const reducedMotion = usePrefersReducedMotion();

  const fontSize = Math.round(size * 0.56);
  const radius = Math.round(size / 4);

  const outerClass = ["ta-markov-logo", className].filter(Boolean).join(" ");
  const logoAlt = t("shell.logoAlt", { defaultValue: "Логотип" });
  const brandMarkLabel = t("shell.brandMarkAria", { defaultValue: "Марков" });

  // ── Case 2: custom logo, no back face (or reduced motion) → static image ─
  if (logoUrl && (!logoBackUrl || reducedMotion)) {
    return (
      <span
        className={outerClass}
        style={{
          width: size,
          height: size,
          minWidth: size,
          borderRadius: radius,
          overflow: "hidden",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          background: "transparent",
          flexShrink: 0,
        }}
      >
        <img
          src={logoUrl}
          alt={logoAlt}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block",
          }}
        />
      </span>
    );
  }

  // ── Case 3: custom crossfade between two admin-uploaded images ───────────
  if (logoUrl && logoBackUrl) {
    return (
      <span
        className={outerClass}
        style={{
          width: size,
          height: size,
          minWidth: size,
          borderRadius: radius,
          overflow: "hidden",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          flexShrink: 0,
          background: "transparent",
        }}
      >
        <img
          src={logoUrl}
          alt={logoAlt}
          className="ta-markov-front"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            borderRadius: radius,
            objectFit: "contain",
            display: "block",
          }}
        />
        <img
          src={logoBackUrl}
          alt=""
          aria-hidden="true"
          className="ta-markov-back"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            borderRadius: radius,
            objectFit: "contain",
            display: "block",
          }}
        />
      </span>
    );
  }

  // ── Case 1 (default): built-in static Markov "М" / "M" mark ─────────────
  return (
    <span
      className={outerClass}
      role="img"
      aria-label={brandMarkLabel}
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: radius,
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        background: BRAND_MARK_RED,
        overflow: "hidden",
        userSelect: "none",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize,
          fontWeight: 800,
          lineHeight: 1,
          color: "#fff",
        }}
      >
        {markGlyph}
      </span>
    </span>
  );
}
