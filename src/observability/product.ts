import { useEffect, useRef } from "react";
import { resolveApiBaseUrl } from "@/api/base";

// Wire format contains event names only. No properties, join keys or stored queue.
type ProductEvent =
  | "landing_viewed" | "login_clicked" | "access_opened" | "agent_download_clicked"
  | "login_viewed" | "login_submitted" | "login_succeeded" | "login_failed" | "login_offline"
  | "boot_slow" | "boot_failed" | "boot_retry" | "dashboard_viewed"
  | "run_form_opened" | "local_build_selected" | "run_submitted" | "demo_limit_reached"
  | "agent_wake_failed" | "results_viewed" | "export_clicked";

const enabled = import.meta.env.VITE_PRODUCT_ANALYTICS_ENABLED === "true" &&
  navigator.doNotTrack !== "1" && !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
const pending: ProductEvent[] = [];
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

export function track(event: ProductEvent) {
  if (!enabled) return;
  pending.push(event);
  if (pending.length >= 12 || event === "boot_retry" || event === "boot_failed") flush();
  else timer ??= window.setTimeout(flush, 800);
}

if (enabled) {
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
