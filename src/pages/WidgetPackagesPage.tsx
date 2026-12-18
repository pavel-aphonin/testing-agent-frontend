import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CodeOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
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
  Modal,
  Popconfirm,
  Row,
  Skeleton,
  Space,
  Switch,
  Tag,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createWidgetPackage,
  deleteWidgetPackage,
  getWidgetPackageSource,
  listWidgetPackages,
  publishWidgetPackage,
  reorderWidgetPackages,
  updateWidgetPackage,
} from "@/api/dashboards";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useAuthStore } from "@/store/auth";
import { useThemeStore } from "@/store/theme";
import { useWorkspaceStore } from "@/store/workspace";
import type { WidgetPackageRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

/**
 * Workspace-level catalog of custom widget packages.
 *
 * A package is an HTML+JS blob (full document) that renders inside a
 * sandboxed iframe on the dashboard. It receives ``{widget, data}``
 * via ``postMessage`` on every data refresh.
 */
export function WidgetPackagesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const ws = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const tagColorProps = useTagColorProps();
  const [editing, setEditing] = useState<WidgetPackageRead | null>(null);
  const [creating, setCreating] = useState(false);

  const q = useQuery({
    queryKey: ["widget-packages", ws?.id ?? "none"],
    queryFn: () => (ws ? listWidgetPackages(ws.id, false) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const toggleM = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      updateWidgetPackage(id, { is_active: active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["widget-packages"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const delM = useMutation({
    mutationFn: (id: string) => deleteWidgetPackage(id),
    onSuccess: () => {
      notify.success(t("widgetPackages.deletedToast"));
      qc.invalidateQueries({ queryKey: ["widget-packages"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const reorderM = useMutation({
    mutationFn: (items: { id: string; sort_order: number }[]) =>
      reorderWidgetPackages(ws!.id, items),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["widget-packages"] }),
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const movePackage = (idx: number, dir: -1 | 1) => {
    const list = q.data ?? [];
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= list.length) return;
    const reordered = [...list];
    [reordered[idx], reordered[newIdx]] = [reordered[newIdx], reordered[idx]];
    reorderM.mutate(
      reordered.map((p, i) => ({ id: p.id, sort_order: i * 10 })),
    );
  };

  if (!ws) return <Alert type="info" showIcon title={t("dashboard.selectWorkspace")} />;

  const rows = q.data ?? [];

  const columns: DataTableColumn<WidgetPackageRead>[] = [
    {
      key: "name",
      title: t("widgetPackages.columns.name"),
      dataIndex: "name",
      ellipsis: { showTitle: true },
      render: (v, r) => {
        const val = String(v ?? "");
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span style={{ flexShrink: 0, display: "inline-flex" }}>
              {r.icon && r.icon.trim() !== "🧩" ? r.icon : <CodeOutlined />}
            </span>
            <Typography.Text strong ellipsis={{ tooltip: val }} style={{ minWidth: 0 }}>
              {val}
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 11, flexShrink: 0 }}>
              v{r.version}
            </Typography.Text>
          </div>
        );
      },
    },
    {
      key: "code",
      title: t("widgetPackages.columns.code"),
      dataIndex: "code",
      width: 140,
      ellipsis: { showTitle: true },
      render: (v) => {
        const val = String(v ?? "");
        return (
          <Typography.Text
            code
            ellipsis={{ tooltip: val }}
            style={{ display: "block", maxWidth: "100%", fontSize: 12 }}
          >
            {val}
          </Typography.Text>
        );
      },
    },
    {
      key: "id",
      title: t("widgetPackages.columns.id"),
      dataIndex: "id",
      width: 240,
      defaultVisible: false,
      ellipsis: { showTitle: true },
      render: (v) => (
        <Typography.Text code copyable style={{ fontSize: 11 }}>
          {String(v ?? "")}
        </Typography.Text>
      ),
    },
    {
      key: "is_active",
      title: t("widgetPackages.columns.active"),
      dataIndex: "is_active",
      width: 82,
      render: (v, r) => (
        <Switch
          size="small"
          checked={Boolean(v)}
          loading={toggleM.isPending && toggleM.variables?.id === r.id}
          aria-label={t("widgetPackages.toggleAria", { name: r.name })}
          onChange={(checked) => toggleM.mutate({ id: r.id, active: checked })}
        />
      ),
    },
    {
      key: "status",
      title: t("widgetPackages.columns.status"),
      dataIndex: "is_active",
      width: 78,
      render: (v) =>
        v ? (
          <Tag {...tagColorProps("green", { marginRight: 0 })}>
            {t("widgetPackages.statusOn")}
          </Tag>
        ) : (
          <Tag style={{ marginRight: 0 }}>{t("widgetPackages.statusOff")}</Tag>
        ),
    },
    {
      key: "actions",
      title: t("widgetPackages.columns.actions"),
      width: 124,
      toggleable: false,
      render: (_, r, idx) => (
        <Space size={2}>
          <Button
            size="small"
            type="text"
            icon={<ArrowUpOutlined />}
            disabled={idx === 0 || reorderM.isPending}
            onClick={() => movePackage(idx, -1)}
            aria-label={t("widgetPackages.moveUpAria", { name: r.name })}
            style={{ minWidth: 28, minHeight: 28 }}
          />
          <Button
            size="small"
            type="text"
            icon={<ArrowDownOutlined />}
            disabled={idx === rows.length - 1 || reorderM.isPending}
            onClick={() => movePackage(idx, 1)}
            aria-label={t("widgetPackages.moveDownAria", { name: r.name })}
            style={{ minWidth: 28, minHeight: 28 }}
          />
          <Button
            size="small"
            type="text"
            icon={<EditOutlined />}
            onClick={() => setEditing(r)}
            aria-label={t("widgetPackages.editAria", { name: r.name })}
            style={{ minWidth: 28, minHeight: 28 }}
          />
          {(r.author_user_id === me?.id ||
            (me?.permissions ?? []).includes("users.view")) && (
            <Popconfirm
              title={t("widgetPackages.deleteConfirmTitle")}
              description={t("widgetPackages.deleteConfirmDesc")}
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
                aria-label={t("widgetPackages.deleteAria", { name: r.name })}
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const isEmptyStateVisible = !q.isLoading && rows.length === 0;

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
            {t("widgetPackages.subtitle")}
          </Typography.Paragraph>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => q.refetch()}
              loading={q.isFetching}
              aria-label={t("common.refresh")}
            >
              {t("common.refresh")}
            </Button>
            <Button
              type={isEmptyStateVisible ? "default" : "primary"}
              icon={<PlusOutlined />}
              onClick={() => setCreating(true)}
            >
              {t("widgetPackages.newPackageBtn")}
            </Button>
          </Space>
        </div>
      ) : (
        <PageHeader
          title={t("widgetPackages.title")}
          subtitle={t("widgetPackages.subtitle")}
          onRefresh={() => q.refetch()}
          refreshLoading={q.isFetching}
          actions={
            <Button
              type={isEmptyStateVisible ? "default" : "primary"}
              icon={<PlusOutlined />}
              onClick={() => setCreating(true)}
            >
              {t("widgetPackages.newPackageBtn")}
            </Button>
          }
        />
      )}

      <Card>
        <DataTable<WidgetPackageRead>
          tableKey="widget-packages"
          fitContainer
          size="small"
          rowKey="id"
          loading={q.isLoading}
          error={q.error}
          onRetry={() => q.refetch()}
          dataSource={rows}
          columns={columns}
          pagination={false}
          scroll={{ x: 640 }}
          locale={{
            emptyText: q.isLoading ? undefined : (
              <EmptyState
                title={t("widgetPackages.emptyTitle")}
                description={t("widgetPackages.emptyDesc")}
                primaryAction={
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setCreating(true)}
                  >
                    {t("widgetPackages.newPackageBtn")}
                  </Button>
                }
              />
            ),
          }}
        />
      </Card>

      <EditPackageDrawer
        workspaceId={ws.id}
        pkg={editing}
        onClose={() => setEditing(null)}
      />
      <EditPackageDrawer
        workspaceId={ws.id}
        pkg={null}
        forceOpen={creating}
        onClose={() => setCreating(false)}
      />
    </>
  );
}

/**
 * Single editor used for both "new" (pkg=null, forceOpen=true) and
 * "edit existing" (pkg=..., forceOpen undefined).
 */
function EditPackageDrawer({
  workspaceId,
  pkg,
  onClose,
  forceOpen,
}: {
  workspaceId: string;
  pkg: WidgetPackageRead | null;
  onClose: () => void;
  forceOpen?: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const isEdit = Boolean(pkg);
  const open = forceOpen ?? Boolean(pkg);

  const sourceQ = useQuery({
    queryKey: ["widget-package-source", pkg?.id],
    queryFn: () => getWidgetPackageSource(pkg!.id),
    enabled: Boolean(open && pkg?.id),
  });

  const hydratedKeyRef = useRef<string | null>(null);
  const initialSnapshotRef = useRef<string>("");

  const captureInitialSnapshot = () => {
    initialSnapshotRef.current = JSON.stringify(form.getFieldsValue(true));
  };

  useEffect(() => {
    if (!open) {
      hydratedKeyRef.current = null;
      initialSnapshotRef.current = "";
      return;
    }
    if (isEdit && pkg) {
      const fullKey = `edit:${pkg.id}:full`;
      if (hydratedKeyRef.current === fullKey) {
        return;
      }
      const matchingSource =
        sourceQ.data && sourceQ.data.id === pkg.id ? sourceQ.data : undefined;
      if (!matchingSource) {
        const metaKey = `edit:${pkg.id}:meta`;
        if (hydratedKeyRef.current !== metaKey) {
          form.resetFields();
          form.setFieldsValue({
            code: pkg.code,
            name: pkg.name,
            description: pkg.description ?? "",
            icon: pkg.icon ?? "",
            version: pkg.version,
            manifest: JSON.stringify(pkg.manifest ?? {}, null, 2),
            html_source: "",
            is_active: pkg.is_active,
          });
          captureInitialSnapshot();
          hydratedKeyRef.current = metaKey;
        }
        return;
      }
      const html =
        matchingSource.draft_html_source ?? matchingSource.html_source ?? "";
      form.resetFields();
      form.setFieldsValue({
        code: pkg.code,
        name: pkg.name,
        description: pkg.description ?? "",
        icon: pkg.icon ?? "",
        version: pkg.version,
        manifest: JSON.stringify(pkg.manifest ?? {}, null, 2),
        html_source: html,
        is_active: pkg.is_active,
      });
      captureInitialSnapshot();
      hydratedKeyRef.current = fullKey;
    } else {
      const createKey = "create:new";
      if (hydratedKeyRef.current === createKey) return;
      form.resetFields();
      form.setFieldsValue(NEW_PACKAGE_INITIAL_VALUES);
      captureInitialSnapshot();
      hydratedKeyRef.current = createKey;
    }
  }, [open, pkg, sourceQ.data, form, isEdit]);

  const handleRequestClose = () => {
    if (
      initialSnapshotRef.current &&
      JSON.stringify(form.getFieldsValue(true)) !== initialSnapshotRef.current
    ) {
      Modal.confirm({
        title: t("widgetPackages.unsavedConfirmTitle", {
          defaultValue: "Закрыть без сохранения?",
        }),
        content: t("widgetPackages.unsavedConfirmDesc", {
          defaultValue:
            "В пакете виджета есть несохранённые изменения. Они будут потеряны.",
        }),
        okText: t("widgetPackages.discardBtn", {
          defaultValue: "Закрыть без сохранения",
        }),
        okButtonProps: { danger: true },
        cancelText: t("common.cancel"),
        onOk: () => onClose(),
      });
      return;
    }
    onClose();
  };

  const createM = useMutation({
    mutationFn: (v: any) =>
      createWidgetPackage(workspaceId, {
        code: v.code,
        name: v.name,
        description: v.description,
        icon: v.icon,
        version: v.version,
        manifest: JSON.parse(v.manifest || "{}"),
        html_source: v.html_source,
        is_active: v.is_active,
      }),
    onSuccess: () => {
      notify.success(t("widgetPackages.createdToast"));
      qc.invalidateQueries({ queryKey: ["widget-packages"] });
      onClose();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateM = useMutation({
    mutationFn: (v: any) =>
      updateWidgetPackage(pkg!.id, {
        name: v.name,
        description: v.description,
        icon: v.icon,
        version: v.version,
        manifest: JSON.parse(v.manifest || "{}"),
        html_source: v.html_source,
        is_active: v.is_active,
      }),
    onSuccess: () => {
      notify.success(t("widgetPackages.savedToast"));
      qc.invalidateQueries({ queryKey: ["widget-packages"] });
      qc.invalidateQueries({ queryKey: ["widget-package-source"] });
      onClose();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const m = isEdit ? updateM : createM;

  const publishM = useMutation({
    mutationFn: () => publishWidgetPackage(pkg!.id),
    onSuccess: () => {
      notify.success(t("widgetPackages.publishedToast"));
      qc.invalidateQueries({ queryKey: ["widget-packages"] });
      qc.invalidateQueries({ queryKey: ["widget-package-source"] });
      onClose();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const copyExample = () => {
    form.setFieldsValue({ html_source: EXAMPLE_PACKAGE_HTML });
    notify.success(t("widgetPackages.exampleInsertedToast"));
  };

  const tagColorProps = useTagColorProps();
  const hasDraft = Boolean(isEdit && sourceQ.data?.has_draft);
  const isSourceLoading = Boolean(isEdit && sourceQ.isLoading);

  return (
    <Drawer
      open={open}
      onClose={handleRequestClose}
      title={
        isEdit
          ? t("widgetPackages.drawerEditTitle", { name: pkg?.name ?? "" })
          : t("widgetPackages.drawerNewTitle")
      }
      size="min(720px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
      }}
      destroyOnHidden
      extra={
        isEdit && hasDraft ? (
          <Tag {...tagColorProps("orange", { margin: 0 })}>
            {t("widgetPackages.hasDraftTag")}
          </Tag>
        ) : null
      }
      footer={
        <div
          style={{
            display: "flex",
            justifyContent: isEdit ? "space-between" : "flex-end",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {isEdit && (
            <Popconfirm
              title={t("widgetPackages.publishConfirmTitle")}
              description={<span>{t("widgetPackages.publishConfirmDesc")}</span>}
              okText={t("widgetPackages.publishBtn")}
              cancelText={t("common.cancel")}
              disabled={!hasDraft || publishM.isPending || isSourceLoading}
              onConfirm={() => publishM.mutate()}
            >
              <Button
                type="default"
                disabled={!hasDraft || isSourceLoading}
                loading={publishM.isPending}
              >
                {t("widgetPackages.publishBtn")}
              </Button>
            </Popconfirm>
          )}
          <Space>
            <Button onClick={handleRequestClose}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              loading={m.isPending}
              disabled={isSourceLoading}
              onClick={() => form.validateFields().then((v) => m.mutate(v))}
            >
              {t("common.save")}
            </Button>
          </Space>
        </div>
      }
    >
      <Form
        form={form}
        layout="vertical"
        validateTrigger="onSubmit"
        initialValues={NEW_PACKAGE_INITIAL_VALUES}
      >
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item
              name="code"
              label={t("widgetPackages.codeLabel")}
              rules={[
                { required: true, message: t("widgetPackages.codeRequired") },
                {
                  pattern: /^[a-z0-9][a-z0-9_-]*$/,
                  message: t("widgetPackages.codePattern"),
                },
              ]}
            >
              <Input disabled={isEdit} placeholder="custom-widget-v1" />
            </Form.Item>
          </Col>
          <Col span={7}>
            <Form.Item name="version" label={t("widgetPackages.versionLabel")}>
              <Input placeholder="0.1.0" />
            </Form.Item>
          </Col>
          <Col span={5}>
            <Form.Item name="icon" label={t("widgetPackages.iconLabel")}>
              <Input maxLength={16} placeholder="🧩" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          name="name"
          label={t("widgetPackages.nameLabel")}
          rules={[{ required: true, message: t("widgetPackages.nameRequired") }]}
        >
          <Input placeholder={t("widgetPackages.namePlaceholder")} />
        </Form.Item>
        <Form.Item name="description" label={t("widgetPackages.descriptionLabel")}>
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} />
        </Form.Item>
        <Form.Item
          name="is_active"
          label={t("widgetPackages.activeLabel")}
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
        <Form.Item
          name="manifest"
          label={t("widgetPackages.manifestLabel")}
          rules={[
            {
              validator: (_, val) => {
                const str = typeof val === "string" ? val.trim() : "";
                if (!str) return Promise.resolve();
                try {
                  const parsed = JSON.parse(str);
                  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                    return Promise.reject(
                      new Error(t("widgetPackages.manifestObjError")),
                    );
                  }
                  return Promise.resolve();
                } catch {
                  return Promise.reject(
                    new Error(t("dashboard.widgetSettings.jsonSyntaxError")),
                  );
                }
              },
            },
          ]}
          extra={t("widgetPackages.manifestExtra")}
        >
          <Input.TextArea
            autoSize={{ minRows: 3, maxRows: 8 }}
            style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: 12 }}
          />
        </Form.Item>

        {isSourceLoading && (
          <Skeleton active paragraph={{ rows: 8 }} style={{ marginBottom: 16 }} />
        )}

        <div style={{ display: isSourceLoading ? "none" : undefined }}>
          <Form.Item
            name="html_source"
            label={
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  gap: 12,
                }}
              >
                <span>{t("widgetPackages.htmlSourceLabel")}</span>
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={(e) => {
                    e.preventDefault();
                    copyExample();
                  }}
                >
                  {t("widgetPackages.insertExampleBtn")}
                </Button>
              </div>
            }
            rules={[{ required: true, min: 10, max: 256 * 1024 }]}
            extra={t("widgetPackages.htmlSourceExtra")}
          >
            <Input.TextArea
              aria-label={t("widgetPackages.htmlSourceLabel")}
              autoSize={{ minRows: 10, maxRows: 24 }}
              style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: 12 }}
            />
          </Form.Item>

          <PackagePreview form={form} />
        </div>
      </Form>
      <Alert
        type="info"
        showIcon={false}
        style={{ fontSize: 12, marginTop: 12 }}
        title={<div>{t("widgetPackages.connectHowTo")}</div>}
      />
    </Drawer>
  );
}

const EXAMPLE_PACKAGE_HTML = `<!doctype html>
<html>
<head>
<style>
  html, body { margin: 0; padding: 0; font-family: ui-sans-serif, system-ui, sans-serif; }
  body { display: flex; flex-direction: column; align-items: center;
         justify-content: center; height: 100vh; color: #222; background: transparent; }
  .value { font-size: 48px; font-weight: 700; letter-spacing: -1px; }
  .label { opacity: 0.7; font-size: 13px; margin-top: 4px; }
  @media (prefers-color-scheme: dark) {
    html:not([data-theme="light"]) body { color: #eaeaea; background: transparent; }
  }
  [data-theme="dark"] body, body[data-theme="dark"] {
    color: #eaeaea; background: transparent;
  }
  [data-theme="light"] body, body[data-theme="light"] {
    color: #222; background: transparent;
  }
</style>
</head>
<body>
  <div class="value" id="v">—</div>
  <div class="label" id="l">…</div>
<script>
  window.addEventListener("message", function (event) {
    var theme = event.data && (event.data.theme || (event.data.payload && event.data.payload.theme));
    if (theme) {
      document.documentElement.setAttribute("data-theme", theme);
    }
  });
  window.render = function (payload) {
    if (payload && payload.theme) {
      document.documentElement.setAttribute("data-theme", payload.theme);
    }
    var widget = payload.widget;
    var data = payload.data;
    var vals = (data.series && data.series[0] && data.series[0].data) || [];
    var last = vals.length ? vals[vals.length - 1] : null;
    document.getElementById("v").textContent = last == null ? "—" : last.toLocaleString();
    document.getElementById("l").textContent = widget.title;
  };
</script>
</body>
</html>`;

const NEW_PACKAGE_INITIAL_VALUES = {
  code: "",
  name: "",
  description: "",
  icon: "🧩",
  version: "0.1.0",
  manifest: JSON.stringify(
    {
      allowed_sources: ["*"],
      config_fields: [],
    },
    null,
    2,
  ),
  html_source: EXAMPLE_PACKAGE_HTML,
  is_active: true,
};

function PackagePreview({ form }: { form: any }) {
  const { t } = useTranslation();
  const html: string = Form.useWatch("html_source", form) ?? "";
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const { token } = theme.useToken();
  const resolvedTheme = useThemeStore((s) => s.resolved);
  const [debouncedHtml, setDebouncedHtml] = useState(html);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedHtml(html), 500);
    return () => clearTimeout(timer);
  }, [html]);

  const testPayload = useMemo(() => {
    const rawDays = t("widgetPackages.previewSampleDays", {
      returnObjects: true,
    });
    const categories = Array.isArray(rawDays)
      ? (rawDays as string[])
      : ["Mon", "Tue", "Wed", "Thu", "Fri"];
    return {
      widget: {
        id: "preview-widget",
        title: t("widgetPackages.previewSampleTitle"),
        widget_type: "custom" as const,
      },
      data: {
        categories,
        series: [
          {
            name: t("widgetPackages.previewSampleSeries"),
            data: [3, 7, 5, 9, 4],
          },
        ],
      },
    };
  }, [t]);

  const srcDoc = useMemo(() => {
    if (!debouncedHtml) return undefined;
    const defaultColor = resolvedTheme === "dark" ? "#eaeaea" : "#222";
    const baseHead = `<meta name="color-scheme" content="${resolvedTheme}"><style>body { color: ${defaultColor}; background: transparent; }</style><script>document.documentElement.setAttribute("data-theme", "${resolvedTheme}");</script>`;
    const bootstrap = `
<script>
  window.__widget = null;
  window.addEventListener("message", (ev) => {
    if (ev.data && ev.data.type === "widget-data") {
      var nextTheme = ev.data.theme || (ev.data.payload && ev.data.payload.theme);
      if (nextTheme) {
        document.documentElement.setAttribute("data-theme", nextTheme);
        if (document.body) document.body.setAttribute("data-theme", nextTheme);
        var csMeta = document.querySelector('meta[name="color-scheme"]');
        if (csMeta) csMeta.setAttribute("content", nextTheme);
      }
      window.__widget = ev.data.payload;
      if (typeof window.render === "function") {
        try { window.render(ev.data.payload); } catch (e) { console.error(e); }
      }
    }
  });
  window.addEventListener("load", () => {
    window.parent.postMessage({ type: "widget-ready" }, "*");
  });
</script>`;
    let out = debouncedHtml;
    if (/<html\b/i.test(out) && !/<html\b[^>]*\bdata-theme=/i.test(out)) {
      out = out.replace(/<html\b/i, `<html data-theme="${resolvedTheme}"`);
    }
    if (/<head\b[^>]*>/i.test(out)) {
      out = out.replace(/<head\b[^>]*>/i, (match) => `${match}${baseHead}`);
    } else if (/<html\b[^>]*>/i.test(out)) {
      out = out.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${baseHead}</head>`);
    } else {
      out = `${baseHead}${out}`;
    }
    if (/<\/body>/i.test(out)) {
      return out.replace(/<\/body>/i, `${bootstrap}</body>`);
    }
    return `${out}${bootstrap}`;
  }, [debouncedHtml, resolvedTheme]);

  const post = () => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: "widget-data",
        theme: resolvedTheme,
        payload: { ...testPayload, theme: resolvedTheme },
      },
      "*",
    );
  };

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data && ev.data.type === "widget-ready") post();
    };
    window.addEventListener("message", onMessage);
    post();
    return () => window.removeEventListener("message", onMessage);
  }, [srcDoc, resolvedTheme, testPayload]);

  return (
    <div style={{ marginTop: 12 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 8 }}>
        <Typography.Text strong>{t("widgetPackages.previewHeading")}</Typography.Text>
        <Button size="small" onClick={post}>
          {t("widgetPackages.resendDataBtn")}
        </Button>
      </Space>
      {srcDoc ? (
        <iframe
          ref={iframeRef}
          title={t("widgetPackages.previewHeading")}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          style={{
            width: "100%",
            height: 320,
            border: `1px solid ${token.colorBorder}`,
            borderRadius: 6,
            background: "transparent",
          }}
        />
      ) : (
        <div
          style={{
            height: 320,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: `1px dashed ${token.colorBorder}`,
            borderRadius: 6,
            color: token.colorTextSecondary,
            fontSize: 13,
          }}
        >
          {t("widgetPackages.fillHtmlToPreview")}
        </div>
      )}
      <Typography.Paragraph type="secondary" style={{ fontSize: 11, marginTop: 6, marginBottom: 0 }}>
        {t("widgetPackages.previewNote")}
      </Typography.Paragraph>
    </div>
  );
}
