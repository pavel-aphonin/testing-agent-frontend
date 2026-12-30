import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  BarChartOutlined,
  DeleteOutlined,
  FilterOutlined,
  PlusOutlined,
  RightOutlined,
  SearchOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Col,
  Drawer,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { DataTable } from "@/components/DataTable";
import "./admin-design.css";

import {
  createWidgetTemplate,
  listWidgetPackages,
  deleteWidgetTemplate,
  listDatasources,
  listWidgetTemplates,
  reorderWidgetTemplates,
  updateWidgetTemplate,
} from "@/api/dashboards";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { DatasourceMetadata, WidgetTemplateRead, WidgetType } from "@/types";
import { notify } from "@/utils/notify";

const WIDGET_TYPES: WidgetType[] = [
  "stat",
  "progress",
  "sparkline",
  "custom",
  "line",
  "area",
  "bar",
  "barHorizontal",
  "mixed",
  "rangeArea",
  "rangeBar",
  "funnel",
  "candlestick",
  "boxplot",
  "bubble",
  "scatter",
  "heatmap",
  "treemap",
  "pie",
  "donut",
  "radar",
  "polarArea",
  "radialBar",
  "table",
];

// Older servers send Russian names regardless of the browser language.
const sourceNames: Record<string, string> = {
  "runs.by_status": "Runs by status",
  "runs.by_mode": "Runs by mode",
  "runs.by_platform": "Runs by platform",
  "runs.by_device": "Runs by device",
  "runs.by_bundle": "Runs by app",
  "runs.by_day": "Daily runs",
  "runs.by_hour_of_day": "Runs by hour",
  "runs.duration_by_day": "Daily run duration",
  "runs.duration_distribution": "Run duration distribution",
  "runs.success_rate_by_day": "Daily success rate",
  "runs.avg_steps_by_day": "Daily average step count",
  "runs.recent": "Recent runs",
  "runs.by_day_by_status": "Daily runs by status",
  "runs.by_day_by_mode": "Daily runs by mode",
  "runs.total_last_n_days": "Total runs in period",
  "runs.success_rate_current": "Run success rate",
  "defects.by_priority": "Defects by priority",
  "defects.by_kind": "Defects by type",
  "defects.by_day": "Daily defects",
  "defects.by_day_by_priority": "Daily defects by priority",
  "defects.active_count": "Active defects",
  "defects.top_screens": "Screens with the most defects",
  "defects.recent": "Recent defects",
  "screens.top_by_run": "Screens by run",
  "screens.top_by_visits": "Most visited screens",
  "edges.by_action_type": "Transitions by action",
  "edges.success_ratio": "Transition success rate",
  "scenarios.by_active": "Scenarios by status",
  "scenarios.recent": "Recent scenarios",
  "test_data.by_category": "Test data by category",
  "apps.by_category": "Apps by category",
  "apps.installs_top": "Most installed apps",
  "apps.installs_total": "Total app installations",
  "users.by_role": "Users by role",
  "users.active_count": "Active users",
  "feedback.by_status": "Feedback by status",
  "feedback.by_kind": "Feedback by type",
};
function sourceLabel(item: DatasourceMetadata, en: boolean) {
  return en && /[а-яё]/i.test(item.name) ? sourceNames[item.code] ?? item.code : item.name;
}

