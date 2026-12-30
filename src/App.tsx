import { useQuery } from "@tanstack/react-query";
import { ConfigProvider, Skeleton, theme as antdTheme } from "antd";
import enUS from "antd/locale/en_US";
import ruRU from "antd/locale/ru_RU";
import { Suspense, lazy, useEffect, useState } from "react";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Route, Routes } from "react-router-dom";

import { fetchMe } from "@/api/auth";
import { getMySettings } from "@/api/settings";
import { AppLayout } from "@/components/AppLayout";
import { BrandingSync } from "@/components/BrandingSync";
import { NotifyHost } from "@/components/NotifyHost";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { WhatsNewProvider } from "@/components/WhatsNew";
import { composeTokens, useBranding, useUserThemeOverrides } from "@/hooks/useBranding";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { WorkspaceGate } from "@/pages/NoAccess";
import { Login } from "@/pages/Login";
import { useAuthStore } from "@/store/auth";
import { isAppSubdomainHost } from "@/utils/domainRouting";
import { tryReloadOnceOnStaleChunk } from "@/utils/chunks";

function lazyNamed<M extends Record<string, unknown>, K extends keyof M>(
  loader: () => Promise<M>,
  name: K,
): ComponentType<unknown> {
  return lazy(async () => {
    try {
      const mod = await loader();
      return { default: mod[name] as ComponentType<unknown> };
    } catch (err) {
      if (tryReloadOnceOnStaleChunk(err)) {
        // Suspend forever while browser reloads so ErrorBoundary never flashes
        return new Promise<never>(() => {});
      }
      throw err;
    }
  });
}

