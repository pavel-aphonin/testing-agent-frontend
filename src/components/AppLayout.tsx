import { warmNavigation } from "@/navigationModules";
import { ThemeSwitcher } from "./ThemeSwitcher";
export { ThemeSwitcher };
import "./workspace.css";
import { RunProfileHost } from "./RunProfileHost";
import {
  DesktopOutlined,
  RightOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MessageOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Grid,
  Layout,
  Menu,
  Skeleton,
  Space,
  theme as antdTheme,
  Tooltip,
} from "antd";
import type { MenuProps } from "antd";
import { Suspense, lazy, memo, useImperativeHandle, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Drawer, Modal, Button } from "antd";
import { CloseOutlined, MenuFoldOutlined as NavigationIcon, UserOutlined, KeyOutlined, SearchOutlined, BellOutlined } from "@ant-design/icons";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { listInstallations } from "@/api/apps";
import { avatarAssetUrl } from "@/api/profile";
import { getUnreadReleaseNotes } from "@/api/releaseNotes";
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
import { useWorkspaceSelection, WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import {
  canViewNavItem,
  NAV_GROUPS,
  NAV_ITEMS,
  resolveActiveNavKey,
} from "@/constants/navigation";
import { DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useAuthStore } from "@/store/auth";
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

const HEADER_HEIGHT = 72;
const MIN_SIDER_WIDTH = 220;
const MAX_SIDER_WIDTH = 480;
const COLLAPSED_WIDTH = 80;
const DEFAULT_WIDTH = 248;
const AUTO_COLLAPSE_BREAKPOINT = 1100;

const SIDER_COLLAPSED_KEY = "ta-sider-collapsed";
const SIDER_WIDTH_KEY = "ta-sider-width-v4";
const SIDER_GROUPS_KEY = "ta-sider-groups";

type SidebarMenuEntry = {
  key: string;
  icon: React.ReactNode;
  label: React.ReactNode;
  title: string;
};

// Opening search should not rerender the sidebar and every header control.
const ShellSearch = memo(function ShellSearch({ trigger, onOpenAssistant }: {
  trigger: React.Ref<() => void>;
  onOpenAssistant?: () => void;
}) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(trigger, () => () => setOpen(true), []);
  return <CommandPalette open={open} onOpenChange={setOpen} onOpenAssistant={onOpenAssistant} />;
});

function MenuLink({ to, children }: { to: string; children: React.ReactNode }) {
  const timer = useRef<number | undefined>(undefined);
  const cancel = useCallback(() => window.clearTimeout(timer.current), []);
  useEffect(() => cancel, [cancel]);
  const start = () => { cancel(); warmNavigation(to); };
  return <NavLink to={to} end
    onPointerEnter={e => {
      if (e.pointerType === "mouse") {
        cancel();
        timer.current = window.setTimeout(start, 140);
      }
    }}
    onPointerLeave={cancel}
    onPointerDown={e => { if (e.button === 0) start(); }}
    onFocus={e => { if (e.currentTarget.matches(":focus-visible")) start(); }}
    onBlur={cancel}
  >{children}</NavLink>;
}

