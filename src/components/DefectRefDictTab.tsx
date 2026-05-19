/**
 * Sortable reference-dictionary tab (PER-120).
 *
 * Used for two system dictionaries that share the same shape and
 * call for drag-and-drop reordering: defect priorities and defect
 * severities. Both render a Table whose rows can be dragged to
 * change ``sort_order`` on the server.
 *
 * The drag-and-drop uses HTML5 dragstart/dragover/drop directly so
 * we don't add another dependency (@dnd-kit, react-sortable-hoc,
 * etc.) just for this one feature.
 */
import {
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
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useState } from "react";

import {
  createRef,
  deleteRef,
  listRef,
  reorderRef,
  updateRef,
  type RefRow,
} from "@/api/reference";
import { notify } from "@/utils/notify";

interface Props {
  /** Backend reference kind: ``defect-priorities`` or ``defect-severities``. */
  kind: string;
  /** Singular noun for the create button label and Drawer title. */
  itemNoun: string;
  /** Page subtitle / hint text under the title chip. */
  hint?: string;
}

export function DefectRefDictTab({ kind, itemNoun, hint }: Props) {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<RefRow | null>(null);
  const [form] = Form.useForm();

  // Local snapshot of the rows for optimistic drag-and-drop. We
  // mutate ``localRows`` immediately on drop and then PUT the new
  // order to the backend; on success react-query refetches and
  // overwrites this. Keeps the UI snappy during drag.
  const [localRows, setLocalRows] = useState<RefRow[]>([]);

  const listQ = useQuery({
    queryKey: ["ref", kind],
    queryFn: () => listRef(kind),
  });
  useEffect(() => {
    if (listQ.data) setLocalRows(listQ.data);
  }, [listQ.data]);

  const createM = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createRef(kind, payload),
    onSuccess: () => {
      notify.success("Создано");
      qc.invalidateQueries({ queryKey: ["ref", kind] });
      setDrawerOpen(false);
      form.resetFields();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const updateM = useMutation({
    mutationFn: ({ id, ...payload }: { id: string } & Record<string, unknown>) =>
      updateRef(kind, id, payload),
    onSuccess: () => {
      notify.success("Сохранено");
      qc.invalidateQueries({ queryKey: ["ref", kind] });
      setDrawerOpen(false);
      setEditing(null);
      form.resetFields();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => deleteRef(kind, id),
    onSuccess: () => {
      notify.success("Удалено");
      qc.invalidateQueries({ queryKey: ["ref", kind] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const reorderM = useMutation({
    mutationFn: (ids: string[]) => reorderRef(kind, ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ref", kind] }),
    onError: (e: any) => {
      notify.error(e?.response?.data?.detail ?? "Не удалось переставить");
      // Roll back optimistic state.
      if (listQ.data) setLocalRows(listQ.data);
    },
  });

  // ── Drag-and-drop handlers ───────────────────────────────────────────────
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  function onRowDragStart(e: React.DragEvent<HTMLTableRowElement>, idx: number) {
    setDragIndex(idx);
    // Firefox requires some dataTransfer payload to begin a drag.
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
  function openEdit(row: RefRow) {
    setEditing(row);
    form.setFieldsValue({
      code: row.code,
      name: row.name,
      color: row.color ?? "#8c8c8c",
      description: row.description ?? "",
      is_active: row.is_active,
    });
    setDrawerOpen(true);
  }
  function submit(values: any) {
    if (editing) {
      // ``code`` is immutable post-creation — it's the alias other
      // systems may reference. Drop it from the PATCH payload so we
      // don't silently break those callers.
      const { code: _omit, ...payload } = values;
      updateM.mutate({ id: editing.id, ...payload });
    } else {
      createM.mutate(values);
    }
  }

  const columns: ColumnsType<RefRow> = useMemo(
    () => [
      {
        title: "",
        key: "drag",
        width: 32,
        render: () => (
          <Tooltip title="Перетащить, чтобы изменить порядок">
            <HolderOutlined style={{ cursor: "grab", color: "#999" }} />
          </Tooltip>
        ),
      },
      {
        title: "Название",
        dataIndex: "name",
        key: "name",
        render: (name: string, rec) => (
          <Space>
            <Tag color={rec.color ?? "default"} style={{ marginRight: 0 }}>
              {name}
            </Tag>
          </Space>
        ),
      },
      {
        title: "Алиас",
        dataIndex: "code",
        key: "code",
        width: 160,
        render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
      },
      {
        title: "Цвет",
        dataIndex: "color",
        key: "color",
        width: 110,
        render: (v: string) => (
          <Space size={6}>
            <span
              style={{
                display: "inline-block",
                width: 16,
                height: 16,
                borderRadius: 4,
                background: v ?? "#8c8c8c",
                border: "1px solid #444",
              }}
            />
            <Typography.Text code>{v}</Typography.Text>
          </Space>
        ),
      },
      {
        title: "Описание",
        dataIndex: "description",
        key: "description",
        ellipsis: true,
      },
      {
        title: "Активен",
        dataIndex: "is_active",
        key: "is_active",
        width: 100,
        render: (v: boolean) =>
          v ? <Tag color="green">да</Tag> : <Tag>нет</Tag>,
      },
      {
        title: "Действия",
        key: "actions",
        width: 110,
        render: (_: unknown, rec) => (
          <Space size="small">
            <Tooltip title="Редактировать">
              <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(rec)} />
            </Tooltip>
            <Popconfirm
              title="Удалить?"
              onConfirm={() => deleteM.mutate(rec.id)}
              okText="Удалить"
              cancelText="Отмена"
              okButtonProps={{ danger: true }}
            >
              <Button size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [deleteM],
  );

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
          gap: 12,
        }}
      >
        <div>
          {hint && (
            <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
              {hint}
            </Typography.Paragraph>
          )}
        </div>
        <Space size="small">
          <Tooltip title="Обновить">
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={() => qc.invalidateQueries({ queryKey: ["ref", kind] })}
            />
          </Tooltip>
          <Button size="small" type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Создать {itemNoun}
          </Button>
        </Space>
      </div>

      <Table<RefRow>
        rowKey="id"
        columns={columns}
        dataSource={localRows}
        loading={listQ.isLoading}
        pagination={false}
        size="small"
        onRow={(_rec, index) => ({
          draggable: true,
          onDragStart: (e) => onRowDragStart(e, index ?? 0),
          onDragOver: onRowDragOver,
          onDrop: (e) => onRowDrop(e, index ?? 0),
          style: { cursor: "move" },
        })}
      />

      <Drawer
        title={editing ? `Редактирование: ${editing.name}` : `Новый ${itemNoun.toLowerCase()}`}
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditing(null);
        }}
        width={520}
        extra={
          <Button
            type="primary"
            loading={createM.isPending || updateM.isPending}
            onClick={() => form.submit()}
          >
            {editing ? "Сохранить" : "Создать"}
          </Button>
        }
      >
        <Form form={form} layout="vertical" onFinish={submit}>
          <Form.Item
            name="code"
            label="Алиас (ASCII)"
            extra="Используется во внешних интеграциях и API. Меняется только при создании."
            rules={[
              { required: true, message: "Обязательно" },
              {
                pattern: /^[a-z][a-z0-9_]*$/,
                message: "Только a-z, 0-9, _ (начало — буква)",
              },
            ]}
          >
            <Input placeholder="urgent" disabled={!!editing} />
          </Form.Item>
          <Form.Item name="name" label="Название" rules={[{ required: true }]}>
            <Input placeholder="Срочный" />
          </Form.Item>
          <Form.Item
            name="color"
            label="Цвет"
            extra="Hex-код, начинается с #"
            rules={[{ pattern: /^#[0-9a-fA-F]{6}$/, message: "Формат #RRGGBB" }]}
          >
            <Input placeholder="#ff4d4f" type="color" style={{ width: 80, padding: 2 }} />
          </Form.Item>
          <Form.Item name="description" label="Описание">
            <Input.TextArea
              rows={3}
              placeholder="Когда выбирать этот уровень…"
              showCount
              maxLength={500}
            />
          </Form.Item>
          <Form.Item name="is_active" label="Активен" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
