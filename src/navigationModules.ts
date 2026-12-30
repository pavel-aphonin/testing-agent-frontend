// Only static code is warmed. Route guards and queries run on navigation.
export const navigationModules = {
  "/dashboard": () => import("@/pages/DashboardPage"),
  "/runs": () => import("@/pages/Runs"),
  "/scenarios": () => import("@/pages/AdminScenarios"),
  "/test-data": () => import("@/pages/TestData"),
  "/knowledge": () => import("@/pages/AdminKnowledge"),
  "/workspace/members": () => import("@/pages/WorkspaceMembers"),
  "/workspace/apps": () => import("@/pages/WorkspaceApps"),
  "/apps/store": () => import("@/pages/AppsStore"),
  "/dictionaries": () => import("@/pages/Dictionaries"),
  "/admin/models": () => import("@/pages/AdminModels"),
  "/admin/module-assignments": () => import("@/pages/AdminModuleAssignments"),
  "/admin/system-prompts": () => import("@/pages/AdminSystemPrompts"),
  "/admin/users": () => import("@/pages/AdminUsers"),
  "/admin/apps": () => import("@/pages/AdminApps"),
  "/admin/feedback": () => import("@/pages/FeedbackInbox"),
  "/settings": () => import("@/pages/Settings"),
  "/admin/byok": () => import("@/pages/access/Access"),
  "/help": () => import("@/pages/Help"),
} as const;

export function warmNavigation(path: string) {
  if (!Object.hasOwn(navigationModules, path) || navigator.onLine === false) return;
  const connection = (navigator as Navigator & { connection?: {saveData?: boolean; effectiveType?: string} }).connection;
  if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;
  // A failed speculative import must never interrupt the current screen.
  void navigationModules[path as keyof typeof navigationModules]().catch(() => {});
}
