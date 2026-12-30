import {
  BellOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderAddOutlined,
  FolderOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  ColorPicker,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createNotificationType,
  deleteNotificationType,
  listNotificationTypes,
  updateNotificationType,
} from "@/api/notificationTypes";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { EN_NOTIFICATION_TYPE_OVERLAY } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { NotificationTypeRead } from "@/types";
import { resolveDynamicIcon } from "@/utils/dynamicIcons";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree, collectSelfAndDescendantIds, flattenTree } from "@/utils/tree";

interface TypeRow extends NotificationTypeRead {
  children?: TypeRow[];
  key: string;
}

const CYRILLIC_RE = /[А-Яа-яЁё]/;

const ICON_KEYS = [
  "Bell",
  "Mail",
  "Bug",
  "CheckCircle",
  "Warning",
  "InfoCircle",
  "Alert",
  "Notification",
  "Message",
  "ExclamationCircle",
  "Star",
  "Flag",
  "Tag",
  "Thunderbolt",
  "Fire",
  "Trophy",
  "Heart",
  "User",
  "Team",
] as const;

function renderIcon(name: string, color?: string) {
  const IconComp = resolveDynamicIcon(name, BellOutlined);
  return <IconComp style={{ color, fontSize: 16 }} />;
}

export function DictNotificationTypesTab() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const hasPerm = (p: string) => Boolean(me?.is_superuser || me?.permissions?.includes(p));
  const canCreate = hasPerm("dictionaries.create");
  const canEdit = hasPerm("dictionaries.edit");
  const canDelete = hasPerm("dictionaries.delete");
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationTypeRead | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [form] = Form.useForm();

  const typesQ = useQuery({ queryKey: ["notification-types"], queryFn: listNotificationTypes });

  const localizedTypes = useMemo<NotificationTypeRead[]>(() => {
    const raw = typesQ.data ?? [];
    if (!isEn) return raw;
    return raw.map((nt) => {
      const tr = EN_NOTIFICATION_TYPE_OVERLAY[nt.code];
      if (!tr) return nt;
      if (!nt.is_system && !CYRILLIC_RE.test(nt.name)) return nt;
      return {
        ...nt,
        name: tr.name,
        description:
          tr.description &&
          (!nt.description || nt.is_system || CYRILLIC_RE.test(nt.description))
            ? tr.description
            : nt.description,
      };
    });
  }, [isEn, typesQ.data]);

  const treeData = useMemo<TypeRow[]>(() => {
    if (localizedTypes.length === 0) return [];
    const tree = buildTree(localizedTypes);
    function toRow(node: any): TypeRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    return tree.map(toRow);
  }, [localizedTypes]);

  const parentOptions = useMemo(() => {
    if (localizedTypes.length === 0) return [];
    const excluded = collectSelfAndDescendantIds(localizedTypes, editing?.id);
    const flat = flattenTree(buildTree(localizedTypes));
    return flat
      .filter((n) => n.item.is_group && !excluded.has(n.item.id))
      .map((n) => ({
        value: n.item.id,
        label: "—".repeat(n.depth) + " " + n.item.name,
      }));
  }, [localizedTypes, editing?.id]);

  const iconOptions = useMemo(
    () =>
      ICON_KEYS.map((k) => {
        const label = t(`dictionaries.notificationsTab.icons.${k}`);
        return {
          value: k,
          searchText: `${label} ${k}`,
          label: (
            <Space>
              {renderIcon(k)}
              <span>{label}</span>
            </Space>
          ),
        };
      }),
    [t],
  );

  const createM = useMutation({
    mutationFn: createNotificationType,
    onSuccess: () => {
      notify.success(t("dictionaries.common.createdToast"));
      qc.invalidateQueries({ queryKey: ["notification-types"] });
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateM = useMutation({
    mutationFn: ({ id, ...rest }: any) => updateNotificationType(id, rest),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["notification-types"] });
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteM = useMutation({
    mutationFn: deleteNotificationType,
    onSuccess: () => {
      notify.success(t("dictionaries.common.deletedToast"));
      qc.invalidateQueries({ queryKey: ["notification-types"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  function openCreate(asGroup: boolean) {
    setEditing(null);
    setCreatingGroup(asGroup);
    form.resetFields();
    form.setFieldsValue({ color: "#888888", icon: "Bell" });
    setDrawerOpen(true);
  }

  function openEdit(nt: NotificationTypeRead) {
    const raw = (typesQ.data ?? []).find((r) => r.id === nt.id) ?? nt;
    setEditing(raw);
    setCreatingGroup(raw.is_group);
    form.setFieldsValue({
      code: raw.code,
      name: raw.name,
      description: raw.description ?? "",
      color: raw.color,
      icon: raw.icon,
      template: raw.template ?? "",
      parent_id: raw.parent_id,
    });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setEditing(null);
    setCreatingGroup(false);
    form.resetFields();
  }

  function handleSubmit(values: any) {
    const color = typeof values.color === "object" ? values.color.toHexString() : values.color;
    if (editing) {
      updateM.mutate({
        id: editing.id,
        name: values.name,
        description: values.description || null,
        color,
        icon: values.icon,
        template: values.template || null,
        parent_id: values.parent_id ?? null,
      });
    } else {
      createM.mutate({
        code: values.code,
        name: values.name,
        description: values.description || undefined,
        color,
        icon: values.icon,
        template: values.template || null,
        parent_id: values.parent_id ?? null,
        is_group: creatingGroup,
      });
    }
  }

  const sysBadgeText = t("dictionaries.common.systemShort", {
    defaultValue: isEn ? "Sys" : "Сист.",
  });
  const sysRecordTooltip = t("dictionaries.common.systemRecordTooltip", {
    defaultValue: isEn
      ? "System record — protected from deletion"
      : "Системная запись — защищена от удаления",
  });
  const sysDeleteDisabledTooltip = t("dictionaries.common.systemDeleteDisabledTooltip", {
    defaultValue: isEn
      ? "System records cannot be deleted"
      : "Системную запись нельзя удалить",
  });

  const columns: ColumnsType<TypeRow> = [
    {
      title: "",
      key: "icon",
      width: 44,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (_, rec) =>
        rec.is_group ? (
          <FolderOutlined style={{ color: token.colorPrimary }} />
        ) : (
          renderIcon(rec.icon, rec.color)
        ),
    },
    {
      title: t("dictionaries.common.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 190,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (name: string, rec: TypeRow) => (
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap", minWidth: 0 }}>
          <Typography.Text strong ellipsis={{ tooltip: name }} style={{ minWidth: 0 }}>
            {name}
          </Typography.Text>
          {rec.is_system && (
            <Tooltip title={sysRecordTooltip}>
              <Tag
                {...tagColorProps("orange", {
                  marginRight: 0,
                  flexShrink: 0,
                  fontSize: 10,
                  lineHeight: "16px",
                  paddingInline: 4,
                  whiteSpace: "nowrap",
                })}
              >
                {sysBadgeText}
              </Tag>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: t("dictionaries.common.code"),
      dataIndex: "code",
      key: "code",
      width: 140,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string) => (
        <Typography.Text
          code
          ellipsis={{ tooltip: v }}
          style={{ display: "block", maxWidth: "100%", fontSize: 11.5, whiteSpace: "nowrap" }}
        >
          {v}
        </Typography.Text>
      ),
    },
    {
      title: t("dictionaries.common.color"),
      dataIndex: "color",
      key: "color",
      width: 112,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string, rec: TypeRow) =>
        rec.is_group ? (
          "—"
        ) : (
          <Space size={5}>
            <span
              style={{
                display: "inline-block",
                width: 14,
                height: 14,
                borderRadius: 4,
                background: v,
                border: `1px solid ${token.colorBorderSecondary}`,
                flexShrink: 0,
              }}
            />
            <Tag
              {...tagColorProps(v, {
                marginRight: 0,
                fontSize: 10,
                paddingInline: 4,
                whiteSpace: "nowrap",
              })}
            >
              {v}
            </Tag>
          </Space>
        ),
    },
    {
      title: t("dictionaries.notificationsTab.templateCol"),
      dataIndex: "template",
      key: "template",
      minWidth: 200,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string | null) =>
        v ? (
          <Typography.Text
            code
            ellipsis={{ tooltip: v }}
            style={{ display: "block", maxWidth: "100%", fontSize: 11 }}
          >
            {v}
          </Typography.Text>
        ) : (
          <em>—</em>
        ),
    },
    ...(canEdit || canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 104,
            fixed: "right" as const,
            onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
            render: (_: unknown, rec: TypeRow) => (
              <Space size={4}>
                {canEdit && (
                  <Tooltip title={t("common.edit")}>
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      aria-label={t("dictionaries.common.editAria", { name: rec.name })}
                      onClick={() => openEdit(rec)}
                      style={{ minWidth: 28, minHeight: 28 }}
                    />
                  </Tooltip>
                )}
                {canDelete &&
                  (rec.is_system ? (
                    <Tooltip title={sysDeleteDisabledTooltip}>
                      <span style={{ display: "inline-flex" }}>
                        <Button
                          size="small"
                          danger
                          disabled
                          icon={<DeleteOutlined />}
                          aria-label={t("dictionaries.common.deleteAria", { name: rec.name })}
                          style={{ minWidth: 28, minHeight: 28 }}
                        />
                      </span>
                    </Tooltip>
                  ) : (
                    <Popconfirm
                      title={t("dictionaries.common.deleteConfirm")}
                      onConfirm={() => deleteM.mutate(rec.id)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                      okButtonProps={{ danger: true }}
                    >
                      <Tooltip title={t("common.delete")}>
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          aria-label={t("dictionaries.common.deleteAria", { name: rec.name })}
                          loading={deleteM.isPending && deleteM.variables === rec.id}
                          style={{ minWidth: 28, minHeight: 28 }}
                        />
                      </Tooltip>
                    </Popconfirm>
                  ))}
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <Space wrap style={{ width: "100%", justifyContent: "flex-end", marginBottom: 16 }}>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={typesQ.isFetching}
            onClick={() => qc.invalidateQueries({ queryKey: ["notification-types"] })}
          >
            {t("common.refresh")}
          </Button>
          {canCreate && (
            <>
              <Button icon={<FolderAddOutlined />} onClick={() => openCreate(true)}>
                {t("dictionaries.notificationsTab.createGroup")}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate(false)}>
                {t("dictionaries.notificationsTab.createType")}
              </Button>
            </>
          )}
        </Space>
      </Space>

      <QueryErrorAlert error={typesQ.error} onRetry={() => typesQ.refetch()} />

      <Table<TypeRow>
        rowKey="key"
        size="small"
        scroll={{ x: "max-content" }}
        columns={columns}
        dataSource={treeData}
        loading={typesQ.isLoading}
        pagination={false}
        expandable={{ defaultExpandAllRows: true }}
        locale={{
          emptyText: typesQ.isLoading ? undefined : (
            <EmptyState compact title={t("dictionaries.emptyList")} />
          ),
        }}
      />

      <Drawer
        rootClassName="mk-editor admin-editor"
        keyboard={!createM.isPending && !updateM.isPending}
        closable={!createM.isPending && !updateM.isPending}
        mask={{closable: !createM.isPending && !updateM.isPending}}
        title={
          editing
            ? t("dictionaries.common.editTitle", { name: editing.name })
            : creatingGroup
              ? t("dictionaries.notificationsTab.newGroupTitle")
              : t("dictionaries.notificationsTab.newTypeTitle")
        }
        open={drawerOpen}
        onClose={closeDrawer}
        size={530}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button disabled={createM.isPending || updateM.isPending} onClick={closeDrawer}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              loading={createM.isPending || updateM.isPending}
              onClick={() => form.submit()}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} scrollToFirstError={{focus:true}} disabled={createM.isPending || updateM.isPending}>
          {!editing && (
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
              <Input autoFocus placeholder="run_failed" />
            </Form.Item>
          )}

          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, whitespace: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input
              autoFocus={Boolean(editing)}
              placeholder={t("dictionaries.notificationsTab.namePlaceholder")}
            />
          </Form.Item>

          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={2} />
          </Form.Item>

          <Form.Item name="parent_id" label={t("dictionaries.common.parentGroup")}>
            <Select
              allowClear
              placeholder={t("dictionaries.common.rootLevel")}
              options={parentOptions}
            />
          </Form.Item>

          {!(creatingGroup || editing?.is_group) && (
            <>
              <Form.Item name="color" label={t("dictionaries.common.color")}>
                <ColorPicker showText format="hex" />
              </Form.Item>

              <Form.Item name="icon" label={t("dictionaries.common.icon")}>
                <Select
                  options={iconOptions}
                  showSearch={{
                    filterOption: (input, option) =>
                      String((option as any)?.searchText ?? option?.value ?? "")
                        .toLowerCase()
                        .includes(input.toLowerCase()),
                  }}
                />
              </Form.Item>

              <Form.Item
                name="template"
                label={t("dictionaries.notificationsTab.templateLabel")}
                extra={t("dictionaries.notificationsTab.templateExtra")}
              >
                <Input placeholder={t("dictionaries.notificationsTab.templatePlaceholder")} />
              </Form.Item>
            </>
          )}
        </Form>
      </Drawer>
    </>
  );
}
