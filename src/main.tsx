import { initSentry, captureException } from "@/observability/sentry";
import { track } from "@/observability/product";
import { tryReloadOnceOnStaleChunk } from "@/utils/chunks";
import { useAuthStore } from "@/store/auth";
import { isAppSubdomainHost, isMarkovPrimaryDomain } from "@/utils/domainRouting";

const landing = location.pathname === "/welcome" ||
  (location.pathname === "/" && !isAppSubdomainHost());

// Keep the router, settings sync and authentication lifecycle for signed-in users.
const entry = landing && !useAuthStore.getState().token
  ? import("./publicSite")
  : import("./console");

initSentry();
entry.catch((error) => {
  track("boot_failed");
  captureException(error, "startup");
  if (tryReloadOnceOnStaleChunk(error)) return;
  console.error("Page startup failed", error);
  window.dispatchEvent(new Event("ta:boot-error"));
});

if (import.meta.env.PROD && landing && isMarkovPrimaryDomain()) {
  // Only public page paths belong in performance reports. Drop query strings
  // and fragments, including campaign and language handoff parameters.
  const path = location.pathname;
  const queue = window as Window & { siq?: unknown[][] };
  (queue.siq ??= []).push(["beforeSend", (event: { url: string }) =>
    new URL(event.url).pathname === path ? { ...event, url: location.origin + path } : null,
  ]);
  const script = document.createElement("script");
  script.src = "/_vercel/speed-insights/script.js";
  script.defer = true;
  script.fetchPriority = "low";
  script.dataset.route = path;
  document.head.append(script);
}
