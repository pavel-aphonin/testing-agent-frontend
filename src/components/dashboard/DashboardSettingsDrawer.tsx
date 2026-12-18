import { DeleteOutlined, EditOutlined, UserAddOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tabs,
  Tag,
  Typography,
  theme,
} from "antd";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import {
  grantDashboardPermission,
  listDashboardPermissions,
  revokeDashboardPermission,
  updateDashboard,
} from "@/api/dashboards";
import { listMembers } from "@/api/workspaces";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import type { DashboardSummary } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

/**
 * Dashboard-level settings drawer. Two tabs:
 *   - General — name / icon / description. System dashboards keep
 *     a read-only name (it mirrors the workspace's).
 *   - Access — grant view/edit to specific workspace members. Only
 *     exposed for user dashboards; the system one is governed by
 *     workspace roles and has no user-level ACL.
 */
interface Props {
  dashboard: DashboardSummary | null;
  onClose: () => void;
}

export function DashboardSettingsDrawer({ dashboard, onClose }: Props) {
  const { t } = useTranslation();

  return (
    <Drawer
      open={!!dashboard}
      onClose={onClose}
      title={
        dashboard
          ? t("dashboard.dashSettings.drawerTitle", { name: dashboard.name })
          : ""
      }
      size="min(480px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
      }}
      destroyOnHidden
    >
      {dashboard && (
        <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}>
          <DashboardSettingsTabs dashboard={dashboard} onClose={onClose} />
        </div>
      )}
    </Drawer>
  );
}

function DashboardSettingsTabs({
  dashboard,
  onClose,
}: {
  dashboard: DashboardSummary;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Tabs
      defaultActiveKey="meta"
      style={{ maxWidth: "100%", minWidth: 0 }}
      items={[
        {
          key: "meta",
          label: (
            <span>
              <EditOutlined /> {t("dashboard.dashSettings.tabMain")}
            </span>
          ),
          children: <MetaTab dashboard={dashboard} onClose={onClose} />,
        },
        ...(dashboard.is_system
          ? []
          : [
              {
                key: "access",
                label: (
                  <span>
                    <UserAddOutlined /> {t("dashboard.dashSettings.tabAccess")}
                  </span>
                ),
                children: <AccessTab dashboard={dashboard} />,
              },
            ]),
      ]}
    />
  );
}

function MetaTab({
  dashboard,
  onClose,
}: {
  dashboard: DashboardSummary;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form] = Form.useForm<{ name: string; description?: string; icon?: string }>();
  useEffect(() => {
    form.setFieldsValue({
      name: dashboard.name,
      description: dashboard.description ?? "",
      icon: dashboard.icon ?? "",
    });
  }, [dashboard, form]);

  const m = useMutation({
    mutationFn: (patch: { name?: string; description?: string | null; icon?: string | null }) =>
      updateDashboard(dashboard.id, patch as any),
    onSuccess: () => {
      notify.success(t("dashboard.dashSettings.savedToast"));
      qc.invalidateQueries({ queryKey: ["dashboards"] });
      qc.invalidateQueries({ queryKey: ["dashboard", dashboard.id] });
      onClose();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const isSystem = dashboard.is_system;

  return (
    <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}>
      {isSystem && (
        <Alert
          type="info"
          showIcon
          style={{
            marginBottom: 16,
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
            wordBreak: "break-word",
          }}
          title={t("dashboard.dashSettings.systemAlertTitle")}
          description={t("dashboard.dashSettings.systemAlertDesc")}
        />
      )}
      <Form
        form={form}
        layout="vertical"
        style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}
        onFinish={(v) =>
          m.mutate({
            ...(isSystem ? {} : { name: v.name }),
            description: v.description?.trim() ? v.description.trim() : null,
            icon: v.icon?.trim() ? v.icon.trim() : null,
          })
        }
      >
        <Form.Item
          name="name"
          label={t("dashboard.createModal.nameLabel")}
          rules={isSystem ? [] : [{ required: true, min: 1, max: 200 }]}
          style={{ maxWidth: "100%", minWidth: 0 }}
        >
          <Input
            disabled={isSystem}
            style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
          />
        </Form.Item>
        <Form.Item
          name="icon"
          label={t("dashboard.createModal.iconLabel")}
          style={{ maxWidth: "100%", minWidth: 0 }}
        >
          <Input
            placeholder="KPI"
            maxLength={4}
            style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
          />
        </Form.Item>
        <Form.Item
          name="description"
          label={t("dashboard.createModal.descriptionLabel")}
          style={{ maxWidth: "100%", minWidth: 0 }}
        >
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 6 }}
            placeholder={t("dashboard.createModal.descriptionPlaceholder")}
            style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
          />
        </Form.Item>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
          }}
        >
          <Button type="primary" htmlType="submit" loading={m.isPending}>
            {t("common.save")}
          </Button>
          <Button onClick={onClose} disabled={m.isPending}>
            {t("common.cancel")}
          </Button>
        </div>
      </Form>
    </div>
  );
}

