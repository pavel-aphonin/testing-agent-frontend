import {
  DesktopOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MessageOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Dropdown,
  Grid,
  Layout,
  Menu,
  Skeleton,
  Space,
  theme as antdTheme,
  Tooltip,
  Typography,
} from "antd";
import type { MenuProps } from "antd";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";

import { listInstallations } from "@/api/apps";
import { avatarAssetUrl } from "@/api/profile";
import { listReleaseNotes } from "@/api/releaseNotes";
import { getMySettings } from "@/api/settings";
import { AppSlots } from "@/components/AppSlots";
import { CommandPalette, CommandPaletteTrigger } from "@/components/CommandPalette";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MarkovLogo } from "@/components/MarkovLogo";
import { quietDemo } from "@/api/localDemo";
import { NotificationsBell } from "@/components/NotificationsBell";
import { WhatsNewPlaque, useWhatsNew } from "@/components/WhatsNew";
import { WorkerStatusBadge } from "@/components/WorkerStatusBadge";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import {
  canViewNavItem,
  NAV_GROUPS,
  NAV_ITEMS,
  resolveActiveNavKey,
} from "@/constants/navigation";
import { DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useAuthStore } from "@/store/auth";
import { useThemeStore, type ThemeMode } from "@/store/theme";
import { useWorkspaceStore } from "@/store/workspace";
import type { AppInstallationRead } from "@/types";
import { resolveDynamicIcon } from "@/utils/dynamicIcons";

const LazyAssistantDrawer = lazy(() =>
  import("@/components/AssistantDrawer").then((m) => ({ default: m.AssistantDrawer })),
);

const LazyAppRunner = lazy(() =>
  import("@/components/AppRunner").then((m) => ({ default: m.AppRunner })),
);

const { Header, Sider, Content } = Layout;

const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.15.0";
const APP_BUILD = typeof __APP_BUILD__ !== "undefined" ? __APP_BUILD__ : "2026.12.18";

const HEADER_HEIGHT = 64;
const MIN_SIDER_WIDTH = 220;
const MAX_SIDER_WIDTH = 480;
const COLLAPSED_WIDTH = 80;
const DEFAULT_WIDTH = 248;
const AUTO_COLLAPSE_BREAKPOINT = 1024;

const SIDER_COLLAPSED_KEY = "ta-sider-collapsed";
const SIDER_WIDTH_KEY = "ta-sider-width-v4";
const SIDER_GROUPS_KEY = "ta-sider-groups";

type SidebarMenuEntry = {
  key: string;
  icon: React.ReactNode;
  label: React.ReactNode;
  title: string;
};

