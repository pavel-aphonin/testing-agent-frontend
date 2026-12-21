import type { ThemeMode } from "@/store/theme";

/**
 * Host-aware routing between the public product landing (`markovagent.app`)
 * and the web application console (`app.markovagent.app` / `console.*` / `cloud.*`).
 */

const APP_SUBDOMAIN_PREFIXES = ["app.", "console.", "cloud."] as const;

export function getHostname(): string {
  if (typeof window === "undefined") return "";
  return (window.location.hostname || "").toLowerCase();
}

export function isAppSubdomainHost(host = getHostname()): boolean {
  return APP_SUBDOMAIN_PREFIXES.some((prefix) => host.startsWith(prefix));
}

export function isMarkovPrimaryDomain(host = getHostname()): boolean {
  return (
    host === "markovagent.app" ||
    host === "www.markovagent.app" ||
    host === "markovagent.dev" ||
    host === "www.markovagent.dev"
  );
}

/**
 * Target URL for "Open App / Sign In" CTAs from the landing page.
 * On `markovagent.app`, directs users to `https://app.markovagent.app<path>`.
 */
export function resolveAppConsoleHref(path: "/login" | "/dashboard" = "/login"): string {
  const host = getHostname();
  if (import.meta.env.MODE === "landing" || isMarkovPrimaryDomain(host)) {
    return `https://app.markovagent.app${path}`;
  }
  return path;
}

/**
 * Target URL for "← Overview" back link from `/login`.
 * On `app.markovagent.app`, returns to `https://markovagent.app`.
 */
export function resolveLandingHref(): { href: string; external: boolean } {
  const host = getHostname();
  if (isAppSubdomainHost(host) && host.endsWith(".markovagent.app")) {
    return { href: "https://markovagent.app", external: true };
  }
  return { href: "/", external: false };
}

// Local storage is isolated by origin. Transfer only presentation preferences.
export function withPreferences(href: string, lang: "en" | "ru", theme: ThemeMode) {
  if (href.startsWith("/")) return href;
  const url = new URL(href);
  url.searchParams.set("lang", lang);
  url.searchParams.set("theme", theme);
  return url.href;
}
