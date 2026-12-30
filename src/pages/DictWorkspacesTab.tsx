import {
  DeleteOutlined,
  EditOutlined,
  FolderAddOutlined,
  FolderOutlined,
  InboxOutlined,
  PictureOutlined,
  PlusOutlined,
  ReloadOutlined,
  UndoOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Avatar,
  Button,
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
  Upload,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  adminListWorkspaces,
  archiveWorkspace,
  createWorkspace,
  deleteWorkspace,
  restoreWorkspace,
  updateWorkspace,
  uploadWorkspaceLogo,
  workspaceLogoUrl,
} from "@/api/workspaces";
import { AttributeValuesEditor } from "@/components/AttributeValuesEditor";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import type { WorkspaceRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree, collectSelfAndDescendantIds, flattenTree } from "@/utils/tree";

interface WsRow extends WorkspaceRead {
  children?: WsRow[];
  key: string;
}

export function DictWorkspacesTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { token } = theme.useToken();
  const me = useAuthStore((s) => s.user);
  const hasPerm = (p: string) => Boolean(me?.is_superuser || me?.permissions?.includes(p));
  const canCreate = hasPerm("dictionaries.create");
  const canEdit = hasPerm("dictionaries.edit");
  const canDelete = hasPerm("dictionaries.delete");
  const tagColorProps = useTagColorProps();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceRead | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [parentForNew, setParentForNew] = useState<string | null>(null);
  const [form] = Form.useForm();

  const wsQ = useQuery({ queryKey: ["admin-workspaces"], queryFn: adminListWorkspaces });

  const treeData = useMemo<WsRow[]>(() => {
    if (!wsQ.data) return [];
    const tree = buildTree(wsQ.data);
    function toRow(node: { item: WorkspaceRead; children: any[] }): WsRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    return tree.map(toRow);
  }, [wsQ.data]);

  const parentOptions = useMemo(() => {
    if (!wsQ.data) return [];
    const excluded = collectSelfAndDescendantIds(wsQ.data, editing?.id);
    const flat = flattenTree(buildTree(wsQ.data));
    return flat
      .filter((n) => n.item.is_group && !excluded.has(n.item.id))
      .map((n) => ({
        value: n.item.id,
        label: "—".repeat(n.depth) + " " + n.item.name,
      }));
  }, [wsQ.data, editing?.id]);

  const createM = useMutation({
    mutationFn: createWorkspace,
    onSuccess: () => {
      notify.success(t("dictionaries.workspacesTab.createdToast"));
      qc.invalidateQueries({ queryKey: ["admin-workspaces"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateM = useMutation({
    mutationFn: ({ id, ...rest }: { id: string; name?: string; description?: string }) =>
      updateWorkspace(id, rest),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["admin-workspaces"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const archiveM = useMutation({
    mutationFn: archiveWorkspace,
    onSuccess: () => {
      notify.success(t("dictionaries.workspacesTab.archivedToast"));
      qc.invalidateQueries({ queryKey: ["admin-workspaces"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const restoreM = useMutation({
    mutationFn: restoreWorkspace,
    onSuccess: () => {
      notify.success(t("dictionaries.workspacesTab.restoredToast"));
      qc.invalidateQueries({ queryKey: ["admin-workspaces"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const logoM = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadWorkspaceLogo(id, file),
    onSuccess: () => {
      notify.success(t("dictionaries.workspacesTab.logoUploadedToast"));
      qc.invalidateQueries({ queryKey: ["admin-workspaces"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteM = useMutation({
    mutationFn: deleteWorkspace,
    onSuccess: () => {
      notify.success(t("dictionaries.workspacesTab.deletedToast"));
      qc.invalidateQueries({ queryKey: ["admin-workspaces"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  function openCreate(asGroup: boolean, parentId: string | null = null) {
    setEditing(null);
    setCreatingGroup(asGroup);
    setParentForNew(parentId);
    form.resetFields();
    form.setFieldsValue({ parent_id: parentId });
    setDrawerOpen(true);
  }

  function openEdit(ws: WorkspaceRead) {
    setEditing(ws);
    setCreatingGroup(ws.is_group);
    setParentForNew(null);
    form.setFieldsValue({
      name: ws.name,
      code: ws.code,
      description: ws.description ?? "",
      parent_id: ws.parent_id,
    });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setEditing(null);
    setCreatingGroup(false);
    setParentForNew(null);
    form.resetFields();
  }

  function handleSubmit(values: any) {
    if (editing) {
      updateM.mutate({
        id: editing.id,
        name: values.name,
        description: values.description || null,
        parent_id: values.parent_id ?? null,
      } as any);
    } else {
      createM.mutate({
        code: values.code,
        name: values.name,
        description: values.description || undefined,
        parent_id: values.parent_id ?? parentForNew ?? null,
        is_group: creatingGroup,
      } as any);
    }
  }

  const columns: ColumnsType<WsRow> = [
    {
      title: t("dictionaries.workspacesTab.logoCol"),
      key: "logo",
      width: 56,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (_: unknown, rec: WsRow) => {
        if (rec.is_group) {
          return <FolderOutlined style={{ fontSize: 18, color: token.colorPrimary }} />;
        }
        const url = workspaceLogoUrl(rec.id, rec.logo_path);
        return url ? (
          <Avatar shape="square" size={28} src={url} alt={rec.name} />
        ) : (
          <Avatar shape="square" size={28} icon={<PictureOutlined />} />
        );
      },
    },
    {
      title: t("dictionaries.common.name"),
      dataIndex: "name",
      key: "name",
      width: 180,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (name: string, rec: WsRow) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            maxWidth: "calc(100% - 26px)",
            overflow: "hidden",
            verticalAlign: "middle",
          }}
        >
          <Typography.Text strong ellipsis={{ tooltip: name }} style={{ minWidth: 0 }}>
            {name}
          </Typography.Text>
          {rec.is_group && (
            <Tag
              {...tagColorProps("purple", {
                marginRight: 0,
                flexShrink: 0,
                fontSize: 10,
                lineHeight: "16px",
                paddingInline: 4,
              })}
            >
              {t("dictionaries.workspacesTab.groupTag")}
            </Tag>
          )}
          {rec.is_archived && (
            <Tag
              {...tagColorProps("orange", {
                marginRight: 0,
                flexShrink: 0,
                fontSize: 10,
                lineHeight: "16px",
                paddingInline: 4,
              })}
            >
              {t("dictionaries.workspacesTab.archiveTag")}
            </Tag>
          )}
        </span>
      ),
    },
    {
      title: t("dictionaries.common.code"),
      dataIndex: "code",
      key: "code",
      width: 112,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string) => (
        <Typography.Text
          code
          ellipsis={{ tooltip: v }}
          style={{ display: "block", maxWidth: "100%", fontSize: 12 }}
        >
          {v}
        </Typography.Text>
      ),
    },
    {
      title: t("dictionaries.common.description"),
      dataIndex: "description",
      key: "description",
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (desc: string | null | undefined) =>
        desc ? (
          <Typography.Text
            ellipsis={{ tooltip: desc }}
            style={{ display: "block", maxWidth: "100%" }}
          >
            {desc}
          </Typography.Text>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    {
      title: t("common.actions"),
      key: "actions",
      width: 142,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (_: unknown, rec: WsRow) => (
        <Space size={4}>
          {canCreate && rec.is_group && (
            <Tooltip title={t("dictionaries.common.addToGroupTooltip")}>
              <Button
                size="small"
                icon={<PlusOutlined />}
                aria-label={t("dictionaries.common.addChildAria", { name: rec.name })}
                onClick={() => openCreate(false, rec.id)}
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          )}
          {canEdit && !rec.is_archived && !rec.is_group && (
            <Upload
              accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
              showUploadList={false}
              beforeUpload={(file) => {
                logoM.mutate({ id: rec.id, file });
                return false;
              }}
            >
              <Tooltip title={t("dictionaries.workspacesTab.uploadLogoTooltip")}>
                <Button
                  size="small"
                  icon={<UploadOutlined />}
                  aria-label={`${t("dictionaries.workspacesTab.uploadLogoTooltip")}: ${rec.name}`}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            </Upload>
          )}
          {canEdit && !rec.is_archived && (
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
          {canEdit && !rec.is_archived && (
            <Popconfirm
              title={t("dictionaries.workspacesTab.archiveConfirm")}
              onConfirm={() => archiveM.mutate(rec.id)}
              okText={t("common.yes")}
              cancelText={t("common.no")}
              okButtonProps={{ danger: true }}
            >
              <Tooltip title={t("dictionaries.workspacesTab.archiveTooltip")}>
                <Button
                  size="small"
                  icon={<InboxOutlined />}
                  aria-label={`${t("dictionaries.workspacesTab.archiveTooltip")}: ${rec.name}`}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            </Popconfirm>
          )}
          {canEdit && rec.is_archived && (
            <Tooltip title={t("dictionaries.workspacesTab.restoreTooltip")}>
              <Button
                size="small"
                icon={<UndoOutlined />}
                aria-label={`${t("dictionaries.workspacesTab.restoreTooltip")}: ${rec.name}`}
                onClick={() => restoreM.mutate(rec.id)}
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          )}
          {canDelete && rec.is_archived && (
            <Popconfirm
              title={t("dictionaries.workspacesTab.deleteForeverConfirm")}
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
          )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <Space wrap style={{ width: "100%", justifyContent: "flex-end", marginBottom: 16 }}>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={wsQ.isFetching}
            onClick={() => qc.invalidateQueries({ queryKey: ["admin-workspaces"] })}
          >
            {t("common.refresh")}
          </Button>
          {canCreate && (
            <>
              <Button icon={<FolderAddOutlined />} onClick={() => openCreate(true)}>
                {t("dictionaries.workspacesTab.createGroup")}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate(false)}>
                {t("dictionaries.workspacesTab.createWorkspace")}
              </Button>
            </>
          )}
        </Space>
      </Space>

      <QueryErrorAlert error={wsQ.error} onRetry={() => wsQ.refetch()} />

      <Table<WsRow>
        rowKey="key"
        size="small"
        tableLayout="fixed"
        scroll={{ x: 640 }}
        columns={columns}
        dataSource={treeData}
        loading={wsQ.isLoading}
        pagination={false}
        expandable={{ defaultExpandAllRows: true }}
        locale={{
          emptyText: wsQ.isLoading ? undefined : (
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
              ? t("dictionaries.workspacesTab.newGroupTitle")
              : t("dictionaries.workspacesTab.newWorkspaceTitle")
        }
        placement="right"
        size={530}
        open={drawerOpen}
        onClose={closeDrawer}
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
              label={t("dictionaries.workspacesTab.codeLabel")}
              rules={[
                { required: true, message: t("dictionaries.common.requiredMsg") },
                {
                  pattern: /^[a-z][a-z0-9_-]*$/,
                  message: t("dictionaries.workspacesTab.codePatternMsg"),
                },
              ]}
            >
              <Input autoFocus placeholder={creatingGroup ? "qa-team" : "mobile-qa"} />
            </Form.Item>
          )}

          <Form.Item
            name="name"
            label={
              creatingGroup || editing?.is_group
                ? t("dictionaries.workspacesTab.groupNameLabel")
                : t("dictionaries.common.name")
            }
            rules={[{ required: true, whitespace: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input autoFocus={Boolean(editing)} />
          </Form.Item>

          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={3} />
          </Form.Item>

          <Form.Item name="parent_id" label={t("dictionaries.common.parentGroup")}>
            <Select
              allowClear
              placeholder={t("dictionaries.common.rootLevel")}
              options={parentOptions}
            />
          </Form.Item>
        </Form>

        {editing && !editing.is_group && (
          <>
            <Typography.Title level={5} style={{ marginTop: 24 }}>
              {t("dictionaries.workspacesTab.attrsHeading")}
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
              {t("dictionaries.workspacesTab.attrsAutoSave")}
            </Typography.Paragraph>
            <AttributeValuesEditor entityType="workspace" entityId={editing.id} />
          </>
        )}
      </Drawer>
    </>
  );
}
