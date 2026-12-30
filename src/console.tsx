import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "antd/dist/reset.css";
import "@/polish.css";
import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, useLocation } from "react-router-dom";

import { Login } from "@/pages/Login";
import { BrandingSync } from "@/components/BrandingSync";
import { LoginTheme } from "@/components/LoginTheme";
import { isAppSubdomainHost } from "@/utils/domainRouting";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import { tryReloadOnceOnStaleChunk } from "@/utils/chunks";
import "@/i18n/initial";

const App = lazy(() => import("@/App").catch(error => {
  window.dispatchEvent(new Event("ta:boot-error"));
  throw error;
}));
function Shell() {
  const location = useLocation();
  const signedIn = useAuthStore(s => !!s.user && !!s.token);
  const { pathname, search } = location;
  if (!signedIn && (pathname === "/dashboard" || (pathname === "/" && isAppSubdomainHost()))) {
    return <Navigate to="/login" state={pathname === "/" ? null : {from: location}} replace />;
  }
  if (!signedIn && /^\/login\/?$/i.test(pathname) && new URLSearchParams(search).get("expired") !== "1") {
    return <><BrandingSync /><Login themeControl={<LoginTheme />} /></>;
  }
  return <Suspense fallback={<div className="ta-entry-loading" role="status"><div className="ring" /></div>}>
    <App />
  </Suspense>;
}

if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    const payload = event.payload ?? new Error("Failed to fetch dynamically imported module");
    if (tryReloadOnceOnStaleChunk(payload)) {
      event.preventDefault();
    }
  });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Invalidate account-specific data on exit or account replacement, not token refresh.
const stopSessionWatch = useAuthStore.subscribe((next, previous) => {
  if (previous.user && next.user?.id !== previous.user.id) {
    queryClient.clear();
    useWorkspaceStore.getState().setCurrent(null);
  }
});
if (import.meta.hot) import.meta.hot.dispose(stopSessionWatch);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// Hide the boot splash defined in index.html. We need to keep it up
// until AntD's CSS-in-JS has actually flushed its style tags into
// <head> — otherwise the user sees a few hundred ms of "DOM rendered
// but invisible" because ``.ant-card`` etc. don't have computed
// backgrounds yet (we hit this once already, see PER-89).
//
// Two animation frames (~32 ms) wasn't long enough on cold load.
// Instead we poll until at least one AntD class has a meaningful
// computed style, with a 1-second hard cap so a broken page can
// still show whatever it has rather than spin forever.
const splash = document.getElementById("ta-boot-splash");
if (splash) {
  // Safari suspends animation frames in background tabs. Enforce the boot
  // deadline independently so returning to a loaded tab never replays the splash.
  const deadline = window.setTimeout(() => splash.remove(), 1000);
  const check = (): void => {
    if (!splash.isConnected) return;
    const probe = document.querySelector<HTMLElement>(
      ".lp-intro .primary, .login-panel, .ant-card, .ant-form-item, .ant-input, .ant-btn, .ant-typography",
    );
    let ready = false;
    if (probe) {
      const cs = window.getComputedStyle(probe);
      // AntD components always set non-zero padding OR a defined
      // background once their styles inject. Either signal is good
      // enough — we just need to know "the rules have applied".
      const padded = Boolean(
        cs.padding && cs.padding !== "0px",
      );
      const bg = cs.backgroundColor;
      const styledBg = Boolean(
        bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent",
      );
      ready = padded || styledBg;
    }
    if (ready) {
      window.clearTimeout(deadline);
      splash.classList.add("fade");
      // Remove from the DOM after the fade transition so screen
      // readers don't keep announcing it.
      setTimeout(() => splash.remove(), 250);
      return;
    }
    requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}
