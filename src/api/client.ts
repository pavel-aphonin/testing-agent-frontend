import { traceRequest } from "@/observability/http";
import { measure, track } from "@/observability/product";
import { captureException } from "@/observability/sentry";
import axios from "axios";

import { decodeJwtExp, refreshAccessToken } from "@/api/auth";
import i18n from "@/i18n/initial";
import { useAuthStore } from "@/store/auth";
import { resolveApiBaseUrl } from "./base";

export { resolveApiBaseUrl };

export function toWsBaseUrl(): string {
  const http = resolveApiBaseUrl();
  if (http.startsWith("https://")) return "wss://" + http.slice("https://".length);
  if (http.startsWith("http://")) return "ws://" + http.slice("http://".length);
  const proto = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = typeof window !== "undefined" ? window.location.host : "127.0.0.1:8000";
  return `${proto}//${host}${http}`;
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  // PER-47: axios defaults to 0 (no timeout) — without this an unresponsive
  // backend leaves the UI in a permanent spinner. 120s comfortably covers
  // the slowest legitimate calls (RAG ingestion, big-app upload).
  timeout: 120_000,
  headers: {
    "Content-Type": "application/json",
  },
});

// ─── PER-142: silent JWT refresh ──────────────────────────────────────
// The backend issues access tokens with a configurable lifetime
// (jwt_access_token_expires_min). Before each authenticated request,
// we check the token's ``exp`` claim — if it's within
// REFRESH_THRESHOLD_SEC of expiring, we call POST /auth/jwt/refresh to
// mint a new one. The backend dependency requires a still-valid
// token, so the timing matters: we must catch the about-to-expire
// window, not the already-expired one.
//
// Concurrent requests near the refresh boundary share a single
// in-flight refresh promise (refreshInFlight) so we don't trigger
// N parallel refreshes when an app pane fans out 5 simultaneous API
// calls. Once the refresh resolves, all callers continue with the
// new token via the request-interceptor's `getState().token` read.

const REFRESH_THRESHOLD_SEC = 60;

let refreshInFlight: Promise<void> | null = null;

async function maybeRefreshToken(): Promise<void> {
  const store = useAuthStore.getState();
  const token = store.token;
  if (!token) return;
  const exp = decodeJwtExp(token);
  if (exp === null) return; // unknown shape — let server decide
  const nowSec = Math.floor(Date.now() / 1000);
  if (exp - nowSec > REFRESH_THRESHOLD_SEC) return;

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const { access_token } = await refreshAccessToken();
        // Reuse the existing user payload — refresh only rotates the
        // token, not identity. If user is null somehow (mid-logout),
        // skip the store update; next call falls back to legacy 401
        // handling and a clean redirect to /login.
        const current = useAuthStore.getState();
        if (current.user) {
          current.setSession(access_token, current.user);
        }
      } catch {
        // Refresh failed — token is dead. Let the next request hit
        // the 401 path below and redirect cleanly.
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  await refreshInFlight;
}

// Attach JWT to every outgoing request, refreshing first if it's close
// to expiring.
const started = new WeakMap<object, number>();
const traces = new WeakMap<object, (code:number)=>void>();
function finish(config?: object, code=0) {
  if (!config) return;
  traces.get(config)?.(code);
  traces.delete(config);
  const start = started.get(config);
  if (start !== undefined) {
    started.delete(config);
    measure("api_ms", performance.now() - start);
  }
}
apiClient.interceptors.request.use(async (config) => {
  // Guard: don't refresh-before-refresh (would recurse / deadlock).
  if (
    config.url &&
    !config.url.includes("/auth/jwt/refresh") &&
    !config.url.includes("/auth/jwt/login")
  ) {
    await maybeRefreshToken();
  }
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const lang = (i18n.resolvedLanguage || i18n.language || "ru").toLowerCase().startsWith("en")
    ? "en"
    : "ru";
  if (!config.url?.startsWith("/api/telemetry/")) started.set(config, performance.now());
  const done = traceRequest(apiClient.getUri(config), config.method??"get",(k,v)=>config.headers.set(k,v));
  if (done) traces.set(config,done);
  config.headers["X-Lang"] = lang;
  config.headers["Accept-Language"] = lang === "en" ? "en-US,en;q=0.9" : "ru-RU,ru;q=0.9";
  return config;
});

// On 401 anywhere, drop the token and bounce to /login. The proactive
// refresh above usually keeps us off this path; this is the safety net
// for tokens that died unexpectedly (laptop sleeping over a weekend,
// admin force-logout, clock skew).
apiClient.interceptors.response.use(
  (response) => { finish(response.config,response.status); return response; },
  (error) => {
    if (axios.isCancel(error)) finish(error.config,499);
    if (axios.isAxiosError(error) && !axios.isCancel(error)) {
      finish(error.config,error.response?.status);
      if ((error.response?.status ?? 0) >= 500) {
        track("api_server_error");
        captureException(new Error(), "server");
      } else if (!error.response && error.request) {
        track(["ECONNABORTED","ETIMEDOUT"].includes(error.code ?? "") ? "api_timeout" : "api_network_error");
        captureException(new Error(), "network");
      }
    }
    if (error?.response?.status === 401) {
      useAuthStore.getState().logout();
      if (window.location.pathname !== "/login") {
        window.location.href = "/login?expired=1";
      }
    }
    return Promise.reject(error);
  },
);
