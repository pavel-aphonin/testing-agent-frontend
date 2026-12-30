import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import {
  DeleteOutlined,
  EditOutlined,
  FolderAddOutlined,
  FolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  TagOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Checkbox,
  Drawer,
  Form,
  Input,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createRole,
  deleteRole,
  getPermissionsRegistry,
  listRoles,
  updateRole,
} from "@/api/roles";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { EN_ROLES_OVERLAY } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { PermissionsRegistry, RoleRead, SectionMeta } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree, collectSelfAndDescendantIds, flattenTree } from "@/utils/tree";

interface RoleRow extends RoleRead {
  children?: RoleRow[];
  key: string;
}

const CYRILLIC_RE = /[А-Яа-яЁё]/;

export function DictRolesTab() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage || i18n.language || "ru";
  const isEn = lang.toLowerCase().startsWith("en");
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const hasPerm = (p: string) => Boolean(me?.is_superuser || me?.permissions?.includes(p));
  const canCreate = hasPerm("dictionaries.create");
  const canEdit = hasPerm("dictionaries.edit");
  const canDelete = hasPerm("dictionaries.delete");
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleRead | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [parentForNew, setParentForNew] = useState<string | null>(null);
  const [form] = Form.useForm();

  const rolesQ = useQuery({ queryKey: ["roles"], queryFn: listRoles });
  const registryQ = useQuery({ queryKey: ["perm-registry"], queryFn: getPermissionsRegistry });

  const localizedRoles = useMemo<RoleRead[]>(() => {
    const raw = rolesQ.data ?? [];
    if (!isEn) return raw;
    return raw.map((r) => {
      const tr = EN_ROLES_OVERLAY[r.code];
      if (!tr) return r;
      if (!r.is_system && !CYRILLIC_RE.test(r.name)) return r;
      return {
        ...r,
        name: tr.name,
        description:
          tr.description && (!r.description || r.is_system || CYRILLIC_RE.test(r.description))
            ? tr.description
            : r.description,
      };
    });
  }, [isEn, rolesQ.data]);

  const [createdId, setCreatedId] = useState<string | null>(null);
  const treeData = useMemo<RoleRow[]>(() => {
    if (localizedRoles.length === 0) return [];
    const tree = buildTree(localizedRoles);
    function toRow(node: { item: RoleRead; children: any[] }): RoleRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    const rows = tree.map(toRow);
    // Keep the new entry and its parent group visible even in long directories.
    function bringToFront(siblings: RoleRow[]): boolean {
      const index = siblings.findIndex((row) =>
        row.id === createdId || (row.children && bringToFront(row.children)),
      );
      if (index > 0) siblings.unshift(...siblings.splice(index, 1));
      return index !== -1;
    }
    if (createdId) bringToFront(rows);
    return rows;
  }, [localizedRoles, createdId]);

  const [roleSearch, setRoleSearch] = useState("");
  const matchedRoles = useMemo(() => {
    const query = roleSearch.toLowerCase().trim();
    if (!query) return treeData;
    function filter(nodes: RoleRow[]): RoleRow[] {
      return nodes.flatMap((row) => {
        if ([row.name, row.description, row.code].some((part) => part?.toLowerCase().includes(query))) return [row];
        const children = filter(row.children || []);
        return children.length ? [{ ...row, children }] : [];
      });
    }
    return filter(treeData);
  }, [roleSearch, treeData]);

  const parentOptions = useMemo(() => {
    if (localizedRoles.length === 0) return [];
    const excluded = collectSelfAndDescendantIds(localizedRoles, editingRole?.id);
    const flat = flattenTree(buildTree(localizedRoles));
    return flat
      .filter((n) => n.item.is_group && !excluded.has(n.item.id))
      .map((n) => ({
        value: n.item.id,
        label: "—".repeat(n.depth) + " " + n.item.name,
      }));
  }, [localizedRoles, editingRole?.id]);

  const createM = useMutation({
    mutationFn: createRole,
    onSuccess: (role) => {
      setCreatedId(role.id);
      setRoleSearch("");
      notify.success(isEn ? "Role created" : "Роль создана");
      qc.invalidateQueries({ queryKey: ["roles"] });
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateM = useMutation({
    mutationFn: ({ id, ...rest }: { id: string } & Record<string, unknown>) =>
      updateRole(id, rest),
    onSuccess: () => {
      setCreatedId(null);
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["roles"] });
      closeDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteM = useMutation({
    mutationFn: deleteRole,
    onSuccess: () => {
      notify.success(t("dictionaries.common.deletedToast"));
      qc.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  function openCreate(asGroup: boolean, parentId: string | null = null) {
    setEditingRole(null);
    setCreatingGroup(asGroup);
    setParentForNew(parentId);
    form.resetFields();
    form.setFieldsValue({ permissions: [], parent_id: parentId });
    setDrawerOpen(true);
  }

  function openEdit(role: RoleRead) {
    const raw = (rolesQ.data ?? []).find((r) => r.id === role.id) ?? role;
    setEditingRole(raw);
    setCreatingGroup(raw.is_group);
    setParentForNew(null);
    form.setFieldsValue({
      name: raw.name,
      code: raw.code,
      description: raw.description ?? "",
      permissions: raw.permissions,
      parent_id: raw.parent_id,
    });
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setEditingRole(null);
    setCreatingGroup(false);
    setParentForNew(null);
    form.resetFields();
  }

  function handleSubmit(values: any) {
    const desc = values.description?.trim() ? values.description.trim() : null;
    if (editingRole) {
      updateM.mutate({
        id: editingRole.id,
        name: values.name,
        description: desc,
        permissions: editingRole.is_group ? [] : (values.permissions ?? []),
        parent_id: values.parent_id ?? null,
      });
    } else {
      createM.mutate({
        name: values.name,
        code: values.code,
        description: desc ?? undefined,
        permissions: creatingGroup ? [] : (values.permissions ?? []),
        parent_id: values.parent_id ?? parentForNew ?? null,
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

  const columns: DataTableColumn<RoleRow>[] = [
    {
      title: t("dictionaries.common.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 225,
      toggleable: false,

      render: (_value, rec) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            flexWrap: "wrap",
            maxWidth: "100%",
            gap: "3px 6px",
            verticalAlign: "middle",
          }}
        >
          {rec.is_group ? (
            <FolderOutlined style={{ color: token.colorPrimary, flexShrink: 0 }} />
          ) : (
            <TagOutlined style={{ color: token.colorTextSecondary, flexShrink: 0 }} />
          )}
          <Typography.Text strong style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.3 }}>
            {rec.name}
          </Typography.Text>
          {rec.id === createdId && (
            <Tag color="success" style={{ whiteSpace: "nowrap", flexShrink: 0, marginInlineEnd: 0 }}>
              {isEn ? "Added" : "Добавлено"}
            </Tag>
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
      width: 120,

      render: (_, rec) => (
        <Typography.Text
          code
          style={{
            display: "inline-block",
            whiteSpace: "nowrap",
            fontSize: 12,
          }}
        >
          {rec.code}
        </Typography.Text>
      ),
    },
    {
      title: t("dictionaries.rolesTab.permissionsCol"),
      dataIndex: "permissions",
      key: "perm_count",
      defaultVisible: false,
      width: 116,

      render: (_, rec) => (rec.is_group ? "—" : rec.permissions.length),
    },
    {
      title: t("dictionaries.common.description"),
      dataIndex: "description",
      key: "description",
      minWidth: 220,

      render: (_, rec) =>
        rec.description ? (
          <Typography.Text
            style={{ display: "block", whiteSpace: "normal", lineHeight: 1.35, fontSize: 12 }}
          >
            {rec.description}
          </Typography.Text>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    ...(canCreate || canEdit || canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 112,
            toggleable: false,

            render: (_: unknown, rec: RoleRow) => (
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
                    <ConfirmRemoval
                      name={rec.name}
                      title={t("dictionaries.common.deleteConfirm")}
                      onConfirm={() => deleteM.mutateAsync(rec.id)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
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
                    </ConfirmRemoval>
                  ))}
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="admin-role-tools">
        <h2 className="admin-section-name" style={{ margin: 0 }}>{t("dictionaries.tabs.roles")}</h2>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={rolesQ.isFetching}
            onClick={() => {
              setCreatedId(null);
              qc.invalidateQueries({ queryKey: ["roles"] });
            }}
          >
            {t("common.refresh")}
          </Button>
          {canCreate && (
            <>
              <Button icon={<FolderAddOutlined />} onClick={() => openCreate(true)}>
                {t("dictionaries.rolesTab.createGroup")}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate(false)}>
                {isEn ? "Add" : "Добавить"}
              </Button>
            </>
          )}
        </Space>
      </div>

      <QueryErrorAlert error={rolesQ.error} onRetry={() => rolesQ.refetch()} />

      <DataTable<RoleRow>
        tableKey="dict.roles"
        leftToolbar={
          <Input
            className="admin-list-search"
            type="search"
            prefix={<SearchOutlined />}
            allowClear
            value={roleSearch}
            onChange={(e) => setRoleSearch(e.target.value)}
            placeholder={isEn ? "Name or code" : "Название или код"}
            aria-label={isEn ? "Search roles" : "Поиск по ролям"}
          />
        }
        rowKey="key"
        size="small"
        scroll={{ x: 720 }}
        columns={columns}
        dataSource={matchedRoles}
        loading={rolesQ.isLoading}
        pagination={false}
        expandable={roleSearch.trim()
          ? { expandedRowKeys: localizedRoles.filter((r) => r.is_group).map((r) => r.id), showExpandColumn: false }
          : { defaultExpandAllRows: true }}
        locale={{
          emptyText: rolesQ.isLoading ? undefined : (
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
          editingRole
            ? t("dictionaries.common.editTitle", { name: editingRole.name })
            : creatingGroup
              ? t("dictionaries.rolesTab.newGroupTitle")
              : t("dictionaries.rolesTab.newRoleTitle")
        }
        placement="right"
        size={640}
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
          <Form.Item
            name="name"
            label={
              creatingGroup || editingRole?.is_group
                ? t("dictionaries.rolesTab.groupNameLabel")
                : t("dictionaries.rolesTab.roleNameLabel")
            }
            rules={[{ required: true, whitespace: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input
              autoFocus
              placeholder={
                creatingGroup
                  ? t("dictionaries.rolesTab.groupNamePlaceholder")
                  : t("dictionaries.rolesTab.roleNamePlaceholder")
              }
            />
          </Form.Item>

          {!editingRole && (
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
              <Input placeholder={creatingGroup ? "system_roles" : "qa_lead"} />
            </Form.Item>
          )}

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

          {!(creatingGroup || editingRole?.is_group) && (
            <>
              <Typography.Title level={5} style={{ marginTop: 16 }}>
                {t("dictionaries.rolesTab.permissionsHeading")}
              </Typography.Title>
              {registryQ.data && (
                <PermissionMatrixConnected
                  form={form}
                  registry={registryQ.data}
                  lang={lang}
                />
              )}
              <Form.Item name="permissions" hidden>
                <Input />
              </Form.Item>
            </>
          )}
        </Form>
      </Drawer>
    </>
  );
}

function PermissionMatrixConnected({
  form,
  registry,
  lang,
}: {
  form: ReturnType<typeof Form.useForm>[0];
  registry: PermissionsRegistry;
  lang: string;
}) {
  const watched = Form.useWatch("permissions", form);
  const value: string[] = Array.isArray(watched) ? watched : [];
  return (
    <PermissionMatrix
      registry={registry}
      lang={lang}
      value={value}
      onChange={(perms) => form.setFieldsValue({ permissions: perms })}
    />
  );
}

interface PermissionMatrixProps {
  registry: PermissionsRegistry;
  lang: string;
  value: string[];
  onChange: (perms: string[]) => void;
}

function PermissionMatrix({ registry, lang, value, onChange }: PermissionMatrixProps) {
  const { t } = useTranslation();
  const permsSet = useMemo(() => new Set(value), [value]);

  function toggle(perm: string, checked: boolean) {
    const next = new Set(permsSet);
    if (checked) next.add(perm);
    else next.delete(perm);
    onChange(Array.from(next).sort());
  }

  function toggleSection(section: SectionMeta, checked: boolean) {
    const next = new Set(permsSet);
    for (const perm of Object.keys(section.permissions)) {
      if (checked) next.add(perm);
      else next.delete(perm);
    }
    onChange(Array.from(next).sort());
  }

  function toggleAll(checked: boolean) {
    if (checked) {
      const all: string[] = [];
      for (const sec of Object.values(registry.sections)) {
        all.push(...Object.keys(sec.permissions));
      }
      onChange(all.sort());
    } else {
      onChange([]);
    }
  }

  const allPerms: string[] = [];
  for (const sec of Object.values(registry.sections)) {
    allPerms.push(...Object.keys(sec.permissions));
  }
  const allSelected = allPerms.every((p) => permsSet.has(p));

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Checkbox checked={allSelected} onChange={(e) => toggleAll(e.target.checked)}>
          <strong>{t("dictionaries.rolesTab.selectAll")}</strong>
        </Checkbox>
      </div>

      {Object.entries(registry.sections).map(([key, section]) => {
        const sectionPerms = Object.keys(section.permissions);
        const sectionAllChecked = sectionPerms.every((p) => permsSet.has(p));
        const sectionSomeChecked = sectionPerms.some((p) => permsSet.has(p));
        const sectionLabel = lang.toLowerCase().startsWith("en")
          ? section.label_en
          : section.label_ru;

        return (
          <Card
            key={key}
            size="small"
            style={{ marginBottom: 8 }}
            styles={{ body: { padding: "8px 12px" } }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <Checkbox
                checked={sectionAllChecked}
                indeterminate={sectionSomeChecked && !sectionAllChecked}
                onChange={(e) => toggleSection(section, e.target.checked)}
                style={{ minWidth: 160 }}
              >
                <strong>{sectionLabel}</strong>
              </Checkbox>

              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                {Object.entries(section.permissions).map(([perm, meta]) => {
                  const label = lang.toLowerCase().startsWith("en") ? meta.en : meta.ru;
                  return (
                    <Checkbox
                      key={perm}
                      checked={permsSet.has(perm)}
                      onChange={(e) => toggle(perm, e.target.checked)}
                    >
                      {label}
                    </Checkbox>
                  );
                })}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
