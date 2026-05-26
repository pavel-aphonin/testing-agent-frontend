// PER-183: lazy Sentry init for the SPA.
//
// Mirrors ``backend/app/observability/sentry.py`` — the SDK is bundled
// unconditionally but ``initSentry`` only starts it when the env var
// ``VITE_SENTRY_DSN`` is set at build time. Empty DSN means the SPA
// behaves exactly as before (no extra HTTP traffic, no global hooks
// installed).
//
// ``import.meta.env`` values are inlined by Vite at build time, so we
// don't try to read process.env or window globals — that wouldn't work
// in a static SPA bundle.

import * as Sentry from "@sentry/react";

let initialised = false;

/** Start Sentry if a DSN was baked in at build time.
 *
 *  Returns ``true`` when the SDK actually initialised, ``false``
 *  otherwise. Idempotent — calling it twice from main.tsx + a hot-reload
 *  module is safe.
 */
export function initSentry(): boolean {
  if (initialised) return true;

  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn || !dsn.trim()) {
    // Intentionally quiet — operators see the "off" state in
    // /health / build metadata; we don't want every dev console
    // to log a noisy "Sentry disabled" line on every reload.
    return false;
  }

  const environment =
    (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ?? "dev";
  const release =
    (import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ?? undefined;

  Sentry.init({
    dsn,
    environment,
    release,
    // No performance traces by default — same policy as the backend.
    // Operators opt in per env via VITE_SENTRY_TRACES_SAMPLE_RATE.
    tracesSampleRate: Number(
      import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0,
    ),
    // Don't auto-send PII; matches the backend's send_default_pii=False.
    // The PII-scrubbing follow-up will let us opt into request-context
    // attachment with proper redaction.
    sendDefaultPii: false,
  });

  initialised = true;
  return true;
}

/** Re-export the SDK's exception capture so non-React callers (axios
 *  interceptors, websocket handlers) can ship arbitrary errors without
 *  having to import ``@sentry/react`` directly. When Sentry is off this
 *  is still safe — the SDK no-ops when ``init`` wasn't called.
 */
export const captureException = Sentry.captureException;
