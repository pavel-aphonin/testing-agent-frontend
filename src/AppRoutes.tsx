import { navigationModules } from "./navigationModules";
import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { Skeleton } from "antd";
import { useAuthStore } from "@/store/auth";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/AppLayout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { WhatsNewProvider } from "@/components/WhatsNew";
import { WorkspaceGate } from "@/pages/NoAccess";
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

const Runs = lazyNamed(navigationModules["/runs"], "Runs");
const RunProgress = lazyNamed(() => import("@/pages/RunProgress"), "RunProgress");
const RunResults = lazyNamed(() => import("@/pages/RunResults"), "RunResults");
const loadDashboard = navigationModules["/dashboard"];
const DashboardPage = lazyNamed(loadDashboard, "DashboardPage");
const WidgetTemplatesPage = lazyNamed(() => import("@/pages/WidgetTemplatesPage"), "WidgetTemplatesPage");
const WidgetPackagesPage = lazyNamed(() => import("@/pages/WidgetPackagesPage"), "WidgetPackagesPage");
const Settings = lazyNamed(navigationModules["/settings"], "Settings");
const Profile = lazyNamed(() => import("@/pages/Profile"), "Profile");
const HelpPage = lazyNamed(navigationModules["/help"], "HelpPage");
const WhatsNewPage = lazyNamed(() => import("@/pages/WhatsNewPage"), "WhatsNewPage");
const FeedbackInbox = lazyNamed(navigationModules["/admin/feedback"], "FeedbackInbox");
const TestData = lazyNamed(navigationModules["/test-data"], "TestData");
const AdminUsers = lazyNamed(navigationModules["/admin/users"], "AdminUsers");
const AdminModels = lazyNamed(navigationModules["/admin/models"], "AdminModels");
const AdminModuleAssignments = lazyNamed(
  navigationModules["/admin/module-assignments"],
  "AdminModuleAssignments",
);
const AdminDevices = lazyNamed(() => import("@/pages/AdminDevices"), "AdminDevices");
const AdminKnowledge = lazyNamed(navigationModules["/knowledge"], "AdminKnowledge");
const AdminScenarios = lazyNamed(navigationModules["/scenarios"], "AdminScenarios");
const AdminScenarioEdit = lazyNamed(navigationModules["/scenarios"], "AdminScenarioEdit");
const AdminScenarioShapes = lazyNamed(() => import("@/pages/AdminScenarioShapes"), "AdminScenarioShapes");
const AdminSystemPrompts = lazyNamed(navigationModules["/admin/system-prompts"], "AdminSystemPrompts");
const Dictionaries = lazyNamed(navigationModules["/dictionaries"], "Dictionaries");
const WorkspaceApps = lazyNamed(navigationModules["/workspace/apps"], "WorkspaceApps");
const WorkspaceMembers = lazyNamed(navigationModules["/workspace/members"], "WorkspaceMembers");
const AppsStore = lazyNamed(navigationModules["/apps/store"], "AppsStore");
const AppDetail = lazyNamed(() => import("@/pages/AppDetail"), "AppDetail");
const AdminApps = lazyNamed(navigationModules["/admin/apps"], "AdminApps");
const Access = lazyNamed(navigationModules["/admin/byok"], "Access");
const RunnersPage = lazyNamed(() => import("@/pages/RunnersPage"), "RunnersPage");
const LandingPage = lazyNamed(() => import("@/pages/ConsoleLanding"), "ConsoleLanding");

export default function AppRoutes() {
  const isAuthed = useAuthStore(s => Boolean(s.token));
  // Download the route while WorkspaceGate checks access. Rendering stays gated.
  useEffect(() => {
    if (isAuthed && /^\/dashboard(?:\/|$)/.test(location.pathname)) {
      void loadDashboard().catch(() => {}); // lazyNamed handles failed chunks on render.
    }
  }, [isAuthed]);

  return (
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
  );
}
