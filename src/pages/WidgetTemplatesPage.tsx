import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  BarChartOutlined,
  DeleteOutlined,
  EditOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Col,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import {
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
import type { WidgetTemplateRead, WidgetType } from "@/types";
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

/**
 * Workspace-level widget template catalogue. Any member sees it;
 * owner edits meta; author deletes. Creating new templates happens
 * from a dashboard's widget settings drawer via "Save as template".
 */
export function WidgetTemplatesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const ws = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<WidgetTemplateRead | null>(null);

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
      new Map((dsQ.data?.items ?? []).map((item) => [item.code, item.name])),
    [dsQ.data],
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

  const rows = q.data ?? [];

  return (
    <>
      {embedded ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 12,
          }}
        >
          <Typography.Paragraph type="secondary" style={{ margin: 0, flex: 1, minWidth: 240 }}>
            {t("widgetTemplates.subtitle")}
          </Typography.Paragraph>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => q.refetch()}
            loading={q.isFetching}
            aria-label={t("common.refresh")}
          >
            {t("common.refresh")}
          </Button>
        </div>
      ) : (
        <PageHeader
          title={t("widgetTemplates.title")}
          subtitle={t("widgetTemplates.subtitle")}
          onRefresh={() => q.refetch()}
          refreshLoading={q.isFetching}
        />
      )}

      <QueryErrorAlert error={q.error} onRetry={() => q.refetch()} />

      <Card>
        {!q.isLoading && rows.length === 0 ? (
          <EmptyState
            icon={<BarChartOutlined />}
            title={t("widgetTemplates.emptyTitle")}
            description={t("widgetTemplates.emptyDesc")}
            primaryAction={
              <Button type="primary" onClick={() => nav("/dashboard")}>
                {t("widgetTemplates.goToDashboardBtn", {
                  defaultValue: "Перейти к дашборду",
                })}
              </Button>
            }
          />
        ) : (
        <Table<WidgetTemplateRead>
          size="small"
          tableLayout="fixed"
          rowKey="id"
          loading={q.isLoading}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 640 }}
          locale={{
            emptyText: q.isLoading ? undefined : (
              <EmptyState
                title={t("widgetTemplates.emptyTitle")}
                description={t("widgetTemplates.emptyDesc")}
              />
            ),
          }}
          columns={[
            {
              title: t("widgetTemplates.columns.name"),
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
                    {v}
                  </Typography.Text>
                </div>
              ),
            },
            {
              title: t("widgetTemplates.columns.type"),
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
              title: t("widgetTemplates.columns.description"),
              dataIndex: "description",
              ellipsis: { showTitle: true },
            },
            {
              title: t("widgetTemplates.columns.actions"),
              width: 124,
              render: (_, r, idx) => (
                <Space size={2}>
                  <Button
                    size="small"
                    type="text"
                    icon={<ArrowUpOutlined />}
                    disabled={idx === 0 || reorderM.isPending}
                    onClick={() => moveTemplate(idx, -1)}
                    aria-label={t("widgetTemplates.moveUpAria", { name: r.name })}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                  <Button
                    size="small"
                    type="text"
                    icon={<ArrowDownOutlined />}
                    disabled={idx === rows.length - 1 || reorderM.isPending}
                    onClick={() => moveTemplate(idx, 1)}
                    aria-label={t("widgetTemplates.moveDownAria", { name: r.name })}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                  <Button
                    size="small"
                    type="text"
                    icon={<EditOutlined />}
                    onClick={() => setEditing(r)}
                    aria-label={t("widgetTemplates.editAria", { name: r.name })}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                  {(r.author_user_id === me?.id ||
                    (me?.permissions ?? []).includes("users.view")) && (
                    <Popconfirm
                      title={t("widgetTemplates.deleteConfirmTitle")}
                      onConfirm={() => delM.mutate(r.id)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                      okButtonProps={{ danger: true }}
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
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]}
        />
        )}
      </Card>

      <EditTemplateDrawer
        template={editing}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function EditTemplateDrawer({
  template,
  onClose,
}: {
  template: WidgetTemplateRead | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  useEffect(() => {
    if (template) {
      form.setFieldsValue({
        name: template.name,
        icon: template.icon ?? "",
        description: template.description ?? "",
        widget_type: template.widget_type,
        default_w: template.default_w,
        default_h: template.default_h,
      });
    }
  }, [template, form]);

  const m = useMutation({
    mutationFn: (patch: Partial<WidgetTemplateRead>) =>
      updateWidgetTemplate(template!.id, patch),
    onSuccess: () => {
      notify.success(t("widgetTemplates.savedToast"));
      qc.invalidateQueries({ queryKey: ["widget-templates"] });
      onClose();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const typeOptions = useMemo(
    () =>
      WIDGET_TYPES.map((wt) => ({
        value: wt,
        label: t(`dashboard.widgetTypes.${wt}`),
      })),
    [t],
  );

  return (
    <Drawer
      open={!!template}
      onClose={onClose}
      title={
        template
          ? t("widgetTemplates.drawerTitle", { name: template.name })
          : ""
      }
      size="min(480px, 100vw)"
      destroyOnHidden
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
        footer: { textAlign: "right" },
      }}
      footer={
        <Space>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            type="primary"
            loading={m.isPending}
            onClick={() => form.validateFields().then((v) => m.mutate(v))}
          >
            {t("common.save")}
          </Button>
        </Space>
      }
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label={t("widgetTemplates.columns.name")}
          rules={[{ required: true }]}
        >
          <Input />
        </Form.Item>
        <Form.Item name="icon" label={t("dashboard.createModal.iconLabel")}>
          <Input maxLength={4} placeholder="KPI" />
        </Form.Item>
        <Form.Item
          name="description"
          label={t("widgetTemplates.columns.description")}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
        </Form.Item>
        <Form.Item
          name="widget_type"
          label={t("widgetTemplates.columns.type")}
        >
          <Select options={typeOptions} />
        </Form.Item>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item
              name="default_w"
              label={t("widgetTemplates.defaultWidthLabel")}
            >
              <InputNumber min={2} max={12} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="default_h"
              label={t("widgetTemplates.defaultHeightLabel")}
            >
              <InputNumber min={2} max={20} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        </Row>
        <Alert
          type="info"
          showIcon={false}
          style={{ marginTop: 12, fontSize: 12 }}
          title={t("widgetTemplates.drawerNote")}
        />
      </Form>
    </Drawer>
  );
}
