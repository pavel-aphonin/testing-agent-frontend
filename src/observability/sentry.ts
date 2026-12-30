import type { ErrorEvent } from "@sentry/react";

function screenLabel() {
  const [root, child, detail] = location.pathname.split("/").slice(1);
  if (root === "runs" && (detail === "progress" || detail === "results")) return detail;
  if (root === "admin" && ["byok", "users", "devices", "apps", "models", "feedback", "knowledge",
    "module-assignments", "scenario-shapes", "scenarios", "system-prompts"].includes(child)) return "admin_"+child;
  return ["dashboard","login","runs","welcome","admin","profile","settings","help","knowledge","workspace",
    "whats-new","whatsnew","widget-templates","widget-packages","apps","runners","scenarios","system-prompts",
    "test-data","dictionaries"].includes(root) ? root : root ? "other" : "home";
}

type SentrySdk = typeof import("@sentry/react");
type Source = "startup" | "react" | "network" | "server";
let loading: Promise<SentrySdk | null> | undefined;

// Build a new payload. Never forward exception messages, component props,
// request bodies, authorization headers, breadcrumbs, page URLs or user IDs.
export function safeEvent(event: ErrorEvent): ErrorEvent | null {
  const values = event.exception?.values;
  if (!values?.length) return null;
  const source = event.tags?.source;

  return {
    type: event.type, event_id: event.event_id, timestamp: event.timestamp, platform: "javascript",
    level: "error", release: event.release, environment: event.environment,
    tags: {
      service: "markov-web",
      screen: screenLabel(),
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
  // Queue early events as before, without competing with the sign-in bundle.
  const ready = new Promise<void>(resolve => {
    const splash = document.getElementById("ta-boot-splash");
    if (!splash?.parentElement || !/^\/login\/?$/i.test(location.pathname)) return resolve();
    const finish = () => { observer.disconnect(); clearTimeout(timer); resolve(); };
    const observer = new MutationObserver(() => { if (!splash.isConnected) finish(); });
    const timer = setTimeout(finish, 4000);
    observer.observe(splash.parentElement, {childList:true});
  });
  loading = ready.then(() => import("@sentry/react"))
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
        release: import.meta.env.VITE_SENTRY_RELEASE || "markov-web@" + __APP_VERSION__,
        sendDefaultPii: false, defaultIntegrations: false,
        integrations: [Sentry.globalHandlersIntegration(), Sentry.dedupeIntegration()],
        sampleRate: 1, tracesSampleRate: 1, tracePropagationTargets: [],
        beforeSendTransaction(envelope) {
          const original = owned.get(envelope.event_id ?? "");
          if (!original) return null;
          owned.delete(envelope.event_id!);
          return {...original, environment:envelope.environment, release:envelope.release};
        },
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

// Manual transactions only. Automatic browser tracing can include URLs, resource
// names, DOM contents and query strings. Keep the trace ID for Grafana lookup.
const hex = (size: number) => Array.from(crypto.getRandomValues(new Uint8Array(size)),
  n => n.toString(16).padStart(2, "0")).join("");
export function tracingAllowed() {
  return navigator.doNotTrack !== "1" &&
    !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
}
type Operation = "ui.action" | "ui.view" | "ui.vital" | "http.client" | "websocket" | "ui.interaction";
export function beginTrace() {
  if (!loading || !tracingAllowed() || typeof crypto === "undefined" || !crypto.getRandomValues) return;
  return { screen:screenLabel(), trace_id: hex(16), span_id: hex(8), start: performance.now() };
}

const owned = new Map<string, import("@sentry/core").TransactionEvent>();
export function traceEvent(op: Operation, name: string, value?: number, context = beginTrace(), status?: number) {
  if (!context || !loading || !/^[a-zA-Z0-9_]{1,60}$/.test(name)) return;
  const { trace_id, span_id, start } = context;
  const timestamp = Date.now()/1000;
  const elapsed = op === "ui.vital" && name !== "CLS" && value != null ? value : performance.now()-start;
  const event_id = hex(16);
  const event: import("@sentry/core").TransactionEvent = {
    type: "transaction", transaction: name, event_id, timestamp,
    start_timestamp: timestamp - Math.max(1,elapsed)/1000,
    transaction_info:{ source:"custom" }, platform:"javascript",
    contexts:{ trace:{ trace_id, span_id, op,
      status: status === 0 ? "unavailable" : status && status>=500 ? "internal_error" :
        status && status>=400 ? "invalid_argument" : "ok" } },
    tags: { service:"markov-web", screen:context.screen, ...(status != null ? {http_status:String(status)} : {}) },
    ...(value == null ? {} : {measurements:{[op === "ui.interaction" ? "click_to_second_frame" : name]:{value:name==="CLS"?value/1000:value,
      unit:name==="CLS"?"none":"millisecond"}}}),
    spans:[],
  };
  void loading.then(sdk=>{
    if (!sdk) return;
    owned.set(event_id,event);
    try {
      sdk.captureEvent(JSON.parse(JSON.stringify(event)));
    } finally {
      // Before-send may be asynchronous. The SDK can also discard a transaction.
      if (owned.has(event_id)) setTimeout(()=>owned.delete(event_id), 5000);
    }
  }).catch(()=>{});
}

// A frame opportunity after the click handler. This is a responsiveness
// proxy, separate from INP. Never count time spent in a background tab.
export function afterClickFrame(complete: (visibleFrame: boolean) => void) {
  if (document.hidden || typeof requestAnimationFrame !== "function") {
    complete(false);
    return;
  }
  const finish = (visibleFrame: boolean) => {
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onHide);
    complete(visibleFrame);
  };
  const onHide = () => finish(false);
  const onVisibility = () => { if (document.hidden) onHide(); };
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => finish(!document.hidden));
  });
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onHide);
}

export function traceInteraction(name: "link" | "tab" | "menu" | "switch" | "button") {
  const context = beginTrace();
  if (!context) return;
  afterClickFrame(visible => {
    traceEvent("ui.interaction", name, visible ? performance.now() - context.start : undefined, context);
  });
}
