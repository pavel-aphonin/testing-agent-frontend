import {
  ApartmentOutlined,
  DeleteOutlined,
  EditOutlined,
  FolderOutlined,
  LockOutlined,
  PlusOutlined,
  SearchOutlined,
  TagOutlined,
  UnorderedListOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Drawer,
  Form,
  Grid,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Skeleton,
  Space,
  Switch,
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
  createCustomDictionary,
  createDictionaryItem,
  deleteCustomDictionary,
  deleteDictionaryItem,
  listCustomDictionaries,
  listDictionaryItems,
  listDictionaryPermissions,
  removeDictionaryPermission,
  updateCustomDictionary,
  updateDictionaryItem,
  upsertDictionaryPermission,
} from "@/api/customDictionaries";
import { listMembers } from "@/api/workspaces";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useUrlParam } from "@/hooks/useUrlState";
import { useWorkspaceStore } from "@/store/workspace";
import type {
  CustomDictionaryItemRead,
  CustomDictionaryRead,
} from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree, collectSelfAndDescendantIds, flattenTree } from "@/utils/tree";

interface DictRow extends CustomDictionaryRead {
  children?: DictRow[];
  key: string;
}
export interface ItemRow extends CustomDictionaryItemRead {
  children?: ItemRow[];
  key: string;
}

