import {
  AppstoreAddOutlined,
  BuildOutlined,
  BulbOutlined,
  CodeOutlined,
  DeploymentUnitOutlined,
  EnterOutlined,
  ExperimentOutlined,
  GlobalOutlined,
  LaptopOutlined,
  MessageOutlined,
  PlayCircleOutlined,
  PlusCircleOutlined,
  RocketOutlined,
  SearchOutlined,
  TabletOutlined,
  UserOutlined,
  KeyOutlined,
  ApartmentOutlined,
} from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Input, Modal, Tag, Tooltip, theme as antdTheme } from "antd";
import type { InputRef } from "antd";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/EmptyState";
import { useSwitchLanguage } from "@/components/LanguageSwitcher";
import { canViewNavItem, NAV_ITEMS } from "@/constants/navigation";
import { useAuthStore } from "@/store/auth";
import { useThemeStore } from "@/store/theme";
import { useWorkspaceStore } from "@/store/workspace";

type PaletteGroupKey = "quickActions" | "navigation" | "recent";

interface PaletteItem {
  id: string;
  group: PaletteGroupKey;
  title: string;
  subtitle?: string;
  keywords?: string;
  badge?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CachedRunLike {
  id: string;
  workspace_id?: string | null;
  name?: string | null;
  title?: string | null;
  app_name?: string | null;
  bundle_id?: string | null;
  target_url?: string | null;
  platform?: string | null;
  status?: string | null;
  created_at?: string | null;
}

interface CachedScenarioLike {
  id: string;
  workspace_id?: string | null;
  name?: string | null;
  title?: string | null;
  code?: string | null;
  platform?: string | null;
}

const ACTIVE_RUN_STATUSES = new Set([
  "pending",
  "queued",
  "starting",
  "booting",
  "installing",
  "running",
  "pausing",
  "stopping",
  "cancelling",
]);

function extractArrayCandidates(raw: unknown, nestedKey?: string): unknown[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (nestedKey && Array.isArray(obj[nestedKey])) {
      return obj[nestedKey] as unknown[];
    }
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.results)) return obj.results;
    if (Array.isArray(obj.data)) return obj.data;
  }
  return [];
}

function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return true;
  return /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");
}

