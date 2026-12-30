import { traceEvent, traceInteraction } from "./sentry";
import { useEffect, useRef } from "react";
import { resolveApiBaseUrl } from "@/api/base";

// Only fixed names and bounded numeric samples. No paths, identifiers or stored queue.
const sections = {
  "dashboard/templates": "templates", "dashboard/packages": "packages",
  "widget-templates": "templates", "widget-packages": "packages",
  dashboard: "dashboard", settings: "settings", profile: "profile",
  "admin/byok": "byok", help: "help", "whats-new": "releases", whatsnew: "releases",
  "system-prompts": "prompts", "admin/system-prompts": "prompts",
  scenarios: "scenarios", "admin/scenarios": "scenarios", "admin/scenario-shapes": "scenarios",
  knowledge: "knowledge", "admin/knowledge": "knowledge", "admin/feedback": "feedback",
  "test-data": "test_data", "admin/users": "users", "admin/models": "models",
  "admin/module-assignments": "assignments", "admin/devices": "devices",
  dictionaries: "dictionaries", "workspace/dictionaries": "dictionaries", runners: "runners",
  "workspace/members": "members", "apps/store": "store", apps: "apps",
  "workspace/apps": "apps", "admin/apps": "admin_apps",
} as const;
type Section = (typeof sections)[keyof typeof sections] | "runs" | "progress" | "results" | "other";

function section(path: string): Section {
  const [, root, sub, detail] = path.split("/");
  if (root === "runs") return detail === "progress" || detail === "results" ? detail : "runs";
  for (const key of [root + "/" + sub, root]) {
    if (Object.prototype.hasOwnProperty.call(sections, key)) return sections[key as keyof typeof sections];
  }
  return "other";
}

export function useSection(path: string, enabled: boolean) {
  useView(`view_${section(path)}`, enabled && !["/", "/login", "/welcome"].includes(path), path);
}
type Measurement = "ws_connect_ms" | "ws_duration_ms" | "long_task" | "TTFB" | "LCP" | "INP" | "FCP" | "CLS" | "ready" | "api_ms" | "login_ms" | "run_submit_ms";

type ProductEvent = "ws_connected" | "ws_closed" | "ws_retry" | "ws_error"
  | `view_${Section}` | "client_error" | "client_rejection" | "api_network_error" | "api_server_error" | "api_timeout"
  | "landing_viewed" | "login_clicked" | "access_opened" | "agent_download_clicked"
  | "login_viewed" | "login_submitted" | "login_succeeded" | "login_failed" | "login_offline"
  | "boot_slow" | "boot_failed" | "boot_retry" | "dashboard_viewed"
  | "run_form_opened" | "local_build_selected" | "run_submitted" | "demo_limit_reached"
  | "agent_wake_failed" | "results_viewed" | "export_clicked";

const enabled = import.meta.env.VITE_PRODUCT_ANALYTICS_ENABLED === "true" &&
  navigator.doNotTrack !== "1" && !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
const pending: string[] = [];
let timer: number | undefined;

function flush() {
  window.clearTimeout(timer);
  timer = undefined;
  if (!pending.length) return;
  const body = pending.splice(0).join(",");
  try {
    void fetch(resolveApiBaseUrl().replace(/\/$/, "") + "/api/telemetry/web", {
      method: "POST", body, credentials: "omit", referrerPolicy: "no-referrer",
      keepalive: true, redirect: "error", priority: "low",
    }).catch(() => {});
  } catch { /* Telemetry must not affect navigation. */ }
}

function queue(event: string) {
  if (!enabled) return;
  const [name,value] = event.split(":");
  if (name !== "api_ms") traceEvent(value ? "ui.vital" : name.startsWith("view_") ? "ui.view" :
    name.startsWith("ws_") ? "websocket" : "ui.action", name, value ? Number(value) : undefined);
  pending.push(event);
  if (pending.length >= 12 || event === "boot_retry" || event === "boot_failed") flush();
  else timer ??= window.setTimeout(flush, 800);
}

export function track(event: ProductEvent) {
  queue(event);
}

