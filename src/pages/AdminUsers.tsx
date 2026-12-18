import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Alert,
  Button,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { listRoles } from "@/api/roles";
import {
  deleteAdminUser,
  listAdminUsers,
  updateAdminUser,
  type AdminUserUpdate,
} from "@/api/users";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { NewUserModal } from "@/components/NewUserModal";
import { PageHeader } from "@/components/PageHeader";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import type { AdminUser } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const BUILTIN_ROLE_CODES = new Set([
  "admin",
  "moderator",
  "tester",
  "viewer",
  "qa_engineer",
]);

/** Color for the role tag. System roles get dedicated colors; custom roles get cyan. */
function roleColor(code: string): string {
  switch (code) {
    case "viewer":
      return "default";
    case "tester":
    case "qa_engineer":
      return "blue";
    case "moderator":
      return "purple";
    case "admin":
      return "red";
    default:
      return "cyan";
  }
}

interface EditUserFormValues {
  role_id?: string;
  is_active: boolean;
  must_change_password: boolean;
  password?: string;
}

export function AdminUsers() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const queryClient = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const tagColorProps = useTagColorProps();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [search, setSearch] = useUrlParam("q", "", { replace: true });
  const [editForm] = Form.useForm<EditUserFormValues>();

  const hasPerm = (perm: string) =>
    Boolean(
      me?.is_superuser ||
        (me?.permissions ? me.permissions.includes(perm) : me?.role === "admin"),
    );
  const canCreate = hasPerm("users.create");
  const canEdit = hasPerm("users.edit");
  const canDelete = hasPerm("users.delete");

  const rolesQ = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles,
    staleTime: 60_000,
  });

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["admin-users"],
    queryFn: listAdminUsers,
  });

  const selectableRoles = useMemo(
    () => (rolesQ.data ?? []).filter((r) => !r.is_group),
    [rolesQ.data],
  );

  const formatRoleLabel = (code: string, dbName?: string | null): string => {
    if (isEn && BUILTIN_ROLE_CODES.has(code)) {
      return t(`roles.${code}`, { defaultValue: dbName || code });
    }
    return dbName || t(`roles.${code}`, { defaultValue: code });
  };

  const roleOptions = useMemo(
    () =>
      selectableRoles.map((r) => ({
        value: r.id,
        label: formatRoleLabel(r.code, r.name),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectableRoles, isEn, t],
  );

  const roleNameByCode = useMemo(
    () => new Map(selectableRoles.map((r) => [r.code, r.name])),
    [selectableRoles],
  );

  const resolveRoleLabel = (rec: AdminUser): string => {
    const code = rec.role_code || rec.role;
    return formatRoleLabel(code, roleNameByCode.get(code) || rec.role_name);
  };

  useEffect(() => {
    if (editingUser) {
      const matchedRoleId =
        editingUser.role_id ??
        selectableRoles.find(
          (r) => r.code === (editingUser.role_code || editingUser.role),
        )?.id;
      editForm.setFieldsValue({
        role_id: matchedRoleId ?? undefined,
        is_active: editingUser.is_active,
        must_change_password: editingUser.must_change_password,
        password: "",
      });
    }
  }, [editingUser, selectableRoles, editForm]);

  const updateMutation = useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: string;
      payload: AdminUserUpdate;
    }) => updateAdminUser(userId, payload),
    onSuccess: (updated) => {
      notify.success(t("adminUsers.saved"));
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      if (updated.id === me?.id) {
        queryClient.invalidateQueries({ queryKey: ["me"] });
      }
      setEditingUser(null);
      editForm.resetFields();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("adminUsers.saveFailed");
      notify.error(detail);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAdminUser,
    onSuccess: () => {
      notify.success(t("adminUsers.deleted"));
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("adminUsers.deleteFailed");
      notify.error(detail);
    },
  });

  const filteredUsers = useMemo(() => {
    const rows = data ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((u) => {
      const roleLabel = resolveRoleLabel(u).toLowerCase();
      const code = (u.role_code || u.role || "").toLowerCase();
      return (
        u.email.toLowerCase().includes(needle) ||
        roleLabel.includes(needle) ||
        code.includes(needle)
      );
    });
  }, [data, search, roleNameByCode, t]);

  const roleFilters = selectableRoles.map((r) => ({
    text: formatRoleLabel(r.code, r.name),
    value: r.code,
  }));

  const columns: DataTableColumn<AdminUser>[] = [
    {
      title: t("adminUsers.columns.email"),
      dataIndex: "email",
      key: "email",
      minWidth: 220,
      sorter: (a, b) => a.email.localeCompare(b.email),
      render: (val: unknown, rec: AdminUser) => (
        <Space size={6} wrap>
          <Typography.Text strong={rec.id === me?.id}>
            {String(val ?? "")}
          </Typography.Text>
          {rec.must_change_password && (
            <Tag {...tagColorProps("orange", { marginRight: 0, fontSize: 11 })}>
              {t("adminUsers.mustChangePasswordTag")}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t("adminUsers.columns.role"),
      key: "role",
      width: 190,
      minWidth: 150,
      filters: roleFilters.length > 0 ? roleFilters : undefined,
      onFilter: (v, r) => (r.role_code || r.role) === v,
      sorter: (a, b) => resolveRoleLabel(a).localeCompare(resolveRoleLabel(b)),
      render: (_: unknown, rec: AdminUser) => (
        <Tooltip
          title={t("adminUsers.permissionsCount", {
            count: rec.permissions?.length ?? 0,
          })}
        >
          <Tag
            {...tagColorProps(roleColor(rec.role_code || rec.role), {
              marginRight: 0,
            })}
          >
            {resolveRoleLabel(rec)}
          </Tag>
        </Tooltip>
      ),
    },
    {
      title: t("adminUsers.columns.active"),
      dataIndex: "is_active",
      key: "is_active",
      width: 110,
      filters: [
        { text: t("common.yes"), value: true },
        { text: t("common.no"), value: false },
      ],
      onFilter: (v, r) => r.is_active === v,
      render: (v) =>
        v ? (
          <Tag {...tagColorProps("green", { marginRight: 0 })}>
            {t("common.yes")}
          </Tag>
        ) : (
          <Tag style={{ marginRight: 0 }}>{t("common.no")}</Tag>
        ),
    },
    ...(canEdit || canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 100,
            fixed: "right" as const,
            toggleable: false,
            render: (_: unknown, record: AdminUser) => {
              const isSelf = record.id === me?.id;
              return (
                <Space size={4}>
                  {canEdit && (
                    <Tooltip title={t("common.edit")}>
                      <Button
                        type="text"
                        size="small"
                        icon={<EditOutlined />}
                        aria-label={`${t("adminUsers.editUser")}: ${record.email}`}
                        style={{ minWidth: 28, minHeight: 28 }}
                        onClick={() => setEditingUser(record)}
                      />
                    </Tooltip>
                  )}
                  {canDelete && (
                    <Popconfirm
                      title={t("adminUsers.deleteConfirm", {
                        email: record.email,
                      })}
                      onConfirm={() => deleteMutation.mutateAsync(record.id)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                      okButtonProps={{ danger: true }}
                      disabled={isSelf}
                    >
                      <Tooltip
                        title={
                          isSelf
                            ? t("adminUsers.cantDeleteSelf")
                            : t("common.delete")
                        }
                      >
                        <Button
                          danger
                          type="text"
                          size="small"
                          icon={<DeleteOutlined />}
                          disabled={isSelf}
                          aria-label={`${t("common.delete")}: ${record.email}`}
                          style={{ minWidth: 28, minHeight: 28 }}
                        />
                      </Tooltip>
                    </Popconfirm>
                  )}
                </Space>
              );
            },
          },
        ]
      : []),
  ];

  const isEditingSelf = Boolean(editingUser && editingUser.id === me?.id);

  const handleEditSubmit = (values: EditUserFormValues) => {
    if (!editingUser) return;
    const cleanPassword = (values.password ?? "").trim();
    const payload: AdminUserUpdate = {
      role_id: values.role_id ?? null,
      is_active: isEditingSelf ? true : values.is_active,
      must_change_password: cleanPassword
        ? true
        : values.must_change_password,
      ...(cleanPassword ? { password: cleanPassword } : {}),
    };
    updateMutation.mutate({ userId: editingUser.id, payload });
  };

  return (
    <>
      <PageHeader
        title={t("adminUsers.title")}
        subtitle={t("adminUsers.subtitle")}
        onRefresh={() =>
          queryClient.invalidateQueries({ queryKey: ["admin-users"] })
        }
        refreshLoading={isFetching && !isLoading}
        actions={
          canCreate ? (
            <Button
              type={
                !isLoading && filteredUsers.length === 0 && !search.trim()
                  ? "default"
                  : "primary"
              }
              icon={<PlusOutlined />}
              onClick={() => setModalOpen(true)}
            >
              {t("adminUsers.newUser")}
            </Button>
          ) : undefined
        }
      />

      <DataTable<AdminUser>
        tableKey="users"
        rowKey="id"
        columns={columns}
        dataSource={filteredUsers}
        loading={isLoading}
        error={error}
        onRetry={() => refetch()}
        pagination={{ pageSize: 20 }}
        scroll={{ x: "max-content" }}
        leftToolbar={
          <Input.Search
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onSearch={(val) => setSearch(val)}
            placeholder={t("adminUsers.searchPlaceholder")}
            aria-label={t("adminUsers.searchPlaceholder")}
            style={{ width: 300, maxWidth: "100%" }}
          />
        }
        locale={{
          emptyText: (
            <EmptyState
              icon={<TeamOutlined />}
              title={t("adminUsers.emptyTitle")}
              description={
                search.trim()
                  ? t("adminUsers.emptyFilteredDesc")
                  : t("adminUsers.emptyDesc")
              }
              primaryAction={
                search.trim() ? (
                  <Button onClick={() => setSearch("")}>
                    {t("adminUsers.resetSearch")}
                  </Button>
                ) : canCreate ? (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setModalOpen(true)}
                  >
                    {t("adminUsers.newUser")}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
      />

      <NewUserModal open={modalOpen} onClose={() => setModalOpen(false)} />

      <Drawer
        title={
          editingUser
            ? t("adminUsers.editTitle", { email: editingUser.email })
            : ""
        }
        open={Boolean(editingUser)}
        onClose={() => {
          setEditingUser(null);
          editForm.resetFields();
        }}
        size="min(460px, 100vw)"
        styles={{
          wrapper: { maxWidth: "100vw" },
          body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
        }}
        destroyOnHidden
        footer={
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              flexWrap: "wrap",
              gap: 8,
              width: "100%",
              maxWidth: "100%",
              boxSizing: "border-box",
            }}
          >
            <Button
              onClick={() => {
                setEditingUser(null);
                editForm.resetFields();
              }}
              disabled={updateMutation.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="primary"
              loading={updateMutation.isPending}
              onClick={() => editForm.submit()}
            >
              {t("common.save")}
            </Button>
          </div>
        }
      >
        {editingUser && (
          <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}>
            <Alert
              type="info"
              showIcon
              style={{
                marginBottom: 16,
                width: "100%",
                maxWidth: "100%",
                minWidth: 0,
                boxSizing: "border-box",
                wordBreak: "break-word",
              }}
              title={`${t("adminUsers.columns.email")}: ${editingUser.email}`}
            />
            <Form
              form={editForm}
              layout="vertical"
              onFinish={handleEditSubmit}
              style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}
            >
              <button
                type="submit"
                style={{ display: "none" }}
                tabIndex={-1}
                aria-hidden="true"
              />

              <Form.Item
                name="role_id"
                label={t("adminUsers.roleLabel")}
                style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}
                rules={[
                  {
                    required: true,
                    message: t("adminUsers.roleRequired"),
                  },
                ]}
              >
                <Select
                  style={{ width: "100%", maxWidth: "100%" }}
                  options={roleOptions}
                  loading={rolesQ.isLoading}
                  placeholder={t("adminUsers.rolePlaceholder")}
                />
              </Form.Item>

              <Form.Item
                name="is_active"
                label={t("adminUsers.activeLabel")}
                valuePropName="checked"
                style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}
                extra={
                  isEditingSelf
                    ? t("adminUsers.activeSelfHint")
                    : t("adminUsers.activeHint")
                }
              >
                <Switch
                  disabled={isEditingSelf}
                  aria-label={t("adminUsers.activeLabel")}
                />
              </Form.Item>

              <Form.Item
                name="must_change_password"
                label={t("adminUsers.mustChangePasswordLabel")}
                valuePropName="checked"
                style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}
              >
                <Switch aria-label={t("adminUsers.mustChangePasswordLabel")} />
              </Form.Item>

              <Form.Item
                name="password"
                label={t("adminUsers.newPasswordLabel")}
                extra={t("adminUsers.newPasswordHelp")}
                style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}
                rules={[
                  {
                    validator: (_, val) => {
                      const trimmed = typeof val === "string" ? val.trim() : "";
                      if (!trimmed || trimmed.length >= 8) {
                        return Promise.resolve();
                      }
                      return Promise.reject(
                        new Error(t("adminUsers.newPasswordMin")),
                      );
                    },
                  },
                ]}
              >
                <Input.Password
                  autoComplete="new-password"
                  placeholder={t("adminUsers.newPasswordPlaceholder")}
                  style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
                />
              </Form.Item>
            </Form>
          </div>
        )}
      </Drawer>
    </>
  );
}
