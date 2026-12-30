import { useView } from "@/observability/product";
import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import "./dashboard-controls.css";
import { useRunCopy } from "@/components/runs/RunDesign";
import { EditorDrawer } from "@/components/EditorDrawer";
import { overviewOptions, WorkspaceOverview } from "./WorkspaceOverview";
import {
  AlignLeftOutlined,
  AppstoreOutlined,
  AreaChartOutlined,
  BarChartOutlined,
  BoxPlotOutlined,
  CodeOutlined,
  ColumnHeightOutlined,
  CompassOutlined,
  DashboardOutlined,
  DeleteOutlined,
  DotChartOutlined,
  FieldTimeOutlined,
  FilterOutlined,
  FundOutlined,
  HeatMapOutlined,
  LineChartOutlined,
  NumberOutlined,
  PercentageOutlined,
  PieChartOutlined,
  PlusOutlined,
  RadarChartOutlined,
  RiseOutlined,
  SearchOutlined,
  SettingOutlined,
  SlidersOutlined,
  StarOutlined,
  StockOutlined,
  TableOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  Input,
  Drawer,
  Alert,
  Row,
  Space,
  theme as antdTheme,
  Tooltip,
  Typography,
} from "antd";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Responsive as ResponsiveRaw,
  useContainerWidth as useContainerWidthRaw,
} from "react-grid-layout";

const Responsive = ResponsiveRaw as unknown as React.ComponentType<any>;
const useContainerWidth = useContainerWidthRaw as unknown as (opts?: {
  measureBeforeMount?: boolean;
  initialWidth?: number;
}) => {
  width: number;
  mounted: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  measureWidth: () => void;
};

type RGLLayoutItem = {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
};

import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

import {
  addWidgetFromTemplate,
  createDashboard,
  deleteDashboard,
  deleteWidget,
  getDashboard,
  listDashboards,
  listWidgetTemplates,
  saveLayout,
} from "@/api/dashboards";
import { DashboardSettingsDrawer } from "@/components/dashboard/DashboardSettingsDrawer";
import { WidgetSettingsDrawer } from "@/components/dashboard/WidgetSettingsDrawer";
import { WidgetShell } from "@/components/dashboard/WidgetShell";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { DashboardWidgetRead, WidgetType } from "@/types";
import { notify } from "@/utils/notify";

