import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SmileOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Popover,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { createRef, deleteRef, listRef, updateRef, type RefRow } from "@/api/reference";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { applySystemDictOverlay } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "select" | "switch" | "number" | "emoji";
  options?: { value: string; label: React.ReactNode }[];
  required?: boolean;
  width?: number;
  defaultValue?: unknown;
}

const EMOJI_RAW_GROUPS: Record<"ui" | "data" | "people" | "symbols", string[]> = {
  ui: [
    "🧩","🔌","⚡","📊","🛠️","🧰","🔧","⚙️","🎛️","🗂️","📁","📦","🧱","🪜","🎯","🧭",
    "🧪","🧬","🔬","🔭","📐","📏","📎","✂️","🖇️","🔗","🔑","🔒","🔓","🧿","🪞","🧲",
  ],
  data: [
    "📈","📉","📊","🗒️","📋","📝","📄","📃","🧾","📑","📒","📕","📗","📘","📙","📚",
    "🗃️","🗄️","🗓️","📅","📆","🔢","🔣","🔠","🔡","🔤","⏱️","⏳","🕰️","⏰","📡","🛰️",
  ],
  people: [
    "🤖","🧠","👤","👥","🫂","🗣️","💬","💭","📣","📢","🔔","🔕","✉️","📧","📨","📬",
    "📮","📞","📱","💻","🖥️","⌨️","🖱️","🖨️","💾","💿","📀","🎥","🎬","📷","📸","🎙️",
  ],
  symbols: [
    "✅","✔️","❎","❌","⭐","🌟","💎","🏆","🥇","🎖️","🏅","🎗️","🎫","🎟️","🎁","🎉",
    "🚀","🛸","🌐","🗺️","🧳","🧯","🚨","🛡️","⚔️","🔥","💡","🔋","🔌","🧿","♾️","✨",
  ],
};

function EmojiPicker({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (v: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { token } = theme.useToken();
  const pick = (e: string) => {
    onChange?.(e);
    setOpen(false);
  };
  const items = useMemo(
    () =>
      (Object.entries(EMOJI_RAW_GROUPS) as [keyof typeof EMOJI_RAW_GROUPS, string[]][]).map(
        ([groupKey, list]) => ({
          key: groupKey,
          label: t(`dictionaries.emojiPicker.groups.${groupKey}`),
          children: (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(8, 32px)",
                gap: 4,
                maxHeight: 200,
                overflowY: "auto",
                padding: 4,
              }}
            >
              {list.map((e, idx) => (
                <button
                  key={`${e}-${idx}`}
                  type="button"
                  aria-label={e}
                  onClick={() => pick(e)}
                  style={{
                    fontSize: 20,
                    lineHeight: "28px",
                    width: 32,
                    height: 32,
                    border: 0,
                    background: "transparent",
                    cursor: "pointer",
                    borderRadius: 6,
                    padding: 0,
                  }}
                  onMouseEnter={(ev) => (ev.currentTarget.style.background = token.colorFillAlter)}
                  onMouseLeave={(ev) => (ev.currentTarget.style.background = "transparent")}
                >
                  {e}
                </button>
              ))}
            </div>
          ),
        }),
      ),
    [t, token.colorFillAlter],
  );
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomLeft"
      content={<Tabs size="small" items={items} style={{ width: 310 }} />}
    >
      <Input
        value={value ?? ""}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={t("dictionaries.emojiPicker.placeholder")}
        aria-label={t("dictionaries.emojiPicker.placeholder")}
        suffix={
          <Tooltip title={t("dictionaries.emojiPicker.tooltip")}>
            <SmileOutlined style={{ color: token.colorTextSecondary, cursor: "pointer" }} />
          </Tooltip>
        }
        readOnly
        style={{ cursor: "pointer" }}
      />
    </Popover>
  );
}

interface Props {
  kind: string;
  tableKey: string;
  fields: FieldDef[];
  extraColumns?: DataTableColumn<RefRow>[];
  createLabel?: string;
  allowDeleteSystem?: boolean;
}

