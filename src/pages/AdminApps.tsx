import {
  ApiOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EyeOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Avatar,
  Button,
  Form,
  Input,
  Modal,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import {
  adminAllPackages,
  adminPendingPackages,
  approveOrReject,
  bundleAssetUrl,
  deletePackage,
} from "@/api/apps";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import type { AppPackageRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const STATUS_COLOR: Record<string, string> = {
  draft: "default",
  pending: "blue",
  approved: "green",
  rejected: "red",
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

function AdminPkgAvatar({ pkg }: { pkg: AppPackageRead }) {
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

export function AdminApps() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const [rawTab, setTab] = useUrlParam("tab", "pending");
  const tab = rawTab === "all" ? "all" : "pending";

  const qc = useQueryClient();
  const nav = useNavigate();
  const [rejectFor, setRejectFor] = useState<AppPackageRead | null>(null);
  const [rejectForm] = Form.useForm<{ rejection_reason: string }>();
  const [deleteFor, setDeleteFor] = useState<AppPackageRead | null>(null);

  const categoriesDict = useSystemDict("app-categories");
  const appStatusesDict = useSystemDict("app-statuses");
  const tagColorProps = useTagColorProps();

  const pendingQ = useQuery({
    queryKey: ["apps-admin-pending"],
    queryFn: adminPendingPackages,
  });
  const allQ = useQuery({
    queryKey: ["apps-admin-all"],
    queryFn: adminAllPackages,
    enabled: tab === "all",
  });

  const closeRejectModal = () => {
    setRejectFor(null);
    rejectForm.resetFields();
  };

  const decideM = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { approved: boolean; rejection_reason?: string };
    }) => approveOrReject(id, payload),
    onSuccess: (pkg) => {
      notify.success(
        pkg.approval_status === "approved"
          ? t("adminApps.approvedToast")
          : t("adminApps.rejectedToast"),
      );
      qc.invalidateQueries({ queryKey: ["apps-admin-pending"] });
      qc.invalidateQueries({ queryKey: ["apps-admin-all"] });
      qc.invalidateQueries({ queryKey: ["apps-store"] });
      qc.invalidateQueries({ queryKey: ["apps-store-all"] });
      closeRejectModal();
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
      notify.success(t("adminApps.deletedToast"));
      qc.invalidateQueries({ queryKey: ["apps-admin-all"] });
      qc.invalidateQueries({ queryKey: ["apps-admin-pending"] });
      qc.invalidateQueries({ queryKey: ["apps-store"] });
      qc.invalidateQueries({ queryKey: ["apps-store-all"] });
      setDeleteFor(null);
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
    const key = `appDetail.statuses.${code}`;
    if (isEn && i18n.exists(key)) return t(key);
    return dictName ?? t(key, { defaultValue: code });
  };

  function makeColumns(
    showApproveActions: boolean,
  ): DataTableColumn<AppPackageRead>[] {
    return [
      {
        title: t("adminApps.columns.name"),
        dataIndex: "name",
        key: "name",
        sorter: (a, b) => a.name.localeCompare(b.name),
        render: (v: unknown, rec) => (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              minWidth: 0,
            }}
          >
            <AdminPkgAvatar pkg={rec} />
            <div style={{ minWidth: 0 }}>
              <Typography.Text
                strong
                style={{
                  display: "block",
                  whiteSpace: "normal",
                  lineHeight: 1.3,
                }}
              >
                {v as string}
              </Typography.Text>
              <Typography.Text
                code
                style={{
                  fontSize: 11,
                  whiteSpace: "normal",
                  wordBreak: "break-word",
                }}
              >
                {rec.code}
              </Typography.Text>
            </div>
          </div>
        ),
      },
      {
        title: t("adminApps.columns.author"),
        dataIndex: "author",
        key: "author",
        width: 132,
        sorter: (a, b) => (a.author ?? "").localeCompare(b.author ?? ""),
        render: (v: unknown) => (v ? String(v) : "—"),
      },
      {
        title: t("adminApps.columns.version"),
        dataIndex: "latest_version",
        key: "latest_version",
        width: 84,
        render: (v: unknown) => (v ? `v${String(v)}` : "—"),
      },
      {
        title: t("adminApps.columns.category"),
        dataIndex: "category",
        key: "category",
        width: 146,
        filters:
          categoriesDict.rows.length > 0
            ? categoriesDict.rows.map((r) => ({
                text: resolveCategoryLabel(r.code, r.name),
                value: r.code,
              }))
            : ["integration", "automation", "visualization", "utility"].map(
                (code) => ({
                  text: resolveCategoryLabel(code),
                  value: code,
                }),
              ),
        onFilter: (v, r) => r.category === v,
        render: (v: unknown) => {
          const code = String(v ?? "");
          const ref = categoriesDict.byCode.get(code);
          return (
            <Tag
              icon={renderCategoryIcon(code, ref?.icon)}
              {...tagColorProps(ref?.color, { marginRight: 0 })}
            >
              {resolveCategoryLabel(code, ref?.name)}
            </Tag>
          );
        },
      },
      {
        title: t("adminApps.columns.type"),
        dataIndex: "is_public",
        key: "is_public",
        width: 112,
        filters: [
          { text: t("adminApps.publicTag"), value: true },
          { text: t("adminApps.privateTag"), value: false },
        ],
        onFilter: (v, r) => r.is_public === v,
        render: (v: unknown) =>
          v ? (
            <Tag {...tagColorProps("blue", { marginRight: 0 })}>
              {t("adminApps.publicTag")}
            </Tag>
          ) : (
            <Tag {...tagColorProps("gold", { marginRight: 0 })}>
              {t("adminApps.privateTag")}
            </Tag>
          ),
      },
      {
        title: t("adminApps.columns.status"),
        dataIndex: "approval_status",
        key: "status",
        width: 136,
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
          return (
            <Tag
              {...tagColorProps(
                ref?.color ?? STATUS_COLOR[code] ?? "default",
                { marginRight: 0 },
              )}
            >
              {resolveStatusLabel(code, ref?.name)}
            </Tag>
          );
        },
      },
      {
        title: t("adminApps.columns.installs"),
        dataIndex: "install_count",
        key: "installs",
        width: 118,
        defaultVisible: false,
        sorter: (a, b) => a.install_count - b.install_count,
      },
      {
        title: t("adminApps.columns.actions"),
        key: "actions",
        width: 126,
        fixed: "right",
        toggleable: false,
        render: (_: unknown, rec: AppPackageRead) => (
          <Space size={4}>
            <Tooltip title={t("adminApps.viewAction")}>
              <Button
                size="small"
                icon={<EyeOutlined />}
                aria-label={`${t("adminApps.viewAction")}: ${rec.name}`}
                style={{ minWidth: 28, minHeight: 28 }}
                onClick={() => nav(`/apps/${rec.id}`)}
              />
            </Tooltip>
            {showApproveActions && rec.approval_status === "pending" && (
              <>
                <Tooltip title={t("adminApps.approveAction")}>
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckOutlined />}
                    aria-label={`${t("adminApps.approveAction")}: ${rec.name}`}
                    style={{ minWidth: 28, minHeight: 28 }}
                    onClick={() =>
                      decideM.mutate({
                        id: rec.id,
                        payload: { approved: true },
                      })
                    }
                    loading={
                      decideM.isPending &&
                      decideM.variables?.id === rec.id &&
                      decideM.variables?.payload.approved
                    }
                  />
                </Tooltip>
                <Tooltip title={t("adminApps.rejectAction")}>
                  <Button
                    size="small"
                    danger
                    icon={<CloseOutlined />}
                    aria-label={`${t("adminApps.rejectAction")}: ${rec.name}`}
                    style={{ minWidth: 28, minHeight: 28 }}
                    onClick={() => {
                      rejectForm.resetFields();
                      setRejectFor(rec);
                    }}
                  />
                </Tooltip>
              </>
            )}
            {!showApproveActions && (
              <Tooltip title={t("adminApps.deleteAction")}>
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={`${t("adminApps.deleteAction")}: ${rec.name}`}
                  style={{ minWidth: 28, minHeight: 28 }}
                  onClick={() => setDeleteFor(rec)}
                />
              </Tooltip>
            )}
          </Space>
        ),
      },
    ];
  }

  return (
    <>
      <PageHeader
        title={t("adminApps.title")}
        subtitle={t("adminApps.subtitle")}
        onRefresh={() => {
          qc.invalidateQueries({ queryKey: ["apps-admin-pending"] });
          qc.invalidateQueries({ queryKey: ["apps-admin-all"] });
        }}
        refreshLoading={
          (pendingQ.isFetching && !pendingQ.isLoading) ||
          (allQ.isFetching && !allQ.isLoading)
        }
      />

      <Tabs
        activeKey={tab}
        onChange={(next) => setTab(next)}
        items={[
          {
            key: "pending",
            label: (
              <span>
                {t("adminApps.tabs.pending")}{" "}
                {(pendingQ.data?.length ?? 0) > 0 && (
                  <Tag
                    {...tagColorProps("red", {
                      marginLeft: 4,
                      marginRight: 0,
                    })}
                  >
                    {pendingQ.data!.length}
                  </Tag>
                )}
              </span>
            ),
            children: (
              <DataTable<AppPackageRead>
                tableKey="apps.admin.pending"
                rowKey="id"
                fitContainer
                size="small"
                scroll={{ x: 760 }}
                columns={makeColumns(true)}
                dataSource={pendingQ.data}
                loading={pendingQ.isLoading}
                error={pendingQ.error}
                onRetry={() => pendingQ.refetch()}
                pagination={false}
                locale={{
                  emptyText: (
                    <EmptyState
                      icon={<SafetyCertificateOutlined />}
                      title={t("adminApps.emptyPendingTitle")}
                      description={t("adminApps.emptyPendingDesc")}
                    />
                  ),
                }}
              />
            ),
          },
          {
            key: "all",
            label: t("adminApps.tabs.all"),
            children: (
              <DataTable<AppPackageRead>
                tableKey="apps.admin.all"
                rowKey="id"
                fitContainer
                size="small"
                scroll={{ x: 760 }}
                columns={makeColumns(false)}
                dataSource={allQ.data}
                loading={allQ.isLoading}
                error={allQ.error}
                onRetry={() => allQ.refetch()}
                pagination={{ pageSize: 50 }}
                locale={{
                  emptyText: (
                    <EmptyState
                      icon={<AppstoreOutlined />}
                      title={t("adminApps.emptyAllTitle")}
                      description={t("adminApps.emptyAllDesc")}
                    />
                  ),
                }}
              />
            ),
          },
        ]}
      />

      <Modal
        title={
          rejectFor
            ? t("adminApps.rejectModalTitle", { name: rejectFor.name })
            : ""
        }
        open={Boolean(rejectFor)}
        width="min(480px, calc(100vw - 24px))"
        onCancel={closeRejectModal}
        onOk={() => rejectForm.submit()}
        okText={t("adminApps.rejectConfirmBtn")}
        cancelText={t("common.cancel")}
        okButtonProps={{ danger: true }}
        confirmLoading={decideM.isPending}
        destroyOnHidden
      >
        <Form
          form={rejectForm}
          layout="vertical"
          onFinish={(values) => {
            if (!rejectFor) return;
            decideM.mutate({
              id: rejectFor.id,
              payload: {
                approved: false,
                rejection_reason: values.rejection_reason.trim(),
              },
            });
          }}
        >
          <Form.Item
            name="rejection_reason"
            label={t("adminApps.rejectReasonLabel")}
            rules={[
              {
                required: true,
                whitespace: true,
                message: t("adminApps.rejectReasonRequired"),
              },
            ]}
          >
            <Input.TextArea
              autoFocus
              rows={4}
              placeholder={t("adminApps.rejectReasonPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          deleteFor
            ? t("adminApps.deleteModalTitle", { name: deleteFor.name })
            : ""
        }
        open={Boolean(deleteFor)}
        width="min(480px, calc(100vw - 24px))"
        onCancel={() => setDeleteFor(null)}
        onOk={() => {
          if (deleteFor) {
            delM.mutate(deleteFor.id);
          }
        }}
        okText={t("common.delete")}
        cancelText={t("common.cancel")}
        okButtonProps={{ danger: true }}
        confirmLoading={delM.isPending}
        destroyOnHidden
      >
        <Typography.Text>{t("adminApps.deleteModalDesc")}</Typography.Text>
      </Modal>
    </>
  );
}
