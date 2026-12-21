import { useEffect, useState } from "react";

export const BRAND_MARK_RED = "#EE3424";

/**
 * Product logo — renders one of three modes depending on custom branding:
 *
 *   1. No custom images → transparent Focus mark
 *   2. Only `logoUrl` set → static <img> with the admin-uploaded logo
 *   3. Both `logoUrl` and `logoBackUrl` set → hover crossfade between the two
 *
 * Respects `prefers-reduced-motion: reduce` (disabling custom hover crossfade)
 * and keeps back-face elements hidden from assistive technologies (`alt=""` and
 * `aria-hidden="true"`) so screen readers never announce the brand twice.
 */

export interface LogoProps {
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

export function BrandMark({
  size = 32, className, logoUrl, logoBackUrl, logoAlt, brandMarkLabel,
}: LogoProps & { isEn: boolean; logoAlt: string; brandMarkLabel: string }) {
  const [failed, setFailed] = useState<string>();
  if (failed && (failed === logoUrl || failed === logoBackUrl)) logoUrl = null;
  const reducedMotion = usePrefersReducedMotion();

  const radius = Math.round(size / 4);

  const outerClass = ["ta-markov-logo", className].filter(Boolean).join(" ");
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
          onError={() => setFailed(logoUrl ?? undefined)}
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
          onError={() => setFailed(logoUrl ?? undefined)}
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
          onError={() => setFailed(logoBackUrl ?? undefined)}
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

  return (
    <span
      className={outerClass}
      role="img"
      aria-label={brandMarkLabel}
      style={{ width: size, height: size, minWidth: size, flexShrink: 0, display: "inline-flex" }}
    >
      <FocusMark />
    </span>
  );
}

// Inline paths keep the logo visible without an additional CDN request.
export function FocusMark() {
  return (
    <svg className="ta-focus" width="100%" height="100%" viewBox="0 0 1024 1024" aria-hidden="true">
      <path d="M143.36 245.76Q143.36 225.28 159.744 239.616L368.64 417.792L307.2 512L387.072 634.88L291.84 784.384Q286.72 793.6 271.36 793.6L158.72 793.6Q143.36 793.6 143.36 778.24Z" fillRule="evenodd" fill="var(--focus-0,#ff4b32)"/>
      <path d="M880.64 245.76Q880.64 225.28 864.256 239.616L655.36 417.792L716.8 512L636.928 634.88L732.16 784.384Q737.28 793.6 752.64 793.6L865.28 793.6Q880.64 793.6 880.64 778.24Z" fillRule="evenodd" fill="var(--focus-1,#d21e42)"/>
      <path d="M143.36 256L307.2 512L143.36 778.24Z" fillRule="evenodd" fill="var(--focus-2,#f03230)"/>
      <path d="M880.64 256L716.8 512L880.64 778.24Z" fillRule="evenodd" fill="var(--focus-3,#ae123a)"/>
      <path d="M512 296.96L650.24 512L512 727.04L373.76 512Z" fillRule="evenodd" fill="var(--focus-4,#1c263f)"/>
    </svg>
  );
}
