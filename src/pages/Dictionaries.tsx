import "./admin-design.css";
import {
  ApartmentOutlined,
  ApiOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  BellOutlined,
  BookOutlined,
  BugOutlined,
  BuildOutlined,
  CheckCircleOutlined,
  ClusterOutlined,
  CompassOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  ExperimentOutlined,
  FireOutlined,
  FlagOutlined,
  LockOutlined,
  MobileOutlined,
  PlusOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TabletOutlined,
  TagsOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  ToolOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Drawer,
  Form,
  Grid,
  Input,
  Radio,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tag,
  theme,
} from "antd";
import type React from "react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useSearchParams } from "react-router-dom";

import {
  createCustomDictionary,
  listCustomDictionaries,
} from "@/api/customDictionaries";
import type { RefRow } from "@/api/reference";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import { resolveDynamicIcon } from "@/utils/dynamicIcons";
import { notify } from "@/utils/notify";

// PERF-07: Lazy-load heavy dictionary sub-tab modules so switching or opening
// `/dictionaries` only downloads the active sub-tab's code!
const LazyDictRolesTab = lazy(() =>
  import("@/pages/DictRolesTab").then((m) => ({ default: m.DictRolesTab })),
);
const LazyDictWorkspacesTab = lazy(() =>
  import("@/pages/DictWorkspacesTab").then((m) => ({ default: m.DictWorkspacesTab })),
);
const LazyDictAttributesTab = lazy(() =>
  import("@/pages/DictAttributesTab").then((m) => ({ default: m.DictAttributesTab })),
);
const LazyDictNotificationTypesTab = lazy(() =>
  import("@/pages/DictNotificationTypesTab").then((m) => ({
    default: m.DictNotificationTypesTab,
  })),
);
const LazyRefDictTab = lazy(() =>
  import("@/components/RefDictTab").then((m) => ({ default: m.RefDictTab })),
);
const LazyDefectRefDictTab = lazy(() =>
  import("@/components/DefectRefDictTab").then((m) => ({
    default: m.DefectRefDictTab,
  })),
);
const LazyAdminDevices = lazy(() =>
  import("@/pages/AdminDevices").then((m) => ({ default: m.AdminDevices })),
);
const LazyAdminScenarioShapes = lazy(() =>
  import("@/pages/AdminScenarioShapes").then((m) => ({
    default: m.AdminScenarioShapes,
  })),
);
const LazyCustomDictionaryItemsView = lazy(() =>
  import("@/pages/CustomDictionaryItemsView").then((m) => ({
    default: m.CustomDictionaryItemsView,
  })),
);
const LazyWidgetPackagesPage = lazy(() =>
  import("@/pages/WidgetPackagesPage").then((m) => ({
    default: m.WidgetPackagesPage,
  })),
);
const LazyWidgetTemplatesPage = lazy(() =>
  import("@/pages/WidgetTemplatesPage").then((m) => ({
    default: m.WidgetTemplatesPage,
  })),
);

type TabKind = "system" | "user" | "all";

interface TabDef {
  key: string;
  textLabel: string;
  label: React.ReactNode;
  icon: React.ReactNode;
  origin: "system" | "user";
  content: React.ReactNode;
}

const EMOJI_TO_ICON_NAME: Record<string, string> = {
  "🔌": "Api",
  "⚡": "Thunderbolt",
  "📊": "BarChart",
  "📈": "BarChart",
  "🛠️": "Tool",
  "🛠": "Tool",
  "🔧": "Tool",
  "⚙️": "Setting",
  "🧩": "AppstoreAdd",
  "🤖": "Experiment",
  "🛡️": "SafetyCertificate",
  "🛡": "SafetyCertificate",
  "🚀": "Rocket",
  "📦": "Inbox",
  "🔔": "Bell",
};

const CODE_TO_ICON_COMP: Record<string, React.ComponentType<{ style?: React.CSSProperties }>> = {
  integration: ApiOutlined,
  automation: ThunderboltOutlined,
  visualization: BarChartOutlined,
  utility: ToolOutlined,
  reporting: BarChartOutlined,
  ai: ExperimentOutlined,
};

