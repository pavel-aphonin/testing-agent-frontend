import {
  ApiOutlined,
  AppstoreOutlined,
  BookOutlined,
  CodeOutlined,
  ControlOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  InboxOutlined,

  PlayCircleOutlined,
  QuestionCircleOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";
import type { ComponentType } from "react";

import type { CurrentUser } from "@/types";

export type NavGroupKey = "ws" | "sys" | "root";

export interface NavGroupMeta {
  key: Exclude<NavGroupKey, "root">;
  label: string;
  i18nKey: string;
  icon: ComponentType<{ style?: React.CSSProperties }>;
}

export interface NavItemConfig {
  /** Canonical route path and storage key in `hidden_nav_items`. */
  key: string;
  /** Optional legacy route keys honored when checking `hidden_nav_items`. */
  legacyKeys?: readonly string[];
  /** Default Russian UI label. */
  label: string;
  /** i18n translation key (falls back to `label`). */
  i18nKey: string;
  /** Distinct Ant Design icon component so collapsed mode (80px) is unambiguous. */
  icon: ComponentType<{ style?: React.CSSProperties }>;
  /** Sidebar section where this entry lives. */
  group: NavGroupKey;
  /** Optional RBAC permission required to view this item (matches App.tsx). */
  permission?: string;
}

export const NAV_GROUPS: Record<Exclude<NavGroupKey, "root">, NavGroupMeta> = {
  ws: {
    key: "ws",
    label: "Рабочее пространство",
    i18nKey: "nav.groupWorkspace",
    icon: AppstoreOutlined,
  },
  sys: {
    key: "sys",
    label: "Администрирование",
    i18nKey: "nav.groupAdmin",
    icon: ControlOutlined,
  },
};

/**
 * Single source of truth for sidebar navigation items and Profile → Навигация
 * visibility toggles. Every icon is distinct across all groups so collapsed
 * sidebar icons never collide, and permission gates match `App.tsx` routes.
 */
export const NAV_ITEMS: readonly NavItemConfig[] = [
  // ── Рабочее пространство ───────────────────────────────────────────────
  {
    key: "/dashboard",
    label: "Дашборд",
    i18nKey: "nav.dashboard",
    icon: DashboardOutlined,
    group: "ws",
  },
  {
    key: "/runs",
    label: "Запуски",
    i18nKey: "nav.runs",
    icon: ExperimentOutlined,
    group: "ws",
    permission: "runs.view",
  },
  {
    key: "/scenarios",
    legacyKeys: ["/admin/scenarios"],
    label: "Сценарии",
    i18nKey: "nav.scenarios",
    icon: PlayCircleOutlined,
    group: "ws",
    permission: "scenarios.view",
  },
  {
    key: "/test-data",
    label: "Тестовые данные",
    i18nKey: "nav.testData",
    icon: DatabaseOutlined,
    group: "ws",
    permission: "test_data.view",
  },
  {
    key: "/knowledge",
    legacyKeys: ["/admin/knowledge"],
    label: "База знаний",
    i18nKey: "nav.knowledgeBase",
    icon: BookOutlined,
    group: "ws",
    permission: "knowledge.view",
  },
  {
    key: "/workspace/members",
    label: "Участники",
    i18nKey: "nav.workspaceMembers",
    icon: TeamOutlined,
    group: "ws",
  },
  {
    key: "/workspace/apps",
    label: "Мои приложения",
    i18nKey: "nav.workspaceApps",
    icon: AppstoreOutlined,
    group: "ws",
  },
  {
    key: "/apps/store",
    label: "Магазин приложений",
    i18nKey: "nav.appsStore",
    icon: ShopOutlined,
    group: "ws",
  },

  // ── Администрирование ──────────────────────────────────────────────────
  {
    key: "/dictionaries",
    legacyKeys: ["/workspace/dictionaries"],
    label: "Справочники",
    i18nKey: "nav.dictionaries",
    icon: FileTextOutlined,
    group: "sys",
  },
  {
    key: "/admin/models",
    label: "Модели ИИ",
    i18nKey: "nav.llmModels",
    icon: ApiOutlined,
    group: "sys",
    permission: "models.view",
  },
  {
    key: "/admin/module-assignments",
    label: "Модели по ролям",
    i18nKey: "nav.moduleAssignments",
    icon: DeploymentUnitOutlined,
    group: "sys",
    permission: "models.view",
  },
  {
    key: "/admin/system-prompts",
    legacyKeys: ["/system-prompts"],
    label: "Системные промпты",
    i18nKey: "nav.systemPrompts",
    icon: CodeOutlined,
    group: "sys",
    permission: "users.view",
  },
  {
    key: "/admin/users",
    label: "Пользователи",
    i18nKey: "nav.users",
    icon: UserOutlined,
    group: "sys",
    permission: "users.view",
  },
  {
    key: "/admin/apps",
    label: "Модерация приложений",
    i18nKey: "nav.adminApps",
    icon: SafetyCertificateOutlined,
    group: "sys",
    permission: "apps.moderate",
  },
  {
    key: "/admin/feedback",
    label: "Обращения",
    i18nKey: "nav.feedback",
    icon: InboxOutlined,
    group: "sys",
    permission: "users.view",
  },
  {
    key: "/settings",
    label: "Настройки",
    i18nKey: "nav.settings",
    icon: SettingOutlined,
    group: "sys",
    permission: "settings.view",
  },

  {
    key: "/admin/byok",
    label: "Доступ к ключам",
    i18nKey: "nav.byok",
    icon: SafetyCertificateOutlined,
    group: "sys",
    permission: "byok.system",
  },
  // ── Отдельный верхнеуровневый пункт ────────────────────────────────────
  {
    key: "/help",
    label: "Справка",
    i18nKey: "nav.help",
    icon: QuestionCircleOutlined,
    group: "root",
  },
] as const;

export function canViewNavItem(
  user: CurrentUser | null | undefined,
  permission?: string,
): boolean {
  if (!permission) return true;
  if (!user) return false;
  if (user.is_superuser) return true;
  if (permission === "byok.system") return false;
  const perms = user.permissions;
  if (Array.isArray(perms) && perms.length > 0) {
    return perms.includes(permission);
  }
  // Fallback before permissions array finishes hydrating
  if (user.role === "admin") return true;
  if (permission === "runs.view" || permission === "settings.view") return true;
  return false;
}

/**
 * Resolves the active sidebar menu key for `pathname` without any false
 * fallback to `/runs` or `/` when visiting non-sidebar routes (such as
 * `/profile`, `/whats-new`, `/whatsnew/:version`, `/admin/devices`,
 * `/widget-templates`, `/widget-packages`, or hidden menu items).
 *
 * Also maps legacy `/admin/scenarios*` → `/scenarios` and
 * `/admin/knowledge*` → `/knowledge` so existing bookmarks highlight cleanly.
 */
export function resolveActiveNavKey(
  pathname: string,
  visibleKeys: ReadonlySet<string>,
): string | null {
  if (pathname === "/widget-templates" || pathname === "/widget-packages") {
    return visibleKeys.has("/dashboard") ? "/dashboard" : null;
  }

  // Runs ("/" or "/runs" or "/runs/*") — NEVER match arbitrary "/" prefixes!
  if (pathname === "/" || pathname === "/runs" || pathname.startsWith("/runs/")) {
    if (visibleKeys.has("/runs")) return "/runs";
    if (visibleKeys.has("/")) return "/";
    return null;
  }

  // Legacy & workspace-clean Scenarios routes
  if (
    pathname === "/scenarios" ||
    pathname.startsWith("/scenarios/") ||
    pathname === "/admin/scenarios" ||
    pathname.startsWith("/admin/scenarios/")
  ) {
    if (visibleKeys.has("/scenarios")) return "/scenarios";
    if (visibleKeys.has("/admin/scenarios")) return "/admin/scenarios";
    return null;
  }

  // Legacy & workspace-clean Knowledge Base routes
  if (
    pathname === "/knowledge" ||
    pathname.startsWith("/knowledge/") ||
    pathname === "/admin/knowledge" ||
    pathname.startsWith("/admin/knowledge/")
  ) {
    if (visibleKeys.has("/knowledge")) return "/knowledge";
    if (visibleKeys.has("/admin/knowledge")) return "/admin/knowledge";
    return null;
  }

  // Legacy /system-prompts bookmark
  if (
    pathname === "/system-prompts" ||
    pathname.startsWith("/system-prompts/")
  ) {
    if (visibleKeys.has("/admin/system-prompts")) return "/admin/system-prompts";
    return null;
  }

  // App detail pages (/apps/:id) belong conceptually under App Store (/apps/store)
  if (pathname.startsWith("/apps/") && visibleKeys.has("/apps/store")) {
    return "/apps/store";
  }

  // Exact path-segment match against visible sidebar keys (longest match wins)
  const candidates = Array.from(visibleKeys)
    .filter((k) => k !== "/" && k !== "/runs" && !k.startsWith("app:"))
    .filter((k) => pathname === k || pathname.startsWith(`${k}/`))
    .sort((a, b) => b.length - a.length);

  return candidates[0] ?? null;
}