export function CommandPaletteTrigger({
  onClick,
  compact = false,
}: {
  onClick: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const shortcutText = isMacPlatform() ? "⌘K" : "Ctrl+K";

  const tooltip = t("shell.commandPaletteTooltip", {
    defaultValue: `Quick jump & commands (${shortcutText})`,
  });

  return (
    <Tooltip title={tooltip} placement="bottom">
      <button
        type="button"
        className="ta-shell-btn"
        onClick={onClick}
        aria-label={tooltip}
        aria-keyshortcuts="Meta+K Control+K"
        style={{
          color: token.colorTextSecondary,
          fontSize: 12.5,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          padding: compact ? "4px 8px" : "4px 10px",
          minHeight: 32,
          minWidth: 36,
          borderRadius: 999,
          border: `1px solid ${token.colorBorderSecondary}`,
          background: token.colorFillQuaternary,
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          flexShrink: 0,
          cursor: "pointer",
          transition: "border-color 0.15s, color 0.15s, background 0.15s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = token.colorPrimary;
          e.currentTarget.style.color = token.colorPrimary;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = token.colorBorderSecondary;
          e.currentTarget.style.color = token.colorTextSecondary;
        }}
      >
        <SearchOutlined style={{ fontSize: 13 }} />
        {!compact && (
          <span>{t("shell.commandPaletteBtn", { defaultValue: "Поиск" })}</span>
        )}
        <kbd
          style={{
            fontFamily: "inherit",
            fontSize: 11,
            fontWeight: 600,
            padding: "1px 5px",
            borderRadius: 4,
            border: `1px solid ${token.colorBorderSecondary}`,
            background: token.colorBgContainer,
            color: token.colorTextTertiary,
            lineHeight: "15px",
          }}
        >
          {shortcutText}
        </kbd>
      </button>
    </Tooltip>
  );
}

export function CommandPalette({
  open,
  onOpenChange,
  onOpenAssistant,
  disabled = false,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onOpenAssistant?: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { token } = antdTheme.useToken();
  const user = useAuthStore((s) => s.user);
  const currentWs = useWorkspaceStore((s) => s.current);
  const resolvedTheme = useThemeStore((s) => s.resolved);
  const setThemeMode = useThemeStore((s) => s.setMode);
  const { isEn, toggleLanguage } = useSwitchLanguage();

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<InputRef | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Global ⌘K / Ctrl+K listener (handles both Latin 'k' and physical KeyK on Cyrillic layouts)
  useEffect(() => {
    if (disabled) return;
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        if (e.key.toLowerCase() === "k" || e.code === "KeyK") {
          e.preventDefault();
          onOpenChange(!open);
        }
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [disabled, onOpenChange, open]);

  // Reset search query and focus input when opened
  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const closeAndRun = useCallback(
    (fn: () => void) => {
      onOpenChange(false);
      fn();
    },
    [onOpenChange],
  );

  // Extract recent runs & scenarios from React Query cache for the active workspace
  const { cachedRuns, cachedScenarios } = useMemo(() => {
    if (!open) {
      return { cachedRuns: [] as CachedRunLike[], cachedScenarios: [] as CachedScenarioLike[] };
    }
    const wsId = currentWs?.id;
    const runMap = new Map<string, CachedRunLike>();
    const scenarioMap = new Map<string, CachedScenarioLike>();

    const allQueries = qc.getQueryCache().getAll();
    for (const q of allQueries) {
      if (runMap.size >= 5 && scenarioMap.size >= 5) break;
      const firstKey = String(q.queryKey[0] ?? "").toLowerCase();
      const data = q.state.data;
      if (!data) continue;

      const isRunsQuery =
        firstKey === "runs" ||
        firstKey === "recent-runs" ||
        firstKey === "workspace-runs";
      const isDashboardQuery =
        firstKey === "dashboard" || firstKey === "dashboards";
      const isScenariosQuery =
        (firstKey === "scenarios" || firstKey === "admin-scenarios") &&
        !firstKey.includes("shape");

      if (runMap.size < 5 && (isRunsQuery || isDashboardQuery)) {
        const list = isDashboardQuery
          ? extractArrayCandidates(data, "recent_runs")
          : extractArrayCandidates(data, "runs");
        for (const rawItem of list) {
          if (!rawItem || typeof rawItem !== "object") continue;
          const r = rawItem as CachedRunLike;
          if (!r.id || typeof r.id !== "string") continue;
          if (wsId && r.workspace_id && r.workspace_id !== wsId) continue;
          if (!runMap.has(r.id)) runMap.set(r.id, r);
          if (runMap.size >= 5) break;
        }
      }

      if (scenarioMap.size < 5 && isScenariosQuery) {
        const list = extractArrayCandidates(data, "scenarios");
        for (const rawItem of list) {
          if (!rawItem || typeof rawItem !== "object") continue;
          const s = rawItem as CachedScenarioLike;
          if (!s.id || typeof s.id !== "string") continue;
          if (wsId && s.workspace_id && s.workspace_id !== wsId) continue;
          if (!scenarioMap.has(s.id)) scenarioMap.set(s.id, s);
          if (scenarioMap.size >= 5) break;
        }
      }
    }

    return {
      cachedRuns: Array.from(runMap.values()).slice(0, 5),
      cachedScenarios: Array.from(scenarioMap.values()).slice(0, 5),
    };
  }, [currentWs?.id, open, qc]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    // 1. Quick Actions
    if (canViewNavItem(user, "runs.view")) {
      items.push({
        id: "action:new-run",
        group: "quickActions",
        title: t("commandPalette.actions.newRun", { defaultValue: "New Run" }),
        subtitle: t("commandPalette.actions.newRunSub", {
          defaultValue: "Jump to the test run launcher",
        }),
        keywords: "new run start launch запуск новый старт",
        badge: "/runs?new=1",
        icon: <PlusCircleOutlined />,
        onSelect: () => closeAndRun(() => navigate("/runs?new=1")),
      });
    }

    items.push({
      id: "action:connect-mac",
      group: "quickActions",
      title: t("commandPalette.actions.connectMac", {
        defaultValue: "Connect Mac Node",
      }),
      subtitle: t("commandPalette.actions.connectMacSub", {
        defaultValue: "Pair a local Mac with Markov Agent in one click",
      }),
      keywords:
        "mac node runner pair connect local macos apple silicon подключить мак узел агент",
      badge: "/profile/computers",
      icon: <LaptopOutlined />,
      onSelect: () => closeAndRun(() => navigate("/profile/computers")),
    });

    if (onOpenAssistant && canViewNavItem(user, "assistant.use")) {
      items.push({
        id: "action:assistant",
        group: "quickActions",
        title: t("commandPalette.actions.openAssistant", {
          defaultValue: "Open AI Assistant",
        }),
        subtitle: t("commandPalette.actions.openAssistantSub", {
          defaultValue: "Ask the AI assistant about runs & scenarios",
        }),
        keywords: "ai assistant chat copilot помощник ии чат ассистент",
        icon: <MessageOutlined />,
        onSelect: () => closeAndRun(() => onOpenAssistant()),
      });
    }

    const nextThemeIsLight = resolvedTheme === "dark";
    items.push({
      id: "action:toggle-theme",
      group: "quickActions",
      title: nextThemeIsLight
        ? t("commandPalette.actions.toggleThemeLight", {
            defaultValue: "Switch to Light Theme",
          })
        : t("commandPalette.actions.toggleThemeDark", {
            defaultValue: "Switch to Dark Theme",
          }),
      subtitle: t("commandPalette.actions.toggleThemeSub", {
        defaultValue: "Toggle interface appearance between dark and light",
      }),
      keywords: "theme dark light mode тема темная светлая оформление",
      badge: nextThemeIsLight ? "Light" : "Dark",
      icon: <BulbOutlined />,
      onSelect: () =>
        closeAndRun(() => setThemeMode(nextThemeIsLight ? "light" : "dark")),
    });

    items.push({
      id: "action:switch-lang",
      group: "quickActions",
      title: isEn
        ? t("commandPalette.actions.switchLangRu", {
            defaultValue: "Switch Language to Russian (RU)",
          })
        : t("commandPalette.actions.switchLangEn", {
            defaultValue: "Switch Language to English (EN)",
          }),
      subtitle: t("commandPalette.actions.switchLangSub", {
        defaultValue: "Toggle UI language between RU and EN",
      }),
      keywords: "language locale russian english ru en язык русский английский перевод",
      badge: isEn ? "RU" : "EN",
      icon: <GlobalOutlined />,
      onSelect: () => closeAndRun(() => toggleLanguage()),
    });

    // 2. Navigation (all permitted NAV_ITEMS + deep pages)
    const seenPaths = new Set<string>();
    for (const nav of NAV_ITEMS) {
      if (!canViewNavItem(user, nav.permission)) continue;
      seenPaths.add(nav.key);
      const IconComp = nav.icon;
      const label = t(nav.i18nKey, { defaultValue: nav.label });
      items.push({
        id: `nav:${nav.key}`,
        group: "navigation",
        title: label,
        keywords: `${label} ${nav.label} ${nav.key}`,
        badge: nav.key,
        icon: <IconComp />,
        onSelect: () => closeAndRun(() => navigate(nav.key)),
      });
    }

    const extraRoutes: Array<{
      path: string;
      title: string;
      keywords: string;
      permission?: string;
      icon: React.ReactNode;
    }> = [
      {
        path: "/dashboard/templates",
        title: t("commandPalette.nav.widgetTemplates", {
          defaultValue: "Widget Templates",
        }),
        keywords: "widget templates dashboard шаблоны виджетов дашборд",
        icon: <AppstoreAddOutlined />,
      },
      {
        path: "/dashboard/packages",
        title: t("commandPalette.nav.widgetPackages", {
          defaultValue: "Widget Packages",
        }),
        keywords: "widget packages dashboard пакеты виджетов дашборд",
        icon: <BuildOutlined />,
      },
      {
        path: "/admin/system-prompts",
        title: t("commandPalette.nav.systemPrompts", {
          defaultValue: "System Prompts",
        }),
        keywords: "system prompts llm roles системные промпты",
        permission: "users.view",
        icon: <CodeOutlined />,
      },
      {
        path: "/admin/scenario-shapes",
        title: t("commandPalette.nav.scenarioShapes", {
          defaultValue: "Scenario Shapes",
        }),
        keywords: "scenario shapes nodes фигуры сценариев узлы",
        permission: "scenarios.view",
        icon: <DeploymentUnitOutlined />,
      },
      {
        path: "/admin/devices",
        title: t("commandPalette.nav.devices", {
          defaultValue: "Devices & Simulators",
        }),
        keywords: "devices simulators emulators устройства симуляторы эмуляторы",
        permission: "devices.view",
        icon: <TabletOutlined />,
      },
      {
        path: "/profile/keys",
        title: isEn ? "My API keys" : "Мои ключи API",
        keywords: "byok private provider credentials личный ключ облако",
        icon: <KeyOutlined />,
      },
      {
        path: "/profile/roles",
        title: isEn ? "Models by role" : "Модели по ролям",
        keywords: "role assignment byok назначение модели",
        icon: <ApartmentOutlined />,
      },
      {
        path: "/admin/byok/catalog",
        permission: "byok.system",
        title: isEn ? "Cloud services" : "Облачные сервисы",
        keywords: "byok catalog provider справочник провайдеры",
        icon: <GlobalOutlined />,
      },
      {
        path: "/profile",
        title: t("commandPalette.nav.profile", { defaultValue: "Profile" }),
        keywords: "profile account avatar password профиль аккаунт пароль",
        icon: <UserOutlined />,
      },
      {
        path: "/whats-new",
        title: t("commandPalette.nav.whatsNew", { defaultValue: "What's New" }),
        keywords: "whats new changelog releases версии обновления что нового",
        icon: <RocketOutlined />,
      },
    ];

    for (const extra of extraRoutes) {
      if (seenPaths.has(extra.path)) continue;
      if (!canViewNavItem(user, extra.permission)) continue;
      seenPaths.add(extra.path);
      items.push({
        id: `nav:${extra.path}`,
        group: "navigation",
        title: extra.title,
        keywords: `${extra.title} ${extra.keywords} ${extra.path}`,
        badge: extra.path,
        icon: extra.icon,
        onSelect: () => closeAndRun(() => navigate(extra.path)),
      });
    }

    // 3. Recent Runs & Scenarios
    if (canViewNavItem(user, "runs.view")) {
      for (const r of cachedRuns) {
        const label =
          r.name ||
          r.title ||
          r.app_name ||
          r.target_url ||
          r.bundle_id ||
          `#${r.id.slice(0, 8)}`;
        const isActiveRun = r.status ? ACTIVE_RUN_STATUSES.has(r.status) : false;
        const targetPath = isActiveRun
          ? `/runs/${r.id}/progress`
          : `/runs/${r.id}/results`;
        const runPrefix = t("commandPalette.recentRunPrefix", {
          defaultValue: "Run",
        });
        items.push({
          id: `run:${r.id}`,
          group: "recent",
          title: `${runPrefix}: ${label}`,
          subtitle: [r.platform, r.status].filter(Boolean).join(" · ") || undefined,
          keywords: `${label} ${r.id} ${r.platform ?? ""} ${r.status ?? ""} run запуск`,
          badge: `#${r.id.slice(0, 8)}`,
          icon: <ExperimentOutlined />,
          onSelect: () => closeAndRun(() => navigate(targetPath)),
        });
      }
    }

    if (canViewNavItem(user, "scenarios.view")) {
      for (const s of cachedScenarios) {
        const label = s.name || s.title || s.code || `#${s.id.slice(0, 8)}`;
        const targetPath = `/scenarios/${s.id}`;
        const scPrefix = t("commandPalette.recentScenarioPrefix", {
          defaultValue: "Scenario",
        });
        items.push({
          id: `scenario:${s.id}`,
          group: "recent",
          title: `${scPrefix}: ${label}`,
          subtitle: [s.code, s.platform].filter(Boolean).join(" · ") || undefined,
          keywords: `${label} ${s.code ?? ""} ${s.id} scenario сценарий`,
          badge: s.code || `#${s.id.slice(0, 8)}`,
          icon: <PlayCircleOutlined />,
          onSelect: () => closeAndRun(() => navigate(targetPath)),
        });
      }
    }

    return items;
  }, [
    cachedRuns,
    cachedScenarios,
    closeAndRun,
    isEn,
    navigate,
    onOpenAssistant,
    resolvedTheme,
    setThemeMode,
    t,
    toggleLanguage,
    user,
  ]);

  const filteredItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return allItems;
    const terms = needle.split(/\s+/).filter(Boolean);
    return allItems.filter((item) => {
      const hay = `${item.title} ${item.subtitle ?? ""} ${item.keywords ?? ""} ${item.badge ?? ""}`.toLowerCase();
      return terms.every((term) => hay.includes(term));
    });
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const safeActiveIndex =
    filteredItems.length === 0
      ? -1
      : Math.min(activeIndex, filteredItems.length - 1);

  const activeItem = safeActiveIndex >= 0 ? filteredItems[safeActiveIndex] : null;

  useEffect(() => {
    if (!activeItem) return;
    const el = itemRefs.current[activeItem.id];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [activeItem]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      }
    } else if (e.key === "Home" && e.ctrlKey) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End" && e.ctrlKey) {
      e.preventDefault();
      if (filteredItems.length > 0) setActiveIndex(filteredItems.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeItem) {
        activeItem.onSelect();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      onOpenChange(false);
    }
  };

  const groupedRender = useMemo(() => {
    const order: PaletteGroupKey[] = ["quickActions", "navigation", "recent"];
    const sections: Array<{
      key: PaletteGroupKey;
      label: string;
      entries: Array<{ item: PaletteItem; flatIndex: number }>;
    }> = [];

    let flatCursor = 0;
    for (const g of order) {
      const matching = filteredItems.filter((i) => i.group === g);
      if (matching.length === 0) continue;
      const entries = matching.map((item) => ({
        item,
        flatIndex: flatCursor++,
      }));
      sections.push({
        key: g,
        label: t(`commandPalette.groups.${g}`, {
          defaultValue:
            g === "quickActions"
              ? "Quick Actions"
              : g === "navigation"
                ? "Navigation"
                : "Recent Runs & Scenarios",
        }),
        entries,
      });
    }
    return sections;
  }, [filteredItems, t]);

  // Note: flatItemsInRenderOrder aligns activeIndex with visual group order
  const orderedFlatItems = useMemo(
    () => groupedRender.flatMap((s) => s.entries.map((e) => e.item)),
    [groupedRender],
  );

  const effectiveActiveItem =
    safeActiveIndex >= 0 && safeActiveIndex < orderedFlatItems.length
      ? orderedFlatItems[safeActiveIndex]
      : null;

  return (
    <Modal
      open={open}
      onCancel={() => onOpenChange(false)}
      footer={null}
      title={isEn ? "Commands and sections" : "Команды и разделы"}
      className="mk-palette"
      centered
      destroyOnHidden
      width="min(696px, calc(100vw - 24px))"
      style={{ maxWidth: "calc(100vw - 24px)" }}
      styles={{
        body: { padding: 0, overflow: "hidden" },
      }}
      aria-label={t("commandPalette.title", { defaultValue: "Command Palette" })}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            padding: "8px 0",
          }}
        >
          <Input
            ref={inputRef}
            size="large"
            variant="filled"
            allowClear
            prefix={
              <SearchOutlined
                style={{ color: token.colorPrimary, fontSize: 16, marginRight: 4 }}
              />
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                if (effectiveActiveItem) effectiveActiveItem.onSelect();
                return;
              }
              handleInputKeyDown(e);
            }}
            role="combobox"
            aria-expanded={open}
            aria-controls="ta-command-palette-listbox"
            aria-activedescendant={
              effectiveActiveItem ? `ta-cmd-opt-${effectiveActiveItem.id}` : undefined
            }
            aria-label={t("commandPalette.searchAria", {
              defaultValue: "Search commands and navigation",
            })}
            placeholder={t("commandPalette.searchPlaceholder", {
              defaultValue: "Search pages, actions, recent runs & scenarios…",
            })}
            style={{ padding: "2px 4px" }}
          />
        </div>

        <div
          id="ta-command-palette-listbox"
          role="listbox"
          aria-label={t("commandPalette.title", { defaultValue: "Command Palette" })}
          style={{
            maxHeight: "clamp(90px, calc(100dvh - 255px), 244px)",
            overflowY: "auto",
            overflowX: "hidden",
            padding: "8px",
          }}
        >
          {groupedRender.length === 0 ? (
            <div style={{ padding: "16px 8px" }}>
              <EmptyState
                compact
                icon={<SearchOutlined />}
                title={t("commandPalette.empty", {
                  defaultValue: "No matching commands or pages",
                })}
              />
            </div>
          ) : (
            groupedRender.map((sec) => (
              <div key={sec.key} style={{ marginBottom: 8 }}>
                <div
                  style={{
                    padding: "4px 10px",
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    color: token.colorTextTertiary,
                  }}
                >
                  {sec.label}
                </div>
                {sec.entries.map(({ item, flatIndex }) => {
                  const isSelected = flatIndex === safeActiveIndex;
                  return (
                    <button
                      key={item.id}
                      id={`ta-cmd-opt-${item.id}`}
                      ref={(el) => {
                        itemRefs.current[item.id] = el;
                      }}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                      onClick={() => item.onSelect()}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "8px 10px",
                        minHeight: 38,
                        border: "none",
                        borderRadius: token.borderRadius,
                        background: isSelected ? token.colorPrimaryBg : "transparent",
                        color: isSelected ? token.colorPrimary : token.colorText,
                        cursor: "pointer",
                        textAlign: "left",
                        boxSizing: "border-box",
                        transition: "background 0.1s ease",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 10,
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 15,
                            flexShrink: 0,
                            display: "inline-flex",
                            alignItems: "center",
                            color: isSelected
                              ? token.colorPrimary
                              : token.colorTextSecondary,
                          }}
                        >
                          {item.icon}
                        </span>
                        <span
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            minWidth: 0,
                            flex: 1,
                          }}
                        >
                          <span
                            style={{
                              fontWeight: isSelected ? token.fontWeightStrong : undefined,
                              color: "inherit",
                              fontSize: 13.5,
                              lineHeight: 1.3,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span
                              className="mk-command-subtitle"
                              style={{
                                fontSize: 13,
                                lineHeight: 1.25,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {item.subtitle}
                            </span>
                          )}
                        </span>
                      </span>

                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          flexShrink: 0,
                        }}
                      >
                        {item.badge && !item.badge.startsWith("/") && (
                          <Tag
                            style={{
                              margin: 0,
                              fontSize: 11,
                              lineHeight: "18px",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.badge}
                          </Tag>
                        )}
                        {isSelected && (
                          <EnterOutlined
                            style={{ fontSize: 12, color: token.colorPrimary }}
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div
          style={{
            padding: "8px 14px",
            borderTop: `1px solid ${token.colorBorderSecondary}`,
            background: token.colorFillQuaternary,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
            fontSize: 13,
            color: token.colorTextTertiary,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
            <span>
              <kbd style={{ fontFamily: "inherit", fontWeight: 600 }}>↑↓</kbd>{" "}
              {t("commandPalette.hintNavigate", { defaultValue: "Navigate" })}
            </span>
            <span>
              <kbd style={{ fontFamily: "inherit", fontWeight: 600 }}>↵</kbd>{" "}
              {t("commandPalette.hintSelect", { defaultValue: "Select" })}
            </span>
            <span>
              <kbd style={{ fontFamily: "inherit", fontWeight: 600 }}>Esc</kbd>{" "}
              {t("commandPalette.hintClose", { defaultValue: "Close" })}
            </span>
          </span>
          <span>{isMacPlatform() ? "⌘K" : "Ctrl+K"}</span>
        </div>
      </div>
    </Modal>
  );
}
