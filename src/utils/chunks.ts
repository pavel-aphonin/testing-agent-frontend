export function isStaleChunkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("error loading dynamically imported module") ||
    msg.includes("Unable to preload CSS") ||
    msg.includes("ChunkLoadError")
  );
}

export function tryReloadOnceOnStaleChunk(err: unknown): boolean {
  if (typeof window === "undefined" || !isStaleChunkError(err)) return false;
  try {
    const key = "ta-chunk-reload-ts";
    const last = Number(sessionStorage.getItem(key) || "0");
    const now = Date.now();
    if (now - last > 10_000) {
      sessionStorage.setItem(key, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    /* ignore storage errors */
  }
  return false;
}
