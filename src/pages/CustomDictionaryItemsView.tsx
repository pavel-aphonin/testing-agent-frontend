/**
 * Items view for a single custom (per-workspace) dictionary.
 *
 * PER-124 single-layout Dictionaries page renders one of these inside
 * each per-dictionary tab. Compared to the old two-pane
 * ``WorkspaceDictionaries.tsx``, this component has no left column —
 * the dictionary itself is already picked by selecting the tab on
 * the Dictionaries page, so there's nothing left to pick here.
 */
import {
  ApartmentOutlined,
  DeleteOutlined,
  EditOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Checkbox,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useMemo, useState } from "react";

import {
  createDictionaryItem,
  deleteCustomDictionary,
  deleteDictionaryItem,
  listDictionaryItems,
  updateCustomDictionary,
  updateDictionaryItem,
} from "@/api/customDictionaries";
import type {
  CustomDictionaryItemRead,
  CustomDictionaryRead,
} from "@/types";
import { buildTree } from "@/utils/tree";
import { notify } from "@/utils/notify";

import {
  ItemsTable,
  PermissionsModal,
  type ItemRow,
} from "@/pages/WorkspaceDictionaries";

/** Items table + Drawer for create/edit + buttons to edit/delete the
 * dictionary itself. PermissionsModal opens from the title bar.
 */