const Runs = lazyNamed(() => import("@/pages/Runs"), "Runs");
const RunProgress = lazyNamed(() => import("@/pages/RunProgress"), "RunProgress");
const RunResults = lazyNamed(() => import("@/pages/RunResults"), "RunResults");
const loadDashboard = () => import("@/pages/DashboardPage");
const DashboardPage = lazyNamed(loadDashboard, "DashboardPage");
const WidgetTemplatesPage = lazyNamed(() => import("@/pages/WidgetTemplatesPage"), "WidgetTemplatesPage");
const WidgetPackagesPage = lazyNamed(() => import("@/pages/WidgetPackagesPage"), "WidgetPackagesPage");
const Settings = lazyNamed(() => import("@/pages/Settings"), "Settings");
const Profile = lazyNamed(() => import("@/pages/Profile"), "Profile");
const HelpPage = lazyNamed(() => import("@/pages/Help"), "HelpPage");
const WhatsNewPage = lazyNamed(() => import("@/pages/WhatsNewPage"), "WhatsNewPage");
const FeedbackInbox = lazyNamed(() => import("@/pages/FeedbackInbox"), "FeedbackInbox");
const TestData = lazyNamed(() => import("@/pages/TestData"), "TestData");
const AdminUsers = lazyNamed(() => import("@/pages/AdminUsers"), "AdminUsers");
const AdminModels = lazyNamed(() => import("@/pages/AdminModels"), "AdminModels");
const AdminModuleAssignments = lazyNamed(
  () => import("@/pages/AdminModuleAssignments"),
  "AdminModuleAssignments",
);
const AdminDevices = lazyNamed(() => import("@/pages/AdminDevices"), "AdminDevices");
const AdminKnowledge = lazyNamed(() => import("@/pages/AdminKnowledge"), "AdminKnowledge");
const AdminScenarios = lazyNamed(() => import("@/pages/AdminScenarios"), "AdminScenarios");
const AdminScenarioEdit = lazyNamed(() => import("@/pages/AdminScenarios"), "AdminScenarioEdit");
const AdminScenarioShapes = lazyNamed(() => import("@/pages/AdminScenarioShapes"), "AdminScenarioShapes");
const AdminSystemPrompts = lazyNamed(() => import("@/pages/AdminSystemPrompts"), "AdminSystemPrompts");
const Dictionaries = lazyNamed(() => import("@/pages/Dictionaries"), "Dictionaries");
const WorkspaceApps = lazyNamed(() => import("@/pages/WorkspaceApps"), "WorkspaceApps");
const WorkspaceMembers = lazyNamed(() => import("@/pages/WorkspaceMembers"), "WorkspaceMembers");
const AppsStore = lazyNamed(() => import("@/pages/AppsStore"), "AppsStore");
const AppDetail = lazyNamed(() => import("@/pages/AppDetail"), "AppDetail");
const AdminApps = lazyNamed(() => import("@/pages/AdminApps"), "AdminApps");
const Access = lazyNamed(() => import("@/pages/access/Access"), "Access");
const RunnersPage = lazyNamed(() => import("@/pages/RunnersPage"), "RunnersPage");
const LandingPage = lazyNamed(() => import("@/pages/ConsoleLanding"), "ConsoleLanding");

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

  // Download the route while WorkspaceGate checks access. Rendering stays gated.
  useEffect(() => {
    if (isAuthed && /^\/dashboard(?:\/|$)/.test(location.pathname)) {
      void loadDashboard().catch(() => {}); // lazyNamed handles failed chunks on render.
    }
  }, [isAuthed]);

  // Refresh user data (permissions, role) on page load ONLY when a token exists.
  const setUser = useAuthStore((s) => s.setUser);
  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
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
      <WhatsNewProvider>
        <Suspense
          fallback={
            <div
              style={{
                minHeight: "60vh",
                padding: "32px 24px",
                boxSizing: "border-box",
              }}
            >
              <Skeleton active paragraph={{ rows: 8 }} />
            </div>
          }
        >
          <Routes>
            <Route
              path="/"
              element={
                isAppSubdomainHost() ? (
                  <Navigate to="/dashboard" replace />
                ) : (
                  <LandingPage />
                )
              }
            />
            <Route path="/welcome" element={<LandingPage />} />
            <Route path="/login" element={<Login />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/runs" element={<Runs />} />
              <Route path="/runs/:id/progress" element={<RunProgress />} />
              <Route path="/runs/:id/results" element={<RunResults />} />
              <Route path="/dashboard" element={<WorkspaceGate><DashboardPage /></WorkspaceGate>} />
              <Route path="/dashboard/templates" element={<WidgetTemplatesPage />} />
              <Route path="/dashboard/packages" element={<WidgetPackagesPage />} />
              <Route path="/dashboard/:id" element={<WorkspaceGate><DashboardPage /></WorkspaceGate>} />
              <Route path="/widget-templates" element={<WidgetTemplatesPage />} />
              <Route path="/widget-packages" element={<WidgetPackagesPage />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/profile/account" element={<Profile />} />
              <Route path="/profile/*" element={<Access />} />
              <Route path="/admin/byok/*" element={<Access />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/help/:slug" element={<HelpPage />} />
              <Route path="/whats-new" element={<WhatsNewPage />} />
              <Route path="/whats-new/:version" element={<WhatsNewPage />} />
              <Route path="/whatsnew" element={<Navigate to="/whats-new" replace />} />
              <Route path="/whatsnew/:version" element={<WhatsNewPage />} />
              <Route
                path="/system-prompts"
                element={<Navigate to="/admin/system-prompts" replace />}
              />

              {/* Workspace-clean routes */}
              <Route
                path="/scenarios"
                element={
                  <ProtectedRoute requirePermission="scenarios.view">
                    <AdminScenarios />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/scenarios/:id"
                element={
                  <ProtectedRoute requirePermission="scenarios.view">
                    <AdminScenarioEdit />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/knowledge"
                element={
                  <ProtectedRoute requirePermission="knowledge.view">
                    <AdminKnowledge />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/feedback"
                element={
                  <ProtectedRoute requirePermission="users.view">
                    <FeedbackInbox />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/test-data"
                element={
                  <ProtectedRoute requirePermission="test_data.view">
                    <TestData />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute requirePermission="users.view">
                    <AdminUsers />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/models"
                element={
                  <ProtectedRoute requirePermission="models.view">
                    <AdminModels />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/module-assignments"
                element={
                  <ProtectedRoute requirePermission="models.view">
                    <AdminModuleAssignments />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/devices"
                element={
                  <ProtectedRoute requirePermission="devices.view">
                    <AdminDevices />
                  </ProtectedRoute>
                }
              />

              {/* Legacy bookmarks & tests kept seamlessly functional */}
              <Route
                path="/admin/knowledge"
                element={
                  <ProtectedRoute requirePermission="knowledge.view">
                    <AdminKnowledge />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/scenarios"
                element={
                  <ProtectedRoute requirePermission="scenarios.view">
                    <AdminScenarios />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/scenarios/:id"
                element={
                  <ProtectedRoute requirePermission="scenarios.view">
                    <AdminScenarioEdit />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/scenario-shapes"
                element={
                  <ProtectedRoute requirePermission="scenarios.view">
                    <AdminScenarioShapes />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/system-prompts"
                element={
                  <ProtectedRoute requirePermission="users.view">
                    <AdminSystemPrompts />
                  </ProtectedRoute>
                }
              />
              <Route path="/dictionaries/*" element={<Dictionaries />} />
              <Route path="/runners" element={<RunnersPage />} />
              <Route path="/workspace/members" element={<WorkspaceMembers />} />
              <Route
                path="/workspace/dictionaries"
                element={<Navigate to="/dictionaries?origin=user" replace />}
              />
              <Route path="/apps/store" element={<AppsStore />} />
              <Route path="/apps/:id" element={<AppDetail />} />
              <Route path="/workspace/apps" element={<WorkspaceApps />} />
              <Route
                path="/admin/apps"
                element={
                  <ProtectedRoute requirePermission="apps.moderate">
                    <AdminApps />
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </WhatsNewProvider>
    </ConfigProvider>
  );
}
