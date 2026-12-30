import type { ErrorEvent } from "@sentry/react";

type SentrySdk = typeof import("@sentry/react");
type Source = "startup" | "react" | "network" | "server";
let loading: Promise<SentrySdk | null> | undefined;

// Build a new payload. Never forward exception messages, component props,
// request bodies, authorization headers, breadcrumbs, page URLs or user IDs.
export function safeEvent(event: ErrorEvent): ErrorEvent | null {
  const values = event.exception?.values;
  if (!values?.length) return null;
  const source = event.tags?.source;
  const screen = location.pathname.split("/")[1];
  return {
    type: event.type, event_id: event.event_id, timestamp: event.timestamp, platform: "javascript",
    level: "error", release: event.release, environment: event.environment,
    tags: {
      service: "markov-web",
      screen: ["dashboard", "login", "runs", "welcome", "admin", "profile"].includes(screen) ? screen : "other",
      source: source === "startup" || source === "react" || source === "network" || source === "server"
        ? source : "browser",
    },
    exception: { values: values.map(({type, stacktrace}) => ({
      type: type && /^(?:MarkovWebVerification|(?:Type|Syntax|Reference|Range|URI|Eval|Aggregate|ChunkLoad|Axios)?Error)$/.test(type) ? type : "Error",
      stacktrace: { frames: stacktrace?.frames?.flatMap(frame => {
        const file = frame.filename?.split(/[?#]/)[0].match(/\/assets\/([\w.-]+\.js)$/);
        return file ? [{ filename: "/assets/" + file[1], lineno: frame.lineno, colno: frame.colno, in_app: true }] : [];
      }) ?? [] },
    })) },
  };
}

export function initSentry(): boolean {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return false;
  if (loading) return true;
  loading = import("@sentry/react")
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
        release: import.meta.env.VITE_SENTRY_RELEASE || "markov-web@" + __APP_VERSION__,
        sendDefaultPii: false, defaultIntegrations: false,
        integrations: [Sentry.globalHandlersIntegration(), Sentry.dedupeIntegration()],
        beforeSend: safeEvent, maxBreadcrumbs: 0, sendClientReports: false,
        transportOptions: {fetchOptions: {credentials: "omit", referrerPolicy: "no-referrer"}},
      });
      return Sentry;
    })
    .catch(() => null);
  return true;
}

export function captureException(error: unknown, source: Source): void {
  void loading?.then(sdk => sdk?.captureException(error, { tags: { source } })).catch(() => {});
}
