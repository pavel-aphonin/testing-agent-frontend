// PER-183: lazy Sentry init for the SPA.
//
// Mirrors `backend/app/observability/sentry.py` — `initSentry` only
// dynamically loads `@sentry/react` (`vendor-sentry` chunk) when the env var
// `VITE_SENTRY_DSN` is non-empty at build time. When DSN is unset, the SPA
// never downloads `@sentry/react` and `ErrorBoundary` stays completely
// independent of the Sentry SDK.

type SentrySdk = typeof import("@sentry/react");

let initialised = false;
let sentryModule: SentrySdk | null = null;
let sentryLoadPromise: Promise<SentrySdk | null> | null = null;

/**
 * Start Sentry if a DSN was baked in at build time.
 *
 * Returns `true` when initialization was scheduled/completed, `false` when
 * `VITE_SENTRY_DSN` is unset. Idempotent across repeated calls.
 */
export function initSentry(): boolean {
  const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim();
  if (!dsn) {
    return false;
  }

  if (initialised) return true;
  initialised = true;

  const environment =
    (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ?? "dev";
  const release =
    (import.meta.env.VITE_SENTRY_RELEASE as string | undefined) ?? undefined;
  const tracesSampleRate = Number(
    import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0,
  );

  sentryLoadPromise = import("@sentry/react")
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment,
        release,
        tracesSampleRate,
        sendDefaultPii: false,
      });
      sentryModule = Sentry;
      return Sentry;
    })
    .catch(() => null);

  return true;
}

/**
 * Forward exceptions to Sentry when `VITE_SENTRY_DSN` is configured.
 * Safe no-op when Sentry is disabled — does not pull `@sentry/react` into the
 * initial bundle.
 */
export function captureException(
  exception: unknown,
  captureContext?: Record<string, unknown>,
): void {
  if (sentryModule) {
    sentryModule.captureException(exception, captureContext as never);
    return;
  }
  if (sentryLoadPromise) {
    void sentryLoadPromise.then((Sentry) => {
      Sentry?.captureException(exception, captureContext as never);
    });
  }
}