export function DashboardPage() {
  useView("dashboard_viewed");
  const { t } = useTranslation();
  const { id } = useParams<{ id?: string }>();
  const nav = useNavigate();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const ws = useWorkspaceStore((s) => s.current);
  const { token } = antdTheme.useToken();

  const listQ = useQuery({
    queryKey: ["dashboards", ws?.id ?? "none"],
    queryFn: () => (ws ? listDashboards(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  // Start the standard overview while the server resolves the default dashboard.
  useEffect(() => {
    if (!id && ws && me && !listQ.data) {
      void qc.prefetchQuery(overviewOptions(me.id, ws.id, 7));
    }
  }, [id, ws, me, qc, listQ.data]);

  const list = listQ.data ?? [];
  const systemDash = list.find((d) => d.is_system);
  const fallbackDash = systemDash ?? list[0];
  useEffect(() => {
    if (!id && fallbackDash) {
      nav(`/dashboard/${fallbackDash.id}`, { replace: true });
    }
  }, [id, fallbackDash, nav]);

  const dashQ = useQuery({
    queryKey: ["dashboard", id],
    queryFn: () => getDashboard(id!),
    enabled: Boolean(id),
  });
  const dash = dashQ.data;

  const [widgets, setWidgets] = useState<DashboardWidgetRead[]>([]);
  useEffect(() => {
    if (dash?.widgets) setWidgets(dash.widgets);
  }, [dash?.widgets]);

  const [editing, setEditing] = useState<DashboardWidgetRead | null>(null);
  const [customize, setCustomize] = useState(false);
  useEffect(()=>setCustomize(false),[ws?.id]);
  const [createOpen, setCreateOpen] = useState(false);
  const [dashSettingsOpen, setDashSettingsOpen] = useState(false);

  const saveLayoutM = useMutation({
    mutationFn: (
      items: {
        id: string;
        grid_x: number;
        grid_y: number;
        grid_w: number;
        grid_h: number;
      }[],
    ) => saveLayout(id!, items),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard", id] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("dashboard.layoutSaveFailed")),
  });

  const layoutDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (layoutDebounceRef.current) {
        clearTimeout(layoutDebounceRef.current);
      }
    };
  }, [id]);

  const tr=useRunCopy();
  const [move,setMove]=useState(false);
  useEffect(()=>{setEditing(null);setMove(false);setDashSettingsOpen(false)},[id]);
  const draftWidget=(widget_type:WidgetType)=>{
    if(!id || !dash?.can_edit)return;
    const small=["stat","progress","sparkline"].includes(widget_type);
    setEditing({
      id:"", dashboard_id:id,widget_type,
      title:t("dashboard.widgetTypes."+widget_type),
      datasource_code:null,datasource_params:null,chart_options:null,
      grid_x:0,grid_y:Math.max(0,...widgets.map(w=>w.grid_y+w.grid_h)),
      grid_w:small?3:widget_type==="table"?12:6,grid_h:small?3:widget_type==="table"?5:4
    })
  };

  const addFromTemplateM = useMutation({
    mutationFn: (tid: string) => addWidgetFromTemplate(id!, tid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard", id] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("dashboard.widgetAddFailed")),
  });

  const delWidgetM = useMutation({
    mutationFn: (wid: string) => deleteWidget(wid),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard", id] }),
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("dashboard.widgetDeleteFailed")),
  });

  const delDashM = useMutation({
    mutationFn: () => deleteDashboard(id!),
    onSuccess: () => {
      notify.success(t("dashboard.deletedToast"));
      qc.invalidateQueries({ queryKey: ["dashboards"] });
      const nextDash =
        list.find((d) => d.id !== id && d.is_system) ??
        list.find((d) => d.id !== id);
      if (nextDash) nav(`/dashboard/${nextDash.id}`, { replace: true });
      else nav("/dashboard", { replace: true });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("dashboard.deleteFailedToast")),
  });

  const layout: RGLLayoutItem[] = useMemo(
    () =>
      widgets.map((w) => ({
        i: w.id,
        x: w.grid_x,
        y: w.grid_y,
        w: w.grid_w,
        h: w.grid_h,
        minW: 3,
        minH: 3,
      })),
    [widgets],
  );

  const onLayoutChange = (next: readonly any[]) => {
    if (!dash?.can_edit || !id) return;
    const savedById = new Map((dash.widgets ?? []).map((w) => [w.id, w]));
    const hasDiff = next.some((l) => {
      const saved = savedById.get(l.i);
      if (!saved) return false;
      return (
        saved.grid_x !== l.x ||
        saved.grid_y !== l.y ||
        saved.grid_w !== l.w ||
        saved.grid_h !== l.h
      );
    });
    if (!hasDiff) {
      if (layoutDebounceRef.current) {
        clearTimeout(layoutDebounceRef.current);
        layoutDebounceRef.current = null;
      }
      return;
    }

    setWidgets((prev) =>
      prev.map((w) => {
        const l = next.find((n) => n.i === w.id);
        return l
          ? { ...w, grid_x: l.x, grid_y: l.y, grid_w: l.w, grid_h: l.h }
          : w;
      }),
    );

    const payload = next.map((l) => ({
      id: l.i,
      grid_x: l.x,
      grid_y: l.y,
      grid_w: l.w,
      grid_h: l.h,
    }));

    if (layoutDebounceRef.current) {
      clearTimeout(layoutDebounceRef.current);
    }
    layoutDebounceRef.current = setTimeout(() => {
      layoutDebounceRef.current = null;
      saveLayoutM.mutate(payload);
    }, 600);
  };

  if (!ws) {
    return <EmptyState title={t("dashboard.selectWorkspace")} />;
  }

  if (listQ.isLoading || dashQ.isLoading) {
    return (
      <Row gutter={[12, 12]}>
        {[0, 1, 2].map((idx) => (
          <Col xs={24} md={8} key={idx}>
            <Card loading style={{ minHeight: 220, borderRadius: 10 }} />
          </Col>
        ))}
      </Row>
    );
  }

  const isAddingWidget = addFromTemplateM.isPending;

  if (!listQ.isError && !dashQ.isError && !customize && (!list.length || (dash?.is_system && !dash.widgets.length))) {
    return <>
      <WorkspaceOverview key={ws.id} workspace={ws.id} name={ws.name} onCreate={()=>setCreateOpen(true)} onCustomize={()=>dash?.can_edit?setCustomize(true):setCreateOpen(true)}/>
      <CreateDashboardModal open={createOpen} onClose={()=>setCreateOpen(false)} onCreated={next=>{setCreateOpen(false);qc.invalidateQueries({queryKey:["dashboards"]});nav("/dashboard/"+next)}} />
    </>
  }

  return (
    <>
      {customize && <Button onClick={()=>setCustomize(false)}>{t("common.back")}</Button>}
      <QueryErrorAlert
        error={listQ.error || dashQ.error}
        onRetry={() => {
          listQ.refetch();
          if (id) dashQ.refetch();
        }}
      />

      {/* Tab-like switcher with system first + "+" to create */}
      <Space
        style={{ width: "100%", justifyContent: "space-between", marginBottom: 12 }}
        wrap
      >
        <Space wrap size={6}>
          {list.map((d) => {
            const active = d.id === id;
            return (
              <Button
                key={d.id}
                type={active ? "primary" : "default"}
                onClick={() => nav(`/dashboard/${d.id}`)}
                size="middle"
                style={{ borderRadius: 999, paddingInline: 14 }}
              >
                <span style={{ marginRight: 6, display: "inline-flex", alignItems: "center" }}>
                  {d.icon && !["📊", "📈", "📉"].includes(d.icon.trim()) ? (
                    <span>{d.icon}</span>
                  ) : d.is_system && !d.icon ? (
                    <DashboardOutlined />
                  ) : d.icon ? (
                    <BarChartOutlined />
                  ) : (
                    <FundOutlined />
                  )}
                </span>
                <span>{d.name}</span>
                {d.is_system && (
                  <span
                    style={{
                      marginLeft: 8,
                      padding: "1px 8px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      lineHeight: "18px",
                      // C2 WCAG 2.2 AA/AAA fix: dark scrim over active red #D42416 gives >= 8.4:1 contrast with #fff!
                      background: active
                        ? "rgba(0, 0, 0, 0.28)"
                        : token.colorFillSecondary,
                      color: active ? "#ffffff" : token.colorText,
                    }}
                  >
                    {t("dashboard.systemBadge")}
                  </span>
                )}
              </Button>
            );
          })}
          <Tooltip title={t("dashboard.createDashboardTooltip")}>
            <Button
              type="dashed"
              icon={<PlusOutlined />}
              aria-label={t("dashboard.createDashboardAria")}
              onClick={() => setCreateOpen(true)}
            />
          </Tooltip>
        </Space>

        {dash && (
          <Space wrap>
            {dash.can_edit && widgets.length>0 && <Button className="mk-move-widget" aria-pressed={move} onClick={()=>setMove(v=>!v)}>{move?tr("Готово","Done"):tr("Переместить виджет","Move widget")}</Button>}
            {dash.can_edit && (
              <AddWidgetButton
                buttonType={widgets.length === 0 ? "default" : "primary"}
                loading={isAddingWidget}
                onAdd={draftWidget}
                onAddFromTemplate={(tid) => addFromTemplateM.mutate(tid)}
              />
            )}
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  {
                    key: "templates",
                    icon: <StarOutlined />,
                    label: t("dashboard.catalogTemplatesItem", {
                      defaultValue: "Шаблоны виджетов",
                    }),
                    onClick: () => nav("/widget-templates"),
                  },
                  {
                    key: "packages",
                    icon: <CodeOutlined />,
                    label: t("dashboard.catalogPackagesItem", {
                      defaultValue: "Пакеты виджетов",
                    }),
                    onClick: () => nav("/widget-packages"),
                  },
                ],
              }}
            >
              <Button icon={<AppstoreOutlined />}>
                {t("dashboard.catalogBtn", { defaultValue: "Каталог виджетов" })}
              </Button>
            </Dropdown>
            {dash.can_edit && (
              <Tooltip title={t("dashboard.dashboardSettingsTooltip")}>
                <Button className="mk-dashboard-settings"
                  icon={<SettingOutlined />}
                  aria-label={t("dashboard.dashboardSettingsAria")}
                  onClick={() => setDashSettingsOpen(true)}
                />
              </Tooltip>
            )}
            {dash && dash.can_edit && !dash.is_system && dash.owner_user_id === me?.id && (
              <ConfirmRemoval
                title={t("dashboard.deleteDashboardConfirm")}
                onConfirm={() => delDashM.mutateAsync()}
                description={t("dashboard.deleteConsequences")}
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
              >
                <Button
                  danger
                  icon={<DeleteOutlined />}
                  loading={delDashM.isPending}
                >
                  {t("common.delete")}
                </Button>
              </ConfirmRemoval>
            )}
          </Space>
        )}
      </Space>

      {dash && !dash.can_edit && <Alert className="mk-readonly" showIcon type="info" title={dash.owner_user_id && dash.owner_user_id!==me?.id ?tr("Владелец предоставил доступ для просмотра.","The owner granted view-only access."):tr("Для редактирования обратитесь к владельцу дашборда.","Contact the dashboard owner for edit access.")}/>}
      {dash && dash.description && (
        <Typography.Paragraph
          type="secondary"
          style={{ marginTop: -4, marginBottom: 12 }}
        >
          {dash.description}
        </Typography.Paragraph>
      )}

      {widgets.length === 0 ? (
        <Card>
          <EmptyState
            icon={<DashboardOutlined />}
            title={t("dashboard.emptyTitle")}
            description={
              dash?.can_edit
                ? t("dashboard.emptyEditDesc")
                : t("dashboard.emptyReadOnlyDesc")
            }
            primaryAction={
              dash?.can_edit ? (
                <AddWidgetButton
                  plusLabel
                  loading={isAddingWidget}
                  onAdd={draftWidget}
                  onAddFromTemplate={(tid) => addFromTemplateM.mutate(tid)}
                />
              ) : undefined
            }
          />
        </Card>
      ) : (
        <GridHost
          layout={layout}
          widgets={widgets}
          moving={move}
          canEdit={dash?.can_edit ?? false}
          deletingWidgetId={delWidgetM.isPending ? (delWidgetM.variables ?? null) : null}
          token={token}
          onLayoutChange={onLayoutChange}
          onEdit={(w) => setEditing(w)}
          onDelete={(wid) => delWidgetM.mutateAsync(wid)}
        />
      )}

      {id && (
        <WidgetSettingsDrawer key={editing?.widget_type ?? "closed"}
          dashId={id}
          widget={editing}
          onClose={() => setEditing(null)}
        />
      )}

      <DashboardSettingsDrawer
        dashboard={dashSettingsOpen ? dash ?? null : null}
        onClose={() => setDashSettingsOpen(false)}
      />

      <CreateDashboardModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(newId) => {
          setCreateOpen(false);
          qc.invalidateQueries({ queryKey: ["dashboards"] });
          nav(`/dashboard/${newId}`);
        }}
      />
    </>
  );
}