export function AppLayout() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const quiet = quietDemo() && location.pathname.startsWith("/runs");
  const navigate = useNavigate();
  const authToken = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const branding = useBranding();
  const { token } = antdTheme.useToken();
  const screens = Grid.useBreakpoint();
  const isCompactHeader = !screens.xl;

  // Responsive sidebar collapse: auto-collapse to 80px rail when viewport < 1024px
  // on initial mount and when resizing across the 1024px boundary, while still
  // allowing manual user toggling at any viewport width.
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window !== "undefined" && window.innerWidth < AUTO_COLLAPSE_BREAKPOINT) {
      return true;
    }
    try {
      const raw = localStorage.getItem(SIDER_COLLAPSED_KEY);
      return raw === "1" || raw === "true";
    } catch {
      return false;
    }
  });

  const prevNarrowRef = useRef<boolean>(
    typeof window !== "undefined" ? window.innerWidth < AUTO_COLLAPSE_BREAKPOINT : false,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => {
      const isNarrow = window.innerWidth < AUTO_COLLAPSE_BREAKPOINT;
      if (isNarrow && !prevNarrowRef.current) {
        setCollapsed(true);
      } else if (!isNarrow && prevNarrowRef.current) {
        try {
          const saved = localStorage.getItem(SIDER_COLLAPSED_KEY);
          setCollapsed(saved === "1" || saved === "true");
        } catch {
          setCollapsed(false);
        }
      }
      prevNarrowRef.current = isNarrow;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleToggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        if (typeof window === "undefined" || window.innerWidth >= AUTO_COLLAPSE_BREAKPOINT) {
          localStorage.setItem(SIDER_COLLAPSED_KEY, next ? "1" : "0");
        }
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const [siderWidth, setSiderWidth] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(SIDER_WIDTH_KEY));
      return Number.isFinite(v) && v >= MIN_SIDER_WIDTH && v <= MAX_SIDER_WIDTH
        ? v
        : DEFAULT_WIDTH;
    } catch {
      return DEFAULT_WIDTH;
    }
  });

  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SIDER_GROUPS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? parsed : ["ws"];
    } catch {
      return ["ws"];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDER_WIDTH_KEY, String(siderWidth));
    } catch {
      // ignore storage quota errors
    }
  }, [siderWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDER_GROUPS_KEY, JSON.stringify(openGroups));
    } catch {
      // ignore storage quota errors
    }
  }, [openGroups]);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMounted, setAssistantMounted] = useState(false);
  const [appRunnerMounted, setAppRunnerMounted] = useState(false);
  const [sidebarAppOpen, setSidebarAppOpen] = useState<{
    inst: AppInstallationRead;
    path: string;
  } | null>(null);

  const openAssistantDrawer = useCallback(() => {
    setAssistantMounted(true);
    setAssistantOpen(true);
  }, []);

  // Installed apps for the active workspace — used to inject sidebar slots.
  const currentWs = useWorkspaceStore((s) => s.current);

  const installedQ = useQuery({
    queryKey: ["ws-apps", currentWs?.id ?? "none"],
    queryFn: () => (currentWs ? listInstallations(currentWs.id) : Promise.resolve([])),
    enabled: Boolean(authToken && currentWs),
  });

  // Personal agent settings — powers the hidden_nav_items filter below.
  const mySettingsQ = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
    enabled: Boolean(authToken),
    retry: false,
    staleTime: 60_000,
  });
  const mySettings = mySettingsQ.data;

  // ── Resize handle (24px WCAG 2.2 SC 2.5.8 hit-box + unmount cleanup) ─────
  const draggingRef = useRef(false);
  const [resizeHoverOrFocus, setResizeHoverOrFocus] = useState(false);
  const [isDraggingSider, setIsDraggingSider] = useState(false);
  const activeMoveListenerRef = useRef<((ev: MouseEvent) => void) | null>(null);
  const activeUpListenerRef = useRef<(() => void) | null>(null);

  const cleanupResizeListeners = useCallback(() => {
    if (activeMoveListenerRef.current) {
      window.removeEventListener("mousemove", activeMoveListenerRef.current);
      activeMoveListenerRef.current = null;
    }
    if (activeUpListenerRef.current) {
      window.removeEventListener("mouseup", activeUpListenerRef.current);
      activeUpListenerRef.current = null;
    }
    draggingRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      cleanupResizeListeners();
    };
  }, [cleanupResizeListeners]);

  function startResize(e: React.MouseEvent) {
    if (collapsed) return;
    cleanupResizeListeners();
    draggingRef.current = true;
    setIsDraggingSider(true);
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(MAX_SIDER_WIDTH, Math.max(MIN_SIDER_WIDTH, ev.clientX));
      setSiderWidth(next);
    };
    const onUp = () => {
      cleanupResizeListeners();
      setIsDraggingSider(false);
    };
    activeMoveListenerRef.current = onMove;
    activeUpListenerRef.current = onUp;
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function handleResizeKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (collapsed) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSiderWidth((w) => Math.max(MIN_SIDER_WIDTH, w - 16));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSiderWidth((w) => Math.min(MAX_SIDER_WIDTH, w + 16));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSiderWidth(MIN_SIDER_WIDTH);
    } else if (e.key === "End") {
      e.preventDefault();
      setSiderWidth(MAX_SIDER_WIDTH);
    }
  }

  // ── Build sidebar items from shared catalog ─────────────────────────────
  const hiddenNav = useMemo(
    () => new Set<string>(mySettings?.hidden_nav_items ?? []),
    [mySettings?.hidden_nav_items],
  );

  const { visibleWsItems, visibleSysItems, visibleRootItems } = useMemo(() => {
    const ws: SidebarMenuEntry[] = [];
    const sys: SidebarMenuEntry[] = [];
    const root: SidebarMenuEntry[] = [];

    if (!user) {
      return { visibleWsItems: ws, visibleSysItems: sys, visibleRootItems: root };
    }

    for (const item of NAV_ITEMS) {
      if (!canViewNavItem(user, item.permission)) continue;
      if (hiddenNav.has(item.key)) continue;
      if (item.legacyKeys?.some((lk) => hiddenNav.has(lk))) continue;
      const IconComp = item.icon;
      const translated = t(item.i18nKey, { defaultValue: item.label });
      const entry: SidebarMenuEntry = {
        key: item.key,
        icon: <IconComp />,
        title: translated,
        label: <Link to={item.key}>{translated}</Link>,
      };
      if (item.group === "ws") ws.push(entry);
      else if (item.group === "sys") sys.push(entry);
      else root.push(entry);
    }

    // Sidebar slots from installed apps appear below native workspace items.
    for (const inst of installedQ.data ?? []) {
      if (!inst.is_enabled) continue;
      if (inst.user_prefs?.hidden_from_sidebar) continue;
      const slots = inst.version?.manifest?.ui_slots ?? [];
      for (const s of slots) {
        if (s.slot !== "sidebar") continue;
        const IconComp = resolveDynamicIcon(s.icon);
        ws.push({
          key: `app:${inst.id}:${s.path || "frontend/index.html"}`,
          icon: <IconComp />,
          title: s.label,
          label: <span>{s.label}</span>,
        });
      }
    }

    return { visibleWsItems: ws, visibleSysItems: sys, visibleRootItems: root };
  }, [user, hiddenNav, installedQ.data, t]);

  const visibleKeySet = useMemo(() => {
    const keys = new Set<string>();
    for (const i of visibleWsItems) keys.add(i.key);
    for (const i of visibleSysItems) keys.add(i.key);
    for (const i of visibleRootItems) keys.add(i.key);
    return keys;
  }, [visibleWsItems, visibleSysItems, visibleRootItems]);

  const selectedKey = useMemo(
    () => resolveActiveNavKey(location.pathname, visibleKeySet),
    [location.pathname, visibleKeySet],
  );

  // Auto-open the group containing the active route so deep links highlight cleanly.
  useEffect(() => {
    if (!selectedKey) return;
    const inWs = visibleWsItems.some((i) => i.key === selectedKey);
    const inSys = visibleSysItems.some((i) => i.key === selectedKey);
    const want = inWs ? "ws" : inSys ? "sys" : null;
    if (want && !openGroups.includes(want)) {
      setOpenGroups((prev) => [...prev, want]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  // ── Scrollable menu bottom-fade indicator ───────────────────────────────
  const navScrollRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const updateScrollCue = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    setHasMoreBelow(remaining > 4);
  }, []);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(updateScrollCue);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => updateScrollCue());
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [updateScrollCue, collapsed, openGroups, visibleWsItems.length, visibleSysItems.length]);

  if (!user) return null;

  const WsGroupIcon = NAV_GROUPS.ws.icon;
  const SysGroupIcon = NAV_GROUPS.sys.icon;
  const wsGroupLabel = t(NAV_GROUPS.ws.i18nKey, { defaultValue: NAV_GROUPS.ws.label });
  const sysGroupLabel = t(NAV_GROUPS.sys.i18nKey, { defaultValue: NAV_GROUPS.sys.label });

  const menuItems: MenuProps["items"] = [];
  if (visibleWsItems.length > 0) {
    menuItems.push({
      key: "ws",
      label: wsGroupLabel,
      icon: <WsGroupIcon />,
      children: visibleWsItems,
    });
  }
  if (visibleSysItems.length > 0) {
    menuItems.push({
      key: "sys",
      label: sysGroupLabel,
      icon: <SysGroupIcon />,
      children: visibleSysItems,
    });
  }
  for (const r of visibleRootItems) {
    menuItems.push(r);
  }

  const collapsedItems: MenuProps["items"] = [
    ...visibleWsItems,
    ...(visibleWsItems.length > 0 && visibleSysItems.length > 0
      ? [{ type: "divider" as const }]
      : []),
    ...visibleSysItems,
    ...(visibleRootItems.length > 0 && (visibleWsItems.length > 0 || visibleSysItems.length > 0)
      ? [{ type: "divider" as const }]
      : []),
    ...visibleRootItems,
  ];

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const isEnLang = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const isDefaultBrand =
    !branding.productName ||
    branding.productName === DEFAULT_BRANDING.productName ||
    branding.productName === "Марков" ||
    branding.productName === "Markov";
  const displayProductName = isDefaultBrand
    ? isEnLang
      ? "Markov"
      : "Марков"
    : branding.productName;

  const roleLabel = isEnLang
    ? t(`roles.${user.role}`, { defaultValue: user.role_name || user.role })
    : user.role_name || t(`roles.${user.role}`, { defaultValue: user.role });
  const openProfileLabel = t("shell.openProfile", { defaultValue: "Открыть профиль" });
  const collapseLabel = t("shell.collapseMenu", { defaultValue: "Свернуть меню" });
  const expandLabel = t("shell.expandMenu", { defaultValue: "Развернуть меню" });
  const canUseAssistant = canViewNavItem(user, "assistant.use");

  const path = location.pathname;
  const isWide =
    path === "/dashboard" ||
    path.startsWith("/dashboard/") ||
    path === "/whats-new" ||
    path.startsWith("/whats-new/") ||
    path.startsWith("/whatsnew/") ||
    path.startsWith("/runs/") ||
    path === "/apps/store" ||
    path.startsWith("/apps/") ||
    path === "/settings" ||
    path.startsWith("/help");
  const pad = screens.lg ? 24 : 16;

  const showResizeLine = resizeHoverOrFocus || isDraggingSider;

  return (
    <Layout style={{ minHeight: "100vh", position: "relative" }}>
      <a href="#ta-main-content" className="ta-skip-link">
        {t("shell.skipToContent", { defaultValue: "Перейти к основному содержимому" })}
      </a>

      {!collapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t("shell.resizeSidebar", {
            defaultValue: "Изменить ширину боковой панели",
          })}
          aria-valuenow={siderWidth}
          aria-valuemin={MIN_SIDER_WIDTH}
          aria-valuemax={MAX_SIDER_WIDTH}
          tabIndex={0}
          onMouseDown={startResize}
          onKeyDown={handleResizeKeyDown}
          onMouseEnter={() => setResizeHoverOrFocus(true)}
          onMouseLeave={() => setResizeHoverOrFocus(false)}
          onFocus={() => setResizeHoverOrFocus(true)}
          onBlur={() => setResizeHoverOrFocus(false)}
          style={{
            position: "fixed",
            top: 0,
            left: siderWidth - 12,
            width: 24,
            height: "100vh",
            cursor: "col-resize",
            zIndex: 1001,
            background: "transparent",
            display: "flex",
            justifyContent: "center",
            outline: "none",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 2,
              height: "100%",
              background: showResizeLine ? `${token.colorPrimary}aa` : "transparent",
              transition: "background 0.15s ease",
            }}
          />
        </div>
      )}

      <Sider
        collapsed={collapsed}
        collapsedWidth={COLLAPSED_WIDTH}
        width={siderWidth}
        style={{
          height: "100vh",
          position: "sticky",
          insetInlineStart: 0,
          top: 0,
          bottom: 0,
          background: "var(--ta-sidebar-bg, #0B0B0B)",
          display: "flex",
          flexDirection: "column",
        }}
        trigger={null}
      >
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
          {/* Brand header — exact 64px height + 1px bottom border aligned with <Header> */}
          <div
            style={{
              height: HEADER_HEIGHT,
              boxSizing: "border-box",
              color: "#fff",
              padding: collapsed ? "0" : "0 16px",
              fontSize: 19,
              fontWeight: 700,
              borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              flexShrink: 0,
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: collapsed ? "center" : "flex-start",
              gap: collapsed ? 0 : 10,
            }}
          >
            <MarkovLogo
              size={32}
              logoUrl={branding.logoUrl}
              logoBackUrl={branding.logoBackUrl}
            />
            {!collapsed && (
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {displayProductName}
              </span>
            )}
          </div>

          {/* Scrollable navigation with subtle bottom scroll-fade cue */}
          <div
            style={{
              position: "relative",
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              ref={navScrollRef}
              onScroll={updateScrollCue}
              style={{
                flex: 1,
                overflowY: "auto",
                overflowX: "hidden",
                scrollbarWidth: "thin",
              }}
            >
              <Menu
                theme="dark"
                mode="inline"
                inlineIndent={16}
                inlineCollapsed={collapsed}
                selectedKeys={selectedKey ? [selectedKey] : []}
                items={collapsed ? collapsedItems : menuItems}
                openKeys={collapsed ? [] : openGroups}
                onOpenChange={(keys) => {
                  if (!collapsed) setOpenGroups(keys as string[]);
                }}
                style={{ borderRight: 0 }}
                onClick={({ key, domEvent }) => {
                  if (domEvent?.currentTarget instanceof HTMLElement) {
                    domEvent.currentTarget.blur();
                  }
                  if (typeof key === "string" && key.startsWith("app:")) {
                    const [, instId, slotPath] = key.split(":");
                    const inst = (installedQ.data ?? []).find((i) => i.id === instId);
                    if (inst) {
                      setAppRunnerMounted(true);
                      setSidebarAppOpen({ inst, path: slotPath });
                    }
                  }
                }}
              />
            </div>
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 28,
                pointerEvents: "none",
                background:
                  "linear-gradient(to bottom, transparent, var(--ta-sidebar-bg, #0B0B0B))",
                opacity: hasMoreBelow ? 1 : 0,
                transition: "opacity 0.15s ease",
              }}
            />
          </div>

          {/* «Что нового?» plaque */}
          <div style={{ marginTop: 8 }}>
            <WhatsNewPlaque collapsed={collapsed} quiet={quiet} />
          </div>

          {/* Collapse toggle */}
          <div
            style={{
              borderTop: "1px solid rgba(255, 255, 255, 0.1)",
              padding: collapsed ? "8px 0" : "8px 12px",
              flexShrink: 0,
              display: "flex",
              justifyContent: collapsed ? "center" : "flex-start",
            }}
          >
            <Tooltip title={collapsed ? expandLabel : ""} placement="right">
              <button
                type="button"
                className="ta-shell-btn"
                onClick={handleToggleCollapsed}
                aria-expanded={!collapsed}
                aria-label={collapsed ? expandLabel : collapseLabel}
                style={{
                  color: "rgba(255, 255, 255, 0.72)",
                  fontSize: 13,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: collapsed ? "center" : "flex-start",
                  gap: 8,
                  padding: "6px 8px",
                  minHeight: 32,
                  minWidth: 32,
                  borderRadius: 6,
                  width: collapsed ? 36 : "100%",
                  textAlign: "left",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background =
                    "var(--ta-sidebar-hover, rgba(255, 255, 255, 0.08))")
                }
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                {!collapsed && <span>{collapseLabel}</span>}
              </button>
            </Tooltip>
          </div>

          {/* User info & version */}
          <div
            style={{
              borderTop: "1px solid rgba(255, 255, 255, 0.1)",
              padding: collapsed ? "12px 8px" : "12px 16px",
              flexShrink: 0,
            }}
          >
            {collapsed ? (
              <Tooltip title={`${user.email} (${roleLabel})`} placement="right">
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <Link
                    to="/profile"
                    aria-label={`${openProfileLabel}: ${user.email}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minHeight: 32,
                      minWidth: 32,
                      borderRadius: 6,
                      textDecoration: "none",
                    }}
                  >
                    <UserAvatar size="small" />
                  </Link>
                </div>
              </Tooltip>
            ) : (
              <>
                <Tooltip title={openProfileLabel} placement="right">
                  <Link
                    to="/profile"
                    aria-label={`${openProfileLabel}: ${user.email}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: 6,
                      padding: 4,
                      margin: -4,
                      minHeight: 36,
                      minWidth: 32,
                      borderRadius: 6,
                      textDecoration: "none",
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background =
                        "var(--ta-sidebar-hover, rgba(255, 255, 255, 0.08))")
                    }
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <UserAvatar size="small" />
                    <div style={{ overflow: "hidden", lineHeight: 1.3, minWidth: 0 }}>
                      <Typography.Text
                        style={{ color: "#fff", fontSize: 12, display: "block" }}
                        ellipsis
                      >
                        {user.email}
                      </Typography.Text>
                      <Typography.Text
                        style={{ color: "rgba(255, 255, 255, 0.65)", fontSize: 11 }}
                      >
                        {roleLabel}
                      </Typography.Text>
                    </div>
                  </Link>
                </Tooltip>
                <VersionFooter />
              </>
            )}
          </div>
        </div>
      </Sider>

      <Layout style={{ minWidth: 0, marginLeft: 0, background: token.colorBgLayout }}>
        <Header
          style={{
            position: "sticky",
            top: 0,
            zIndex: 100,
            background: token.colorBgContainer,
            padding: isCompactHeader ? "0 12px" : "0 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            height: HEADER_HEIGHT,
            lineHeight: "normal",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              minWidth: 0,
              flex: "1 1 auto",
              overflow: "hidden",
              marginRight: 8,
            }}
          >
            <WorkspaceSwitcher />
          </div>

          <Space size={isCompactHeader ? 6 : 12} align="center" style={{ flexShrink: 0 }}>
            <CommandPaletteTrigger
              compact={isCompactHeader}
              onClick={() => setPaletteOpen(true)}
            />
            <AppSlots slot="top_bar" />
            <WorkerStatusBadge quiet={quiet} />
            <NotificationsBell quiet={quiet} />
            <LanguageSwitcher compact={isCompactHeader} />
            <ThemeSwitcher compact={isCompactHeader} />
            {canUseAssistant && (
              <Tooltip
                title={t("shell.openAssistant", { defaultValue: "Открыть ИИ-помощник" })}
                placement="bottom"
              >
                <button
                  type="button"
                  className="ta-shell-btn"
                  onClick={openAssistantDrawer}
                  aria-label={t("shell.openAssistant", {
                    defaultValue: "Открыть ИИ-помощник",
                  })}
                  aria-expanded={assistantOpen}
                  style={{
                    color: token.colorTextSecondary,
                    fontSize: 13,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "6px 8px",
                    minHeight: 32,
                    minWidth: 32,
                    borderRadius: token.borderRadius,
                    lineHeight: 1.4,
                    whiteSpace: "nowrap",
                    transition: "color 0.15s",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = token.colorPrimary)}
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.color = token.colorTextSecondary)
                  }
                >
                  <MessageOutlined />
                  {!isCompactHeader && (
                    <span>{t("shell.assistant", { defaultValue: "ИИ-помощник" })}</span>
                  )}
                </button>
              </Tooltip>
            )}
            <Tooltip title={t("auth.signOut", { defaultValue: "Выйти" })} placement="bottom">
              <button
                type="button"
                className="ta-shell-btn"
                onClick={handleLogout}
                aria-label={t("auth.signOut", { defaultValue: "Выйти" })}
                style={{
                  color: token.colorTextSecondary,
                  fontSize: 13,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "6px 8px",
                  minHeight: 32,
                  minWidth: 32,
                  borderRadius: token.borderRadius,
                  lineHeight: 1.4,
                  whiteSpace: "nowrap",
                  transition: "color 0.15s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = token.colorPrimary)}
                onMouseLeave={(e) => (e.currentTarget.style.color = token.colorTextSecondary)}
              >
                <LogoutOutlined />
                {!isCompactHeader && (
                  <span>{t("auth.signOut", { defaultValue: "Выйти" })}</span>
                )}
              </button>
            </Tooltip>
          </Space>
        </Header>

        <CommandPalette
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          onOpenAssistant={canUseAssistant ? openAssistantDrawer : undefined}
        />

        {assistantMounted && canUseAssistant && (
          <Suspense fallback={null}>
            <LazyAssistantDrawer
              open={assistantOpen}
              onClose={() => setAssistantOpen(false)}
            />
          </Suspense>
        )}

        {/* Floating corner buttons from installed apps */}
        <AppSlots slot="corner" fixed />

        {/* Lazy-loaded sidebar app modal */}
        {appRunnerMounted && (
          <Suspense fallback={null}>
            <LazyAppRunner
              installation={sidebarAppOpen?.inst ?? null}
              slotPath={sidebarAppOpen?.path ?? null}
              onClose={() => setSidebarAppOpen(null)}
            />
          </Suspense>
        )}

        <Content
          id="ta-main-content"
          tabIndex={-1}
          style={{
            margin: isWide ? 0 : pad,
            padding: isWide ? (screens.lg ? "24px 32px" : 16) : 0,
            minWidth: 0,
            overflowX: "hidden",
            background: isWide ? token.colorBgLayout : "transparent",
            outline: "none",
          }}
        >
          <div
            style={{
              padding: isWide ? 0 : pad,
              minHeight: 360,
              background: isWide ? "transparent" : token.colorBgContainer,
              borderRadius: isWide ? 0 : token.borderRadiusLG,
              minWidth: 0,
            }}
          >
            <ErrorBoundary>
              <Suspense
                fallback={
                  <div style={{ minHeight: "60vh", padding: "16px 0" }}>
                    <Skeleton active paragraph={{ rows: 8 }} />
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}

/**
 * Accessible keyboard-focusable theme switcher for the top bar and Login page with bilingual RU/EN labels.
 */
export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const mode = useThemeStore((s) => s.mode);
  const resolved = useThemeStore((s) => s.resolved);
  const setMode = useThemeStore((s) => s.setMode);
  const { token } = antdTheme.useToken();

  const glyphFor = (m: ThemeMode | "light" | "dark") => {
    if (m === "light") return <SunGlyph />;
    if (m === "dark") return <MoonGlyph />;
    return <DesktopOutlined />;
  };

  const triggerGlyph = mode === "system" ? glyphFor("system") : glyphFor(resolved);
  const triggerLabel =
    mode === "system"
      ? t("shell.theme.systemShort", { defaultValue: "Системная" })
      : mode === "dark"
      ? t("shell.theme.darkShort", { defaultValue: "Тёмная" })
      : t("shell.theme.lightShort", { defaultValue: "Светлая" });
  const tooltipTitle =
    mode === "system"
      ? t("shell.theme.systemFull", { defaultValue: "Системная тема" })
      : mode === "dark"
      ? t("shell.theme.darkFull", { defaultValue: "Тёмная тема" })
      : t("shell.theme.lightFull", { defaultValue: "Светлая тема" });

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      menu={{
        selectedKeys: [mode],
        onClick: ({ key }) => setMode(key as ThemeMode),
        items: [
          {
            key: "light",
            icon: (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {glyphFor("light")}
              </span>
            ),
            label: t("shell.theme.lightFull", { defaultValue: "Светлая тема" }),
          },
          {
            key: "dark",
            icon: (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {glyphFor("dark")}
              </span>
            ),
            label: t("shell.theme.darkFull", { defaultValue: "Тёмная тема" }),
          },
          {
            key: "system",
            icon: (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {glyphFor("system")}
              </span>
            ),
            label: t("shell.theme.systemFull", { defaultValue: "Системная тема" }),
          },
        ],
      }}
    >
      <button
        type="button"
        className="ta-shell-btn"
        title={tooltipTitle}
        aria-label={t("shell.theme.switchAria", {
          current: tooltipTitle,
          defaultValue: `Тема оформления: ${tooltipTitle}`,
        })}
        style={{
          color: token.colorTextSecondary,
          fontSize: 13,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 6 : 8,
          padding: compact ? "6px 6px" : "6px 8px",
          minHeight: 32,
          minWidth: 32,
          borderRadius: token.borderRadius,
          lineHeight: 1.4,
          whiteSpace: "nowrap",
          flexShrink: 0,
          transition: "color 0.15s",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = token.colorPrimary)}
        onMouseLeave={(e) => (e.currentTarget.style.color = token.colorTextSecondary)}
      >
        <span style={{ display: "inline-flex", alignItems: "center", fontSize: 14 }}>
          {triggerGlyph}
        </span>
        {!compact && <span>{triggerLabel}</span>}
      </button>
    </Dropdown>
  );
}

function SunGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="8" r="3.2" />
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <line x1="8" y1="1.5" x2="8" y2="3.2" />
        <line x1="8" y1="12.8" x2="8" y2="14.5" />
        <line x1="1.5" y1="8" x2="3.2" y2="8" />
        <line x1="12.8" y1="8" x2="14.5" y2="8" />
        <line x1="3.3" y1="3.3" x2="4.6" y2="4.6" />
        <line x1="11.4" y1="11.4" x2="12.7" y2="12.7" />
        <line x1="12.7" y1="3.3" x2="11.4" y2="4.6" />
        <line x1="4.6" y1="11.4" x2="3.3" y2="12.7" />
      </g>
    </svg>
  );
}

function MoonGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">
      <path d="M11 13.5a7.5 7.5 0 0 1-7.4-8.9 6 6 0 1 0 7.83 7.83c-.14.04-.29.07-.43.07z" />
    </svg>
  );
}

function UserAvatar({ size }: { size: "small" | number }) {
  const { i18n } = useTranslation();
  const { token } = antdTheme.useToken();
  const user = useAuthStore((s) => s.user);
  const url = avatarAssetUrl(user?.avatar_path);
  const fullName = (user as { full_name?: string | null } | null)?.full_name;
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const fallbackInitial = isEn ? "M" : "М";
  const initial = (
    fullName?.trim()?.[0] ||
    user?.email?.trim()?.[0] ||
    fallbackInitial
  ).toUpperCase();
  return (
    <Avatar
      size={size}
      src={url ?? undefined}
      style={{
        background: token.colorPrimary,
        color: "#fff",
        fontWeight: 600,
        flexShrink: 0,
      }}
    >
      {!url ? initial : null}
    </Avatar>
  );
}

