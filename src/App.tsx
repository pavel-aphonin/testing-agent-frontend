import { useQuery } from "@tanstack/react-query";
import { ConfigProvider, Spin, theme as antdTheme } from "antd";
import enUS from "antd/locale/en_US";
import ruRU from "antd/locale/ru_RU";
import { Suspense, lazy, useEffect } from "react";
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
import { Login } from "@/pages/Login";
import { useAuthStore } from "@/store/auth";

// PER-181: route-based code splitting. Pre-splitting the bundle hit
// ~3.6 MB (Monaco + React Flow + admin charts all in one chunk), so
// every cold load had to wait for the entire admin surface even on
// the login page. Lazy-loaded pages each go into their own Vite chunk;
// only Login + AppLayout + the auth-store bootstrap stay in the main
// bundle so /login renders instantly.
//
// ``lazyNamed`` wraps the named-export pattern most of our pages use
// (we don't have default exports). React.lazy requires { default: ... }
// so we synthesise one from the module's named export.
function lazyNamed<M extends Record<string, unknown>, K extends keyof M>(
  loader: () => Promise<M>,
  name: K,
): ComponentType<unknown> {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[name] as ComponentType<unknown> };
  });
}

const Runs = lazyNamed(() => import("@/pages/Runs"), "Runs");
const RunProgress = lazyNamed(() => import("@/pages/RunProgress"), "RunProgress");
const RunResults = lazyNamed(() => import("@/pages/RunResults"), "RunResults");
const DashboardPage = lazyNamed(() => import("@/pages/DashboardPage"), "DashboardPage");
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
const WorkspaceDictionaries = lazyNamed(() => import("@/pages/WorkspaceDictionaries"), "WorkspaceDictionaries");
const WorkspaceMembers = lazyNamed(() => import("@/pages/WorkspaceMembers"), "WorkspaceMembers");
const AppsStore = lazyNamed(() => import("@/pages/AppsStore"), "AppsStore");
const AppDetail = lazyNamed(() => import("@/pages/AppDetail"), "AppDetail");
const AdminApps = lazyNamed(() => import("@/pages/AdminApps"), "AdminApps");
const RFExample = lazyNamed(() => import("@/pages/RFExample"), "RFExample");

const ANTD_LOCALES = { en: enUS, ru: ruRU } as const;

export default function App() {
  const { i18n } = useTranslation();
  const isAuthed = useAuthStore((s) => Boolean(s.token));

  // Refresh user data (permissions, role) on every page load so that
  // permission changes by admins take effect without re-login.
  const setUser = useAuthStore((s) => s.setUser);
  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    enabled: isAuthed,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (meQuery.data) {
      setUser(meQuery.data);
    }
  }, [meQuery.data, setUser]);

  // Once the user is logged in, fetch their saved language and apply it.
  const settingsQuery = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
    enabled: isAuthed,
    staleTime: 60_000,
  });

  useEffect(() => {
    const lang = settingsQuery.data?.language;
    if (lang && lang !== i18n.language) {
      i18n.changeLanguage(lang);
    }
  }, [settingsQuery.data?.language, i18n]);

  const antdLocale =
    ANTD_LOCALES[i18n.language as keyof typeof ANTD_LOCALES] ?? enUS;

  const resolvedTheme = useResolvedTheme();
  const branding = useBranding();
  const userOverrides = useUserThemeOverrides();
  const isDark = resolvedTheme === "dark";

  // Final token set = defaults → system branding → personal overrides.
  const tokens = composeTokens(resolvedTheme, branding.systemTokens, userOverrides);

  // Sync body background + sidebar CSS variables so non-AntD elements
  // (sidebar, layout backgrounds, inline cards) pick up the right
  // theme colors automatically. CSS vars are read by AppLayout.
  useEffect(() => {
    const bg = tokens.antd.colorBgLayout as string;
    document.body.style.background = bg;
    document.body.dataset.theme = resolvedTheme;
    document.documentElement.style.setProperty("--ta-sidebar-bg", tokens.sidebar.bg);
    document.documentElement.style.setProperty("--ta-sidebar-hover", tokens.sidebar.itemHoverBg);
    document.documentElement.style.setProperty("--ta-sidebar-active", tokens.sidebar.itemSelectedBg);
  }, [resolvedTheme, tokens.antd.colorBgLayout, tokens.sidebar.bg, tokens.sidebar.itemHoverBg, tokens.sidebar.itemSelectedBg]);

  return (
    <ConfigProvider
      locale={antdLocale}
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: tokens.antd,
        components: {
          Menu: {
            darkItemBg: tokens.sidebar.bg,
            darkSubMenuItemBg: tokens.sidebar.bg,
            darkItemHoverBg: tokens.sidebar.itemHoverBg,
            darkItemSelectedBg: tokens.sidebar.itemSelectedBg,
          },
        },
      }}
    >
      {/* Themed notification host. Must live INSIDE ConfigProvider so
          notification popups inherit the dark/light theme tokens —
          AntD's static `notification.success(...)` API does not. */}
      <NotifyHost />
      {/* Mounted once at the app root so <title> and favicon sync with
          branding on every route, including /login. */}
      <BrandingSync />
      {/* WhatsNewProvider owns the "Что нового" modal state. Mounted
          above <Routes> so the sidebar plaque, footer and any future
          callsite can call useWhatsNew().open() from anywhere. */}
      <WhatsNewProvider>
      <Suspense
        fallback={
          <div
            style={{
              minHeight: "60vh",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Spin size="large" />
          </div>
        }
      >
      <Routes>
        <Route path="/login" element={<Login />} />
        {/* Vanilla React Flow demo. No AppLayout, no auth, no AntD
            wrappers — used to verify the library itself works in
            our app environment, isolated from our customisations. */}
        <Route path="/rf-test" element={<RFExample />} />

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
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/dashboard/:id" element={<DashboardPage />} />
          <Route path="/widget-templates" element={<WidgetTemplatesPage />} />
          <Route path="/widget-packages" element={<WidgetPackagesPage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/help/:slug" element={<HelpPage />} />
          <Route path="/whatsnew/:version" element={<WhatsNewPage />} />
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
          <Route
            path="/dictionaries/*"
            element={
              <ProtectedRoute requirePermission="dictionaries.view">
                <Dictionaries />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workspace/members"
            element={<WorkspaceMembers />}
          />
          <Route
            path="/workspace/dictionaries"
            element={<WorkspaceDictionaries />}
          />
          <Route path="/apps/store" element={<AppsStore />} />
          <Route path="/apps/:id" element={<AppDetail />} />
          <Route path="/workspace/apps" element={<WorkspaceApps />} />
          <Route
            path="/admin/apps"
            element={
              <ProtectedRoute requirePermission="dictionaries.edit">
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