function GridHost({
  layout,
  widgets,
  canEdit,
  moving,
  deletingWidgetId,
  token,
  onLayoutChange,
  onEdit,
  onDelete,
}: {
  layout: RGLLayoutItem[];
  widgets: DashboardWidgetRead[];
  canEdit: boolean;
  moving:boolean;
  deletingWidgetId: string | null;
  token: ReturnType<typeof antdTheme.useToken>["token"];
  onLayoutChange: (next: readonly any[]) => void;
  onEdit: (w: DashboardWidgetRead) => void;
  onDelete: (id: string) => Promise<void> | void;
}) {
  const { width, containerRef } = useContainerWidth();
  return (
    <div
      ref={containerRef}
      style={{ background: "transparent", width: "100%", minWidth: 0 }}
    >
      <style>{`
        .react-grid-item > .react-resizable-handle::after {
          border-color: ${token.colorBorder};
        }
        .react-grid-placeholder {
          background: ${token.colorPrimary} !important;
          opacity: 0.18 !important;
          border-radius: 10px !important;
        }
      `}</style>
      {width > 0 && (
        <Responsive
          className={moving?"layout mk-moving":"layout"}
          width={width}
          layouts={{ lg: layout, md: layout, sm: layout, xs: layout, xxs: layout }}
          breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
          cols={{ lg: 12, md: 12, sm: 6, xs: 4, xxs: 2 }}
          rowHeight={60}
          isDraggable={canEdit && moving}
          isResizable={canEdit && moving}
          draggableCancel="[data-no-drag]"
          onLayoutChange={onLayoutChange}
          margin={[12, 12]}
        >
          {widgets.map((w) => (
            <div key={w.id}>
              <WidgetShell
                widget={w}
                canEdit={canEdit}
                deleting={deletingWidgetId === w.id}
                onEdit={() => onEdit(w)}
                onDelete={() => onDelete(w.id)}
              />
            </div>
          ))}
        </Responsive>
      )}
    </div>
  );
}