function VersionFooter() {
  const { t } = useTranslation();
  const { open } = useWhatsNew();
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  const notesQ = useQuery({
    queryKey: ["whats-new-list", "all"],
    queryFn: () => listReleaseNotes(),
    enabled: isAuthed,
    staleTime: 60_000,
  });
  const latest = notesQ.data?.[0];
  const displayVersion = (latest?.version ?? APP_VERSION).replace(/^v/i, "");
  const formattedDate = useMemo(() => {
    if (latest?.released_at) {
      const d = new Date(latest.released_at);
      if (!Number.isNaN(d.getTime())) {
        const dd = String(d.getDate()).padStart(2, "0");
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        return `${dd}.${mm}.${d.getFullYear()}`;
      }
    }
    return APP_BUILD.split(".").reverse().join(".");
  }, [latest?.released_at]);

  const changelogLabel = t("shell.openChangelog", {
    defaultValue: "Открыть список изменений",
  });
  const versionText = t("shell.versionLabel", {
    version: displayVersion,
    defaultValue: `Версия v${displayVersion}`,
  });

  return (
    <Tooltip title={changelogLabel} placement="right">
      <button
        type="button"
        className="ta-shell-btn"
        onClick={open}
        aria-label={`${changelogLabel} (${versionText})`}
        style={{
          width: "100%",
          minHeight: 32,
          minWidth: 32,
          color: "rgba(255, 255, 255, 0.65)",
          fontSize: 11,
          marginTop: 8,
          padding: "6px 4px",
          borderTop: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 4,
          transition: "color .15s",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "rgba(255, 255, 255, 0.95)")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(255, 255, 255, 0.65)")}
      >
        <span>{versionText}</span>
        <span>{formattedDate}</span>
      </button>
    </Tooltip>
  );
}
