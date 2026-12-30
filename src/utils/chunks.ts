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
    // One automatic retry per deployed build, even on very slow networks.
    const key = "ta-chunk-reload-version";
    if (sessionStorage.getItem(key) !== __APP_VERSION__) {
      sessionStorage.setItem(key, __APP_VERSION__);
      window.location.reload();
      return true;
    }
  } catch {
    /* ignore storage errors */
  }
  return false;
}

/** Only for the two outer route bundles, before a route error boundary mounts. */
export function recoverRoute(error: unknown): never {
  window.dispatchEvent(new Event("ta:boot-error"));
  tryReloadOnceOnStaleChunk(error);
  throw error;
}