/* ═══ Grouped & Searchable Vector-Icon Widget Picker ═══ */

type WidgetGroupKey =
  | "groupKpi"
  | "groupTrends"
  | "groupComparisons"
  | "groupProportions";

interface WidgetCatalogEntry {
  key: WidgetType;
  group: WidgetGroupKey;
  icon: React.ReactNode;
}

const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  // KPIs & summaries
  { key: "stat", group: "groupKpi", icon: <NumberOutlined /> },
  { key: "progress", group: "groupKpi", icon: <PercentageOutlined /> },
  { key: "sparkline", group: "groupKpi", icon: <RiseOutlined /> },
  { key: "custom", group: "groupKpi", icon: <CodeOutlined /> },
  // Trends & time series
  { key: "line", group: "groupTrends", icon: <LineChartOutlined /> },
  { key: "area", group: "groupTrends", icon: <AreaChartOutlined /> },
  { key: "mixed", group: "groupTrends", icon: <SlidersOutlined /> },
  { key: "rangeArea", group: "groupTrends", icon: <ColumnHeightOutlined /> },
  { key: "rangeBar", group: "groupTrends", icon: <FieldTimeOutlined /> },
  { key: "candlestick", group: "groupTrends", icon: <StockOutlined /> },
  // Comparisons & distributions
  { key: "bar", group: "groupComparisons", icon: <BarChartOutlined /> },
  { key: "barHorizontal", group: "groupComparisons", icon: <AlignLeftOutlined /> },
  { key: "funnel", group: "groupComparisons", icon: <FilterOutlined /> },
  { key: "boxplot", group: "groupComparisons", icon: <BoxPlotOutlined /> },
  { key: "scatter", group: "groupComparisons", icon: <DotChartOutlined /> },
  { key: "bubble", group: "groupComparisons", icon: <DotChartOutlined /> },
  { key: "radar", group: "groupComparisons", icon: <RadarChartOutlined /> },
  // Proportions, matrices & tables
  { key: "pie", group: "groupProportions", icon: <PieChartOutlined /> },
  { key: "donut", group: "groupProportions", icon: <PieChartOutlined /> },
  { key: "polarArea", group: "groupProportions", icon: <CompassOutlined /> },
  { key: "radialBar", group: "groupProportions", icon: <DashboardOutlined /> },
  { key: "heatmap", group: "groupProportions", icon: <HeatMapOutlined /> },
  { key: "treemap", group: "groupProportions", icon: <AppstoreOutlined /> },
  { key: "table", group: "groupProportions", icon: <TableOutlined /> },
];

