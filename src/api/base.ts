export function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || "").trim();
  if (!configured) {
    return typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:8000";
  }
  if (typeof window !== "undefined") {
    try {
      const parsed = new URL(configured);
      const browserHost = window.location.hostname;
      if (
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
        browserHost &&
        parsed.hostname !== browserHost
      ) {
        parsed.hostname = browserHost;
        return parsed.toString().replace(/\/$/, "");
      }
    } catch {
      return configured;
    }
  }
  return configured;
}

/** Resolve a stored ``logo_path`` into a full URL the browser can fetch. */
export function brandingAssetUrl(relPath: string | null | undefined): string | null {
  if (!relPath) return null;
  const base = resolveApiBaseUrl();
  const clean = relPath.replace(/^branding\//, "");
  return `${base}/branding-assets/${clean}`;
}