function renderAppCategoryIcon(rawIcon: unknown, categoryCode?: string): React.ReactNode {
  const str = typeof rawIcon === "string" ? rawIcon.trim() : "";
  const mappedName = str ? (EMOJI_TO_ICON_NAME[str] ?? (/^[A-Za-z]+$/.test(str) ? str : "")) : "";
  const codeFallback =
    (categoryCode && CODE_TO_ICON_COMP[categoryCode]) || AppstoreAddOutlined;
  const IconComp = mappedName
    ? resolveDynamicIcon(mappedName, codeFallback)
    : codeFallback;
  return <IconComp style={{ fontSize: 16 }} />;
}

const APP_CATEGORY_ICON_OPTIONS = [
  { value: "Api", label: "Api", Icon: ApiOutlined },
  { value: "Thunderbolt", label: "Thunderbolt", Icon: ThunderboltOutlined },
  { value: "BarChart", label: "BarChart", Icon: BarChartOutlined },
  { value: "Tool", label: "Tool", Icon: ToolOutlined },
  { value: "AppstoreAdd", label: "Appstore", Icon: AppstoreAddOutlined },
  { value: "Database", label: "Database", Icon: DatabaseOutlined },
  { value: "SafetyCertificate", label: "Security", Icon: SafetyCertificateOutlined },
  { value: "Rocket", label: "Rocket", Icon: RocketOutlined },
  { value: "Experiment", label: "Experiment", Icon: ExperimentOutlined },
  { value: "Bell", label: "Bell", Icon: BellOutlined },
] as const;

