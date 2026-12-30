import "@/i18n";
import { useQuery } from "@tanstack/react-query";
import { ConfigProvider, Skeleton, theme as antdTheme } from "antd";
import enUS from "antd/locale/en_US";
import ruRU from "antd/locale/ru_RU";
import { Suspense, lazy, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSection } from "@/observability/product";
import { Navigate, useLocation } from "react-router-dom";

import { fetchMe } from "@/api/auth";
import { getMySettings } from "@/api/settings";
import { BrandingSync } from "@/components/BrandingSync";
import { NotifyHost } from "@/components/NotifyHost";
import { composeTokens, useBranding, useUserThemeOverrides } from "@/hooks/useBranding";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Login } from "@/pages/Login";
import { useAuthStore } from "@/store/auth";
import { isAppSubdomainHost } from "@/utils/domainRouting";

import { recoverRoute } from "@/utils/chunks";

const AppRoutes = lazy(() => import("./AppRoutes").catch(recoverRoute));

type UserThemeOverridesValue = ReturnType<typeof useUserThemeOverrides>;

/**
 * Mounted ONLY when `Boolean(token)` is true so cold `/login` loads never
 * subscribe to `/api/settings` or trigger 401 refresh waterfalls.
 */
function AuthedUserThemeOverridesSync({
  onChange,
}: {
  onChange: (overrides: UserThemeOverridesValue) => void;
}) {
  const overrides = useUserThemeOverrides();
  useEffect(() => {
    onChange(overrides);
  }, [overrides, onChange]);
  return null;
}

export default function App() {
  const { i18n } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const isAuthed = Boolean(token && token.trim());

  const location = useLocation();
  const { pathname } = location;
  useSection(pathname, isAuthed);
  const loginPage = /^\/login\/?$/i.test(pathname);
  const needsLogin = !isAuthed && (pathname === "/dashboard" || (pathname === "/" && isAppSubdomainHost()));
  // Refresh user data (permissions, role) on page load ONLY when a token exists.
  const setUser = useAuthStore((s) => s.setUser);
  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => fetchMe(signal),
    enabled: isAuthed,
    retry: false,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (meQuery.data) {
      setUser(meQuery.data);
    }
  }, [meQuery.data, setUser]);

  // Once the user is logged in, fetch their saved settings ONLY when a token exists.
  const settingsQuery = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
    enabled: isAuthed,
    retry: false,
    staleTime: 60_000,
  });

  // Apply backend language ONLY if the user hasn't already locked an explicit
  // browser language preference, and mark it explicit so cold reloads never flash RU → EN.
  useEffect(() => {
    const lang = settingsQuery.data?.language;
    if (!lang) return;
    try {
      if (!localStorage.getItem("ta-language-explicit")) {
        localStorage.setItem("ta-language", lang);
        localStorage.setItem("ta-language-explicit", "1");
        if (typeof document !== "undefined") {
          document.documentElement.lang = lang;
        }
        if (lang !== i18n.language) {
          void i18n.changeLanguage(lang);
        }
      }
    } catch {
      if (lang !== i18n.language) {
        void i18n.changeLanguage(lang);
      }
    }
  }, [settingsQuery.data?.language, i18n]);

  const [reduceMotion, setReduceMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(media.matches);
    media.addEventListener("change", sync);
    sync();
    return () => media.removeEventListener("change", sync);
  }, []);

  const antdLocale = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en")
    ? enUS
    : ruRU;

  const resolvedTheme = useResolvedTheme();
  const branding = useBranding();
  const [authedOverrides, setAuthedOverrides] = useState<UserThemeOverridesValue>(null);
  const userOverrides = isAuthed ? authedOverrides : null;
  const isDark = resolvedTheme === "dark";

  // Final token set = defaults → system branding → personal overrides.
  const tokens = composeTokens(resolvedTheme, branding.systemTokens, userOverrides);

  // Sync body background + sidebar CSS variables so non-AntD elements
  // (sidebar, layout backgrounds, inline cards) pick up the right
  // theme colors automatically. CSS vars are read by AppLayout & polish.css.
  useEffect(() => {
    const bg = tokens.antd.colorBgLayout as string;
    const primary = tokens.antd.colorPrimary as string;
    document.body.style.background = bg;
    document.body.dataset.theme = resolvedTheme;
    document.documentElement.style.setProperty("--ta-color-primary", primary);
    document.documentElement.style.setProperty("--ta-sidebar-bg", tokens.sidebar.bg);
    document.documentElement.style.setProperty("--ta-sidebar-hover", tokens.sidebar.itemHoverBg);
    document.documentElement.style.setProperty("--ta-sidebar-active", tokens.sidebar.itemSelectedBg);
  }, [
    resolvedTheme,
    tokens.antd.colorBgLayout,
    tokens.antd.colorPrimary,
    tokens.sidebar.bg,
    tokens.sidebar.itemHoverBg,
    tokens.sidebar.itemSelectedBg,
  ]);

  return (
    <ConfigProvider
      locale={antdLocale}
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: reduceMotion ? { ...tokens.antd, motion: false } : tokens.antd,
        components: {
          Menu: {
            itemHeight: 36,
            itemMarginBlock: 2,
            darkItemBg: tokens.sidebar.bg,
            darkSubMenuItemBg: tokens.sidebar.bg,
            darkItemHoverBg: tokens.sidebar.itemHoverBg,
            darkItemSelectedBg: tokens.sidebar.itemSelectedBg,
          },
        },
      }}
    >
      {isAuthed && <AuthedUserThemeOverridesSync onChange={setAuthedOverrides} />}
      <NotifyHost />
      <BrandingSync />
      {loginPage ? <Login themeControl={<ThemeSwitcher compact />} expiredControls={<><LanguageSwitcher /><ThemeSwitcher /></>} /> : needsLogin ? (
        <Navigate to="/login" state={pathname === "/" ? null : { from: location }} replace />
      ) : (
        <Suspense fallback={<Skeleton active paragraph={{ rows: 8 }} />}>
          <AppRoutes />
        </Suspense>
      )}
    </ConfigProvider>
  );
}