const ICON_BY_WIDGET_TYPE: Record<WidgetType, React.ReactNode> = Object.fromEntries(
  WIDGET_CATALOG.map((item) => [item.key, item.icon]),
) as Record<WidgetType, React.ReactNode>;

function AddWidgetButton({
  plusLabel = false,
  buttonType = "primary",
  loading = false,
  onAdd,
  onAddFromTemplate,
}: {
  plusLabel?: boolean;
  buttonType?: "primary" | "default";
  loading?: boolean;
  onAdd: (wt: WidgetType) => void;
  onAddFromTemplate: (templateId: string) => void;
}) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ws = useWorkspaceStore((s) => s.current);

  const templatesQ = useQuery({
    queryKey: ["widget-templates", ws?.id ?? "none"],
    queryFn: () => (ws ? listWidgetTemplates(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
    staleTime: 60_000,
  });

  const q = search.trim().toLowerCase();

  const matchingTemplates = useMemo(() => {
    const all = templatesQ.data ?? [];
    if (!q) return all;
    return all.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        t(`dashboard.widgetTypes.${tpl.widget_type}`).toLowerCase().includes(q),
    );
  }, [q, t, templatesQ.data]);

  const groupedStandard = useMemo(() => {
    const groupOrder: WidgetGroupKey[] = [
      "groupKpi",
      "groupTrends",
      "groupComparisons",
      "groupProportions",
    ];
    return groupOrder
      .map((gk) => {
        const entries = WIDGET_CATALOG.filter((entry) => {
          if (entry.group !== gk) return false;
          if (!q) return true;
          const label = t(`dashboard.widgetTypes.${entry.key}`).toLowerCase();
          return label.includes(q) || entry.key.toLowerCase().includes(q);
        });
        return {
          groupKey: gk,
          groupLabel: t(`dashboard.${gk}`),
          entries,
        };
      })
      .filter((g) => g.entries.length > 0);
  }, [q, t]);

  const hasAnyMatch = matchingTemplates.length > 0 || groupedStandard.length > 0;

  const pickerContent = (
    <div className="mk-widget-picker">
      <style>{`
        .ta-widget-pick-btn:hover {
          background: ${token.colorFillTertiary} !important;
        }
        .ta-widget-pick-btn:focus-visible {
          outline: 2px solid ${token.colorPrimary};
          outline-offset: -2px;
        }
      `}</style>
      <Input
        autoFocus
        allowClear
        size="small"
        prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
        placeholder={t("dashboard.searchWidgetPlaceholder")}
        aria-label={t("dashboard.searchWidgetPlaceholder")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ marginBottom: 8 }}
      />
      <div
        role="region"
        aria-label={t("dashboard.addWidgetBtn")}
        style={{
          maxHeight: "calc(100dvh - 212px)",
          overflowY: "auto",
          overscrollBehavior: "contain",
          scrollbarGutter: "stable",
          paddingRight: 4,
          paddingBlock: 6,
          borderTop: `1px solid ${token.colorSplit}`,
          borderBottom: `1px solid ${token.colorSplit}`,
        }}
      >
        {!hasAnyMatch ? (
          <Typography.Text
            type="secondary"
            style={{ display: "block", textAlign: "center", padding: "16px 8px", fontSize: 12 }}
          >
            {t("dashboard.noWidgetsMatch")}
          </Typography.Text>
        ) : (
          <>
            {matchingTemplates.length > 0 && (
              <div style={{ marginBottom: 8 }}>
                <Typography.Text
                  type="secondary"
                  strong
                  style={{
                    display: "block",
                    fontSize: 11,
                    textTransform: "uppercase",
                    letterSpacing: 0.4,
                    padding: "4px 6px",
                  }}
                >
                  {t("dashboard.groupTemplates")}
                </Typography.Text>
                {matchingTemplates.map((tpl) => (
                  <button
                    key={`tpl-${tpl.id}`}
                    type="button"
                    className="ta-widget-pick-btn"
                    onClick={() => {
                      setOpen(false);
                      setSearch("");
                      onAddFromTemplate(tpl.id);
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 8px",
                      border: "none",
                      borderRadius: token.borderRadiusSM,
                      background: "transparent",
                      color: token.colorText,
                      fontSize: 13,
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        color: token.colorPrimary,
                        display: "inline-flex",
                        flexShrink: 0,
                      }}
                    >
                      {ICON_BY_WIDGET_TYPE[tpl.widget_type] ?? <StarOutlined />}
                    </span>
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontWeight: 500,
                      }}
                    >
                      {tpl.name}
                    </span>
                    <Typography.Text type="secondary" style={{ fontSize: 11, flexShrink: 0 }}>
                      {t(`dashboard.widgetTypes.${tpl.widget_type}`)}
                    </Typography.Text>
                  </button>
                ))}
              </div>
            )}

            {groupedStandard.map((g) => (
              <div key={g.groupKey} style={{ marginBottom: 8 }}>
                <Typography.Text
                  type="secondary"
                  strong
                  style={{
                    display: "block",
                    fontSize: 11,
                    textTransform: "uppercase",
                    letterSpacing: 0.4,
                    padding: "4px 6px",
                  }}
                >
                  {g.groupLabel}
                </Typography.Text>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 4,
                  }}
                >
                  {g.entries.map((entry) => {
                    const label = t(`dashboard.widgetTypes.${entry.key}`);
                    return (
                      <button
                        key={entry.key}
                        data-widget={entry.key}
                        type="button"
                        className="ta-widget-pick-btn"
                        title={label}
                        onClick={() => {
                          setOpen(false);
                          setSearch("");
                          onAdd(entry.key);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "7px 8px",
                          border: `1px solid ${token.colorBorderSecondary}`,
                          borderRadius: token.borderRadiusSM,
                          background: token.colorBgContainer,
                          color: token.colorText,
                          fontSize: 12,
                          lineHeight: 1.25,
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <span
                          style={{
                            color: token.colorPrimary,
                            fontSize: 15,
                            display: "inline-flex",
                            flexShrink: 0,
                          }}
                        >
                          {entry.icon}
                        </span>
                        <span
                          style={{
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                          }}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginTop: 8,
          fontSize: 12,
        }}
      >
        <Link to="/widget-templates" onClick={() => setOpen(false)}>
          {t("dashboard.catalogTemplatesItem", { defaultValue: "Шаблоны виджетов" })}
        </Link>
        <Link to="/widget-packages" onClick={() => setOpen(false)}>
          {t("dashboard.catalogPackagesItem", { defaultValue: "Пакеты виджетов" })}
        </Link>
      </div>
    </div>
  );

  const btnText = plusLabel
    ? t("dashboard.addWidgetPlusBtn")
    : t("dashboard.addWidgetBtn");

  return (
    <>
      <Drawer rootClassName="mk-widget-catalog" title={t("dashboard.catalogBtn")} open={open} size="min(580px, 100vw)" onClose={()=>{setOpen(false);setSearch("")}}>
        {pickerContent}
      </Drawer>
      <Button className="mk-open-catalog" onClick={()=>setOpen(true)}
        type={buttonType}
        icon={plusLabel ? undefined : <PlusOutlined />}
        loading={loading}
        aria-label={t("dashboard.addWidgetBtn")}
      >
        {btnText}
      </Button>
    </>
  );
}

/* ═══ Create dashboard modal ═══ */

function CreateDashboardModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const ws = useWorkspaceStore((s) => s.current);
  const [form] = Form.useForm<{ name: string; description?: string; icon?: string }>();
  const name = Form.useWatch("name",form);
  const m = useMutation({
    mutationFn: (v: { name: string; description?: string; icon?: string }) =>
      createDashboard(ws!.id, v),
    onSuccess: (d) => {
      notify.success(t("dashboard.createdToast"));
      form.resetFields();
      onCreated(d.id);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  return (
    <EditorDrawer
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      title={t("dashboard.createModal.title")}
      okText={t("common.create")}
      cancelText={t("common.cancel")}
      disabled={!name?.trim()}
      confirmLoading={m.isPending}
    >
      <Form form={form} layout="vertical" onFinish={(v) => m.mutate({...v,name:v.name.trim()})}>
        <Form.Item
          name="name"
          label={t("dashboard.createModal.nameLabel")}
          rules={[{ required: true, whitespace:true, min: 1, max: 200 }]}
        >
          <Input
            autoFocus
            placeholder={t("dashboard.createModal.namePlaceholder")}
          />
        </Form.Item>
        <Form.Item name="icon" label={t("dashboard.createModal.iconLabel")}>
          <Input placeholder="KPI" maxLength={4} />
        </Form.Item>
        <Form.Item
          name="description"
          label={t("dashboard.createModal.descriptionLabel")}
        >
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 5 }}
            placeholder={t("dashboard.createModal.descriptionPlaceholder")}
          />
        </Form.Item>
      </Form>
    </EditorDrawer>
  );
}
