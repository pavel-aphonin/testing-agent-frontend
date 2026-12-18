/**
 * Sortable reference-dictionary tab (PER-120) with both HTML5 drag-and-drop
 * and keyboard-accessible ↑/↓ reorder icon buttons.
 */
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  HolderOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createRef,
  deleteRef,
  listRef,
  reorderRef,
  updateRef,
  type RefRow,
} from "@/api/reference";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { applySystemDictOverlay } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface Props {
  kind: string;
  itemNoun: string;
  hint?: string;
}

export function DefectRefDictTab({ kind, itemNoun, hint }: Props) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const qc = useQueryClient();
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const me = useAuthStore((s) => s.user);
  const hasPerm = (p: string) => Boolean(me?.is_superuser || me?.permissions?.includes(p));
  const canCreate = hasPerm("dictionaries.create");
  const canEdit = hasPerm("dictionaries.edit");
  const canDelete = hasPerm("dictionaries.delete");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<RefRow | null>(null);
  const [form] = Form.useForm();

  const [localRows, setLocalRows] = useState<RefRow[]>([]);

  const listQ = useQuery({
    queryKey: ["ref", kind],
    queryFn: () => listRef(kind),
  });
  useEffect(() => {
    if (listQ.data) setLocalRows(listQ.data);
  }, [listQ.data]);

  const displayRows = useMemo(
    () => applySystemDictOverlay(kind, localRows, isEn),
    [isEn, kind, localRows],
  );

  const createM = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createRef(kind, payload),
    onSuccess: () => {
      notify.success(t("dictionaries.common.createdToast"));
      qc.invalidateQueries({ queryKey: ["ref", kind] });
      setDrawerOpen(false);
      form.resetFields();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateM = useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Record<string, unknown>) =>
      updateRef(kind, id, payload),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["ref", kind] });
      setDrawerOpen(false);
      setEditing(null);
      form.resetFields();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => deleteRef(kind, id),
    onSuccess: () => {
      notify.success(t("dictionaries.common.deletedToast"));
      qc.invalidateQueries({ queryKey: ["ref", kind] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const reorderM = useMutation({
    mutationFn: (ids: string[]) => reorderRef(kind, ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ref", kind] }),
    onError: (e: any) => {
      notify.error(e?.response?.data?.detail ?? t("dictionaries.defectRef.reorderFailed"));
      if (listQ.data) setLocalRows(listQ.data);
    },
  });

  // ── Drag-and-drop + keyboard reorder handlers ────────────────────────────
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  function onRowDragStart(e: React.DragEvent<HTMLTableRowElement>, idx: number) {
    setDragIndex(idx);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(idx));
  }
  function onRowDragOver(e: React.DragEvent<HTMLTableRowElement>) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }
  function onRowDrop(e: React.DragEvent<HTMLTableRowElement>, dropIdx: number) {
    e.preventDefault();
    const src = dragIndex;
    setDragIndex(null);
    if (src === null || src === dropIdx) return;
    const next = [...localRows];
    const [moved] = next.splice(src, 1);
    next.splice(dropIdx, 0, moved);
    setLocalRows(next);
    reorderM.mutate(next.map((r) => r.id));
  }

  const moveRowByDelta = useCallback(
    (idx: number, delta: -1 | 1) => {
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= localRows.length) return;
      const next = [...localRows];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      setLocalRows(next);
      reorderM.mutate(next.map((r) => r.id));
    },
    [localRows, reorderM],
  );

  // ── Drawer handlers ──────────────────────────────────────────────────────
  function openCreate() {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      is_active: true,
      color: "#8c8c8c",
      description: "",
    });
    setDrawerOpen(true);
  }
  const openEdit = useCallback(
    (row: RefRow) => {
      const raw = localRows.find((r) => r.id === row.id) ?? row;
      setEditing(raw);
      form.setFieldsValue({
        code: raw.code,
        name: raw.name,
        color: raw.color ?? "#8c8c8c",
        description: raw.description ?? "",
        is_active: raw.is_active,
      });
      setDrawerOpen(true);
    },
    [form, localRows],
  );
  function closeDrawer() {
    setDrawerOpen(false);
    setEditing(null);
    form.resetFields();
  }
  function submit(values: any) {
    if (editing) {
      const { code: _omit, ...payload } = values;
      updateM.mutate({ id: editing.id, ...payload });
    } else {
      createM.mutate(values);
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
  const createBtnLabel = t("dictionaries.defectRef.createBtn", { noun: itemNoun }).replace(
    /^\+\s*/,
    "",
  );

  const columns: ColumnsType<RefRow> = useMemo(
    () => [
      ...(canEdit
        ? [
            {
              title: "",
              key: "drag",
              width: 76,
              onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
              render: (_: unknown, rec: RefRow, idx: number) => (
                <Space size={2} style={{ alignItems: "center" }}>
                  <Tooltip title={t("dictionaries.defectRef.dragTooltip")}>
                    <HolderOutlined
                      style={{ cursor: "grab", color: token.colorTextTertiary, paddingInline: 2 }}
                    />
                  </Tooltip>
                  <Tooltip title={t("dictionaries.common.moveUpAria", { name: rec.name })}>
                    <Button
                      type="text"
                      size="small"
                      icon={<ArrowUpOutlined style={{ fontSize: 11 }} />}
                      disabled={idx === 0 || reorderM.isPending}
                      aria-label={t("dictionaries.common.moveUpAria", { name: rec.name })}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveRowByDelta(idx, -1);
                      }}
                      style={{ width: 22, height: 22, padding: 0 }}
                    />
                  </Tooltip>
                  <Tooltip title={t("dictionaries.common.moveDownAria", { name: rec.name })}>
                    <Button
                      type="text"
                      size="small"
                      icon={<ArrowDownOutlined style={{ fontSize: 11 }} />}
                      disabled={idx === displayRows.length - 1 || reorderM.isPending}
                      aria-label={t("dictionaries.common.moveDownAria", { name: rec.name })}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveRowByDelta(idx, 1);
                      }}
                      style={{ width: 22, height: 22, padding: 0 }}
                    />
                  </Tooltip>
                </Space>
              ),
            },
          ]
        : []),
      {
        title: t("dictionaries.common.name"),
        dataIndex: "name",
        key: "name",
        minWidth: 180,
        onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
        render: (name: string, rec) => (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap", minWidth: 0 }}>
            <Tag
              {...tagColorProps(rec.color ?? "default", {
                marginRight: 0,
                whiteSpace: "nowrap",
              })}
            >
              {name}
            </Tag>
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
        title: t("dictionaries.common.alias"),
        dataIndex: "code",
        key: "code",
        width: 128,
        onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
        render: (v: string) => (
          <Typography.Text
            code
            style={{
              display: "inline-block",
              whiteSpace: "nowrap",
              fontSize: 11.5,
            }}
          >
            {v}
          </Typography.Text>
        ),
      },
      {
        title: t("dictionaries.common.color"),
        dataIndex: "color",
        key: "color",
        width: 64,
        onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
        render: (v: string) => (
          <Tooltip title={v ?? "#8c8c8c"}>
            <span
              style={{
                display: "inline-block",
                width: 18,
                height: 18,
                borderRadius: 4,
                background: v ?? "#8c8c8c",
                border: `1px solid ${token.colorBorderSecondary}`,
                verticalAlign: "middle",
              }}
            />
          </Tooltip>
        ),
      },
      {
        title: t("dictionaries.common.description"),
        dataIndex: "description",
        key: "description",
        minWidth: 220,
        onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
        render: (desc: string | null | undefined) =>
          desc ? (
            <Typography.Text
              style={{
                display: "block",
                whiteSpace: "normal",
                wordBreak: "normal",
                overflowWrap: "normal",
                lineHeight: 1.35,
                fontSize: 12,
              }}
            >
              {desc}
            </Typography.Text>
          ) : (
            <Typography.Text type="secondary">—</Typography.Text>
          ),
      },
      {
        title: t("dictionaries.common.activeMasc"),
        dataIndex: "is_active",
        key: "is_active",
        width: 88,
        onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
        render: (v: boolean) =>
          v ? (
            <Tag {...tagColorProps("green", { marginRight: 0, whiteSpace: "nowrap" })}>
              {t("common.yes")}
            </Tag>
          ) : (
            <Tag style={{ marginRight: 0, whiteSpace: "nowrap" }}>{t("common.no")}</Tag>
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
              render: (_: unknown, rec: RefRow) => (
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
    ],
    [
      canDelete,
      canEdit,
      deleteM,
      displayRows.length,
      moveRowByDelta,
      openEdit,
      reorderM.isPending,
      sysBadgeText,
      sysDeleteDisabledTooltip,
      sysRecordTooltip,
      t,
      tagColorProps,
      token.colorBorderSecondary,
      token.colorTextTertiary,
    ],
  );

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 12,
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          {hint && (
            <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
              {hint}
            </Typography.Paragraph>
          )}
        </div>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={listQ.isFetching}
            aria-label={t("common.refresh")}
            onClick={() => qc.invalidateQueries({ queryKey: ["ref", kind] })}
          >
            {t("common.refresh")}
          </Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              {createBtnLabel}
            </Button>
          )}
        </Space>
      </div>

      <QueryErrorAlert error={listQ.error} onRetry={() => listQ.refetch()} />

      <Table<RefRow>
        rowKey="id"
        scroll={{ x: "max-content" }}
        columns={columns}
        dataSource={displayRows}
        loading={listQ.isLoading}
        pagination={false}
        size="small"
        locale={{
          emptyText: listQ.isLoading ? undefined : (
            <EmptyState
              compact
              title={t("dictionaries.emptyList")}
              primaryAction={
                canCreate ? (
                  <Button icon={<PlusOutlined />} onClick={openCreate}>
                    {createBtnLabel}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
        onRow={
          canEdit
            ? (_rec, index) => ({
                draggable: true,
                onDragStart: (e) => onRowDragStart(e, index ?? 0),
                onDragOver: onRowDragOver,
                onDrop: (e) => onRowDrop(e, index ?? 0),
                style: { cursor: "move" },
              })
            : undefined
        }
      />

      <Drawer
        title={
          editing
            ? t("dictionaries.common.editTitle", { name: editing.name })
            : t("dictionaries.defectRef.newTitle", { noun: itemNoun.toLowerCase() })
        }
        open={drawerOpen}
        onClose={closeDrawer}
        size={520}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button onClick={closeDrawer}>{t("common.cancel")}</Button>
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
        <Form form={form} layout="vertical" onFinish={submit}>
          <Form.Item
            name="code"
            label={t("dictionaries.common.symbolicCode")}
            extra={t("dictionaries.defectRef.codeExtra")}
            rules={[
              { required: true, message: t("dictionaries.common.requiredMsg") },
              {
                pattern: /^[a-z][a-z0-9_]*$/,
                message: t("dictionaries.defectRef.codePatternMsg"),
              },
            ]}
          >
            <Input placeholder="critical" disabled={!!editing} autoFocus={!editing} />
          </Form.Item>
          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input autoFocus={!!editing} />
          </Form.Item>
          <Form.Item
            name="color"
            label={t("dictionaries.common.color")}
            extra={t("dictionaries.defectRef.hexExtra")}
            rules={[
              {
                pattern: /^#[0-9a-fA-F]{6}$/,
                message: t("dictionaries.defectRef.hexPatternMsg"),
              },
            ]}
          >
            <Input placeholder="#ff4d4f" type="color" style={{ width: 80, padding: 2 }} />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea
              rows={3}
              placeholder={t("dictionaries.defectRef.descPlaceholder")}
              showCount
              maxLength={500}
            />
          </Form.Item>
          <Form.Item
            name="is_active"
            label={t("dictionaries.common.activeMasc")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