export function Dictionaries() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const [searchParams, setSearchParams] = useSearchParams();
  const ws = useWorkspaceStore((s) => s.current);
  const user = useAuthStore((s) => s.user);
  const canViewSystemDicts = Boolean(
    user?.is_superuser ||
      (user?.permissions
        ? user.permissions.includes("dictionaries.view")
        : user?.role === "admin"),
  );

  const activeTab = searchParams.get("tab") ?? (canViewSystemDicts ? "roles" : "widget-templates");
  const rawOrigin = searchParams.get("origin");
  const origin: TabKind = !canViewSystemDicts
    ? "user"
    : rawOrigin === "system" || rawOrigin === "user"
      ? rawOrigin
      : "all";
  const dictSearch = searchParams.get("q") ?? "";

  const [newDictOpen, setNewDictOpen] = useState(false);
  const [newDictForm] = Form.useForm();
  const qc = useQueryClient();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const isCompactNav = !screens.xl;
  const compactHome = isCompactNav && canViewSystemDicts && !searchParams.has("tab") && !rawOrigin && !dictSearch;
  const canViewDevices = !!(user?.is_superuser || user?.permissions?.includes("devices.view"));
  const { rows: platformRows } = useSystemDict("platforms");
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const setDictSearch = useCallback(
    (nextQ: string) => {
      setSearchParams(
        (prev) => {
          const copy = new URLSearchParams(prev);
          if (!nextQ) copy.delete("q");
          else copy.set("q", nextQ);
          return copy;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setTabAndOrigin = useCallback(
    (nextTab?: string, nextOrigin?: TabKind) => {
      setSearchParams((prev) => {
        const copy = new URLSearchParams(prev);
        const tabVal = nextTab ?? copy.get("tab") ?? "roles";
        const origVal = nextOrigin ?? ((copy.get("origin") as TabKind) || "all");
        copy.set("tab", tabVal);
        if (!origVal || origVal === "all") {
          copy.delete("origin");
        } else {
          copy.set("origin", origVal);
        }
        return copy;
      });
    },
    [setSearchParams],
  );

  const handleTabChange = useCallback(
    (key: string) => {
      setTabAndOrigin(key, undefined);
    },
    [setTabAndOrigin],
  );

  const handleOriginChange = useCallback(
    (nextOrigin: TabKind) => {
      setTabAndOrigin(undefined, nextOrigin);
    },
    [setTabAndOrigin],
  );

  const platformSelectOptions = useMemo(
    () =>
      platformRows.length > 0
        ? platformRows.map((p) => ({ value: p.code, label: p.name }))
        : [
            { value: "ios", label: "iOS" },
            { value: "android", label: "Android" },
            { value: "desktop", label: isEn ? "Desktop" : "Десктоп" },
            { value: "web", label: isEn ? "Web" : "Веб" },
          ],
    [isEn, platformRows],
  );
  const platformNameByCode = useMemo(() => {
    const m = new Map<string, string>([
      ["ios", "iOS"],
      ["android", "Android"],
      ["desktop", isEn ? "Desktop" : "Десктоп"],
      ["web", isEn ? "Web" : "Веб"],
    ]);
    for (const p of platformRows) {
      if (p.code && p.name) m.set(p.code, p.name);
    }
    return m;
  }, [isEn, platformRows]);
  const platformFilters = useMemo(
    () => platformSelectOptions.map((p) => ({ text: p.label, value: p.value })),
    [platformSelectOptions],
  );

  const customDictsQ = useQuery({
    queryKey: ["custom-dicts", ws?.id ?? "none"],
    queryFn: () => (ws ? listCustomDictionaries(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const createDictM = useMutation({
    mutationFn: createCustomDictionary,
    onSuccess: (d) => {
      notify.success(t("dictionaries.dictCreated"));
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      setNewDictOpen(false);
      newDictForm.resetFields();
      setTabAndOrigin(`custom-${d.id}`, origin === "system" ? "all" : origin);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const categoryIconSelectOptions = useMemo(
    () =>
      APP_CATEGORY_ICON_OPTIONS.map(({ value, label, Icon }) => ({
        value,
        label: (
          <Space size={8}>
            <Icon />
            <span>{label}</span>
          </Space>
        ),
      })),
    [],
  );

  const allTabs: TabDef[] = useMemo(() => {
    const rawSystemTabs: Omit<TabDef, "textLabel">[] = [
      {
        key: "roles",
        label: t("dictionaries.tabs.roles"),
        icon: <TeamOutlined />,
        origin: "system",
        content: <LazyDictRolesTab />,
      },
      {
        key: "workspaces",
        label: t("dictionaries.tabs.workspaces"),
        icon: <AppstoreOutlined />,
        origin: "system",
        content: <LazyDictWorkspacesTab />,
      },
      {
        key: "attributes",
        label: t("dictionaries.tabs.attributes"),
        icon: <TagsOutlined />,
        origin: "system",
        content: <LazyDictAttributesTab />,
      },
      {
        key: "notification-types",
        label: t("dictionaries.tabs.notificationTypes"),
        icon: <BellOutlined />,
        origin: "system",
        content: <LazyDictNotificationTypesTab />,
      },
      {
        key: "platforms",
        label: t("dictionaries.tabs.platforms"),
        icon: <ClusterOutlined />,
        origin: "system",
        content: (
          <LazyRefDictTab
            kind="platforms"
            tableKey="ref.platforms"
            createLabel={t("dictionaries.meta.createPlatform")}
            fields={[
              {
                name: "sort_order",
                label: t("dictionaries.meta.sortOrder"),
                type: "number",
              },
            ]}
          />
        ),
      },
      {
        key: "os-versions",
        label: t("dictionaries.tabs.osVersions"),
        icon: <ApartmentOutlined />,
        origin: "system",
        content: (
          <LazyRefDictTab
            kind="os-versions"
            tableKey="ref.os-versions"
            createLabel={t("dictionaries.meta.createOsVersion")}
            fields={[
              {
                name: "platform_code",
                label: t("dictionaries.meta.platform"),
                type: "select",
                required: true,
                options: platformSelectOptions,
              },
            ]}
            extraColumns={[
              {
                key: "platform_code",
                title: t("dictionaries.meta.platform"),
                dataIndex: "platform_code",
                width: 114,
                filters: platformFilters,
                onFilter: (v, r) => r.platform_code === v,
                render: (v: unknown) => {
                  const code = String(v ?? "");
                  return platformNameByCode.get(code) ?? (code || "—");
                },
              },
            ]}
          />
        ),
      },
      {
        key: "device-types",
        label: t("dictionaries.tabs.deviceTypes"),
        icon: <MobileOutlined />,
        origin: "system",
        content: (
          <LazyRefDictTab
            kind="device-types"
            tableKey="ref.device-types"
            createLabel={t("dictionaries.meta.createDevice")}
            fields={[
              {
                name: "platform_code",
                label: t("dictionaries.meta.platform"),
                type: "select",
                required: true,
                options: platformSelectOptions,
              },
            ]}
            extraColumns={[
              {
                key: "platform_code",
                title: t("dictionaries.meta.platform"),
                dataIndex: "platform_code",
                width: 114,
                filters: platformFilters,
                onFilter: (v, r) => r.platform_code === v,
                render: (v: unknown) => {
                  const code = String(v ?? "");
                  return platformNameByCode.get(code) ?? (code || "—");
                },
              },
            ]}
          />
        ),
      },
      {
        key: "simulators",
        label: t("dictionaries.tabs.simulators"),
        icon: <TabletOutlined />,
        origin: "system",
        content: <LazyAdminDevices embedded />,
      },
      {
        key: "action-types",
        label: t("dictionaries.tabs.actionTypes"),
        icon: <ThunderboltOutlined />,
        origin: "system",
        content: (
          <LazyRefDictTab
            kind="action-types"
            tableKey="ref.action-types"
            createLabel={t("dictionaries.meta.createAction")}
            fields={[
              { name: "description", label: t("dictionaries.meta.description") },
              {
                name: "platform_scope",
                label: t("dictionaries.meta.whereAvailable"),
                type: "select",
                required: true,
                defaultValue: "universal",
                options: [
                  { value: "universal", label: t("dictionaries.meta.everywhere") },
                  ...platformSelectOptions.map((p) => ({
                    value: p.value,
                    label: t("dictionaries.meta.onlyPlatform", { platform: p.label }),
                  })),
                ],
              },
            ]}
            extraColumns={[
              {
                key: "description",
                title: t("dictionaries.meta.description"),
                dataIndex: "description",
                minWidth: 200,
                ellipsis: { showTitle: true },
              },
              {
                key: "platform_scope",
                title: t("dictionaries.meta.whereShort"),
                dataIndex: "platform_scope",
                width: 126,
                ellipsis: { showTitle: true },
                filters: [
                  { text: t("dictionaries.meta.everywhere"), value: "universal" },
                  ...platformFilters,
                ],
                onFilter: (v, r) => r.platform_scope === v,
                render: (v: unknown) => {
                  const scope = String(v ?? "");
                  if (!scope || scope === "universal") {
                    return t("dictionaries.meta.everywhere");
                  }
                  const pName = platformNameByCode.get(scope);
                  return pName
                    ? t("dictionaries.meta.onlyPlatform", { platform: pName })
                    : scope;
                },
              },
            ]}
          />
        ),
      },
      {
        key: "test-data-types",
        label: t("dictionaries.tabs.testDataTypes"),
        icon: <DatabaseOutlined />,
        origin: "system",
        content: (
          <LazyRefDictTab
            kind="test-data-types"
            tableKey="ref.test-data-types"
            createLabel={t("dictionaries.meta.createType")}
            fields={[]}
          />
        ),
      },
      {
        key: "app-categories",
        label: t("dictionaries.tabs.appCategories"),
        icon: <AppstoreAddOutlined />,
        origin: "system",
        content: (
          <LazyRefDictTab
            kind="app-categories"
            tableKey="ref.app-categories"
            createLabel={t("dictionaries.meta.createCategory")}
            fields={[
              {
                name: "icon",
                label: t("dictionaries.meta.icon"),
                type: "select",
                defaultValue: "AppstoreAdd",
                options: categoryIconSelectOptions,
              },
              {
                name: "sort_order",
                label: t("dictionaries.meta.sortOrder"),
                type: "number",
              },
            ]}
            extraColumns={[
              {
                key: "icon",
                title: t("dictionaries.meta.icon"),
                dataIndex: "icon",
                width: 72,
                render: (v: unknown, rec: RefRow) => renderAppCategoryIcon(v, rec.code),
              },
              {
                key: "sort_order",
                title: t("dictionaries.meta.sortOrder"),
                dataIndex: "sort_order",
                width: 96,
                sorter: (a: { sort_order?: number }, b: { sort_order?: number }) =>
                  (a.sort_order ?? 0) - (b.sort_order ?? 0),
              },
            ]}
          />
        ),
      },
      {
        key: "defect-statuses",
        label: t("dictionaries.tabs.defectStatuses", {
          defaultValue: isEn ? "Defect Statuses" : "Статусы дефектов",
        }),
        icon: <FlagOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="defect-statuses"
            itemNoun={t("dictionaries.meta.nounDefectStatus", {
              defaultValue: isEn ? "Defect status" : "Статус дефекта",
            })}
            hint={t("dictionaries.meta.hintDefectStatus", {
              defaultValue: isEn
                ? "Lifecycle status order used during defect triage and fix verification."
                : "Порядок статусов жизненного цикла дефектов при триаже и проверке исправлений.",
            })}
          />
        ),
      },
      {
        key: "defect-priorities",
        label: t("dictionaries.tabs.defectPriorities"),
        icon: <FireOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="defect-priorities"
            itemNoun={t("dictionaries.meta.nounPriority")}
            hint={t("dictionaries.meta.hintPriority")}
          />
        ),
      },
      {
        key: "defect-severities",
        label: t("dictionaries.tabs.defectSeverities"),
        icon: <BugOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="defect-severities"
            itemNoun={t("dictionaries.meta.nounSeverity")}
            hint={t("dictionaries.meta.hintSeverity")}
          />
        ),
      },
      {
        key: "defect-kinds",
        label: t("dictionaries.tabs.defectKinds"),
        icon: <TagsOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="defect-kinds"
            itemNoun={t("dictionaries.meta.nounKind")}
            hint={t("dictionaries.meta.hintKind")}
          />
        ),
      },
      {
        key: "exploration-modes",
        label: t("dictionaries.tabs.explorationModes"),
        icon: <CompassOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="exploration-modes"
            itemNoun={t("dictionaries.meta.nounMode")}
            hint={t("dictionaries.meta.hintMode")}
          />
        ),
      },
      {
        key: "run-statuses",
        label: t("dictionaries.tabs.runStatuses"),
        icon: <CheckCircleOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="run-statuses"
            itemNoun={t("dictionaries.meta.nounRunStatus")}
            hint={t("dictionaries.meta.hintRunStatus")}
          />
        ),
      },
      {
        key: "app-statuses",
        label: t("dictionaries.tabs.appStatuses"),
        icon: <AuditOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="app-statuses"
            itemNoun={t("dictionaries.meta.nounAppStatus")}
            hint={t("dictionaries.meta.hintAppStatus")}
          />
        ),
      },
      {
        key: "llm-providers",
        label: t("dictionaries.tabs.llmProviders"),
        icon: <ApiOutlined />,
        origin: "system",
        content: (
          <LazyDefectRefDictTab
            kind="llm-providers"
            itemNoun={t("dictionaries.meta.nounProvider")}
            hint={t("dictionaries.meta.hintProvider")}
          />
        ),
      },
      {
        key: "scenario-shapes",
        label: t("dictionaries.tabs.scenarioShapes"),
        icon: <DeploymentUnitOutlined />,
        origin: "system",
        content: <LazyAdminScenarioShapes embedded />,
      },
    ];
    if (user?.is_superuser && isCompactNav) {
      rawSystemTabs.push({
        key: "byok-services",
        label: isEn ? "Cloud services for personal keys" : "Облачные сервисы для личных ключей",
        icon: <BookOutlined />,
        origin: "system",
        content: <Navigate to="/admin/byok/catalog" replace />,
      });
    }
    const systemTabs: TabDef[] = rawSystemTabs.map((tb) => ({
      ...tb,
      textLabel: typeof tb.label === "string" ? tb.label : tb.key,
    }));

    const widgetTabs: TabDef[] = ws
      ? [
          {
            key: "widget-templates",
            textLabel: t("dictionaries.tabs.widgetTemplates"),
            label: (
              <Space size={6}>
                {t("dictionaries.tabs.widgetTemplates")}
                <Tag
                  color="default"
                  style={{ marginRight: 0, fontSize: 11, paddingInline: 5, whiteSpace: "nowrap" }}
                >
                  {t("dictionaries.userTag")}
                </Tag>
              </Space>
            ),
            icon: <AppstoreAddOutlined />,
            origin: "user",
            content: <LazyWidgetTemplatesPage embedded />,
          },
          {
            key: "widget-packages",
            textLabel: t("dictionaries.tabs.widgetPackages"),
            label: (
              <Space size={6}>
                {t("dictionaries.tabs.widgetPackages")}
                <Tag
                  color="default"
                  style={{ marginRight: 0, fontSize: 11, paddingInline: 5, whiteSpace: "nowrap" }}
                >
                  {t("dictionaries.userTag")}
                </Tag>
              </Space>
            ),
            icon: <BuildOutlined />,
            origin: "user",
            content: <LazyWidgetPackagesPage embedded />,
          },
        ]
      : [];

    const customTabs: TabDef[] = (customDictsQ.data ?? []).map((d) => ({
      key: `custom-${d.id}`,
      textLabel: d.name,
      label: (
        <Space size={6}>
          {d.name}
          <Tag
            color="default"
            style={{ marginRight: 0, fontSize: 11, paddingInline: 5, whiteSpace: "nowrap" }}
          >
            {t("dictionaries.userTag")}
          </Tag>
        </Space>
      ),
      icon: <BookOutlined />,
      origin: "user",
      content: (
        <LazyCustomDictionaryItemsView
          dict={d}
          onDictDeleted={() => {
            setTabAndOrigin("roles", origin === "user" ? "all" : origin);
          }}
        />
      ),
    }));

    return canViewSystemDicts
      ? [...systemTabs, ...widgetTabs, ...customTabs]
      : [...widgetTabs, ...customTabs];
  }, [
    canViewSystemDicts,
    isCompactNav,
    user?.is_superuser,
    categoryIconSelectOptions,
    customDictsQ.data,
    isEn,
    origin,
    platformFilters,
    platformNameByCode,
    platformSelectOptions,
    setTabAndOrigin,
    t,
    ws,
  ]);

  const visibleTabs = useMemo(
    () => (origin === "all" ? allTabs : allTabs.filter((tb) => tb.origin === origin)),
    [origin, allTabs],
  );

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((tb) => tb.key === activeTab)) {
      if (activeTab.startsWith("custom-") && customDictsQ.isLoading) {
        return;
      }
      handleTabChange(visibleTabs[0].key);
    }
  }, [visibleTabs, activeTab, handleTabChange, customDictsQ.isLoading]);

  const activeTabItem = useMemo(
    () => visibleTabs.find((tb) => tb.key === activeTab) ?? visibleTabs[0] ?? null,
    [visibleTabs, activeTab],
  );

  const normalizedSearch = dictSearch.trim().toLowerCase();
  const filteredTabs = useMemo(
    () =>
      normalizedSearch
        ? visibleTabs.filter(
            (tb) =>
              tb.textLabel.toLowerCase().includes(normalizedSearch) ||
              tb.key.toLowerCase().includes(normalizedSearch),
          )
        : visibleTabs,
    [visibleTabs, normalizedSearch],
  );

  const groupedSelectOptions = useMemo(() => {
    const toOption = (tb: TabDef) => ({
      value: tb.key,
      searchText: `${tb.textLabel} ${tb.key}`,
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {tb.icon}
          <span>{tb.label}</span>
        </span>
      ),
    });
    const sysOpts = filteredTabs.filter((tb) => tb.origin === "system").map(toOption);
    const userOpts = filteredTabs.filter((tb) => tb.origin === "user").map(toOption);
    const groups: { label: string; options: ReturnType<typeof toOption>[] }[] = [];
    if (sysOpts.length > 0) {
      groups.push({
        label: t("dictionaries.groupSystem", { count: sysOpts.length }),
        options: sysOpts,
      });
    }
    if (userOpts.length > 0) {
      groups.push({
        label: t("dictionaries.groupUser", { count: userOpts.length }),
        options: userOpts,
      });
    }
    return groups;
  }, [filteredTabs, t]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    if (filteredTabs.length === 0) return;
    let nextIdx = -1;
    if (e.key === "ArrowDown") {
      nextIdx = (currentIdx + 1) % filteredTabs.length;
    } else if (e.key === "ArrowUp") {
      nextIdx = (currentIdx - 1 + filteredTabs.length) % filteredTabs.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = filteredTabs.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      const nextTab = filteredTabs[nextIdx];
      handleTabChange(nextTab.key);
      tabButtonRefs.current[nextTab.key]?.focus();
    }
  };

  function openCreateCustomDict() {
    if (!ws) {
      notify.error(t("dictionaries.selectWorkspaceToast"));
      return;
    }
    newDictForm.resetFields();
    newDictForm.setFieldsValue({ kind: "linear", is_restricted: false });
    setNewDictOpen(true);
  }

  function submitNewDict(values: any) {
    if (!ws) return;
    createDictM.mutate({
      workspace_id: ws.id,
      code: values.code,
      name: values.name,
      description: values.description || undefined,
      kind: values.kind,
      is_restricted: values.is_restricted,
    });
  }

  const newDictBtnLabel = t("dictionaries.newBtn").replace(/^\+\s*/, "");

  const subtitle = isEn ? "System settings and workspace data" : "Системные параметры и данные рабочего пространства";
  if (compactHome) {
    return (
      <section className="admin-directory-home">
        <h1>{t("dictionaries.title")}</h1>
        <p>{subtitle}</p>
        <h2>{ws?.name || t("dictionaries.selectWorkspaceAlert")}</h2>
        <nav aria-label={t("dictionaries.title")}>
          <Link to="?tab=roles">
            {isEn ? "Workspace" : "Рабочее пространство"}
            <small>{isEn ? "Roles, workspaces and attributes" : "Роли, пространства и атрибуты"}</small>
          </Link>
          {canViewDevices && (
            <Link to="/admin/devices">
              {isEn ? "Emulators and devices" : "Эмуляторы и устройства"}
              <small>{isEn ? "Cloud and local · Builds" : "Облачные и локальные · Сборки"}</small>
            </Link>
          )}
          <Link to="?tab=defect-statuses">
            {isEn ? "Defects" : "Дефекты"}
            <small>{isEn ? "Statuses and priorities" : "Статусы и приоритеты"}</small>
          </Link>
        </nav>
        {user?.is_superuser && (
          <>
            <Link to="/admin/byok/catalog"><BookOutlined />{isEn ? "Cloud services" : "Облачные сервисы"}</Link>
            <Link to="/admin/byok"><SafetyCertificateOutlined />{isEn ? "Personal key access" : "Доступ к личным ключам"}</Link>
          </>
        )}
        <Link className="admin-home-primary" to="/dashboard">{isEn ? "Dashboard" : "На дашборд"}</Link>
        <Link className="admin-home-all" to="?tab=roles&origin=all">{isEn ? "All sections" : "Все разделы"}</Link>
      </section>
    );
  }

  return (
    <section className="admin-sheet admin-directories">
      <PageHeader
        title={t("dictionaries.title")}
        subtitle={subtitle}
        backTo={isCompactNav && canViewSystemDicts ? "/dictionaries" : undefined}
        actions={
          <Space size="middle" wrap>
            {canViewSystemDicts && (
              <Segmented
                value={origin}
                onChange={(v) => handleOriginChange(v as TabKind)}
                options={[
                  { label: t("dictionaries.originAll"), value: "all" },
                  { label: t("dictionaries.originSystem"), value: "system" },
                  { label: t("dictionaries.originUser"), value: "user" },
                ]}
              />
            )}
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openCreateCustomDict}
              disabled={!ws}
            >
              {newDictBtnLabel}
            </Button>
          </Space>
        }
      />

      {!ws && (
        <Alert
          style={{ marginBottom: 12 }}
          type="info"
          showIcon
          title={t("dictionaries.selectWorkspaceAlert")}
        />
      )}

      <QueryErrorAlert
        error={customDictsQ.error}
        onRetry={() => customDictsQ.refetch()}
      />

      {isCompactNav ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
              padding: "10px 12px",
              borderRadius: token.borderRadiusLG,
              border: `1px solid ${token.colorBorderSecondary}`,
              background: token.colorBgContainer,
              width: "100%",
              boxSizing: "border-box",
            }}
          >
            <Input
              allowClear
              prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder={t("dictionaries.searchPlaceholder")}
              aria-label={t("dictionaries.searchAria")}
              value={dictSearch}
              onChange={(e) => setDictSearch(e.target.value)}
              style={{ flex: "1 1 170px", minWidth: 140 }}
            />
            <Select
              value={activeTabItem?.key}
              onChange={handleTabChange}
              placeholder={t("dictionaries.selectPlaceholder")}
              aria-label={t("dictionaries.selectAria")}
              options={groupedSelectOptions}
              showSearch={{
                filterOption: (input, option) =>
                  String((option as any)?.searchText ?? "")
                    .toLowerCase()
                    .includes(input.toLowerCase()),
              }}
              labelRender={({ value }) => {
                const found = allTabs.find((tb) => tb.key === String(value));
                return found ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    {found.icon}
                    <span>{found.textLabel}</span>
                  </span>
                ) : (
                  String(value ?? "")
                );
              }}
              notFoundContent={t("dictionaries.notFoundByQuery")}
              style={{ flex: "2 1 240px", minWidth: 200 }}
            />
            <Badge
              count={filteredTabs.length}
              showZero
              overflowCount={999}
              color={token.colorPrimary}
              title={t("dictionaries.countTitle", { count: filteredTabs.length })}
            />
          </div>

          <div style={{ minWidth: 0, width: "100%" }}>
            {activeTabItem ? (
              <div
                key={activeTabItem.key}
                id={`ta-dict-panel-${activeTabItem.key}`}
                role="tabpanel"
                aria-label={activeTabItem.textLabel}
                style={{ minWidth: 0, width: "100%" }}
              >
                {activeTabItem.key !== "roles" && <h2 className="admin-section-name">{activeTabItem.textLabel}</h2>}
                <Suspense fallback={<Skeleton active paragraph={{ rows: 6 }} />}>
                  {activeTabItem.content}
                </Suspense>
              </div>
            ) : (
              <EmptyState title={t("dictionaries.emptyCategory")} />
            )}
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            gap: 28,
            alignItems: "flex-start",
            minHeight: 500,
          }}
        >
          <div
            className="admin-directory-rail"
            style={{
              width: 272,
              flexShrink: 0,
              height: "max(460px, calc(100dvh - 262px))",
              overflowY: "auto",
            }}
          >
            <div style={{ paddingBottom: 12 }}>
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
                placeholder={isEn ? "Find a directory" : "Найти справочник"}
                aria-label={t("dictionaries.searchAria")}
                value={dictSearch}
                onChange={(e) => setDictSearch(e.target.value)}
              />
            </div>
            {filteredTabs.length === 0 ? (
              <EmptyState compact title={t("dictionaries.emptyList")} />
            ) : (
              <div
                role="tablist"
                aria-orientation="vertical"
                aria-label={t("dictionaries.title")}
              >
                {filteredTabs.map((tb, idx) => {
                  const isActive = activeTabItem?.key === tb.key;
                  const isFocusable =
                    isActive ||
                    (!filteredTabs.some((ft) => ft.key === activeTabItem?.key) && idx === 0);
                  return (
                    <button
                      key={tb.key}
                      id={`ta-dict-tab-${tb.key}`}
                      ref={(el) => {
                        tabButtonRefs.current[tb.key] = el;
                      }}
                      type="button"
                      role="tab"
                      tabIndex={isFocusable ? 0 : -1}
                      aria-selected={isActive}
                      aria-controls={`ta-dict-panel-${tb.key}`}
                      className={`ta-dict-nav-item${isActive ? " is-active" : ""}`}
                      onClick={() => handleTabChange(tb.key)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    >
                      <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>
                        {tb.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {user?.is_superuser && origin !== "user" && (
              <Link to="/admin/byok/catalog">
                <BookOutlined />{isEn ? "Cloud services" : "Облачные сервисы"}
              </Link>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            {activeTabItem ? (
              <div
                key={activeTabItem.key}
                id={`ta-dict-panel-${activeTabItem.key}`}
                role="tabpanel"
                aria-labelledby={`ta-dict-tab-${activeTabItem.key}`}
                style={{ minWidth: 0, width: "100%" }}
              >
                {activeTabItem.key !== "roles" && <h2 className="admin-section-name">{activeTabItem.textLabel}</h2>}
                <Suspense fallback={<Skeleton active paragraph={{ rows: 6 }} />}>
                  {activeTabItem.content}
                </Suspense>
              </div>
            ) : (
              <EmptyState title={t("dictionaries.emptyCategory")} />
            )}
          </div>
        </div>
      )}

      <Drawer
        rootClassName="admin-editor"
        title={t("dictionaries.newDictTitle")}
        open={newDictOpen}
        onClose={() => setNewDictOpen(false)}
        size={480}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button onClick={() => setNewDictOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="primary"
              loading={createDictM.isPending}
              onClick={() => newDictForm.submit()}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={newDictForm} layout="vertical" onFinish={submitNewDict}>
          <Form.Item
            name="code"
            label={t("dictionaries.common.code")}
            rules={[
              { required: true, message: t("dictionaries.common.requiredMsg") },
              {
                pattern: /^[a-z][a-z0-9_]*$/,
                message: t("dictionaries.common.codePatternMsg"),
              },
            ]}
          >
            <Input
              autoFocus
              placeholder={t("dictionaries.workspaceDicts.codePlaceholder")}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input placeholder={t("dictionaries.workspaceDicts.namePlaceholder")} />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="kind"
            label={t("dictionaries.workspaceDicts.kindLabel")}
            rules={[{ required: true }]}
          >
            <Radio.Group>
              <Radio value="linear">
                <UnorderedListOutlined />{" "}
                {t("dictionaries.workspaceDicts.kindLinearLong")}
              </Radio>
              <Radio value="hierarchical">
                <ApartmentOutlined />{" "}
                {t("dictionaries.workspaceDicts.kindHierarchicalLong")}
              </Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="is_restricted"
            valuePropName="checked"
            extra={t("dictionaries.workspaceDicts.restrictedExtra")}
          >
            <Checkbox>
              <LockOutlined /> {t("dictionaries.workspaceDicts.restrictedCheckbox")}
            </Checkbox>
          </Form.Item>
        </Form>
      </Drawer>
    </section>
  );
}
