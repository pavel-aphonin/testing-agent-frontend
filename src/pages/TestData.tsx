import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import { CompactCollection } from "@/components/CompactCollection";
import {
  DatabaseOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createTestData,
  deleteTestData,
  listTestData,
  updateTestData,
} from "@/api/testData";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { LabelWithHint } from "@/components/LabelWithHint";
import { PageHeader } from "@/components/PageHeader";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { TestDataCreate, TestDataRead, TestDataUpdate } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const CATEGORIES = ["auth", "payment", "personal", "general"] as const;

const CATEGORY_COLORS: Record<string, string> = {
  auth: "blue",
  payment: "green",
  personal: "orange",
  general: "default",
};

const MASKED_KEYS = ["password", "пароль", "secret", "token", "pin"];

function isMaskedKey(key: string): boolean {
  const lower = key.toLowerCase();
  return MASKED_KEYS.some((k) => lower.includes(k));
}

function formatDate(iso: string, lang: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (lang.toLowerCase().startsWith("en")) {
    return d.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const time = d.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${day}.${month}.${year} ${time}`;
}

export function TestData() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage || i18n.language || "ru";
  const isEn = lang.toLowerCase().startsWith("en");
  const queryClient = useQueryClient();
  const [form] = Form.useForm<TestDataCreate>();
  const keyValue=Form.useWatch("key",form);
  const recordValue=Form.useWatch("value",form);
  const tagColorProps = useTagColorProps();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TestDataRead | null>(null);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [rawCategory, setRawCategory] = useUrlParam("category", "", {
    replace: true,
  });
  const [search, setSearch] = useUrlParam("q", "", { replace: true });
  const filterCategory = rawCategory || null;

  const me = useAuthStore((s) => s.user);
  const hasPerm = (perm: string) =>
    Boolean(
      me?.is_superuser ||
        (me?.permissions ? me.permissions.includes(perm) : me?.role === "admin"),
    );
  const canCreate = hasPerm("test_data.create");
  const canEdit = hasPerm("test_data.edit");
  const canDelete = hasPerm("test_data.delete");

  const categoriesDict = useSystemDict("test-data-types");
  const activeCategoriesDict = useSystemDict("test-data-types", true);

  const resolveCategoryLabel = (code: string, dictName?: string) => {
    const key = `testData.categories.${code}`;
    if (isEn && i18n.exists(key)) return t(key);
    return dictName ?? t(key, { defaultValue: code });
  };

  const categoryOptions =
    activeCategoriesDict.rows.length > 0
      ? activeCategoriesDict.rows.map((r) => ({
          value: r.code,
          label: resolveCategoryLabel(r.code, r.name),
        }))
      : CATEGORIES.map((c) => ({
          value: c,
          label: t(`testData.categories.${c}`),
        }));

  const workspace = useWorkspaceStore((s) => s.current);
  const dataQuery = useQuery({
    queryKey: ["test-data", workspace?.id ?? "none"],
    queryFn: () => listTestData(workspace?.id),
    enabled: Boolean(workspace?.id),
  });

  const closeModal = () => {
    setModalOpen(false);
    setEditingRecord(null);
    form.resetFields();
  };

  const createMutation = useMutation({
    mutationFn: (payload: TestDataCreate) =>
      createTestData({ ...payload, workspace_id: workspace?.id }),
    onSuccess: () => {
      notify.success(t("testData.created"));
      queryClient.invalidateQueries({ queryKey: ["test-data"] });
      closeModal();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("testData.createFailed");
      notify.error(detail);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TestDataUpdate }) =>
      updateTestData(id, payload),
    onSuccess: () => {
      notify.success(t("testData.saved"));
      queryClient.invalidateQueries({ queryKey: ["test-data"] });
      closeModal();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("testData.saveFailed");
      notify.error(detail);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTestData,
    onSuccess: () => {
      notify.success(t("testData.deleted"));
      queryClient.invalidateQueries({ queryKey: ["test-data"] });
    },
    onError: () => {
      notify.error(t("testData.deleteFailed"));
    },
  });

  const openCreate = () => {
    setEditingRecord(null);
    form.resetFields();
    form.setFieldsValue({ category: "general" });
    setModalOpen(true);
  };

  const openEdit = (record: TestDataRead) => {
    setEditingRecord(record);
    form.setFieldsValue({
      key: record.key,
      value: record.value,
      category: record.category,
      description: record.description ?? "",
    });
    setModalOpen(true);
  };

  const handleFinish = (values: TestDataCreate) => {
    if (editingRecord) {
      updateMutation.mutate({ id: editingRecord.id, payload: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const filteredData = useMemo(() => {
    const base = filterCategory
      ? (dataQuery.data ?? []).filter((d) => d.category === filterCategory)
      : (dataQuery.data ?? []);
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((d) => {
      const catLabel = resolveCategoryLabel(
        d.category,
        categoriesDict.byCode.get(d.category)?.name,
      ).toLowerCase();
      const unmaskedVal = isMaskedKey(d.key) ? "" : (d.value ?? "").toLowerCase();
      return (
        d.key.toLowerCase().includes(q) ||
        (d.description ?? "").toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        unmaskedVal.includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataQuery.data, filterCategory, search, categoriesDict.byCode, isEn]);

  const hasFilters = Boolean(filterCategory || search.trim());

  const columns: DataTableColumn<TestDataRead>[] = [
    {
      title: t("testData.columns.key"),
      dataIndex: "key",
      key: "key",
      width: 170,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.key.localeCompare(b.key),
      render: (key: unknown) => {
        const val = String(key ?? "");
        return (
          <Typography.Text
            strong
            code
            ellipsis={{ tooltip: val }}
            style={{ display: "block", maxWidth: "100%" }}
          >
            {val}
          </Typography.Text>
        );
      },
    },
    {
      title: t("testData.columns.value"),
      dataIndex: "value",
      key: "value",
      width: 185,
      ellipsis: { showTitle: true },
      render: (value: unknown, record: TestDataRead) => {
        const masked = isMaskedKey(record.key);
        const revealed = revealedIds.has(record.id);

        if (masked && !revealed) {
          const revealLabel = t("testData.revealValue", { key: record.key });
          return (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                minWidth: 0,
              }}
            >
              <Typography.Text type="secondary">{"••••••••"}</Typography.Text>
              <Tooltip title={revealLabel}>
                <Button
                  type="text"
                  size="small"
                  icon={<EyeOutlined />}
                  aria-label={revealLabel}
                  onClick={() => toggleReveal(record.id)}
                  style={{ flexShrink: 0, minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            </div>
          );
        }

        const strVal = String(value ?? "");
        const hideLabel = t("testData.hideValue", { key: record.key });
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              minWidth: 0,
            }}
          >
            <span
              title={strVal}
              style={{
                flex: 1,
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {strVal}
            </span>
            {masked && (
              <Tooltip title={hideLabel}>
                <Button
                  type="text"
                  size="small"
                  icon={<EyeInvisibleOutlined />}
                  aria-label={hideLabel}
                  onClick={() => toggleReveal(record.id)}
                  style={{ flexShrink: 0, minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            )}
          </div>
        );
      },
    },
    {
      title: t("testData.columns.category"),
      dataIndex: "category",
      key: "category",
      width: 140,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.category.localeCompare(b.category),
      filters:
        categoriesDict.rows.length > 0
          ? categoriesDict.rows.map((r) => ({
              text: resolveCategoryLabel(r.code, r.name),
              value: r.code,
            }))
          : Object.keys(CATEGORY_COLORS).map((c) => ({
              text: resolveCategoryLabel(c),
              value: c,
            })),
      onFilter: (v, r) => r.category === v,
      render: (category: unknown) => {
        const code = String(category ?? "");
        const ref = categoriesDict.byCode.get(code);
        const label = resolveCategoryLabel(code, ref?.name);
        return (
          <Tooltip title={label}>
            <Tag
              {...tagColorProps(
                ref?.color ?? CATEGORY_COLORS[code] ?? "default",
                {
                  marginRight: 0,
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  verticalAlign: "bottom",
                },
              )}
            >
              {label}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: t("testData.columns.description"),
      dataIndex: "description",
      key: "description",
      ellipsis: { showTitle: true },
      render: (desc: unknown) => {
        const val = typeof desc === "string" ? desc.trim() : "";
        return val ? (
          <Typography.Text
            type="secondary"
            ellipsis={{ tooltip: val }}
            style={{ display: "block", maxWidth: "100%" }}
          >
            {val}
          </Typography.Text>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        );
      },
    },
    {
      title: t("testData.columns.created"),
      dataIndex: "created_at",
      key: "created_at",
      width: 152,
      defaultVisible: false,
      sorter: (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      render: (iso: unknown) => (
        <Typography.Text
          type="secondary"
          style={{ fontSize: 12, whiteSpace: "nowrap" }}
        >
          {formatDate(iso as string, lang)}
        </Typography.Text>
      ),
    },
    ...(canEdit || canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 96,
            fixed: "right" as const,
            toggleable: false,
            render: (_: unknown, record: TestDataRead) => (
              <Space size={4}>
                {canEdit && (
                  <Tooltip title={t("common.edit")}>
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      aria-label={t("testData.editRecord", { key: record.key })}
                      style={{ minWidth: 28, minHeight: 28 }}
                      onClick={() => openEdit(record)}
                    />
                  </Tooltip>
                )}
                {canDelete && (
                  <ConfirmRemoval
                    title={t("testData.deleteConfirm")}
                    onConfirm={() => deleteMutation.mutateAsync(record.id)}
                    okText={t("common.delete")}
                    cancelText={t("common.cancel")}
                    name={record.key}
                  >
                    <Tooltip title={t("common.delete")}>
                      <Button
                        danger
                        type="text"
                        size="small"
                        icon={<DeleteOutlined />}
                        aria-label={t("testData.deleteRecord", { key: record.key })}
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </Tooltip>
                  </ConfirmRemoval>
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  const isEmptyWithoutFilters =
    !dataQuery.isLoading && filteredData.length === 0 && !hasFilters;

  return (
    <>
      <CompactCollection title={t("testData.title")} subtitle={isEn?"Use variables in scenarios instead of real data.":"Используйте переменные в сценариях вместо реальных данных."} target="/dashboard" action={isEn?"Dashboard":"На дашборд"} filtered={hasFilters}>
      <PageHeader
        title={t("testData.title")}
        subtitle={t("testData.subtitle")}
        onRefresh={() =>
          queryClient.invalidateQueries({ queryKey: ["test-data"] })
        }
        refreshLoading={dataQuery.isFetching && !dataQuery.isLoading}
        actions={
          canCreate ? (
            <Button
              type={isEmptyWithoutFilters ? "default" : "primary"}
              icon={<PlusOutlined />}
              onClick={openCreate}
            >
              {t("testData.add")}
            </Button>
          ) : undefined
        }
      />

      <DataTable<TestDataRead>
        tableKey="test-data"
        rowKey="id"
        fitContainer
        loading={dataQuery.isLoading}
        error={dataQuery.error}
        onRetry={() => dataQuery.refetch()}
        columns={columns}
        dataSource={filteredData}
        pagination={{ pageSize: 20 }}
        size="small"
        leftToolbar={
          <Space wrap size={8}>
            <Input.Search
              allowClear
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={(v) => setSearch(v)}
              placeholder={t("testData.searchPlaceholder", {
                defaultValue: "Поиск по ключу, описанию, категории…",
              })}
              aria-label={t("testData.searchPlaceholder", {
                defaultValue: "Поиск по ключу, описанию, категории…",
              })}
              style={{ width: 250, maxWidth: "100%" }}
            />
            <Select
              allowClear
              placeholder={t("testData.filterCategory")}
              aria-label={t("testData.filterCategory")}
              style={{ width: 210, maxWidth: "100%" }}
              value={filterCategory}
              onChange={(v) => setRawCategory(v ?? "")}
              options={categoryOptions}
            />
          </Space>
        }
        locale={{
          emptyText: (
            <EmptyState
              icon={<DatabaseOutlined />}
              title={
                hasFilters
                  ? t("testData.emptyFilteredTitle")
                  : t("testData.emptyTitle")
              }
              description={
                hasFilters
                  ? t("testData.emptyFilteredDesc")
                  : t("testData.emptyDesc")
              }
              primaryAction={
                hasFilters ? (
                  <Button
                    onClick={() => {
                      setRawCategory("");
                      setSearch("");
                    }}
                  >
                    {t("testData.resetFilter")}
                  </Button>
                ) : canCreate ? (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={openCreate}
                  >
                    {t("testData.add")}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
      />

      </CompactCollection>

      <Modal
        title={
          editingRecord ? t("testData.editTitle") : t("testData.addTitle")
        }
        open={modalOpen}
        className="mk-record-modal"
        centered
        width="min(612px, calc(100vw - 32px))"
        okButtonProps={{disabled:!keyValue?.trim() || !recordValue?.trim()}}
        cancelButtonProps={{disabled:createMutation.isPending||updateMutation.isPending}}
        closable={!createMutation.isPending&&!updateMutation.isPending}
        keyboard={!createMutation.isPending&&!updateMutation.isPending}
        mask={{closable:!createMutation.isPending&&!updateMutation.isPending}}
        onCancel={closeModal}
        onOk={() => form.submit()}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        okText={editingRecord ? t("common.save") : t("common.create")}
        cancelText={t("common.cancel")}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleFinish}
          initialValues={{ category: "general" }}
          style={{ marginTop: 0 }}
        >
          <button
            type="submit"
            style={{ display: "none" }}
            tabIndex={-1}
            aria-hidden="true"
          />

          <Form.Item
            name="key"
            label={
              <LabelWithHint
                label={t("testData.keyLabel")}
                hint={t("testData.keyHint")}
              />
            }
            rules={[{ required: true, whitespace:true, message: t("testData.keyRequired") }]}
          >
            <Input autoFocus placeholder={t("testData.keyPlaceholder")} />
          </Form.Item>

          <Form.Item
            name="value"
            label={
              <LabelWithHint
                label={t("testData.valueLabel")}
                hint={t("testData.valueHint")}
              />
            }
            rules={[{ required: true, whitespace:true, message: t("testData.valueRequired") }]}
          >
            <Input placeholder={t("testData.valuePlaceholder")} />
          </Form.Item>

          <Form.Item
            name="category"
            label={
              <LabelWithHint
                label={t("testData.categoryLabel")}
                hint={t("testData.categoryHint")}
              />
            }
          >
            <Select options={categoryOptions} />
          </Form.Item>

          <Form.Item
            name="description"
            label={
              <LabelWithHint
                label={t("testData.descriptionLabel")}
                hint={t("testData.descriptionHint")}
              />
            }
          >
            <Input.TextArea
              rows={2}
              placeholder={t("testData.descriptionPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
