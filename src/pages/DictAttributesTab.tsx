import {
  DeleteOutlined,
  EditOutlined,
  FolderAddOutlined,
  FolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  TagOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Checkbox,
  DatePicker,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createAttribute,
  deleteAttribute,
  listAttributes,
  updateAttribute,
} from "@/api/attributes";
import { listCustomDictionaries } from "@/api/customDictionaries";
import { listMembers } from "@/api/workspaces";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { AttributeCreate, AttributeDataType, AttributeRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree, collectSelfAndDescendantIds, flattenTree } from "@/utils/tree";

interface AttrRow extends AttributeRead {
  children?: AttrRow[];
  key: string;
}

export function DictAttributesTab() {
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

  const invalidateAttributeQueries = () => {
    qc.invalidateQueries({ queryKey: ["attributes"] });
    qc.invalidateQueries({ queryKey: ["attributes-for"] });
    qc.invalidateQueries({ queryKey: ["run-attributes"] });
  };

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AttributeRead | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [parentForNew, setParentForNew] = useState<string | null>(null);
  const [form] = Form.useForm();

  const attrsQ = useQuery({ queryKey: ["attributes"], queryFn: () => listAttributes() });

  const treeData = useMemo<AttrRow[]>(() => {
    if (!attrsQ.data) return [];
    const tree = buildTree(attrsQ.data);
    function toRow(node: { item: AttributeRead; children: any[] }): AttrRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    return tree.map(toRow);
  }, [attrsQ.data]);

  const parentOptions = useMemo(() => {
    if (!attrsQ.data) return [];
    const excluded = collectSelfAndDescendantIds(attrsQ.data, editing?.id);
    const flat = flattenTree(buildTree(attrsQ.data));
    return flat
      .filter((n) => n.item.is_group && !excluded.has(n.item.id))
      .map((n) => ({
        value: n.item.id,
        label: "—".repeat(n.depth) + " " + n.item.name,
      }));
  }, [attrsQ.data, editing?.id]);

  const createM = useMutation({
    mutationFn: createAttribute,
    onSuccess: () => {
      notify.success(t("dictionaries.common.createdToast"));
      invalidateAttributeQueries();
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateM = useMutation({
    mutationFn: ({ id, ...rest }: { id: string } & Record<string, unknown>) =>
      updateAttribute(id, rest),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      invalidateAttributeQueries();
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteM = useMutation({
    mutationFn: deleteAttribute,
    onSuccess: () => {
      notify.success(t("dictionaries.common.deletedToast"));
      invalidateAttributeQueries();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  function openCreate(asGroup: boolean, parentId: string | null = null) {
    setEditing(null);
    setCreatingGroup(asGroup);
    setParentForNew(parentId);
    form.resetFields();
    form.setFieldsValue({
      data_type: "string",
      scope: "workspace",
      applies_to: "workspace",
      is_required: false,
      parent_id: parentId,
    });
    setDrawerOpen(true);
  }

  function openEdit(attr: AttributeRead) {
    setEditing(attr);
    setCreatingGroup(attr.is_group);
    setParentForNew(null);
    form.setFieldsValue({
      code: attr.code,
      name: attr.name,
      description: attr.description ?? "",
      data_type: attr.data_type,
      scope: attr.scope,
      applies_to: attr.applies_to,
      enum_values: Array.isArray(attr.enum_values)
        ? attr.enum_values.join(", ")
        : attr.enum_values,
      default_value:
        attr.data_type === "date" && typeof attr.default_value === "string"
          ? dayjs(attr.default_value)
          : attr.default_value,
      is_required: attr.is_required,
      source_dictionary_id: attr.source_dictionary_id,
      parent_id: attr.parent_id,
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
    const dt: AttributeDataType = values.data_type;
    const enumValues =
      dt === "enum"
        ? typeof values.enum_values === "string"
          ? values.enum_values
              .split(",")
              .map((s: string) => s.trim())
              .filter(Boolean)
          : values.enum_values
        : null;

    let defaultVal: unknown = values.default_value ?? null;
    if (
      dt === "date" &&
      defaultVal &&
      typeof defaultVal === "object" &&
      "toISOString" in defaultVal
    ) {
      defaultVal = (defaultVal as dayjs.Dayjs).toISOString();
    }

    const sourceDictId = dt === "enum" ? (values.source_dictionary_id ?? null) : null;
    const finalEnumValues = sourceDictId ? null : enumValues;

    if (editing) {
      updateM.mutate({
        id: editing.id,
        name: values.name,
        description: values.description || null,
        enum_values: finalEnumValues,
        default_value: defaultVal,
        is_required: !!values.is_required,
        source_dictionary_id: sourceDictId,
        parent_id: values.parent_id ?? null,
      });
    } else {
      const payload: AttributeCreate = {
        code: values.code,
        name: values.name,
        description: values.description || undefined,
        data_type: dt,
        enum_values: finalEnumValues,
        default_value: defaultVal,
        scope: values.scope,
        applies_to: values.applies_to,
        is_required: !!values.is_required,
        source_dictionary_id: sourceDictId,
        parent_id: values.parent_id ?? parentForNew ?? null,
        is_group: creatingGroup,
      };
      createM.mutate(payload);
    }
  }

  const getTypeLabel = (v: AttributeDataType) =>
    t(`dictionaries.attributesTab.types.${v}`, { defaultValue: v });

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

  const columns: ColumnsType<AttrRow> = [
    {
      title: t("dictionaries.common.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 200,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (name: string, rec: AttrRow) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            maxWidth: "calc(100% - 26px)",
            overflow: "hidden",
            verticalAlign: "middle",
          }}
        >
          {rec.is_group ? (
            <FolderOutlined style={{ color: token.colorPrimary, flexShrink: 0 }} />
          ) : (
            <TagOutlined style={{ color: token.colorTextSecondary, flexShrink: 0 }} />
          )}
          <Typography.Text strong ellipsis={{ tooltip: name }} style={{ minWidth: 0 }}>
            {name}
          </Typography.Text>
          {rec.is_required && !rec.is_group && (
            <Tooltip title={t("dictionaries.attributesTab.requiredTooltip")}>
              <Tag {...tagColorProps("red", { marginRight: 0, flexShrink: 0, whiteSpace: "nowrap" })}>
                *
              </Tag>
            </Tooltip>
          )}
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
        </span>
      ),
    },
    {
      title: t("dictionaries.common.code"),
      dataIndex: "code",
      key: "code",
      width: 132,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string) => (
        <Typography.Text
          code
          ellipsis={{ tooltip: v }}
          style={{ display: "block", maxWidth: "100%", fontSize: 12, whiteSpace: "nowrap" }}
        >
          {v}
        </Typography.Text>
      ),
    },
    {
      title: t("common.type"),
      dataIndex: "data_type",
      key: "data_type",
      width: 104,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: AttributeDataType, rec: AttrRow) =>
        rec.is_group ? (
          "—"
        ) : (
          <Tag style={{ marginRight: 0, whiteSpace: "nowrap" }}>{getTypeLabel(v)}</Tag>
        ),
    },
    {
      title: t("dictionaries.attributesTab.scopeCol"),
      dataIndex: "scope",
      key: "scope",
      width: 132,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string, rec: AttrRow) =>
        rec.is_group ? (
          "—"
        ) : (
          <Tag
            {...tagColorProps(v === "workspace" ? "blue" : "green", {
              marginRight: 0,
              whiteSpace: "nowrap",
            })}
          >
            {v === "workspace"
              ? t("dictionaries.attributesTab.scopeWorkspace")
              : t("dictionaries.attributesTab.scopeUser")}
          </Tag>
        ),
    },
    ...(canCreate || canEdit || canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 112,
            fixed: "right" as const,
            onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
            render: (_: unknown, rec: AttrRow) => (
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

  const dataTypeWatch = Form.useWatch("data_type", form);
  const sourceDictWatch = Form.useWatch("source_dictionary_id", form);
  const ws = useWorkspaceStore((s) => s.current);

  const membersQ = useQuery({
    queryKey: ["workspace-members-for-attr", ws?.id ?? "none"],
    queryFn: () => (ws ? listMembers(ws.id) : Promise.resolve([])),
    enabled: drawerOpen && dataTypeWatch === "member" && Boolean(ws),
  });

  const wsDictsQ = useQuery({
    queryKey: ["custom-dicts-for-attr", ws?.id ?? "none"],
    queryFn: () => (ws ? listCustomDictionaries(ws.id) : Promise.resolve([])),
    enabled: drawerOpen && dataTypeWatch === "enum" && Boolean(ws),
  });

  return (
    <>
      <Space wrap style={{ width: "100%", justifyContent: "flex-end", marginBottom: 16 }}>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={attrsQ.isFetching}
            onClick={invalidateAttributeQueries}
          >
            {t("common.refresh")}
          </Button>
          {canCreate && (
            <>
              <Button icon={<FolderAddOutlined />} onClick={() => openCreate(true)}>
                {t("dictionaries.attributesTab.createGroup")}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate(false)}>
                {t("dictionaries.attributesTab.createAttr")}
              </Button>
            </>
          )}
        </Space>
      </Space>

      <QueryErrorAlert error={attrsQ.error} onRetry={() => attrsQ.refetch()} />

      <Table<AttrRow>
        rowKey="key"
        size="small"
        scroll={{ x: "max-content" }}
        columns={columns}
        dataSource={treeData}
        loading={attrsQ.isLoading}
        pagination={false}
        expandable={{ defaultExpandAllRows: true }}
        locale={{
          emptyText: attrsQ.isLoading ? undefined : (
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
              ? t("dictionaries.attributesTab.newGroupTitle")
              : t("dictionaries.attributesTab.newAttrTitle")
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
              label={t("dictionaries.rolesTab.codeLabel")}
              rules={[
                { required: true, message: t("dictionaries.common.requiredMsg") },
                {
                  pattern: /^[a-z][a-z0-9_]*$/,
                  message: t("dictionaries.common.codePatternMsg"),
                },
              ]}
            >
              <Input autoFocus placeholder={creatingGroup ? "ui_settings" : "theme"} />
            </Form.Item>
          )}

          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, whitespace: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input autoFocus={Boolean(editing)} />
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
              <Form.Item
                name="data_type"
                label={t("dictionaries.attributesTab.dataTypeLabel")}
                rules={[{ required: true }]}
              >
                <Select
                  disabled={Boolean(editing)}
                  options={[
                    { value: "string", label: t("dictionaries.attributesTab.types.string") },
                    { value: "number", label: t("dictionaries.attributesTab.types.number") },
                    { value: "boolean", label: t("dictionaries.attributesTab.types.boolean") },
                    { value: "enum", label: t("dictionaries.attributesTab.types.enumLong") },
                    { value: "date", label: t("dictionaries.attributesTab.types.date") },
                    { value: "link", label: t("dictionaries.attributesTab.types.linkLong") },
                    { value: "member", label: t("dictionaries.attributesTab.types.memberLong") },
                  ]}
                />
              </Form.Item>

              {dataTypeWatch === "enum" && (
                <>
                  <Form.Item
                    name="source_dictionary_id"
                    label={t("dictionaries.attributesTab.sourceDictLabel")}
                    extra={t("dictionaries.attributesTab.sourceDictExtra")}
                  >
                    <Select
                      allowClear
                      placeholder={t("dictionaries.attributesTab.sourceDictPlaceholder")}
                      loading={wsDictsQ.isLoading}
                      options={(wsDictsQ.data ?? [])
                        .filter((d) => !d.is_group)
                        .map((d) => ({
                          value: d.id,
                          label: `${d.name} (${
                            d.kind === "linear"
                              ? t("dictionaries.workspaceDicts.kindLinear").toLowerCase()
                              : t("dictionaries.workspaceDicts.kindHierarchical").toLowerCase()
                          })`,
                        }))}
                    />
                  </Form.Item>
                  {!sourceDictWatch && (
                    <Form.Item
                      name="enum_values"
                      label={t("dictionaries.attributesTab.enumValuesLabel")}
                      extra={t("dictionaries.attributesTab.enumValuesExtra")}
                      rules={[
                        {
                          required: !sourceDictWatch,
                          message: t("dictionaries.common.requiredMsg"),
                        },
                      ]}
                    >
                      <Input placeholder={t("dictionaries.attributesTab.enumValuesPlaceholder")} />
                    </Form.Item>
                  )}
                </>
              )}

              <Form.Item
                name="default_value"
                label={t("dictionaries.attributesTab.defaultValueLabel")}
                valuePropName={dataTypeWatch === "boolean" ? "checked" : "value"}
              >
                {dataTypeWatch === "boolean" ? (
                  <Switch />
                ) : dataTypeWatch === "number" ? (
                  <InputNumber style={{ width: "100%" }} />
                ) : dataTypeWatch === "date" ? (
                  <DatePicker style={{ width: "100%" }} showTime />
                ) : dataTypeWatch === "link" ? (
                  <Input placeholder="https://example.com/..." />
                ) : dataTypeWatch === "member" ? (
                  <Select
                    allowClear
                    placeholder={t("dictionaries.attributesTab.selectMemberPlaceholder")}
                    options={(membersQ.data ?? []).map((m) => ({
                      value: m.user_id,
                      label: m.user_email,
                    }))}
                    showSearch={{
                      filterOption: (input, option) =>
                        String(option?.label ?? "")
                          .toLowerCase()
                          .includes(input.toLowerCase()),
                    }}
                  />
                ) : (
                  <Input />
                )}
              </Form.Item>

              <Form.Item
                name="is_required"
                valuePropName="checked"
                style={{ marginBottom: 16 }}
              >
                <Checkbox>{t("dictionaries.attributesTab.requiredTooltip")}</Checkbox>
              </Form.Item>

              <Form.Item
                name="scope"
                label={t("dictionaries.attributesTab.scopeLabel")}
                rules={[{ required: true }]}
              >
                <Select
                  disabled={Boolean(editing)}
                  options={[
                    {
                      value: "workspace",
                      label: t("dictionaries.attributesTab.scopeWorkspaceLong"),
                    },
                    {
                      value: "user",
                      label: t("dictionaries.attributesTab.scopeUserLong"),
                    },
                  ]}
                />
              </Form.Item>

              <Form.Item
                name="applies_to"
                label={t("dictionaries.attributesTab.appliesToLabel")}
                rules={[{ required: true }]}
              >
                <Select
                  disabled={Boolean(editing)}
                  options={[
                    {
                      value: "workspace",
                      label: t("dictionaries.attributesTab.appliesWorkspace"),
                    },
                    {
                      value: "user_workspace",
                      label: t("dictionaries.attributesTab.appliesMembership"),
                    },
                    {
                      value: "run",
                      label: t("dictionaries.attributesTab.appliesRun"),
                    },
                  ]}
                />
              </Form.Item>
            </>
          )}
        </Form>
      </Drawer>
    </>
  );
}