export function WidgetTemplatesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [creating, setCreating] = useState(false);
  const ws = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<WidgetTemplateRead | null>(null);

  useEffect(() => {
    setEditing(null);
    setCreating(false);
    setSearch("");
    setKind("all");
  }, [ws?.id]);

  const q = useQuery({
    queryKey: ["widget-templates", ws?.id ?? "none"],
    queryFn: () => (ws ? listWidgetTemplates(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const dsQ = useQuery({
    queryKey: ["dashboard-datasources"],
    queryFn: listDatasources,
    staleTime: 10 * 60_000,
  });

  const dsNameByCode = useMemo(
    () =>
      new Map((dsQ.data?.items ?? []).map((item) => [item.code, sourceLabel(item, en)])),
    [dsQ.data, en],
  );

  const delM = useMutation({
    mutationFn: (id: string) => deleteWidgetTemplate(id),
    onSuccess: () => {
      notify.success(t("widgetTemplates.deletedToast"));
      qc.invalidateQueries({ queryKey: ["widget-templates"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const reorderM = useMutation({
    mutationFn: (items: { id: string; sort_order: number }[]) =>
      reorderWidgetTemplates(ws!.id, items),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["widget-templates"] }),
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const moveTemplate = (idx: number, dir: -1 | 1) => {
    const list = q.data ?? [];
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= list.length) return;
    const reordered = [...list];
    [reordered[idx], reordered[newIdx]] = [reordered[newIdx], reordered[idx]];
    reorderM.mutate(
      reordered.map((tpl, i) => ({ id: tpl.id, sort_order: i * 10 })),
    );
  };

  if (!ws) return <Alert type="info" showIcon title={t("dashboard.selectWorkspace")} />;

  const all = q.data ?? [];
  const needle = search.trim().toLowerCase();
  const filtering = !!needle || kind !== "all";
  const rows = all.filter((item) =>
    (kind === "all" || item.widget_type === kind) &&
    [item.name, item.description, dsNameByCode.get(item.datasource_code ?? "")].some(
      (value) => value?.toLowerCase().includes(needle),
    ),
  );
  const subtitle = en ? "Choose how to display metrics on the dashboard." : "Выберите способ отображения метрик на дашборде.";
  const create = (
    <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
      {en ? "Create template" : "Создать шаблон"}
    </Button>
  );
  const filterLabel = en ? "Filters" : "Фильтры";
  const searchLabel = en ? "Find by name" : "Найти по названию";
  return (
    <section className={embedded ? "admin-embedded widget-directory" : "admin-sheet widget-directory"}>
      {embedded ? (
        <div className="admin-role-tools">
          <Typography.Text type="secondary">{subtitle}</Typography.Text>
          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={() => q.refetch()} loading={q.isFetching}>
              {t("common.refresh")}
            </Button>
            {create}
          </Space>
        </div>
      ) : (
        <PageHeader
          title={t("widgetTemplates.title")}
          subtitle={subtitle}
          onRefresh={() => q.refetch()}
          refreshLoading={q.isFetching}
          actions={create}
        />
      )}
      <DataTable<WidgetTemplateRead>
          tableKey="widget-templates"
          size="small"
          rowKey="id"
          loading={q.isLoading}
          error={q.error}
          onRetry={() => q.refetch()}
          dataSource={rows}
          pagination={{ defaultPageSize: 20 }}
          scroll={{ x: 760 }}
          leftToolbar={
            <>
              <Input
                type="search"
                className="admin-list-search"
                prefix={<SearchOutlined />}
                value={search}
                allowClear
                onChange={(e) => setSearch(e.target.value)}
                aria-label={searchLabel}
                placeholder={searchLabel}
              />
              <Dropdown
                trigger={["click"]}
                menu={{
                  selectable: true,
                  selectedKeys: [kind],
                  onClick: ({ key }) => setKind(key),
                  items: [
                    { key: "all", label: en ? "All types" : "Все виды" },
                    ...Array.from(new Set(all.map((r) => r.widget_type))).map((wt) => ({
                      key: wt, label: t(`dashboard.widgetTypes.${wt}`, { defaultValue: wt }),
                    })),
                  ],
                }}
              >
                <Button icon={<FilterOutlined />} aria-haspopup="menu">
                  {kind === "all" ? filterLabel : t(`dashboard.widgetTypes.${kind}`, { defaultValue: kind })}
                </Button>
              </Dropdown>
            </>
          }
          locale={{
            emptyText: q.isLoading || q.isError ? null : (
              <EmptyState
                icon={<BarChartOutlined />}
                title={filtering ? (en ? "No matching templates" : "Шаблоны не найдены") : t("widgetTemplates.emptyTitle")}
                description={filtering ? undefined : t("widgetTemplates.emptyDesc")}
                primaryAction={filtering ? (
                  <Button onClick={() => { setSearch(""); setKind("all"); }}>{t("common.reset")}</Button>
                ) : <Link to="/dashboard">{en ? "Go to dashboard" : "Перейти к дашборду"}</Link>}
              />
            ),
          }}
          columns={[
            {
              key: "name",
              minWidth: 180,
              toggleable: false,
              title: en ? "Template" : "Шаблон",
              dataIndex: "name",
              ellipsis: { showTitle: true },
              render: (v, r) => (
                <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <span style={{ flexShrink: 0, display: "inline-flex" }}>
                    {r.icon && !["📊", "📈", "📉"].includes(r.icon.trim()) ? (
                      r.icon
                    ) : (
                      <BarChartOutlined />
                    )}
                  </span>
                  <Typography.Text
                    strong
                    ellipsis={{ tooltip: String(v ?? "") }}
                    style={{ minWidth: 0 }}
                  >
                    {String(v ?? "")}
                  </Typography.Text>
                </div>
              ),
            },
            {
              key: "type",
              title: en ? "Type" : "Вид",
              dataIndex: "widget_type",
              width: 148,
              ellipsis: { showTitle: true },
              render: (v) => (
                <Tag
                  style={{
                    marginRight: 0,
                    maxWidth: "100%",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    verticalAlign: "bottom",
                  }}
                >
                  {t(`dashboard.widgetTypes.${String(v)}`, {
                    defaultValue: String(v ?? ""),
                  })}
                </Tag>
              ),
            },
            {
              key: "source",
              title: t("widgetTemplates.columns.source"),
              dataIndex: "datasource_code",
              width: 150,
              ellipsis: { showTitle: true },
              render: (v) => {
                if (!v) return "—";
                const code = String(v);
                const name = dsNameByCode.get(code);
                return name ? (
                  <Typography.Text
                    ellipsis={{ tooltip: `${name} (${code})` }}
                    style={{ display: "block", maxWidth: "100%" }}
                  >
                    {name}
                  </Typography.Text>
                ) : (
                  <Typography.Text
                    code
                    ellipsis={{ tooltip: code }}
                    style={{ display: "block", maxWidth: "100%" }}
                  >
                    {code}
                  </Typography.Text>
                );
              },
            },
            {
              key: "description",
              defaultVisible: false,
              title: t("widgetTemplates.columns.description"),
              dataIndex: "description",
              ellipsis: { showTitle: true },
            },
            {
              key: "actions",
              toggleable: false,
              title: t("widgetTemplates.columns.actions"),
              width: 236,
              render: (_, r) => {
                const idx = all.indexOf(r);
                return (
                <Space wrap size={2}>
                  <Button
                    size="small"
                    type="text"
                    icon={<ArrowUpOutlined />}
                    disabled={filtering || idx <= 0 || reorderM.isPending}
                    onClick={() => moveTemplate(idx, -1)}
                    aria-label={t("widgetTemplates.moveUpAria", { name: r.name })}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                  <Button
                    size="small"
                    type="text"
                    icon={<ArrowDownOutlined />}
                    disabled={filtering || idx === all.length - 1 || reorderM.isPending}
                    onClick={() => moveTemplate(idx, 1)}
                    aria-label={t("widgetTemplates.moveDownAria", { name: r.name })}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                  <Button
                    size="small"
                    type="link"
                    className="admin-open"
                    onClick={() => setEditing(r)}
                    aria-label={t("widgetTemplates.editAria", { name: r.name })}
                  >
                    {en ? "Open" : "Открыть"} <RightOutlined />
                  </Button>
                  {(r.author_user_id === me?.id ||
                    (me?.permissions ?? []).includes("users.view")) && (
                    <ConfirmRemoval
                      name={r.name}
                      title={t("widgetTemplates.deleteConfirmTitle")}
                      onConfirm={() => delM.mutateAsync(r.id)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                    >
                      <Button
                        size="small"
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        loading={delM.isPending && delM.variables === r.id}
                        aria-label={t("widgetTemplates.deleteAria", { name: r.name })}
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </ConfirmRemoval>
                  )}
                </Space>
                );
              },
            },
          ]}
        />

      <EditTemplateDrawer
        key={ws.id}
        workspaceId={ws.id}
        template={editing}
        creating={creating}
        sources={dsQ.data?.items ?? []}
        sourcesLoading={dsQ.isLoading}
        sourcesError={dsQ.error}
        retrySources={() => dsQ.refetch()}
        onClose={() => { setEditing(null); setCreating(false); }}
      />
    </section>
  );
}

function EditTemplateDrawer({
  template, creating, workspaceId, sources, sourcesLoading, sourcesError, retrySources, onClose,
}: {
  template: WidgetTemplateRead | null;
  creating: boolean;
  workspaceId: string;
  sources: DatasourceMetadata[];
  sourcesLoading: boolean;
  sourcesError: unknown;
  retrySources: () => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const open = !!template || creating;
  const sourceCode = Form.useWatch("datasource_code", form);
  const custom = Form.useWatch("widget_type", form) === "custom";
  const packages = useQuery({
    queryKey: ["widget-packages", workspaceId, "active-only"],
    queryFn: () => listWidgetPackages(workspaceId, true),
    enabled: open && custom,
  });
  const dayParam = sources.find((s) => s.code === sourceCode)?.params?.find((param) => param.code === "days");
  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (template) {
      form.setFieldsValue({
        name: template.name,
        icon: template.icon ?? "",
        description: template.description ?? "",
        widget_type: template.widget_type,
        default_w: template.default_w,
        default_h: template.default_h,
        datasource_code: template.datasource_code,
        days: template.datasource_params?.days,
        package_id: template.chart_options?.package_id,
      });
    }
  }, [open, template, form]);
  type InputValues = Parameters<typeof createWidgetTemplate>[1] & { days?: number; package_id?: string };
  const m = useMutation({
    mutationFn: (values: InputValues) => {
      const { days, package_id, ...rest } = values;
      const sameSource = !!template && template.datasource_code === rest.datasource_code;
      const params = sameSource ? { ...template?.datasource_params } : {};
      const options = { ...template?.chart_options };
      if (dayParam && days) params.days = days;
      if (custom) options.package_id = package_id;
      else delete options.package_id;
      const payload = {
        ...rest,
        name: rest.name.trim(),
        datasource_params: params,
        chart_options: options,
      };
      return template ? updateWidgetTemplate(template.id, payload) : createWidgetTemplate(workspaceId, payload);
    },
    onSuccess: () => {
      notify.success(t("widgetTemplates.savedToast"));
      qc.invalidateQueries({ queryKey: ["widget-templates"] });
      onClose();
    },
    onError: () => notify.error(t("common.error")),
  });
  const required = { required: true, message: en ? "Required field" : "Заполните поле" };
  return (
    <Drawer
      rootClassName="admin-editor widget-editor"
      open={open}
      onClose={() => { if (!m.isPending) onClose(); }}
      title={template ? t("widgetTemplates.drawerTitle", { name: template.name }) : en ? "Create template" : "Создать шаблон"}
      size="min(528px, 100vw)"
      destroyOnHidden
      footer={
        <Space>
          <Button onClick={onClose} disabled={m.isPending}>{t("common.cancel")}</Button>
          <Button type="primary" loading={m.isPending} onClick={() => form.submit()}>
            {t("common.save")}
          </Button>
        </Space>
      }
    >
      <Form form={form} layout="vertical" onFinish={(values) => m.mutate(values)}
        initialValues={{ default_w: 6, default_h: 4 }} scrollToFirstError={{ focus: true }}>
        <Form.Item name="name" label={t("widgetTemplates.columns.name")} rules={[{ ...required, whitespace: true }]}>
          <Input autoFocus maxLength={200} placeholder={en ? "Enter a name" : "Введите название"} />
        </Form.Item>
        <Form.Item name="widget_type" label={en ? "Widget type" : "Тип виджета"} rules={[required]}>
          <Select
            placeholder={en ? "Select type" : "Выберите тип"}
            options={WIDGET_TYPES.map((wt) => ({ value: wt, label: t(`dashboard.widgetTypes.${wt}`, { defaultValue: wt }) }))}
          />
        </Form.Item>
        {custom && (
          <>
            <QueryErrorAlert error={packages.error} onRetry={() => packages.refetch()} />
            <Form.Item name="package_id" label={t("dashboard.widgetSettings.packageLabel")} rules={[required]}>
              <Select
                loading={packages.isLoading}
                options={packages.data?.map((item) => ({ value: item.id, label: item.name }))}
                notFoundContent={<Link to="/widget-packages">{en ? "Create package" : "Создать пакет"}</Link>}
              />
            </Form.Item>
          </>
        )}
        <QueryErrorAlert error={sourcesError} onRetry={retrySources} />
        <Form.Item name="datasource_code" label={t("widgetTemplates.columns.source")}
          rules={creating && !custom ? [required] : []}>
          <Select
            showSearch={{ optionFilterProp: "label" }}
            loading={sourcesLoading}
            placeholder={en ? "Choose a data source" : "Выберите источник"}
            onChange={() => form.setFieldValue("days", undefined)}
            options={sources.map((source) => ({ value: source.code, label: sourceLabel(source, en) }))}
          />
        </Form.Item>
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item name="default_w" label={en ? "Width (columns)" : "Ширина, колонки"} rules={[required]}>
              <InputNumber min={2} max={12} precision={0} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="default_h" label={en ? "Height (rows)" : "Высота, строки"} rules={[required]}>
              <InputNumber min={2} max={20} precision={0} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        </Row>
        {dayParam && (
          <Form.Item name="days" label={en ? "Period" : "Период"}>
            <Select
              placeholder={en ? "Default period" : "Период по умолчанию"}
              options={Array.from(new Set([7, 14, 30, 90, Number(dayParam.default), Number(template?.datasource_params?.days)]))
                .filter((n) => n > 0)
                .map((n) => ({ value: n, label: en ? n + " days" : n + " дн." }))}
            />
          </Form.Item>
        )}
        <Form.Item name="icon" label={t("dashboard.createModal.iconLabel")}>
          <Input maxLength={20} placeholder="KPI" />
        </Form.Item>
        <Form.Item name="description" label={t("widgetTemplates.columns.description")}>
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
        </Form.Item>
      </Form>
    </Drawer>
  );
}