export function RefDictTab({
  kind,
  tableKey,
  fields,
  extraColumns = [],
  createLabel,
  allowDeleteSystem = false,
}: Props) {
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
  const tagColorProps = useTagColorProps();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<RefRow | null>(null);
  const [form] = Form.useForm();

  const resolvedCreateLabel = (createLabel || t("common.create")).replace(/^\+\s*/, "");

  const dataQ = useQuery({ queryKey: ["ref", kind], queryFn: () => listRef(kind) });

  const displayRows = useMemo(
    () => applySystemDictOverlay(kind, dataQ.data ?? [], isEn),
    [dataQ.data, isEn, kind],
  );

  const createM = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createRef(kind, payload),
    onSuccess: () => {
      notify.success(t("dictionaries.common.createdToast"));
      qc.invalidateQueries({ queryKey: ["ref", kind] });
      close();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });
  const updateM = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      updateRef(kind, id, payload),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["ref", kind] });
      close();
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

  function openCreate() {
    setEditing(null);
    form.resetFields();
    const defaults: Record<string, unknown> = { is_active: true };
    for (const f of fields) {
      if (f.defaultValue !== undefined) defaults[f.name] = f.defaultValue;
    }
    form.setFieldsValue(defaults);
    setDrawerOpen(true);
  }
  function openEdit(row: RefRow) {
    const rawRow = (dataQ.data ?? []).find((r) => r.id === row.id) ?? row;
    setEditing(rawRow);
    form.setFieldsValue(rawRow as any);
    setDrawerOpen(true);
  }
  function close() {
    setDrawerOpen(false);
    setEditing(null);
    form.resetFields();
  }

  function submit(values: Record<string, unknown>) {
    if (editing) {
      updateM.mutate({ id: editing.id, payload: values });
    } else {
      createM.mutate(values);
    }
  }

  const normalizedExtraColumns = extraColumns.map((col) => {
    if (col.key === "description" || col.dataIndex === "description") {
      return { ellipsis: { showTitle: true }, minWidth: 180, ...col };
    }
    if (col.key === "sort_order" || col.dataIndex === "sort_order") {
      return { width: 96, ...col };
    }
    return col;
  });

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

  const columns: DataTableColumn<RefRow>[] = [
    {
      title: t("dictionaries.common.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 180,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (v: unknown, rec: RefRow) => {
        const val = String(v ?? "");
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap", minWidth: 0 }}>
            {rec.color ? (
              <Tag
                {...tagColorProps(rec.color, {
                  marginRight: 0,
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                })}
              >
                {val}
              </Tag>
            ) : (
              <Typography.Text strong ellipsis={{ tooltip: val }} style={{ minWidth: 0 }}>
                {val}
              </Typography.Text>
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
          </div>
        );
      },
    },
    {
      title: t("dictionaries.common.code"),
      dataIndex: "code",
      key: "code",
      width: 132,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.code.localeCompare(b.code),
      render: (v: unknown) => {
        const val = String(v ?? "");
        return (
          <Typography.Text
            code
            ellipsis={{ tooltip: val }}
            style={{ display: "block", maxWidth: "100%", fontSize: 12, whiteSpace: "nowrap" }}
          >
            {val}
          </Typography.Text>
        );
      },
    },
    ...normalizedExtraColumns,
    {
      title: t("dictionaries.common.activeFem"),
      dataIndex: "is_active",
      key: "is_active",
      width: 96,
      filters: [
        { text: t("common.yes"), value: true as any },
        { text: t("common.no"), value: false as any },
      ],
      onFilter: (v, r) => r.is_active === v,
      render: (v: unknown) =>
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
            toggleable: false,
            render: (_: unknown, rec: RefRow) => {
              const isSystemLocked = Boolean(rec.is_system && !allowDeleteSystem);
              return (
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
                    (isSystemLocked ? (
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
              );
            },
          },
        ]
      : []),
  ];

  return (
    <>
      <DataTable<RefRow>
        tableKey={tableKey}
        rowKey="id"
        scroll={{ x: "max-content" }}
        size="small"
        columns={columns}
        dataSource={displayRows}
        loading={dataQ.isLoading}
        error={dataQ.error}
        onRetry={() => dataQ.refetch()}
        pagination={{ pageSize: 50 }}
        locale={{
          emptyText: dataQ.isLoading ? undefined : (
            <EmptyState
              compact
              title={t("dictionaries.emptyList")}
              primaryAction={
                canCreate ? (
                  <Button icon={<PlusOutlined />} onClick={openCreate}>
                    {resolvedCreateLabel}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
        toolbar={
          <Space wrap>
            <Button
              icon={<ReloadOutlined />}
              loading={dataQ.isFetching}
              aria-label={t("common.refresh")}
              onClick={() => qc.invalidateQueries({ queryKey: ["ref", kind] })}
            >
              {t("common.refresh")}
            </Button>
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                aria-label={resolvedCreateLabel}
                onClick={openCreate}
              >
                {resolvedCreateLabel}
              </Button>
            )}
          </Space>
        }
      />

      <Drawer
        title={
          editing
            ? t("dictionaries.common.editTitle", { name: editing.name })
            : resolvedCreateLabel
        }
        open={drawerOpen}
        onClose={close}
        size={480}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button onClick={close}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              onClick={() => form.submit()}
              loading={createM.isPending || updateM.isPending}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={submit}>
          {!editing && (
            <Form.Item
              name="code"
              label={t("dictionaries.common.code")}
              rules={[
                { required: true, message: t("dictionaries.common.requiredMsg") },
                {
                  pattern: /^[a-z0-9._-]+$/,
                  message: t("dictionaries.common.codeExtPatternMsg"),
                },
              ]}
            >
              <Input autoFocus />
            </Form.Item>
          )}
          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input autoFocus={Boolean(editing)} />
          </Form.Item>
          {fields.map((f) => (
            <Form.Item
              key={f.name}
              name={f.name}
              label={f.label}
              rules={
                f.required
                  ? [{ required: true, message: t("dictionaries.common.requiredMsg") }]
                  : []
              }
              valuePropName={f.type === "switch" ? "checked" : "value"}
            >
              {f.type === "select" ? (
                <Select options={f.options ?? []} />
              ) : f.type === "switch" ? (
                <Switch />
              ) : f.type === "number" ? (
                <InputNumber style={{ width: "100%" }} />
              ) : f.type === "emoji" ? (
                <EmojiPicker />
              ) : (
                <Input />
              )}
            </Form.Item>
          ))}
          <Form.Item
            name="is_active"
            label={t("dictionaries.common.activeFem")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