function AccessTab({ dashboard }: { dashboard: DashboardSummary }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const tagColorProps = useTagColorProps();
  const isOwner = dashboard.owner_user_id === me?.id;

  const membersQ = useQuery({
    queryKey: ["ws-members", dashboard.workspace_id],
    queryFn: () => listMembers(dashboard.workspace_id),
    enabled: isOwner,
  });

  const permsQ = useQuery({
    queryKey: ["dashboard-perms", dashboard.id],
    queryFn: () => listDashboardPermissions(dashboard.id),
    enabled: isOwner,
  });

  const grantM = useMutation({
    mutationFn: (args: { userId: string; level: "view" | "edit" }) =>
      grantDashboardPermission(dashboard.id, args.userId, args.level),
    onSuccess: () => {
      notify.success(t("dashboard.dashSettings.grantedToast"));
      qc.invalidateQueries({ queryKey: ["dashboard-perms", dashboard.id] });
      qc.invalidateQueries({ queryKey: ["dashboards"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const revokeM = useMutation({
    mutationFn: (userId: string) => revokeDashboardPermission(dashboard.id, userId),
    onSuccess: () => {
      notify.success(t("dashboard.dashSettings.revokedToast"));
      qc.invalidateQueries({ queryKey: ["dashboard-perms", dashboard.id] });
      qc.invalidateQueries({ queryKey: ["dashboards"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const [form] = Form.useForm<{ userId: string; level: "view" | "edit" }>();

  if (!isOwner) {
    return (
      <Alert
        type="warning"
        showIcon
        style={{ maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}
        title={t("dashboard.dashSettings.noPermTitle")}
        description={t("dashboard.dashSettings.noPermDesc")}
      />
    );
  }

  const members = membersQ.data ?? [];
  const ownerMembers = members.filter((mem) => mem.user_id === dashboard.owner_user_id);
  const candidates = members.filter((mem) => mem.user_id !== dashboard.owner_user_id);
  const perms = permsQ.data ?? [];
  const isMutating = grantM.isPending || revokeM.isPending;

  return (
    <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}>
      <Alert
        type="info"
        showIcon
        style={{
          marginBottom: 16,
          maxWidth: "100%",
          minWidth: 0,
          boxSizing: "border-box",
          wordBreak: "break-word",
        }}
        title={t("dashboard.dashSettings.accessInfoTitle")}
        description={t("dashboard.dashSettings.accessInfoDesc")}
      />

      <Typography.Title level={5} style={{ marginTop: 0 }}>
        {t("dashboard.dashSettings.authorHeading")}
      </Typography.Title>
      {membersQ.isLoading ? (
        <Skeleton active paragraph={{ rows: 1 }} style={{ marginBottom: 20 }} />
      ) : ownerMembers.length === 0 ? (
        <Typography.Text type="secondary" style={{ display: "block", marginBottom: 20 }}>
          —
        </Typography.Text>
      ) : (
        <ul
          role="list"
          style={{
            listStyle: "none",
            margin: "0 0 20px 0",
            padding: 0,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: token.borderRadiusLG,
            overflow: "hidden",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          {ownerMembers.map((mem) => (
            <li
              key={mem.user_id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 8,
                padding: "10px 12px",
                background: token.colorFillQuaternary,
                maxWidth: "100%",
                boxSizing: "border-box",
              }}
            >
              <Typography.Text strong style={{ minWidth: 0, wordBreak: "break-word" }}>
                {mem.user_email}
              </Typography.Text>
              <Tag {...tagColorProps("red", { marginRight: 0 })}>
                {t("dashboard.dashSettings.authorTag")}
              </Tag>
            </li>
          ))}
        </ul>
      )}

      <Typography.Title level={5}>{t("dashboard.dashSettings.grantHeading")}</Typography.Title>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ level: "view" }}
        onFinish={(v) => {
          grantM.mutate(v);
          form.resetFields(["userId"]);
        }}
        style={{
          marginBottom: 20,
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "flex-start",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
          }}
        >
          <Form.Item
            name="userId"
            rules={[{ required: true, message: t("dashboard.dashSettings.selectUserRequired") }]}
            style={{ flex: "1 1 180px", minWidth: 0, maxWidth: "100%", marginBottom: 0 }}
          >
            <Select
              style={{ width: "100%", maxWidth: "100%" }}
              placeholder={t("dashboard.dashSettings.selectUserPlaceholder")}
              aria-label={t("dashboard.dashSettings.selectUserPlaceholder")}
              loading={membersQ.isLoading}
              disabled={isMutating}
              options={candidates.map((mem) => ({
                value: mem.user_id,
                label: mem.user_email,
              }))}
              showSearch={{
                filterOption: (input, option) =>
                  String(option?.label ?? "")
                    .toLowerCase()
                    .includes(input.toLowerCase()),
              }}
            />
          </Form.Item>
          <Form.Item name="level" style={{ marginBottom: 0, flexShrink: 0, maxWidth: "100%" }}>
            <Segmented
              disabled={isMutating}
              options={[
                { value: "view", label: t("dashboard.dashSettings.levelView") },
                { value: "edit", label: t("dashboard.dashSettings.levelEdit") },
              ]}
            />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, flexShrink: 0, maxWidth: "100%" }}>
            <Button
              type="primary"
              htmlType="submit"
              loading={grantM.isPending}
              disabled={revokeM.isPending}
              icon={<UserAddOutlined />}
            >
              {t("dashboard.dashSettings.grantBtn")}
            </Button>
          </Form.Item>
        </div>
      </Form>

      <Typography.Title level={5}>{t("dashboard.dashSettings.grantedHeading")}</Typography.Title>
      <QueryErrorAlert error={permsQ.error} onRetry={() => permsQ.refetch()} />
      {permsQ.isLoading ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : perms.length === 0 ? (
        <EmptyState compact title={t("dashboard.dashSettings.nobodyGranted")} />
      ) : (
        <ul
          role="list"
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: token.borderRadiusLG,
            overflow: "hidden",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          {perms.map((perm, idx) => {
            const userLabel = perm.user_email ?? perm.user_id;
            const isRevokingThis =
              revokeM.isPending && revokeM.variables === perm.user_id;
            const isUpdatingThis =
              grantM.isPending && grantM.variables?.userId === perm.user_id;
            return (
              <li
                key={perm.user_id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderTop:
                    idx === 0 ? "none" : `1px solid ${token.colorBorderSecondary}`,
                  flexWrap: "wrap",
                  maxWidth: "100%",
                  boxSizing: "border-box",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                  <Typography.Text strong style={{ wordBreak: "break-word" }}>
                    {userLabel}
                  </Typography.Text>
                  <div>
                    <Tag
                      {...tagColorProps(perm.level === "edit" ? "blue" : "default", {
                        marginRight: 0,
                      })}
                    >
                      {perm.level === "edit"
                        ? t("dashboard.dashSettings.levelEdit")
                        : t("dashboard.dashSettings.levelView")}
                    </Tag>
                  </div>
                </div>
                <Space size={8} wrap>
                  <Segmented
                    value={perm.level}
                    size="small"
                    disabled={isMutating}
                    options={[
                      { value: "view", label: t("dashboard.dashSettings.levelView") },
                      { value: "edit", label: t("dashboard.dashSettings.levelEdit") },
                    ]}
                    onChange={(v) =>
                      grantM.mutate({
                        userId: perm.user_id,
                        level: v as "view" | "edit",
                      })
                    }
                  />
                  <Popconfirm
                    title={t("dashboard.dashSettings.revokeConfirm")}
                    onConfirm={() => revokeM.mutate(perm.user_id)}
                    okText={t("dashboard.dashSettings.revokeOk")}
                    cancelText={t("common.cancel")}
                    okButtonProps={{ danger: true }}
                    disabled={isMutating}
                  >
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      loading={isRevokingThis || isUpdatingThis}
                      disabled={isMutating && !isRevokingThis}
                      aria-label={t("dashboard.dashSettings.revokeAria", {
                        user: userLabel,
                      })}
                      style={{ minWidth: 28, minHeight: 28 }}
                    />
                  </Popconfirm>
                </Space>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