export function AppLayout() {
  useWorkspaceSelection();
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [runProfileViews, setRunProfileViews] = useState(0);
  const [compact, setCompact] = useState(() => window.innerWidth < AUTO_COLLAPSE_BREAKPOINT);
  const mobile = compact;
  const tablet = mobile && !!screens.md;
  useEffect(()=>{
    const showNavigation=()=>setDrawerOpen(true);
    window.addEventListener("markov:navigation",showNavigation);
    return ()=>window.removeEventListener("markov:navigation",showNavigation);
  },[]);
  useEffect(() => setDrawerOpen(false), [location.pathname, mobile]);

  // Responsive sidebar collapse: auto-collapse to 80px rail when viewport < 1100px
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
      setCompact(isNarrow);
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

  const [isDraggingSider, setIsDraggingSider] = useState(false);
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
      return Array.isArray(parsed) ? parsed.filter(k => k === "ws" || k === "sys").slice(-1) : ["ws"];
    } catch {
      return ["ws"];
    }
  });

  useEffect(() => {
    try {
      if (isDraggingSider) return;
      localStorage.setItem(SIDER_WIDTH_KEY, String(siderWidth));
    } catch {
      // ignore storage quota errors
    }
  }, [siderWidth, isDraggingSider]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDER_GROUPS_KEY, JSON.stringify(openGroups));
    } catch {
      // ignore storage quota errors
    }
  }, [openGroups]);

  const openPalette = useRef<() => void>(null);
  const [confirmExit,setConfirmExit]=useState(false);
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
        label: <MenuLink to={item.key}>{translated}</MenuLink>,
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

  // Follow the destination on navigation, while still allowing manual expansion
  // and collapse on the current page.
  const routeGroup = visibleWsItems.some((item) => item.key === selectedKey)
    ? "ws"
    : visibleSysItems.some((item) => item.key === selectedKey)
      ? "sys"
      : null;
  useEffect(() => {
    if (!routeGroup) return;
    setOpenGroups((prev) =>
      prev.length === 1 && prev[0] === routeGroup ? prev : [routeGroup],
    );
  }, [selectedKey, routeGroup]);

  // A group preview temporarily replaces the route's navigation. Do not
  // persist it, so dismissing the overlay restores the original selection.
  const [previewGroups, setPreviewGroups] = useState<string[] | null>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const previewTrigger = useRef<HTMLElement | null>(null);
  const dismissPreview = useCallback((restoreFocus = false) => {
    setPreviewGroups(null);
    if (restoreFocus) previewTrigger.current?.focus({ preventScroll: true });
    previewTrigger.current = null;
  }, []);
  useEffect(() => dismissPreview(), [location.key, collapsed, mobile, dismissPreview]);
  useEffect(() => {
    if (!previewGroups) return;
    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !sidebarRef.current?.contains(event.target)) {
        dismissPreview();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        dismissPreview(true);
      }
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", escape);
    };
  }, [previewGroups, dismissPreview]);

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
  }, [updateScrollCue, collapsed, openGroups, previewGroups, visibleWsItems.length, visibleSysItems.length]);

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
      className: "mk-admin-group",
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
  const profileName = user.full_name?.trim() || user.email;
  const profileCaption = isEnLang ? "My profile" : "Мой профиль";
  const openProfileLabel = t("shell.openProfile", { defaultValue: "Открыть профиль" });
  const collapseLabel = t("shell.collapseMenu", { defaultValue: "Свернуть меню" });
  const expandLabel = t("shell.expandMenu", { defaultValue: "Развернуть меню" });
  const canUseAssistant = canViewNavItem(user, "assistant.use");

  const path = location.pathname;
  const query = new URLSearchParams(location.search);
  const deviceFlow = mobile && path === "/runs" && query.get("new") === "1" && !!query.get("device");
  const access = runProfileViews > 0 || (path.startsWith("/profile") && path !== "/profile/account") ||
    path.startsWith("/admin/byok") || (path === "/admin/devices" && query.get("manage") !== "1");
  const personalHeader = access || deviceFlow;
  const isWide = /^\/(dashboard|runs)(\/|$)/.test(path) || (mobile && ["/apps/store","/workspace/members","/test-data","/knowledge","/admin/knowledge"].includes(path));
  const section = path.split("/").filter(Boolean).slice(0,2).join("-");
  const menuLabel = isEnLang ? "Navigation" : "Навигация";
  const profileLinks = [
    ["/profile", isEnLang?"My profile":"Мой профиль", <UserOutlined/>],
    ["/profile/computers", isEnLang ? "Computers" : "Компьютеры", <DesktopOutlined/>],
    ["/profile/keys", isEnLang ? "My API keys" : "Мои ключи API", <KeyOutlined/>],
  ] as const;
  const menuLogo = <MarkovLogo size={36} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl}/>;
  const navEntries = [...visibleWsItems,...visibleSysItems,...visibleRootItems];
  const mobileLink = (item:SidebarMenuEntry) => <div className="mk-menu-line" key={item.key}
    data-selected={selectedKey === item.key} onClick={()=>setDrawerOpen(false)}>{item.icon}{item.label}</div>;
  const quickProfile = query.get("profile") === "1" && path.startsWith("/dashboard");
  const closeProfile = () => navigate("/dashboard", { replace:true });

  return (
    <Layout hasSider={!mobile || (tablet && !personalHeader)} className="markov-console" style={{ minHeight: "100dvh", position: "relative" }}>
      <a href="#ta-main-content" className="ta-skip-link">
        {t("shell.skipToContent", { defaultValue: "Перейти к основному содержимому" })}
      </a>

      <Modal open={confirmExit} centered className="mk-record-modal mk-removal mk-confirm-exit"
        width="min(528px, calc(100vw - 32px))"
        title={isEnLang?"Sign out of your account?":"Выйти из аккаунта?"}
        okText={t("auth.signOut")} cancelText={t("common.cancel")}
        okButtonProps={{danger:true}} onCancel={()=>setConfirmExit(false)}
        onOk={handleLogout}>
        <p>{isEnLang?"Saved reports will stay in your workspace. Sign in again to access them.":"Сохранённые отчёты останутся в рабочем пространстве. Для доступа к ним потребуется снова войти."}</p>
      </Modal>
      {quickProfile && <Modal className="mk-quick-profile" centered open
        width="min(var(--mk-dialog-width, 358px), calc(100vw - 32px))" title={isEnLang?"Profile":"Профиль"}
        onCancel={closeProfile} footer={<Button block type="primary" onClick={closeProfile}>{isEnLang?"Done":"Готово"}</Button>}>
        <Link to="/profile">{isEnLang?"My profile":"Мой профиль"} ›</Link>
        <div><small>{isEnLang?"Email":"Электронная почта"}</small><strong>{user.email}</strong></div>
      </Modal>}
      {!mobile && !collapsed && (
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
          className="mk-resize-handle"
          data-dragging={isDraggingSider}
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
              background: `${token.colorPrimary}aa`,
              transition: "opacity 0.15s ease",
            }}
          />
        </div>
      )}

      {tablet && !personalHeader && <nav className="mk-rail" aria-label={menuLabel}>
        {navEntries.filter(i=>visibleWsItems.includes(i)||i.key==="/dictionaries"||i.key===selectedKey).map(item=>
          <Tooltip key={item.key} title={item.title} placement="right">
            <div className="mk-rail-item" data-current={item.key===selectedKey}>
              {item.icon}{item.label}
            </div>
          </Tooltip>)}
      </nav>}
      {mobile && <Drawer open={drawerOpen} onClose={()=>setDrawerOpen(false)} placement="left"
        size="min(315px, 94vw)" className="mk-drawer" title={<span>{menuLogo}{displayProductName}</span>}
        styles={{body:{padding:0}}}>
        <nav className="mk-menu" aria-label={menuLabel}>
          {visibleWsItems.map(mobileLink)}
          {visibleSysItems.filter(i=>i.key==="/dictionaries").map(mobileLink)}
          <hr/>
          {profileLinks.map(([to,label,icon])=><Link key={to} to={to} onClick={()=>setDrawerOpen(false)}>{icon}{label}</Link>)}
          <details>
            <summary>{isEnLang?"More sections":"Другие разделы"}</summary>
            {visibleSysItems.filter(i=>i.key!=="/dictionaries").map(mobileLink)}
            {visibleRootItems.map(mobileLink)}
            <button onClick={()=>{setDrawerOpen(false);openPalette.current?.()}}><SearchOutlined/>{isEnLang?"Search":"Поиск"}</button>
            {canUseAssistant && <button onClick={()=>{setDrawerOpen(false);openAssistantDrawer()}}><MessageOutlined/>{isEnLang?"AI assistant":"ИИ-помощник"}</button>}
            <Link to="/whats-new"><BellOutlined/>{isEnLang?"What's new":"Что нового?"}</Link>
            <div className="mk-menu-tools"><WorkspaceSwitcher/><NotificationsBell quiet={quiet}/><LanguageSwitcher compact={false}/><ThemeSwitcher compact={false}/></div>
          </details>
          <button className="mk-signout" type="button" onClick={()=>setConfirmExit(true)}><LogoutOutlined/>{t("shell.logout",{defaultValue:"Выйти"})}</button>
        </nav>
      </Drawer>}
      {!mobile && <Sider
        collapsed={collapsed}
        className={isDraggingSider ? "mk-sider-resizing" : undefined}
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
        <div ref={sidebarRef} style={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <div className="mk-sider-brand">
            <Link to="/dashboard" aria-label={displayProductName}>
              <MarkovLogo
                size={36}
                logoUrl={branding.logoUrl}
                logoBackUrl={branding.logoBackUrl}
              />
              {!collapsed && <span>{displayProductName}</span>}
            </Link>
            {!collapsed && previewGroups && (
              <button
                type="button"
                className="mk-sidebar-close"
                aria-label={isEnLang ? "Close navigation" : "Закрыть навигацию"}
                onClick={() => dismissPreview(true)}
              >
                <CloseOutlined />
              </button>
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
                aria-label={menuLabel}
                mode="inline"
                expandIcon={collapsed ? undefined : <RightOutlined className="mk-sider-chevron" />}
                inlineIndent={14}
                inlineCollapsed={collapsed}
                selectedKeys={selectedKey && !runProfileViews && !previewGroups ? [selectedKey] : []}
                items={collapsed ? collapsedItems : menuItems}
                openKeys={collapsed ? [] : previewGroups ?? openGroups}
                onOpenChange={(keys) => {
                  if (collapsed) return;
                  const previous = previewGroups ?? openGroups;
                  const next = keys.find(key => !previous.includes(key));
                  if (!previewGroups) {
                    const group = next ?? previous[0];
                    previewTrigger.current = sidebarRef.current?.querySelector<HTMLElement>(
                      group === "sys" ? ".mk-admin-group > .ant-menu-submenu-title" : ".ant-menu-submenu-title",
                    ) ?? null;
                  }
                  setPreviewGroups(next ? [next] : []);
                }}
                style={{ borderRight: 0 }}
                onClick={({ key, domEvent }) => {
                  dismissPreview();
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
              padding: collapsed ? "8px 0" : "12px 20px 9px",
              flexShrink: 0,
              display: "flex",
              justifyContent: collapsed ? "center" : "flex-start",
            }}
          >
            <Tooltip title={collapsed ? expandLabel : ""} placement="right">
              <button
                type="button"
                className="ta-shell-btn mk-sidebar-toggle"
                onClick={handleToggleCollapsed}
                aria-expanded={!collapsed}
                aria-label={collapsed ? expandLabel : collapseLabel}
              >
                {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                {!collapsed && <span>{collapseLabel}</span>}
              </button>
            </Tooltip>
          </div>

          <div className="mk-sider-account">
            <Tooltip title={profileName + " · " + roleLabel} placement="right">
              <Link to="/profile" aria-label={openProfileLabel + ": " + profileName}>
                <UserAvatar size={collapsed ? 32 : 38} />
                {!collapsed && (
                  <span className="mk-sider-identity">
                    <strong>{profileName}</strong>
                    <span>{profileCaption}</span>
                  </span>
                )}
              </Link>
            </Tooltip>
            {!collapsed && <VersionFooter productName={displayProductName} />}
          </div>
        </div>
      </Sider>}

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
            height: mobile ? 66 : HEADER_HEIGHT,
            lineHeight: "normal",
            boxSizing: "border-box",
          }}
        >
          {mobile ? <div className="markov-mobile-bar">
            <button aria-label={menuLabel} aria-expanded={drawerOpen} onClick={()=>setDrawerOpen(true)}><NavigationIcon/></button>
            <Link to="/dashboard">{menuLogo}<strong>{displayProductName}</strong></Link>
            {tablet && !personalHeader && currentWs && <span className="mk-crumb">/　{currentWs.name}</span>}
            <span style={{ marginLeft: "auto" }}>
              {personalHeader ? (
                <WorkerStatusBadge
                  quiet={quiet}
                  compact
                  showNodeName={runProfileViews > 0 || (tablet && deviceFlow)}
                  nodeNameOnly={runProfileViews > 0 && !tablet}
                />
              ) : <ThemeSwitcher compact />}
            </span>
            <Link aria-label={openProfileLabel} className={"markov-initial"+(personalHeader?" is-personal":"")} to="/profile"><UserAvatar size={34} /></Link>
          </div> : <><div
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
              onClick={() => openPalette.current?.()}
            />
            <AppSlots slot="top_bar" />
            <WorkerStatusBadge quiet={quiet} />
            <NotificationsBell quiet={quiet} />
            <LanguageSwitcher compact={isCompactHeader} />
            <ThemeSwitcher compact={isCompactHeader} />
            {/* Do not let a delayed hover portal consume Escape over the dialog. */}
            {canUseAssistant && (
              <Tooltip
                open={assistantOpen ? false : undefined}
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
            <Tooltip open={confirmExit ? false : undefined} title={t("auth.signOut", { defaultValue: "Выйти" })} placement="bottom">
              <button
                type="button"
                className="ta-shell-btn"
                onClick={()=>setConfirmExit(true)}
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
          </>}
        </Header>

        <ShellSearch
          trigger={openPalette}
          onOpenAssistant={canUseAssistant ? openAssistantDrawer : undefined}
        />

        {assistantMounted && canUseAssistant && (
          <Suspense fallback={assistantOpen && (
            <Drawer
              open
              title={t("assistant.title", { defaultValue: isEnLang ? "AI assistant" : "ИИ-помощник" })}
              rootClassName="mk-agent-panel"
              size="min(496px, 100vw)"
              onClose={() => setAssistantOpen(false)}
            >
              <Skeleton active />
            </Drawer>
          )}>
            <LazyAssistantDrawer
              key={user.id+":"+(currentWs?.id??"global")}
              open={assistantOpen}
              onClose={() => setAssistantOpen(false)}
            />
          </Suspense>
        )}

        {/* Floating corner buttons from installed apps */}
        <AppSlots slot="corner" fixed />

        {/* Lazy-loaded sidebar app modal */}
        {appRunnerMounted && (
          <Suspense fallback={sidebarAppOpen && (
            <Modal
              open
              title={sidebarAppOpen.inst.package?.name ?? (isEnLang ? "App" : "Приложение")}
              width="min(1152px, calc(100vw - 32px))"
              style={{ top: 40 }}
              footer={null}
              onCancel={() => setSidebarAppOpen(null)}
            >
              <Skeleton active />
            </Modal>
          )}>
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
          data-section={section}
          className={access ? "web-access" : "web-workspace"}
        >
          <div className={access ? undefined : isWide ? "mk-view" : "mk-panel"} hidden={runProfileViews > 0}>
            <ErrorBoundary>
              {/* A new section must acknowledge navigation immediately, even
                  while React is waiting for the destination's JavaScript. */}
              <Suspense
                key={selectedKey ?? path.split("/")[1]}
                fallback={
                  <div role="status" aria-label={isEnLang ? "Loading section" : "Загрузка раздела"} style={{ minHeight: "60vh", padding: "16px 0" }}>
                    <Skeleton active paragraph={{ rows: 8 }} />
                  </div>
                }
              >
                <RunProfileHost.Provider value={setRunProfileViews}>
                  <Outlet />
                </RunProfileHost.Provider>
              </Suspense>
            </ErrorBoundary>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}

function UserAvatar({ size }: { size: number }) {
  const user = useAuthStore((s) => s.user);
  const url = avatarAssetUrl(user?.avatar_path);
  const names = user?.full_name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const initials = names.length
    ? [names[0], ...(names.length > 1 ? [names[names.length - 1]] : [])]
        .map((part) => Array.from(part)[0]).join("")
    : user?.email?.charAt(0) || "M";
  return (
    // Fixed-size initials avoid Ant's text ResizeObserver loop on mobile WebKit.
    <Avatar size={size} src={url || undefined} className="mk-sider-avatar"
      icon={<span style={{fontSize: 14, lineHeight: 1}}>{initials.toUpperCase()}</span>}
    />
  );
}

function VersionFooter({ productName }: { productName: string }) {
  const { t } = useTranslation();
  const { open } = useWhatsNew();
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  const notesQ = useQuery({
    queryKey: ["whats-new-unread"],
    queryFn: getUnreadReleaseNotes,
    enabled: isAuthed,
    staleTime: 60_000,
  });
  const displayVersion = APP_VERSION.replace(/^v/i, "");
  const latest = notesQ.data?.latest?.version === displayVersion ? notesQ.data.latest : undefined;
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
    <Tooltip title={changelogLabel + " · " + formattedDate} placement="right">
      <button
        type="button"
        className="ta-shell-btn mk-sider-version"
        onClick={open}
        aria-label={changelogLabel + " (" + versionText + ", " + formattedDate + ")"}
      >
        <span>{productName}</span> v{displayVersion}
      </button>
    </Tooltip>
  );
}