export function measure(name: Measurement, value: number) {
  if (!enabled || !Number.isFinite(value) || value < 0 || value > 3600000) return;
  queue(name + ":" + Math.round(value));
  if (document.hidden) flush();
}

if (enabled) {
  document.addEventListener("click", e => {
    if (!(e.target instanceof Element)) return;
    const control=e.target.closest('button, a, [role="tab"], [role="menuitem"], [role="switch"]');
    if (!control) return;
    traceInteraction(control.matches("a")?"link":control.matches('[role="tab"]')?"tab":
      control.matches('[role="menuitem"]')?"menu":control.matches('[role="switch"]')?"switch":"button");
  },{capture:true,passive:true});
  if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
    new PerformanceObserver(list=>list.getEntries().forEach(e=>measure("long_task",e.duration)))
      .observe({type:"longtask",buffered:true});
  }
  if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("long-animation-frame")) {
    // Frame-level profile. No script names, arguments or DOM nodes leave this page.
    new PerformanceObserver(list=> {
      for (const frame of list.getEntries() as PerformanceLongAnimationFrameTiming[]) {
        traceEvent("ui.vital","long_frame",frame.duration);
        traceEvent("ui.vital","frame_blocking",frame.blockingDuration);
        const scripts = frame.scripts.reduce((total,script)=>total+script.duration,0);
        if (scripts) traceEvent("ui.vital","frame_script",scripts);
      }
    }).observe({type:"long-animation-frame",buffered:true});
  }
  // This module is shared by main.tsx and the standalone landing build.
  // The fallback splash is removed once the first page becomes usable.
  const splash = document.getElementById("ta-boot-splash");
  if (splash?.parentElement) {
    const observer = new MutationObserver(() => {
      if (splash.isConnected) return;
      observer.disconnect();
      measure("ready", performance.now());
      // Only one slowest entry per startup. Never send resource names or query strings.
      const assets = performance.getEntriesByType("resource").filter(entry =>
        entry.name.startsWith(location.origin + "/assets/"));
      const max = assets.reduce<PerformanceEntry | undefined>((a, b) =>
        !a || a.duration < b.duration ? b : a, undefined);
      if (max) {
        const path = max.name.slice(location.origin.length + 8).split(/[?#]/)[0];
        const kind = path.startsWith("console-") ? "console" : path.startsWith("vendor-react-") ? "react"
          : path.startsWith("vendor-sentry-") ? "sentry" : path.endsWith(".css") ? "css"
          : path.endsWith(".js") ? "js" : "other";
        traceEvent("ui.vital", "slowest_asset_" + kind, max.duration);
      }
    });
    observer.observe(splash.parentElement, {childList: true});
  }
  window.addEventListener("error", e => { if (e instanceof ErrorEvent) track("client_error"); });
  window.addEventListener("unhandledrejection", () => track("client_rejection"));
  void import("web-vitals").then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
    onCLS(({value}) => measure("CLS", value * 1000));
    onFCP(({value}) => measure("FCP", value));
    onINP(({value}) => measure("INP", value));
    onLCP(({value}) => measure("LCP", value));
    onTTFB(({value}) => measure("TTFB", value));
  }).catch(() => {});

  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  window.addEventListener("ta:boot-slow", () => track("boot_slow"));
  window.addEventListener("ta:boot-retry", () => track("boot_retry"));
}

// The key distinguishes routes locally and is never transmitted.
export function useView(event: ProductEvent, visible = true, key = "") {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) { last.current = null; return; }
    if (last.current !== key) track(event);
    last.current = key;
  }, [event, visible, key]);
}

export function watchSocket(socket: WebSocket) {
  const start = performance.now();
  let opened: number | undefined;
  socket.addEventListener("open",()=>{
    opened=performance.now(); track("ws_connected"); measure("ws_connect_ms",opened-start);
  });
  socket.addEventListener("error",()=>track("ws_error"));
  socket.addEventListener("close",()=>{
    track("ws_closed");
    if (opened!=null) measure("ws_duration_ms",performance.now()-opened);
  });
}
