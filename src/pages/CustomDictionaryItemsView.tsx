/**
 * Items view for a single custom (per-workspace) dictionary.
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
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createDictionaryItem,
  deleteCustomDictionary,
  deleteDictionaryItem,
  listDictionaryItems,
  updateCustomDictionary,
  updateDictionaryItem,
} from "@/api/customDictionaries";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import {
  ItemsTable,
  PermissionsModal,
  type ItemRow,
} from "@/pages/WorkspaceDictionaries";
import type {
  CustomDictionaryItemRead,
  CustomDictionaryRead,
} from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree, collectSelfAndDescendantIds, flattenTree } from "@/utils/tree";

export function CustomDictionaryItemsView({
  dict,
  onDictDeleted,
}: {
  dict: CustomDictionaryRead;
  onDictDeleted?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const tagColorProps = useTagColorProps();

  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CustomDictionaryItemRead | null>(null);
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
    mutationFn: ({
      id,
      ...rest
    }: {
      id: string;
      name?: string;
      description?: string | null;
      is_restricted?: boolean;
    }) => updateCustomDictionary(id, rest as any),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      setEditDrawerOpen(false);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteDictM = useMutation({
    mutationFn: deleteCustomDictionary,
    onSuccess: () => {
      notify.success(t("dictionaries.dictDeleted"));
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      onDictDeleted?.(dict.id);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const createItemM = useMutation({
    mutationFn: (payload: any) => createDictionaryItem(dict.id, payload),
    onSuccess: () => {
      notify.success(t("dictionaries.common.itemAddedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] });
      closeItemDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateItemM = useMutation({
    mutationFn: ({ id, ...rest }: any) => updateDictionaryItem(id, rest),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] });
      closeItemDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteItemM = useMutation({
    mutationFn: deleteDictionaryItem,
    onSuccess: () => {
      notify.success(t("dictionaries.common.deletedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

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

  const itemParentOptions = useMemo(() => {
    const data = itemsQ.data ?? [];
    const excluded = collectSelfAndDescendantIds(data, editingItem?.id);
    const flat = flattenTree(buildTree(data));
    return flat
      .filter((n) => n.item.is_group && !excluded.has(n.item.id))
      .map((n) => ({
        value: n.item.id,
        label: n.depth > 0 ? `${"—".repeat(n.depth)} ${n.item.name}` : n.item.name,
      }));
  }, [itemsQ.data, editingItem?.id]);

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
  const itemPending = createItemM.isPending || updateItemM.isPending;
  function submitItem(values: any) {
    if (itemPending) return;
    const payload: any = {
      code: values.code?.trim() ? values.code.trim() : null,
      name: values.name.trim(),
      description: values.description?.trim() ? values.description.trim() : null,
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
    if (updateDictM.isPending) return;
    updateDictM.mutate({
      id: dict.id,
      name: values.name.trim(),
      description: values.description?.trim() ? values.description.trim() : null,
      is_restricted: values.is_restricted,
    });
  }

  return (
    <>
      <Card
        size="small"
        styles={{ header: { padding: "10px 12px" } }}
        title={
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              width: "100%",
              whiteSpace: "normal",
            }}
          >
            <Space wrap size={6}>
              <Typography.Text strong>{dict.name}</Typography.Text>
              <Tag
                {...tagColorProps(
                  dict.kind === "hierarchical" ? "purple" : "blue",
                  { marginRight: 0 },
                )}
              >
                {dict.kind === "hierarchical"
                  ? t("dictionaries.workspaceDicts.kindHierarchical")
                  : t("dictionaries.workspaceDicts.kindLinear")}
              </Tag>
              <Tag style={{ marginRight: 0 }}>{t("dictionaries.customFullTag")}</Tag>
              {dict.is_restricted && (
                <Tooltip title={t("dictionaries.workspaceDicts.restrictedTooltip")}>
                  <Tag
                    {...tagColorProps("red", { marginRight: 0 })}
                    icon={<LockOutlined />}
                  >
                    {t("dictionaries.workspaceDicts.restrictedTag")}
                  </Tag>
                </Tooltip>
              )}
            </Space>
            <Space wrap size="small">
              <Tooltip title={t("common.refresh")}>
                <Button
                  size="small"
                  icon={<ReloadOutlined />}
                  loading={itemsQ.isFetching}
                  aria-label={t("common.refresh")}
                  onClick={() =>
                    qc.invalidateQueries({ queryKey: ["custom-dict-items", dict.id] })
                  }
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
              <Button size="small" icon={<EditOutlined />} onClick={openEditDict}>
                {t("dictionaries.workspaceDicts.dictBtn")}
              </Button>
              <Button
                size="small"
                icon={<LockOutlined />}
                onClick={() => setPermModalOpen(true)}
              >
                {t("dictionaries.workspaceDicts.permsBtn")}
              </Button>
              <Popconfirm
                title={t("dictionaries.workspaceDicts.deleteDictConfirmTitle")}
                description={t("dictionaries.workspaceDicts.deleteDictConfirmDesc")}
                onConfirm={() => deleteDictM.mutate(dict.id)}
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
                okButtonProps={{ danger: true }}
              >
                <Tooltip title={t("common.delete")}>
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={t("dictionaries.common.deleteAria", { name: dict.name })}
                    loading={deleteDictM.isPending}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                </Tooltip>
              </Popconfirm>
              <Button
                size="small"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => openCreateItem(null)}
              >
                {t("dictionaries.workspaceDicts.addElement")}
              </Button>
            </Space>
          </div>
        }
      >
        <QueryErrorAlert error={itemsQ.error} onRetry={() => itemsQ.refetch()} />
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
            ? t("dictionaries.common.editTitle", { name: editingItem.name })
            : dict.kind === "hierarchical"
              ? t("dictionaries.workspaceDicts.newElementOrGroupTitle")
              : t("dictionaries.workspaceDicts.newElementTitle")
        }
        open={itemDrawerOpen}
        onClose={() => { if (!itemPending) closeItemDrawer(); }}
        closable={!itemPending}
        rootClassName="mk-editor"
        size={520}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button disabled={itemPending} onClick={closeItemDrawer}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              loading={itemPending}
              onClick={() => itemForm.submit()}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={itemForm} layout="vertical" onFinish={submitItem}>
          <Form.Item
            name="code"
            label={t("dictionaries.workspaceDicts.codeOptional")}
          >
            <Input
              autoFocus
              placeholder={t("dictionaries.workspaceDicts.itemCodePlaceholder")}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, whitespace: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input
              placeholder={t("dictionaries.workspaceDicts.itemNamePlaceholder")}
            />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={2} />
          </Form.Item>
          {dict.kind === "hierarchical" && (
            <>
              <Form.Item
                name="parent_id"
                label={t("dictionaries.common.parentGroup")}
              >
                <Select
                  allowClear
                  placeholder={t("dictionaries.common.rootLevel")}
                  options={itemParentOptions}
                />
              </Form.Item>
              <Form.Item name="is_group" valuePropName="checked">
                <Checkbox>{t("dictionaries.workspaceDicts.isGroupCheckbox")}</Checkbox>
              </Form.Item>
            </>
          )}
          <Form.Item
            name="sort_order"
            label={t("dictionaries.common.sortOrder")}
          >
            <InputNumber style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Drawer>

      {/* Dictionary edit drawer */}
      <Drawer
        title={t("dictionaries.common.editTitle", { name: dict.name })}
        open={editDrawerOpen}
        onClose={() => { if (!updateDictM.isPending) setEditDrawerOpen(false); }}
        closable={!updateDictM.isPending}
        rootClassName="mk-editor"
        size={520}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button disabled={updateDictM.isPending} onClick={() => setEditDrawerOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="primary"
              loading={updateDictM.isPending}
              onClick={() => dictForm.submit()}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={dictForm} layout="vertical" onFinish={submitEditDict}>
          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, whitespace: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input autoFocus />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="is_restricted"
            valuePropName="checked"
            extra={t("dictionaries.workspaceDicts.restrictedExtra")}
          >
            <Checkbox>
              <LockOutlined /> {t("dictionaries.workspaceDicts.restrictedCheckbox")}
            </Checkbox>
          </Form.Item>
          <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
            <UnorderedListOutlined /> {t("dictionaries.workspaceDicts.readOnlyMetaCode")}{" "}
            <Typography.Text code>{dict.code}</Typography.Text>
            <br />
            <ApartmentOutlined /> {t("dictionaries.workspaceDicts.readOnlyMetaKind")}{" "}
            {dict.kind === "hierarchical"
              ? t("dictionaries.workspaceDicts.kindHierarchical")
              : t("dictionaries.workspaceDicts.kindLinear")}
          </Typography.Paragraph>
        </Form>
      </Drawer>

      {permModalOpen && (
        <PermissionsModal dict={dict} onClose={() => setPermModalOpen(false)} />
      )}
    </>
  );
}
