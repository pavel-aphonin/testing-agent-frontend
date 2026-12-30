import {
  ApiOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloudUploadOutlined,
  PaperClipOutlined,
  DeleteOutlined,
  EditOutlined,
  RobotOutlined,
  RocketOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Button,
  Popconfirm,
  Modal,
  Form,
  Input,
  Space,
  Tag,
  Tooltip,
  Typography,
  Upload,
  theme,
} from "antd";
import type React from "react";
import { useState, useEffect } from "react";
import { packagePreview } from "./packagePreview";
import "./package-preview.css";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import {
  bundleAssetUrl,
  deletePackage,
  myPackages,
  submitForReview,
  uploadBundle,
} from "@/api/apps";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { AppPackageRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const STATUS_STYLE: Record<string, { color: string; icon: React.ReactNode }> = {
  draft: { color: "default", icon: <EditOutlined /> },
  pending: { color: "blue", icon: <ClockCircleOutlined /> },
  approved: { color: "green", icon: <CheckCircleOutlined /> },
  rejected: { color: "red", icon: <CloseCircleOutlined /> },
};

function renderCategoryIcon(
  code?: string | null,
  rawIcon?: string | null,
): React.ReactNode {
  const cleanCode = (code ?? "").trim().toLowerCase();
  switch (cleanCode) {
    case "integration":
    case "integrations":
      return <ApiOutlined />;
    case "automation":
    case "automations":
      return <ThunderboltOutlined />;
    case "visualization":
    case "visualizations":
    case "analytics":
      return <BarChartOutlined />;
    case "utility":
    case "utilities":
    case "tools":
      return <ToolOutlined />;
    case "ai":
    case "llm":
      return <RobotOutlined />;
    default:
      break;
  }
  const icon = (rawIcon ?? "").trim();
  if (icon.includes("🔌")) return <ApiOutlined />;
  if (icon.includes("⚡")) return <ThunderboltOutlined />;
  if (icon.includes("📊")) return <BarChartOutlined />;
  if (icon.includes("🛠")) return <ToolOutlined />;
  if (icon.includes("🤖")) return <RobotOutlined />;
  if (icon.includes("⚙")) return <SettingOutlined />;
  if (icon.includes("🧩")) return <AppstoreAddOutlined />;
  return <AppstoreOutlined />;
}

function PackageAvatar({ pkg }: { pkg: AppPackageRead }) {
  const [failed, setFailed] = useState(false);
  const { token } = theme.useToken();
  const url = bundleAssetUrl(pkg.logo_path);
  if (!url || failed) {
    return (
      <Avatar
        shape="square"
        size={28}
        style={{
          background: `linear-gradient(135deg, ${token.colorPrimary} 0%, #722ed1 100%)`,
          color: "#fff",
          fontWeight: 700,
          fontSize: 13,
          flexShrink: 0,
        }}
      >
        {(pkg.name || "A").trim().charAt(0).toUpperCase()}
      </Avatar>
    );
  }
  return (
    <Avatar
      shape="square"
      size={28}
      src={url}
      onError={() => {
        setFailed(true);
        return false;
      }}
      icon={<AppstoreAddOutlined />}
      style={{ background: token.colorFillQuaternary, flexShrink: 0 }}
    />
  );
}

/** Tab rendered inside Profile: "Опубликованные мной" / "Published by Me". */
export function ProfileMyApps() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const appStatusesDict = useSystemDict("app-statuses");
  const categoriesDict = useSystemDict("app-categories");
  const tagColorProps = useTagColorProps();
  const canUpload = Boolean(
    me && (me.is_superuser || (me.permissions ?? []).includes("apps.upload")),
  );

  const invalidateAppCaches = () => {
    qc.invalidateQueries({ queryKey: ["apps-mine"] });
    qc.invalidateQueries({ queryKey: ["apps-store"] });
    qc.invalidateQueries({ queryKey: ["apps-store-all"] });
    qc.invalidateQueries({ queryKey: ["apps-admin-pending"] });
    qc.invalidateQueries({ queryKey: ["apps-admin-all"] });
  };

  const mineQ = useQuery({
    queryKey: ["apps-mine"],
    queryFn: myPackages,
  });

  const [bundle, setBundle] = useState<File | null>(null);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof packagePreview>> | "invalid" | null>(null);
  useEffect(() => {
    if (!bundle) return;
    let live = true;
    packagePreview(bundle).then(
      result => { if (live) setPreview(result); },
      () => { if (live) setPreview("invalid"); },
    );
    return () => { live = false; };
  }, [bundle]);
  const uploadM = useMutation({
    mutationFn: (file: File) => uploadBundle(file, { submit_for_review: true }),
    onSuccess: (pkg) => {
      setBundle(null);
      notify.success(t("profileMyApps.uploadedToast", { name: pkg.name }));
      invalidateAppCaches();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("profileMyApps.uploadFailed");
      notify.error(detail);
    },
  });

  const submitM = useMutation({
    mutationFn: (id: string) => submitForReview(id),
    onSuccess: () => {
      notify.success(t("profileMyApps.submittedToast"));
      invalidateAppCaches();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const delM = useMutation({
    mutationFn: (id: string) => deletePackage(id),
    onSuccess: () => {
      notify.success(t("profileMyApps.deletedToast"));
      invalidateAppCaches();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const resolveCategoryLabel = (code: string, dictName?: string) => {
    const key = `appsStore.categories.${code}`;
    if (isEn && i18n.exists(key)) return t(key);
    return dictName ?? t(key, { defaultValue: code });
  };

  const resolveStatusLabel = (code: string, dictName?: string) => {
    const key = `profileMyApps.statuses.${code}`;
    if (isEn && i18n.exists(key)) return t(key);
    return dictName ?? t(key, { defaultValue: code });
  };

  const columns: DataTableColumn<AppPackageRead>[] = [
    {
      title: t("profileMyApps.columns.name"),
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (v: unknown, rec) => (
        <Space size={8} style={{ minWidth: 0 }}>
          <PackageAvatar pkg={rec} />
          <Link to={`/apps/${rec.id}`}>
            <Typography.Text
              strong
              style={{ whiteSpace: "normal", lineHeight: 1.3 }}
            >
              {v as string}
            </Typography.Text>
          </Link>
        </Space>
      ),
    },
    {
      title: t("profileMyApps.columns.code"),
      dataIndex: "code",
      key: "code",
      width: 120,
      render: (v: unknown) => (
        <Typography.Text code style={{ fontSize: 11 }}>
          {v as string}
        </Typography.Text>
      ),
    },
    {
      title: t("profileMyApps.columns.category"),
      dataIndex: "category",
      key: "category",
      width: 140,
      render: (v: unknown) => {
        const code = String(v ?? "");
        const ref = categoriesDict.byCode.get(code);
        return (
          <Tag
            icon={renderCategoryIcon(code, ref?.icon)}
            {...tagColorProps(ref?.color, {
              marginRight: 0,
              whiteSpace: "normal",
              height: "auto",
            })}
          >
            {resolveCategoryLabel(code, ref?.name)}
          </Tag>
        );
      },
    },
    {
      title: t("profileMyApps.columns.version"),
      dataIndex: "latest_version",
      key: "version",
      width: 78,
      render: (v: unknown) => (v ? `v${String(v)}` : "—"),
    },
    {
      title: t("profileMyApps.columns.status"),
      dataIndex: "approval_status",
      key: "status",
      width: 134,
      filters:
        appStatusesDict.rows.length > 0
          ? appStatusesDict.rows.map((r) => ({
              text: resolveStatusLabel(r.code, r.name),
              value: r.code,
            }))
          : ["draft", "pending", "approved", "rejected"].map((code) => ({
              text: resolveStatusLabel(code),
              value: code,
            })),
      onFilter: (v, r) => r.approval_status === v,
      render: (v: unknown) => {
        const code = String(v ?? "");
        const ref = appStatusesDict.byCode.get(code);
        const styleMeta = STATUS_STYLE[code] ?? STATUS_STYLE.draft;
        return (
          <Tag
            {...tagColorProps(ref?.color ?? styleMeta.color, {
              marginRight: 0,
              whiteSpace: "normal",
              height: "auto",
            })}
            icon={styleMeta.icon}
          >
            {resolveStatusLabel(code, ref?.name)}
          </Tag>
        );
      },
    },
    {
      title: t("profileMyApps.columns.installs"),
      dataIndex: "install_count",
      key: "installs",
      width: 118,
      sorter: (a, b) => a.install_count - b.install_count,
    },
    {
      title: t("profileMyApps.columns.access"),
      dataIndex: "is_public",
      key: "is_public",
      width: 108,
      render: (v: unknown) =>
        v ? (
          <Tag {...tagColorProps("blue", { marginRight: 0 })}>
            {t("profileMyApps.publicTag")}
          </Tag>
        ) : (
          <Tag {...tagColorProps("gold", { marginRight: 0 })}>
            {t("profileMyApps.privateTag")}
          </Tag>
        ),
    },
    {
      title: t("profileMyApps.columns.actions"),
      key: "actions",
      width: 96,
      toggleable: false,
      render: (_: unknown, rec) => (
        <Space size={4}>
          {(rec.approval_status === "draft" ||
            rec.approval_status === "rejected") && (
            <Tooltip title={t("profileMyApps.submitForReview")}>
              <Button
                size="small"
                icon={<RocketOutlined />}
                aria-label={`${t("profileMyApps.submitForReview")}: ${rec.name}`}
                style={{ minWidth: 28, minHeight: 28 }}
                loading={submitM.isPending && submitM.variables === rec.id}
                onClick={() => submitM.mutate(rec.id)}
              />
            </Tooltip>
          )}
          <Popconfirm
            title={t("profileMyApps.deleteConfirmTitle", { name: rec.name })}
            description={t("profileMyApps.deleteConfirmDesc")}
            onConfirm={() => delM.mutateAsync(rec.id)}
            okText={t("common.delete")}
            cancelText={t("common.cancel")}
            okButtonProps={{ danger: true }}
          >
            <Tooltip title={t("profileMyApps.deleteAction")}>
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                aria-label={`${t("profileMyApps.deleteAction")}: ${rec.name}`}
                style={{ minWidth: 28, minHeight: 28 }}
                loading={delM.isPending && delM.variables === rec.id}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const uploadControl = canUpload ? (
    <Upload
      accept=".zip"
      showUploadList={false}
      beforeUpload={(file) => {
        setPreview(null);
        setBundle(file);
        return false;
      }}
    >
      <Button
        type="primary"
        icon={<CloudUploadOutlined />}
        loading={uploadM.isPending}
      >
        {t("profileMyApps.uploadNewApp")}
      </Button>
    </Upload>
  ) : null;

  return (
    <>
      <Space
        wrap
        style={{
          width: "100%",
          justifyContent: "space-between",
          marginBottom: 16,
        }}
      >
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t("profileMyApps.title")}
        </Typography.Title>
        {uploadControl}
      </Space>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title={t("profileMyApps.zipHint")}
      />

      <Modal
        centered
        open={!!bundle}
        width="min(612px, calc(100vw - 32px))"
        className="mk-package-preview"
        styles={{ mask: { background: "rgb(11 16 32 / 42%)" } }}
        afterOpenChange={(opened) => { if (opened) document.getElementById("extension-archive")?.focus(); }}
        okButtonProps={{ disabled: !preview || preview === "invalid" }}
        title={isEn ? "Upload package" : "Загрузка пакета"}
        confirmLoading={uploadM.isPending}
        okText={isEn ? "Submit for review" : "Отправить на проверку"}
        cancelText={t("common.cancel")}
        onCancel={() => !uploadM.isPending && setBundle(null)}
        onOk={() => bundle && preview && preview !== "invalid" && !uploadM.isPending && uploadM.mutate(bundle)}
      >
        <Form layout="vertical" component={false}>
          <Form.Item label={isEn ? "Extension archive" : "Архив расширения"} htmlFor="extension-archive">
            <Input id="extension-archive" prefix={<PaperClipOutlined />} value={bundle?.name} readOnly />
          </Form.Item>
          {preview === "invalid" ? (
            <Alert type="error" showIcon title={isEn ? "Choose a ZIP file up to 20 MB with a valid manifest.json." :
              "Выберите ZIP до 20 МБ с корректным manifest.json."} />
          ) : (
            <>
              <Form.Item label={isEn ? "Version" : "Версия"} htmlFor="extension-version">
                <Input id="extension-version" readOnly value={preview?.version ?? "…"} />
              </Form.Item>
              <Form.Item label={isEn ? "Category" : "Категория"} htmlFor="extension-category">
                <Input id="extension-category" readOnly value={preview
                  ? resolveCategoryLabel(preview.category, categoriesDict.byCode.get(preview.category)?.name)
                  : "…"} />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
      <DataTable<AppPackageRead>
        tableKey="apps.mine"
        rowKey="id"
        fitContainer
        size="small"
        columns={columns}
        dataSource={mineQ.data}
        loading={mineQ.isLoading}
        error={mineQ.error}
        onRetry={() => mineQ.refetch()}
        pagination={{ pageSize: 20 }}
        locale={{
          emptyText: (
            <EmptyState
              icon={<AppstoreAddOutlined />}
              title={t("profileMyApps.emptyTitle")}
              description={t("profileMyApps.emptyDesc")}
              primaryAction={uploadControl ?? undefined}
            />
          ),
        }}
      />
      {mineQ.data
        ?.filter(
          (pkg) => pkg.approval_status === "rejected" && pkg.rejection_reason,
        )
        .map((pkg) => (
          <Alert
            key={pkg.id}
            type="error"
            showIcon
            style={{ marginTop: 12, overflowWrap: "anywhere" }}
            title={pkg.name + " · " + t("profileMyApps.statuses.rejected")}
            description={pkg.rejection_reason}
          />
        ))}
    </>
  );
}