export function CustomDictionaryItemsView({
  dict,
  onDictDeleted,
}: {
  /** The dictionary whose items we're showing. */
  dict: CustomDictionaryRead;
  /** Called after the dictionary itself is deleted so the parent can
   * unselect this tab. */
  onDictDeleted?: (id: string) => void;
}) {
  const qc = useQueryClient();

  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CustomDictionaryItemRead | null>(null);
  // parent_id of the item being created — only used for hierarchical
  // dictionaries when the user clicks "+" on a group row. The state
  // is hooked into the form's initial values, not displayed directly.
  const [, setParentItemId] = useState<string | null>(null);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [permModalOpen, setPermModalOpen] = useState(false);

  const [itemForm] = Form.useForm();
  const [dictForm] = Form.useForm();

  const itemsQ = useQuery({
    queryKey: ["custom-dict-items", dict.id],
    queryFn: () => listDictionaryItems(dict.id),
  });

  // ── Mutations ──────────────────────────────────────────────────────────
  const updateDictM = useMutation({
    mutationFn: ({ id, ...rest }: { id: string; name?: string; description?: string; is_restricted?: boolean }) =>
      updateCustomDictionary(id, rest),
    onSuccess: () => {
      notify.success("Сохранено");
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      setEditDrawerOpen(false);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const deleteDictM = useMutation({
    mutationFn: deleteCustomDictionary,
    onSuccess: () => {
      notify.success("Справочник удалён");
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      onDictDeleted?.(dict.id);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const createItemM = useMutation({
    mutationFn: (payload: any) => createDictionaryItem(dict.id, payload),
    onSuccess: () => {
      notify.success("Элемент добавлен");
      qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] });
      closeItemDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const updateItemM = useMutation({
    mutationFn: ({ id, ...rest }: any) => updateDictionaryItem(id, rest),
    onSuccess: () => {
      notify.success("Сохранено");
      qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] });
      closeItemDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const deleteItemM = useMutation({
    mutationFn: deleteDictionaryItem,
    onSuccess: () => {
      notify.success("Удалено");
      qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  // ── Tree builder for hierarchical kind ────────────────────────────────
  const itemsTree = useMemo<ItemRow[]>(() => {
    const data = itemsQ.data ?? [];
    if (dict.kind === "linear") {
      return data.map((it) => ({ ...it, key: it.id }));
    }
    const tree = buildTree(data);
    function toRow(node: any): ItemRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    return tree.map(toRow);
  }, [itemsQ.data, dict.kind]);

  // Parent options for the item form (only groups can be parents).
  const itemParentOptions = (itemsQ.data ?? [])
    .filter((it) => it.is_group)
    .map((it) => ({ value: it.id, label: it.name }));

  // ── Item drawer handlers ──────────────────────────────────────────────
  function openCreateItem(parentId: string | null = null) {
    setEditingItem(null);
    setParentItemId(parentId);
    itemForm.resetFields();
    itemForm.setFieldsValue({ parent_id: parentId, sort_order: 0, is_group: false });
    setItemDrawerOpen(true);
  }
  function openEditItem(item: CustomDictionaryItemRead) {
    setEditingItem(item);
    setParentItemId(null);
    itemForm.setFieldsValue({
      code: item.code ?? "",
      name: item.name,
      description: item.description ?? "",
      parent_id: item.parent_id,
      sort_order: item.sort_order,
      is_group: item.is_group,
    });
    setItemDrawerOpen(true);
  }
  function closeItemDrawer() {
    setItemDrawerOpen(false);
    setEditingItem(null);
    setParentItemId(null);
    itemForm.resetFields();
  }
  function submitItem(values: any) {
    const payload: any = {
      code: values.code || null,
      name: values.name,
      description: values.description || null,
      sort_order: values.sort_order ?? 0,
    };
    if (dict.kind === "hierarchical") {
      payload.parent_id = values.parent_id ?? null;
      payload.is_group = !!values.is_group;
    }
    if (editingItem) {
      updateItemM.mutate({ id: editingItem.id, ...payload });
    } else {
      createItemM.mutate(payload);
    }
  }

  // ── Dictionary edit handlers ──────────────────────────────────────────
  function openEditDict() {
    dictForm.setFieldsValue({
      name: dict.name,
      description: dict.description ?? "",
      is_restricted: dict.is_restricted,
    });
    setEditDrawerOpen(true);
  }
  function submitEditDict(values: any) {
    // ``description`` is optional on the backend side too — coerce
    // empty strings to undefined so the PUT clears the field rather
    // than storing an empty string.
    updateDictM.mutate({
      id: dict.id,
      name: values.name,
      description: values.description || undefined,
      is_restricted: values.is_restricted,
    });
  }

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <>
      <Card
        size="small"
        title={
          <Space>
            <Typography.Text strong>{dict.name}</Typography.Text>
            <Tag color={dict.kind === "hierarchical" ? "purple" : "blue"}>
              {dict.kind === "hierarchical" ? "Иерархический" : "Линейный"}
            </Tag>
            <Tag color="default">пользовательский</Tag>
            {dict.is_restricted && (
              <Tooltip title="Доступ ограничен">
                <Tag color="red" icon={<LockOutlined />}>ACL</Tag>
              </Tooltip>
            )}
          </Space>
        }
        extra={
          <Space size="small">
            <Tooltip title="Обновить">
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() =>
                  qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] })
                }
              />
            </Tooltip>
            <Button size="small" icon={<EditOutlined />} onClick={openEditDict}>
              Справочник
            </Button>
            <Button
              size="small"
              icon={<LockOutlined />}
              onClick={() => setPermModalOpen(true)}
            >
              Права
            </Button>
            <Popconfirm
              title="Удалить справочник?"
              description="Все элементы внутри будут удалены."
              onConfirm={() => deleteDictM.mutate(dict.id)}
              okText="Удалить"
              cancelText="Отмена"
              okButtonProps={{ danger: true }}
            >
              <Button size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openCreateItem(null)}
            >
              Добавить элемент
            </Button>
          </Space>
        }
      >
        <ItemsTable
          kind={dict.kind}
          items={itemsTree}
          loading={itemsQ.isLoading}
          onAddChild={openCreateItem}
          onEdit={openEditItem}
          onDelete={(id) => deleteItemM.mutate(id)}
        />
      </Card>

      {/* Item drawer */}
      <Drawer
        title={
          editingItem
            ? `Редактирование: ${editingItem.name}`
            : dict.kind === "hierarchical"
            ? "Новый элемент / группа"
            : "Новый элемент"
        }
        open={itemDrawerOpen}
        onClose={closeItemDrawer}
        width={480}
        extra={
          <Button
            type="primary"
            loading={createItemM.isPending || updateItemM.isPending}
            onClick={() => itemForm.submit()}
          >
            {editingItem ? "Сохранить" : "Создать"}
          </Button>
        }
      >
        <Form form={itemForm} layout="vertical" onFinish={submitItem}>
          <Form.Item name="code" label="Код (опционально)">
            <Input placeholder="msk" />
          </Form.Item>
          <Form.Item name="name" label="Название" rules={[{ required: true }]}>
            <Input placeholder="Москва" />
          </Form.Item>
          <Form.Item name="description" label="Описание">
            <Input.TextArea rows={2} />
          </Form.Item>
          {dict.kind === "hierarchical" && (
            <>
              <Form.Item name="parent_id" label="Родительская группа">
                <Select
                  allowClear
                  placeholder="Корневой уровень"
                  options={itemParentOptions}
                />
              </Form.Item>
              <Form.Item name="is_group" valuePropName="checked">
                <Checkbox>Это группа (контейнер для других элементов)</Checkbox>
              </Form.Item>
            </>
          )}
          <Form.Item name="sort_order" label="Порядок сортировки">
            <Input type="number" />
          </Form.Item>
        </Form>
      </Drawer>

      {/* Dictionary edit drawer */}
      <Drawer
        title={`Редактирование: ${dict.name}`}
        open={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        width={480}
        extra={
          <Button
            type="primary"
            loading={updateDictM.isPending}
            onClick={() => dictForm.submit()}
          >
            Сохранить
          </Button>
        }
      >
        <Form form={dictForm} layout="vertical" onFinish={submitEditDict}>
          <Form.Item name="name" label="Название" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Описание">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="is_restricted"
            valuePropName="checked"
            extra="Когда включено — доступ только тем, кому явно выдан"
          >
            <Checkbox>
              <LockOutlined /> Ограничить доступ (персональные права)
            </Checkbox>
          </Form.Item>
          {/* `code` and `kind` are intentionally read-only after creation:
              they shape the existing items' codes and tree layout, so
              changing them mid-flight would orphan rows. */}
          <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
            <UnorderedListOutlined /> Код: <Typography.Text code>{dict.code}</Typography.Text>
            <br />
            <ApartmentOutlined /> Тип: {dict.kind === "hierarchical" ? "Иерархический" : "Линейный"}
          </Typography.Paragraph>
        </Form>
      </Drawer>

      {permModalOpen && (
        <PermissionsModal dict={dict} onClose={() => setPermModalOpen(false)} />
      )}
    </>
  );
}