export function WorkspaceDictionaries() {
  const { t } = useTranslation();
  const ws = useWorkspaceStore((s) => s.current);
  const qc = useQueryClient();
  const tagColorProps = useTagColorProps();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const isCompactNav = !screens.xl;

  const [selectedDictParam, setSelectedDictParam] = useUrlParam("dict", "");
  const selectedDictId = selectedDictParam || null;
  const setSelectedDictId = (nextId: string | null) => setSelectedDictParam(nextId ?? "");

  const [dictSearch, setDictSearch] = useUrlParam("q", "");
  const [dictDrawerOpen, setDictDrawerOpen] = useState(false);
  const [editingDict, setEditingDict] = useState<CustomDictionaryRead | null>(null);
  const [permModalDict, setPermModalDict] = useState<CustomDictionaryRead | null>(null);

  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CustomDictionaryItemRead | null>(null);
  const [, setParentItemId] = useState<string | null>(null);

  const [dictForm] = Form.useForm();
  const [itemForm] = Form.useForm();

  const dictsQ = useQuery({
    queryKey: ["custom-dicts", ws?.id ?? "none"],
    queryFn: () => (ws ? listCustomDictionaries(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const selectedDict = (dictsQ.data ?? []).find((d) => d.id === selectedDictId) ?? null;

  const itemsQ = useQuery({
    queryKey: ["custom-dict-items", selectedDictId ?? "none"],
    queryFn: () => (selectedDictId ? listDictionaryItems(selectedDictId) : Promise.resolve([])),
    enabled: Boolean(selectedDictId),
  });

  // ── Mutations ──────────────────────────────────────────────────────────
  const createDictM = useMutation({
    mutationFn: createCustomDictionary,
    onSuccess: (d) => {
      notify.success(t("dictionaries.dictCreated"));
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      setSelectedDictId(d.id);
      closeDictDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateDictM = useMutation({
    mutationFn: ({ id, ...rest }: any) => updateCustomDictionary(id, rest),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      closeDictDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteDictM = useMutation({
    mutationFn: deleteCustomDictionary,
    onSuccess: () => {
      notify.success(t("dictionaries.dictDeleted"));
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      setSelectedDictId(null);
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const createItemM = useMutation({
    mutationFn: ({ dictId, ...payload }: any) => createDictionaryItem(dictId, payload),
    onSuccess: () => {
      notify.success(t("dictionaries.common.itemAddedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dict-items"] });
      closeItemDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const updateItemM = useMutation({
    mutationFn: ({ id, ...rest }: any) => updateDictionaryItem(id, rest),
    onSuccess: () => {
      notify.success(t("dictionaries.common.savedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dict-items"] });
      closeItemDrawer();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteItemM = useMutation({
    mutationFn: deleteDictionaryItem,
    onSuccess: () => {
      notify.success(t("dictionaries.common.deletedToast"));
      qc.invalidateQueries({ queryKey: ["custom-dict-items"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  // ── Tree builders ──────────────────────────────────────────────────────
  const dictTree = useMemo<DictRow[]>(() => {
    if (!dictsQ.data) return [];
    const q = dictSearch.trim().toLowerCase();
    const source = q
      ? dictsQ.data.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.code.toLowerCase().includes(q),
        )
      : dictsQ.data;
    const tree = buildTree(source);
    function toRow(node: any): DictRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    return tree.map(toRow);
  }, [dictsQ.data, dictSearch]);

  const itemsTree = useMemo<ItemRow[]>(() => {
    if (!itemsQ.data || !selectedDict) return [];
    if (selectedDict.kind === "linear") {
      return itemsQ.data.map((it) => ({ ...it, key: it.id }));
    }
    const tree = buildTree(itemsQ.data);
    function toRow(node: any): ItemRow {
      return {
        ...node.item,
        key: node.item.id,
        children: node.children.length > 0 ? node.children.map(toRow) : undefined,
      };
    }
    return tree.map(toRow);
  }, [itemsQ.data, selectedDict]);

  // ── Handlers ───────────────────────────────────────────────────────────
  function openCreateDict() {
    setEditingDict(null);
    dictForm.resetFields();
    dictForm.setFieldsValue({ kind: "linear", is_restricted: false });
    setDictDrawerOpen(true);
  }
  function openEditDict(d: CustomDictionaryRead) {
    setEditingDict(d);
    dictForm.setFieldsValue({
      code: d.code,
      name: d.name,
      description: d.description ?? "",
      kind: d.kind,
      is_restricted: d.is_restricted,
    });
    setDictDrawerOpen(true);
  }
  function closeDictDrawer() {
    setDictDrawerOpen(false);
    setEditingDict(null);
    dictForm.resetFields();
  }

  function submitDict(values: any) {
    if (!ws) return;
    const desc = values.description?.trim() ? values.description.trim() : null;
    if (editingDict) {
      updateDictM.mutate({
        id: editingDict.id,
        name: values.name,
        description: desc,
        is_restricted: values.is_restricted,
      });
    } else {
      createDictM.mutate({
        workspace_id: ws.id,
        code: values.code,
        name: values.name,
        description: desc ?? undefined,
        kind: values.kind,
        is_restricted: values.is_restricted,
      });
    }
  }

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
    if (!selectedDict) return;
    const payload: any = {
      code: values.code?.trim() ? values.code.trim() : null,
      name: values.name,
      description: values.description?.trim() ? values.description.trim() : null,
      sort_order: values.sort_order ?? 0,
    };
    if (selectedDict.kind === "hierarchical") {
      payload.parent_id = values.parent_id ?? null;
      payload.is_group = !!values.is_group;
    }
    if (editingItem) {
      updateItemM.mutate({ id: editingItem.id, ...payload });
    } else {
      createItemM.mutate({ dictId: selectedDict.id, ...payload });
    }
  }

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

  const flatSelectableDicts = useMemo(() => {
    const flat = flattenTree(buildTree(dictsQ.data ?? [])).filter((n) => !n.item.is_group);
    const q = dictSearch.trim().toLowerCase();
    return q
      ? flat.filter(
          (n) =>
            n.item.name.toLowerCase().includes(q) ||
            n.item.code.toLowerCase().includes(q),
        )
      : flat;
  }, [dictsQ.data, dictSearch]);

  const compactSelectOptions = useMemo(() => {
    const toOpt = (n: (typeof flatSelectableDicts)[number]) => ({
      value: n.item.id,
      searchText: `${n.item.name} ${n.item.code}`,
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {n.item.kind === "hierarchical" ? <ApartmentOutlined /> : <UnorderedListOutlined />}
          <span>{n.depth > 0 ? `${"—".repeat(n.depth)} ${n.item.name}` : n.item.name}</span>
          {n.item.is_restricted && <LockOutlined style={{ color: token.colorError }} />}
        </span>
      ),
    });
    const linear = flatSelectableDicts.filter((n) => n.item.kind === "linear").map(toOpt);
    const hier = flatSelectableDicts.filter((n) => n.item.kind === "hierarchical").map(toOpt);
    const groups: { label: string; options: ReturnType<typeof toOpt>[] }[] = [];
    if (linear.length > 0) {
      groups.push({
        label: t("dictionaries.workspaceDicts.groupLinear", { count: linear.length }),
        options: linear,
      });
    }
    if (hier.length > 0) {
      groups.push({
        label: t("dictionaries.workspaceDicts.groupHierarchical", { count: hier.length }),
        options: hier,
      });
    }
    return groups;
  }, [flatSelectableDicts, t, token.colorError]);

  const handleRefreshAll = () => {
    dictsQ.refetch();
    if (selectedDictId) itemsQ.refetch();
  };

  if (!ws) {
    return <Alert type="info" title={t("dictionaries.selectWorkspaceToast")} showIcon />;
  }

  // Strip any leading "+ " from translations so icon={<PlusOutlined />} never renders "+ + Создать справочник"
  const createDictLabel = t("dictionaries.workspaceDicts.createCta").replace(/^\+\s*/, "");
  const addElementLabel = t("dictionaries.workspaceDicts.addElement").replace(/^\+\s*/, "");

  return (
    <>
      <PageHeader
        title={t("dictionaries.workspaceDicts.title")}
        subtitle={t("dictionaries.workspaceDicts.subtitle")}
        onRefresh={handleRefreshAll}
        refreshLoading={dictsQ.isFetching || itemsQ.isFetching}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateDict}>
            {createDictLabel}
          </Button>
        }
      />

      <QueryErrorAlert error={dictsQ.error} onRetry={() => dictsQ.refetch()} />

      <div
        style={{
          display: "flex",
          flexDirection: isCompactNav ? "column" : "row",
          gap: 16,
          alignItems: isCompactNav ? "stretch" : "flex-start",
        }}
      >
        {isCompactNav ? (
          <Card
            size="small"
            title={
              <Space size={6}>
                <span>{t("dictionaries.title")}</span>
                <Badge count={flatSelectableDicts.length} showZero color={token.colorPrimary} />
              </Space>
            }
            style={{ width: "100%" }}
          >
            {dictsQ.isLoading ? (
              <Skeleton active paragraph={{ rows: 2 }} />
            ) : (dictsQ.data?.length ?? 0) === 0 ? (
              <EmptyState
                compact
                title={t("dictionaries.workspaceDicts.emptyDictsTitle")}
                description={t("dictionaries.workspaceDicts.emptyDictsDesc")}
                primaryAction={
                  <Button icon={<PlusOutlined />} onClick={openCreateDict}>
                    {createDictLabel}
                  </Button>
                }
              />
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <Input
                  allowClear
                  prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
                  placeholder={t("dictionaries.searchPlaceholder")}
                  aria-label={t("dictionaries.searchAria")}
                  value={dictSearch}
                  onChange={(e) => setDictSearch(e.target.value)}
                  style={{ flex: "1 1 170px", minWidth: 140 }}
                />
                <Select
                  allowClear
                  value={selectedDictId ?? undefined}
                  onChange={(val) => setSelectedDictId(val ?? null)}
                  placeholder={t("dictionaries.selectPlaceholder")}
                  aria-label={t("dictionaries.selectAria")}
                  options={compactSelectOptions}
                  showSearch={{
                    filterOption: (input, option) =>
                      String((option as any)?.searchText ?? "")
                        .toLowerCase()
                        .includes(input.toLowerCase()),
                  }}
                  labelRender={({ value }) => {
                    const found = (dictsQ.data ?? []).find((d) => d.id === String(value));
                    return found ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {found.kind === "hierarchical" ? (
                          <ApartmentOutlined />
                        ) : (
                          <UnorderedListOutlined />
                        )}
                        <span>{found.name}</span>
                      </span>
                    ) : (
                      String(value ?? "")
                    );
                  }}
                  notFoundContent={t("dictionaries.notFoundByQuery")}
                  style={{ flex: "2 1 220px", minWidth: 180 }}
                />
                {selectedDict && (
                  <Space size={4}>
                    <Tooltip title={t("dictionaries.workspaceDicts.permsTooltip")}>
                      <Button
                        size="small"
                        icon={<UserOutlined />}
                        aria-label={`${t("dictionaries.workspaceDicts.permsTooltip")}: ${selectedDict.name}`}
                        onClick={() => setPermModalDict(selectedDict)}
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </Tooltip>
                    <Tooltip title={t("dictionaries.workspaceDicts.editDictTooltip")}>
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        aria-label={t("dictionaries.common.editAria", { name: selectedDict.name })}
                        onClick={() => openEditDict(selectedDict)}
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </Tooltip>
                    <Popconfirm
                      title={t("dictionaries.workspaceDicts.deleteDictConfirmTitle")}
                      description={t("dictionaries.workspaceDicts.deleteDictConfirmDesc")}
                      onConfirm={() => deleteDictM.mutate(selectedDict.id)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                      okButtonProps={{ danger: true }}
                    >
                      <Tooltip title={t("common.delete")}>
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          aria-label={t("dictionaries.common.deleteAria", { name: selectedDict.name })}
                          style={{ minWidth: 28, minHeight: 28 }}
                        />
                      </Tooltip>
                    </Popconfirm>
                  </Space>
                )}
              </div>
            )}
          </Card>
        ) : (
          <Card
            size="small"
            title={
              <Space size={6}>
                <span>{t("dictionaries.title")}</span>
                <Badge count={dictsQ.data?.length ?? 0} color={token.colorPrimary} />
              </Space>
            }
            style={{ width: 280, flexShrink: 0 }}
            styles={{ body: { padding: 0 } }}
          >
            {dictsQ.isLoading ? (
              <div style={{ padding: 16 }}>
                <Skeleton active paragraph={{ rows: 5 }} />
              </div>
            ) : (dictsQ.data?.length ?? 0) === 0 ? (
              <EmptyState
                compact
                title={t("dictionaries.workspaceDicts.emptyDictsTitle")}
                description={t("dictionaries.workspaceDicts.emptyDictsDesc")}
                primaryAction={
                  <Button size="small" icon={<PlusOutlined />} onClick={openCreateDict}>
                    {createDictLabel}
                  </Button>
                }
              />
            ) : (
              <>
                <div style={{ padding: "8px 10px 6px", borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
                  <Input
                    size="small"
                    allowClear
                    prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
                    placeholder={t("dictionaries.searchPlaceholder")}
                    aria-label={t("dictionaries.searchAria")}
                    value={dictSearch}
                    onChange={(e) => setDictSearch(e.target.value)}
                  />
                </div>
                {dictTree.length === 0 ? (
                  <EmptyState compact title={t("dictionaries.notFoundByQuery")} />
                ) : (
                  <ul
                    role="list"
                    style={{
                      listStyle: "none",
                      margin: 0,
                      padding: 0,
                    }}
                  >
                    {dictTree.map((d) => (
                      <DictListItem
                        key={d.id}
                        d={d}
                        selectedId={selectedDictId}
                        onSelect={setSelectedDictId}
                        onEdit={openEditDict}
                        onDelete={(id) => deleteDictM.mutate(id)}
                        onPerms={setPermModalDict}
                        depth={0}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
          </Card>
        )}

        {/* RIGHT (or BOTTOM): items of selected dictionary */}
        <Card
          size="small"
          style={{ flex: 1, minWidth: 0, width: isCompactNav ? "100%" : undefined }}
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
              {selectedDict ? (
                <Space wrap size={6}>
                  <Typography.Text strong>{selectedDict.name}</Typography.Text>
                  <Tag
                    {...tagColorProps(
                      selectedDict.kind === "hierarchical" ? "purple" : "blue",
                      { marginRight: 0, whiteSpace: "nowrap" },
                    )}
                  >
                    {selectedDict.kind === "hierarchical"
                      ? t("dictionaries.workspaceDicts.kindHierarchical")
                      : t("dictionaries.workspaceDicts.kindLinear")}
                  </Tag>
                  {selectedDict.is_restricted && (
                    <Tooltip title={t("dictionaries.workspaceDicts.restrictedTooltip")}>
                      <Tag
                        {...tagColorProps("red", { marginRight: 0, whiteSpace: "nowrap" })}
                        icon={<LockOutlined />}
                      >
                        {t("dictionaries.workspaceDicts.restrictedTag")}
                      </Tag>
                    </Tooltip>
                  )}
                </Space>
              ) : (
                <span>{t("dictionaries.workspaceDicts.elementsHeading")}</span>
              )}
              {selectedDict && (
                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => openCreateItem(null)}
                >
                  {addElementLabel}
                </Button>
              )}
            </div>
          }
        >
          {!selectedDict ? (
            <EmptyState
              compact
              title={
                isCompactNav
                  ? t("dictionaries.workspaceDicts.selectDictAbove")
                  : t("dictionaries.workspaceDicts.selectDictLeft")
              }
            />
          ) : (
            <>
              <QueryErrorAlert error={itemsQ.error} onRetry={() => itemsQ.refetch()} />
              <ItemsTable
                kind={selectedDict.kind}
                items={itemsTree}
                loading={itemsQ.isLoading}
                onAddChild={openCreateItem}
                onEdit={openEditItem}
                onDelete={(id) => deleteItemM.mutate(id)}
              />
            </>
          )}
        </Card>
      </div>

      {/* Dictionary drawer */}
      <Drawer
        title={
          editingDict
            ? t("dictionaries.common.editTitle", { name: editingDict.name })
            : t("dictionaries.newDictTitle")
        }
        open={dictDrawerOpen}
        onClose={closeDictDrawer}
        size={480}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button onClick={closeDictDrawer}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              loading={createDictM.isPending || updateDictM.isPending}
              onClick={() => dictForm.submit()}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={dictForm} layout="vertical" onFinish={submitDict}>
          {!editingDict && (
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
              <Input
                autoFocus
                placeholder={t("dictionaries.workspaceDicts.codePlaceholder")}
              />
            </Form.Item>
          )}
          <Form.Item
            name="name"
            label={t("dictionaries.common.name")}
            rules={[{ required: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input
              autoFocus={Boolean(editingDict)}
              placeholder={t("dictionaries.workspaceDicts.namePlaceholder")}
            />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={2} />
          </Form.Item>
          {!editingDict && (
            <Form.Item
              name="kind"
              label={t("dictionaries.workspaceDicts.kindLabel")}
              rules={[{ required: true }]}
            >
              <Radio.Group>
                <Radio value="linear">
                  <UnorderedListOutlined />{" "}
                  {t("dictionaries.workspaceDicts.kindLinearLong")}
                </Radio>
                <Radio value="hierarchical">
                  <ApartmentOutlined />{" "}
                  {t("dictionaries.workspaceDicts.kindHierarchicalLong")}
                </Radio>
              </Radio.Group>
            </Form.Item>
          )}
          <Form.Item
            name="is_restricted"
            valuePropName="checked"
            extra={t("dictionaries.workspaceDicts.restrictedExtra")}
          >
            <Checkbox>
              <LockOutlined /> {t("dictionaries.workspaceDicts.restrictedCheckbox")}
            </Checkbox>
          </Form.Item>
        </Form>
      </Drawer>

      {/* Item drawer */}
      <Drawer
        title={
          editingItem
            ? t("dictionaries.common.editTitle", { name: editingItem.name })
            : selectedDict?.kind === "hierarchical"
              ? t("dictionaries.workspaceDicts.newElementOrGroupTitle")
              : t("dictionaries.workspaceDicts.newElementTitle")
        }
        open={itemDrawerOpen}
        onClose={closeItemDrawer}
        size={480}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button onClick={closeItemDrawer}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              loading={createItemM.isPending || updateItemM.isPending}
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
            rules={[{ required: true, message: t("dictionaries.common.requiredMsg") }]}
          >
            <Input
              placeholder={t("dictionaries.workspaceDicts.itemNamePlaceholder")}
            />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea rows={2} />
          </Form.Item>
          {selectedDict?.kind === "hierarchical" && (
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

      {permModalDict && (
        <PermissionsModal
          dict={permModalDict}
          onClose={() => setPermModalDict(null)}
        />
      )}
    </>
  );
}

// ── Semantic accessible DictListItem (zero nested interactive controls) ─────
function DictListItem({
  d,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
  onPerms,
  depth,
}: {
  d: DictRow;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEdit: (d: CustomDictionaryRead) => void;
  onDelete: (id: string) => void;
  onPerms: (d: CustomDictionaryRead) => void;
  depth: number;
}) {
  const { t } = useTranslation();
  const isSelected = d.id === selectedId;
  const { token } = theme.useToken();

  return (
    <>
      <li
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 4,
          padding: "6px 8px",
          paddingLeft: 10 + depth * 16,
          background: isSelected ? token.colorPrimaryBg : undefined,
          borderLeft: isSelected
            ? `3px solid ${token.colorPrimary}`
            : "3px solid transparent",
          borderBottom: `1px solid ${token.colorSplit}`,
        }}
      >
        {d.is_group ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
              flex: 1,
              padding: "2px 4px",
            }}
          >
            <FolderOutlined style={{ color: token.colorPrimary, flexShrink: 0 }} />
            <span
              title={d.name}
              style={{
                fontWeight: 600,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {d.name}
            </span>
          </div>
        ) : (
          <button
            type="button"
            className="ta-ws-dict-select-btn"
            aria-current={isSelected ? "true" : undefined}
            onClick={() => onSelect(d.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
              flex: 1,
              padding: "3px 4px",
              border: "none",
              borderRadius: token.borderRadiusSM,
              background: "transparent",
              color: isSelected ? token.colorPrimary : token.colorText,
              fontWeight: isSelected ? 600 : 400,
              fontSize: 13,
              textAlign: "left",
              cursor: "pointer",
            }}
          >
            <span style={{ flexShrink: 0, display: "inline-flex" }}>
              {d.kind === "hierarchical" ? (
                <ApartmentOutlined />
              ) : (
                <UnorderedListOutlined />
              )}
            </span>
            <span
              title={d.name}
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {d.name}
            </span>
            {d.is_restricted && (
              <LockOutlined style={{ color: token.colorError, flexShrink: 0 }} />
            )}
          </button>
        )}

        <Space size={2} style={{ flexShrink: 0 }}>
          <Tooltip title={t("dictionaries.workspaceDicts.permsTooltip")}>
            <Button
              size="small"
              type="text"
              icon={<UserOutlined />}
              aria-label={`${t("dictionaries.workspaceDicts.permsTooltip")}: ${d.name}`}
              onClick={() => onPerms(d)}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          <Tooltip title={t("common.edit")}>
            <Button
              size="small"
              type="text"
              icon={<EditOutlined />}
              aria-label={t("dictionaries.common.editAria", { name: d.name })}
              onClick={() => onEdit(d)}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          <Popconfirm
            title={t("dictionaries.workspaceDicts.deleteDictConfirmTitle")}
            description={t("dictionaries.workspaceDicts.deleteDictConfirmDesc")}
            onConfirm={() => onDelete(d.id)}
            okText={t("common.delete")}
            cancelText={t("common.cancel")}
            okButtonProps={{ danger: true }}
          >
            <Tooltip title={t("common.delete")}>
              <Button
                size="small"
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label={t("dictionaries.common.deleteAria", { name: d.name })}
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      </li>
      {d.children?.map((c) => (
        <DictListItem
          key={c.id}
          d={c}
          selectedId={selectedId}
          onSelect={onSelect}
          onEdit={onEdit}
          onDelete={onDelete}
          onPerms={onPerms}
          depth={depth + 1}
        />
      ))}
    </>
  );
}

// ── ItemsTable ────────────────────────────────────────────────────────────
export function ItemsTable({
  kind,
  items,
  loading,
  onAddChild,
  onEdit,
  onDelete,
}: {
  kind: string;
  items: ItemRow[];
  loading: boolean;
  onAddChild: (parentId: string | null) => void;
  onEdit: (item: CustomDictionaryItemRead) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const addElementLabel = t("dictionaries.workspaceDicts.addElement").replace(/^\+\s*/, "");

  const columns: ColumnsType<ItemRow> = [
    {
      title: t("dictionaries.common.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 185,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (name: string, rec: ItemRow) => (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            maxWidth: kind === "hierarchical" ? "calc(100% - 26px)" : "100%",
            overflow: "hidden",
            verticalAlign: "middle",
          }}
        >
          {kind === "hierarchical" && rec.is_group ? (
            <FolderOutlined style={{ color: token.colorPrimary, flexShrink: 0 }} />
          ) : (
            <TagOutlined style={{ flexShrink: 0 }} />
          )}
          <Typography.Text
            ellipsis={{ tooltip: name }}
            style={{ fontWeight: rec.is_group ? 600 : 400, minWidth: 0 }}
          >
            {name}
          </Typography.Text>
        </span>
      ),
    },
    {
      title: t("dictionaries.common.code"),
      dataIndex: "code",
      key: "code",
      width: 124,
      ellipsis: { showTitle: true },
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (v: string | null) =>
        v ? (
          <Typography.Text
            code
            ellipsis={{ tooltip: v }}
            style={{ display: "block", maxWidth: "100%", fontSize: 12, whiteSpace: "nowrap" }}
          >
            {v}
          </Typography.Text>
        ) : (
          "—"
        ),
    },
    {
      title: t("dictionaries.common.description"),
      dataIndex: "description",
      key: "description",
      minWidth: 180,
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
      width: 112,
      fixed: "right" as const,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (_: unknown, rec: ItemRow) => (
        <Space size={4}>
          {kind === "hierarchical" && rec.is_group && (
            <Tooltip title={t("dictionaries.common.addToGroupTooltip")}>
              <Button
                size="small"
                icon={<PlusOutlined />}
                aria-label={t("dictionaries.common.addChildAria", { name: rec.name })}
                onClick={() => onAddChild(rec.id)}
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          )}
          <Tooltip title={t("common.edit")}>
            <Button
              size="small"
              icon={<EditOutlined />}
              aria-label={t("dictionaries.common.editAria", { name: rec.name })}
              onClick={() => onEdit(rec)}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          <Popconfirm
            title={t("dictionaries.common.deleteConfirm")}
            onConfirm={() => onDelete(rec.id)}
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
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Table<ItemRow>
      rowKey="key"
      scroll={{ x: "max-content" }}
      columns={columns}
      dataSource={items}
      loading={loading}
      pagination={false}
      size="small"
      expandable={kind === "hierarchical" ? { defaultExpandAllRows: true } : undefined}
      locale={{
        emptyText: loading ? undefined : (
          <EmptyState
            compact
            title={t("dictionaries.emptyList")}
            primaryAction={
              <Button
                size="small"
                icon={<PlusOutlined />}
                onClick={() => onAddChild(null)}
              >
                {addElementLabel}
              </Button>
            }
          />
        ),
      }}
    />
  );
}

// ── PermissionsModal ──────────────────────────────────────────────────────
export function PermissionsModal({
  dict,
  onClose,
}: {
  dict: CustomDictionaryRead;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const permsQ = useQuery({
    queryKey: ["dict-perms", dict.id],
    queryFn: () => listDictionaryPermissions(dict.id),
  });
  const membersQ = useQuery({
    queryKey: ["workspace-members", dict.workspace_id],
    queryFn: () => listMembers(dict.workspace_id),
    enabled: Boolean(dict.workspace_id),
  });

  const upsertM = useMutation({
    mutationFn: (payload: { user_id: string; can_view: boolean; can_edit: boolean }) =>
      upsertDictionaryPermission(dict.id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dict-perms", dict.id] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const removeM = useMutation({
    mutationFn: (userId: string) => removeDictionaryPermission(dict.id, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dict-perms", dict.id] }),
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const existingUserIds = new Set((permsQ.data ?? []).map((p) => p.user_id));
  const availableUsers = (membersQ.data ?? []).filter((m) => !existingUserIds.has(m.user_id));

  return (
    <Modal
      title={t("dictionaries.workspaceDicts.permsModalTitle", { name: dict.name })}
      open
      onCancel={onClose}
      footer={null}
      width="min(640px, calc(100vw - 48px))"
      destroyOnHidden
    >
      {!dict.is_restricted && (
        <Alert
          type="info"
          title={t("dictionaries.workspaceDicts.permsOpenAlertTitle")}
          description={t("dictionaries.workspaceDicts.permsOpenAlertDesc")}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <Card
        size="small"
        title={t("dictionaries.workspaceDicts.addMemberCardTitle")}
        style={{ marginBottom: 16 }}
      >
        <Space.Compact style={{ width: "100%" }}>
          <Select
            value={selectedUserId}
            onChange={setSelectedUserId}
            placeholder={t("dictionaries.workspaceDicts.selectMemberPlaceholder")}
            aria-label={t("dictionaries.workspaceDicts.selectMemberPlaceholder")}
            loading={membersQ.isLoading}
            style={{ flex: 1 }}
            options={availableUsers.map((m) => ({ value: m.user_id, label: m.user_email }))}
            showSearch={{
              filterOption: (input, option) =>
                String(option?.label ?? "").toLowerCase().includes(input.toLowerCase()),
            }}
          />
          <Button
            type="primary"
            disabled={!selectedUserId || upsertM.isPending}
            loading={upsertM.isPending}
            onClick={() => {
              if (selectedUserId) {
                upsertM.mutate({
                  user_id: selectedUserId,
                  can_view: true,
                  can_edit: false,
                });
                setSelectedUserId(null);
              }
            }}
          >
            {t("dictionaries.workspaceDicts.addMemberBtn")}
          </Button>
        </Space.Compact>
      </Card>

      <Table
        size="small"
        rowKey="user_id"
        dataSource={permsQ.data ?? []}
        loading={permsQ.isLoading}
        pagination={false}
        scroll={{ x: "max-content" }}
        columns={[
          {
            title: t("dictionaries.workspaceDicts.emailCol"),
            dataIndex: "user_email",
            minWidth: 180,
          },
          {
            title: t("dictionaries.workspaceDicts.canViewCol"),
            dataIndex: "can_view",
            width: 130,
            render: (v: boolean, rec: any) => (
              <Switch
                checked={v}
                aria-label={`${t("dictionaries.workspaceDicts.canViewCol")}: ${rec.user_email}`}
                loading={upsertM.isPending && upsertM.variables?.user_id === rec.user_id}
                onChange={(checked) =>
                  upsertM.mutate({
                    user_id: rec.user_id,
                    can_view: checked,
                    can_edit: checked ? rec.can_edit : false,
                  })
                }
              />
            ),
          },
          {
            title: t("dictionaries.workspaceDicts.canEditCol"),
            dataIndex: "can_edit",
            width: 130,
            render: (v: boolean, rec: any) => (
              <Switch
                checked={v}
                aria-label={`${t("dictionaries.workspaceDicts.canEditCol")}: ${rec.user_email}`}
                loading={upsertM.isPending && upsertM.variables?.user_id === rec.user_id}
                onChange={(checked) =>
                  upsertM.mutate({
                    user_id: rec.user_id,
                    can_view: checked || rec.can_view,
                    can_edit: checked,
                  })
                }
              />
            ),
          },
          {
            title: "",
            key: "del",
            width: 60,
            render: (_: unknown, rec: any) => (
              <Popconfirm
                title={t("dictionaries.workspaceDicts.removePermConfirm")}
                onConfirm={() => removeM.mutate(rec.user_id)}
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
                okButtonProps={{ danger: true }}
              >
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("dictionaries.common.deleteAria", { name: rec.user_email })}
                  loading={removeM.isPending && removeM.variables === rec.user_id}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Popconfirm>
            ),
          },
        ]}
      />
    </Modal>
  );
}
