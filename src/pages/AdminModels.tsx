import {
  CloudDownloadOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createModel,
  deleteModel,
  listAllModels,
  updateModel,
} from "@/api/models";
import { BrowseHfModal } from "@/components/BrowseHfModal";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import type { LLMModelAdmin, LLMModelCreate, LLMModelUpdate } from "@/types";
import { formatBytes } from "@/utils/dictFormat";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

type SizeUnit = "GB" | "MB" | "B";

const UNIT_FACTORS: Record<SizeUnit, number> = {
  GB: 1024 * 1024 * 1024,
  MB: 1024 * 1024,
  B: 1,
};

export function AdminModels() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const queryClient = useQueryClient();
  const tagColorProps = useTagColorProps();
  const llmProvidersDict = useSystemDict("llm-providers");
  const me = useAuthStore((s) => s.user);
  const hasPermission = (perm: string) =>
    Boolean(
      (me as { is_superuser?: boolean } | null)?.is_superuser ||
        (me?.permissions ? me.permissions.includes(perm) : me?.role === "admin"),
    );
  const canCreate = hasPermission("models.create");
  const canDownload = hasPermission("models.download");
  const canEdit = hasPermission("models.edit");
  const canDelete = hasPermission("models.delete");
  const [createOpen, setCreateOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [editing, setEditing] = useState<LLMModelAdmin | null>(null);
  const [search, setSearch] = useUrlParam("q", "", { replace: true });

  const invalidateModelCaches = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-models"] });
    queryClient.invalidateQueries({ queryKey: ["public-models"] });
    queryClient.invalidateQueries({ queryKey: ["active-llm-models"] });
    queryClient.invalidateQueries({ queryKey: ["all-llm-models"] });
  };

  const modelsQ = useQuery({
    queryKey: ["admin-models"],
    queryFn: listAllModels,
  });

  const createMutation = useMutation({
    mutationFn: createModel,
    onSuccess: () => {
      notify.success(t("adminModels.saved"));
      invalidateModelCaches();
      setCreateOpen(false);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: LLMModelUpdate }) =>
      updateModel(id, payload),
    onSuccess: () => {
      notify.success(t("adminModels.saved"));
      invalidateModelCaches();
      setEditing(null);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteModel,
    onSuccess: () => {
      notify.success(t("adminModels.deleted"));
      invalidateModelCaches();
    },
    onError: () => notify.error(t("adminModels.deleteFailed")),
  });

  const resolveProviderCode = (rec: LLMModelAdmin): string => {
    const explicit = (rec as unknown as { provider?: string }).provider;
    if (explicit) return explicit;
    if (rec.gguf_path?.toLowerCase().endsWith(".gguf")) {
      if (llmProvidersDict.byCode.has("llama_cpp")) return "llama_cpp";
      if (llmProvidersDict.byCode.has("llamacpp")) return "llamacpp";
      if (llmProvidersDict.byCode.has("local")) return "local";
    }
    return llmProvidersDict.rows[0]?.code ?? "llama_cpp";
  };

  const columns: DataTableColumn<LLMModelAdmin>[] = [
    {
      title: t("adminModels.columns.name"),
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (v: unknown) => {
        const name = String(v ?? "");
        return (
          <Typography.Text
            strong
            style={{
              display: "block",
              whiteSpace: "normal",
              wordBreak: "break-word",
              lineHeight: 1.35,
            }}
          >
            {name}
          </Typography.Text>
        );
      },
    },
    {
      title: t("adminModels.providerColumn"),
      key: "provider",
      width: 142,
      filters:
        llmProvidersDict.rows.length > 0
          ? llmProvidersDict.rows.map((r) => ({ text: r.name, value: r.code }))
          : undefined,
      onFilter: (v, r) => resolveProviderCode(r) === v,
      render: (_: unknown, rec) => {
        const code = resolveProviderCode(rec);
        const ref = llmProvidersDict.byCode.get(code);
        const label = ref?.name ?? t("adminModels.localGgufFallback");
        return (
          <Tag
            {...tagColorProps(ref?.color ?? "geekblue", {
              marginRight: 0,
              maxWidth: "100%",
              whiteSpace: "normal",
              height: "auto",
              lineHeight: "16px",
              paddingBlock: 2,
            })}
          >
            {label}
          </Tag>
        );
      },
    },
    {
      title: t("adminModels.columns.family"),
      dataIndex: "family",
      key: "family",
      width: 118,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.family.localeCompare(b.family),
      render: (f: unknown) => {
        const val = String(f ?? "");
        return (
          <Tooltip title={val}>
            <Tag
              style={{
                marginRight: 0,
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                verticalAlign: "bottom",
              }}
            >
              {val}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: t("adminModels.columns.quantization"),
      dataIndex: "quantization",
      key: "q",
      width: 132,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.quantization.localeCompare(b.quantization),
    },
    {
      title: t("adminModels.columns.context"),
      dataIndex: "context_length",
      key: "ctx",
      width: 102,
      sorter: (a, b) => a.context_length - b.context_length,
      render: (n: unknown) => (
        <span style={{ whiteSpace: "nowrap" }}>
          {`${(n as number).toLocaleString(isEn ? "en-US" : "ru-RU")} ${t("adminModels.tokensSuffix")}`}
        </span>
      ),
    },
    {
      title: t("adminModels.columns.size"),
      dataIndex: "size_bytes",
      key: "size",
      width: 88,
      sorter: (a, b) => a.size_bytes - b.size_bytes,
      render: (v: unknown) => (
        <span style={{ whiteSpace: "nowrap" }}>
          {formatBytes(v as number, i18n.language)}
        </span>
      ),
    },
    {
      title: t("adminModels.columns.active"),
      dataIndex: "is_active",
      key: "active",
      width: 96,
      filters: [
        { text: t("common.yes"), value: true as any },
        { text: t("common.no"), value: false as any },
      ],
      onFilter: (v, r) => r.is_active === v,
      render: (b: unknown) =>
        b ? (
          <Tag {...tagColorProps("green", { marginRight: 0 })}>{t("common.yes")}</Tag>
        ) : (
          <Tag style={{ marginRight: 0 }}>{t("common.no")}</Tag>
        ),
    },
    {
      title: t("adminModels.columns.bench"),
      dataIndex: "benchmark_tps",
      key: "tps",
      width: 96,
      defaultVisible: false,
      sorter: (a, b) => (a.benchmark_tps ?? 0) - (b.benchmark_tps ?? 0),
      render: (n: unknown) => (n != null ? `${(n as number).toFixed(1)}` : "—"),
    },
    ...(canEdit || canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 92,
            toggleable: false,
            render: (_: unknown, record: LLMModelAdmin) => (
              <Space size={4}>
                {canEdit && (
                  <Tooltip title={t("common.edit")}>
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      aria-label={t("adminModels.editAria", { name: record.name })}
                      onClick={() => setEditing(record)}
                      style={{ minWidth: 28, minHeight: 28 }}
                    />
                  </Tooltip>
                )}
                {canDelete && (
                  <Popconfirm
                    title={t("adminModels.deleteConfirm")}
                    onConfirm={() => deleteMutation.mutate(record.id)}
                    okText={t("common.delete")}
                    cancelText={t("common.cancel")}
                    okButtonProps={{ danger: true }}
                  >
                    <Tooltip title={t("common.delete")}>
                      <Button
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        aria-label={t("adminModels.deleteAria", { name: record.name })}
                        loading={
                          deleteMutation.isPending && deleteMutation.variables === record.id
                        }
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </Tooltip>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  const allModels = modelsQ.data ?? [];
  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allModels;
    return allModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.family.toLowerCase().includes(q) ||
        m.quantization.toLowerCase().includes(q) ||
        (m.gguf_path ?? "").toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q),
    );
  }, [allModels, search]);

  const isEmptyWithoutSearch =
    !modelsQ.isLoading && allModels.length === 0 && !search.trim();

  const headerActions =
    canCreate || canDownload ? (
      <Space wrap size={8}>
        {canDownload && (
          <Button
            icon={<CloudDownloadOutlined />}
            onClick={() => setBrowseOpen(true)}
          >
            {t("adminModels.browseHf")}
          </Button>
        )}
        {canCreate && (
          <Button
            type={isEmptyWithoutSearch ? "default" : "primary"}
            icon={<PlusOutlined />}
            onClick={() => setCreateOpen(true)}
          >
            {t("adminModels.registerModel")}
          </Button>
        )}
      </Space>
    ) : undefined;

  return (
    <>
      <PageHeader
        title={t("adminModels.title")}
        subtitle={t("adminModels.subtitle")}
        onRefresh={() => modelsQ.refetch()}
        refreshLoading={modelsQ.isFetching}
        actions={headerActions}
      />

      <DataTable<LLMModelAdmin>
        tableKey="models"
        rowKey="id"
        size="small"
        fitContainer
        columns={columns}
        dataSource={filteredModels}
        loading={modelsQ.isLoading}
        error={modelsQ.error}
        onRetry={() => modelsQ.refetch()}
        pagination={{ pageSize: 20 }}
        leftToolbar={
          <Input.Search
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onSearch={(v) => setSearch(v)}
            placeholder={t("adminModels.searchPlaceholder", {
              defaultValue: "Поиск по названию, семейству, квантизации…",
            })}
            aria-label={t("adminModels.searchPlaceholder", {
              defaultValue: "Поиск по названию, семейству, квантизации…",
            })}
            style={{ width: 300, maxWidth: "100%" }}
          />
        }
        locale={{
          emptyText: modelsQ.isLoading ? undefined : search.trim() &&
            allModels.length > 0 ? (
            <EmptyState
              title={t("adminModels.emptyFilteredTitle", {
                defaultValue: "Модели не найдены",
              })}
              description={t("adminModels.emptyFilteredDesc", {
                defaultValue: "По вашему запросу нет подходящих моделей.",
              })}
              primaryAction={
                <Button onClick={() => setSearch("")}>
                  {t("adminModels.resetSearch", {
                    defaultValue: "Сбросить поиск",
                  })}
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={t("adminModels.emptyTitle")}
              description={t("adminModels.emptyDescription")}
              primaryAction={
                canCreate ? (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setCreateOpen(true)}
                  >
                    {t("adminModels.registerModel")}
                  </Button>
                ) : canDownload ? (
                  <Button
                    type="primary"
                    icon={<CloudDownloadOutlined />}
                    onClick={() => setBrowseOpen(true)}
                  >
                    {t("adminModels.browseHf")}
                  </Button>
                ) : undefined
              }
              secondaryAction={
                canCreate && canDownload ? (
                  <Button
                    icon={<CloudDownloadOutlined />}
                    onClick={() => setBrowseOpen(true)}
                  >
                    {t("adminModels.browseHf")}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
      />

      <CreateModelModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={(payload) => createMutation.mutate(payload)}
        loading={createMutation.isPending}
      />

      <BrowseHfModal open={browseOpen} onClose={() => setBrowseOpen(false)} />

      <EditModelModal
        model={editing}
        onClose={() => setEditing(null)}
        onSubmit={(payload) =>
          editing && updateMutation.mutate({ id: editing.id, payload })
        }
        loading={updateMutation.isPending}
      />
    </>
  );
}

// ---------------------------------------------------------- create modal

interface CreateModelFormValues extends Omit<LLMModelCreate, "size_bytes"> {
  size_value?: number;
  size_unit?: SizeUnit;
}

function CreateModelModal({
  open,
  onClose,
  onSubmit,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: LLMModelCreate) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<CreateModelFormValues>();

  const handleFinish = (values: CreateModelFormValues) => {
    const { size_value, size_unit = "GB", ...rest } = values;
    const rawVal = typeof size_value === "number" && size_value >= 0 ? size_value : 0;
    const size_bytes = Math.round(rawVal * UNIT_FACTORS[size_unit]);
    onSubmit({
      ...rest,
      size_bytes,
    });
  };

  return (
    <Modal
      title={t("adminModels.createModal.title")}
      open={open}
      width="min(560px, calc(100vw - 24px))"
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t("adminModels.createModal.register")}
      cancelText={t("common.cancel")}
      confirmLoading={loading}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        validateTrigger="onSubmit"
        initialValues={{
          family: "qwen-3.5",
          quantization: "Q4_K_XL",
          context_length: 32768,
          size_value: 4.5,
          size_unit: "GB" as SizeUnit,
          supports_vision: false,
          supports_tool_use: true,
          is_active: true,
          default_temperature: 0.7,
          default_top_p: 0.9,
        }}
      >
        <Form.Item
          name="name"
          label={t("adminModels.createModal.nameLabel")}
          rules={[{ required: true, message: t("adminModels.createModal.nameRequired") }]}
        >
          <Input autoFocus placeholder={t("adminModels.createModal.namePlaceholder")} />
        </Form.Item>

        <Form.Item
          name="family"
          label={t("adminModels.createModal.familyLabel")}
          rules={[{ required: true }]}
          extra={t("adminModels.createModal.familyHelp")}
        >
          <Input placeholder={t("adminModels.createModal.familyPlaceholder")} />
        </Form.Item>

        <Form.Item
          name="gguf_path"
          label={t("adminModels.createModal.ggufPathLabel")}
          rules={[{ required: true }]}
        >
          <Input placeholder={t("adminModels.createModal.ggufPathPlaceholder")} />
        </Form.Item>

        <Form.Item name="mmproj_path" label={t("adminModels.createModal.mmprojLabel")}>
          <Input placeholder={t("adminModels.createModal.mmprojPlaceholder")} />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={24} sm={8}>
            <Form.Item
              name="quantization"
              label={t("adminModels.createModal.quantLabel")}
              rules={[{ required: true }]}
            >
              <Input placeholder={t("adminModels.createModal.quantPlaceholder")} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="context_length" label={t("adminModels.createModal.contextLabel")}>
              <InputNumber min={128} max={1_000_000} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item label={t("adminModels.sizeValueLabel")}>
              <Space.Compact style={{ width: "100%" }}>
                <Form.Item name="size_value" noStyle>
                  <InputNumber min={0} step={0.1} style={{ width: "62%" }} />
                </Form.Item>
                <Form.Item name="size_unit" noStyle>
                  <Select
                    aria-label={t("adminModels.sizeUnitAria")}
                    style={{ width: "38%" }}
                    options={[
                      { value: "GB", label: t("adminModels.units.GB") },
                      { value: "MB", label: t("adminModels.units.MB") },
                      { value: "B", label: t("adminModels.units.B") },
                    ]}
                  />
                </Form.Item>
              </Space.Compact>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={8}>
            <Form.Item
              name="supports_tool_use"
              label={t("adminModels.createModal.toolUse")}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              name="supports_vision"
              label={t("adminModels.createModal.vision")}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              name="is_active"
              label={t("adminModels.createModal.active")}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="description" label={t("adminModels.createModal.descriptionLabel")}>
          <Input.TextArea rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

// ------------------------------------------------------------ edit modal

function EditModelModal({
  model,
  onClose,
  onSubmit,
  loading,
}: {
  model: LLMModelAdmin | null;
  onClose: () => void;
  onSubmit: (payload: LLMModelUpdate) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<LLMModelUpdate>();
  const open = model !== null;

  useEffect(() => {
    if (open && model) {
      form.setFieldsValue({
        description: model.description ?? "",
        is_active: model.is_active,
        default_temperature: model.default_temperature,
        default_top_p: model.default_top_p,
        benchmark_tps: model.benchmark_tps ?? undefined,
        benchmark_ttft_ms: model.benchmark_ttft_ms ?? undefined,
        notes: model.notes ?? "",
      });
    }
  }, [open, model, form]);

  return (
    <Modal
      title={model ? t("adminModels.editModal.title", { name: model.name }) : ""}
      open={open}
      width="min(540px, calc(100vw - 24px))"
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t("common.save")}
      cancelText={t("common.cancel")}
      confirmLoading={loading}
      destroyOnHidden
      forceRender
    >
      {model && (
        <Form
          form={form}
          layout="vertical"
          onFinish={onSubmit}
          initialValues={{
            description: model.description ?? "",
            is_active: model.is_active,
            default_temperature: model.default_temperature,
            default_top_p: model.default_top_p,
            benchmark_tps: model.benchmark_tps ?? undefined,
            benchmark_ttft_ms: model.benchmark_ttft_ms ?? undefined,
            notes: model.notes ?? "",
          }}
        >
          <Form.Item name="description" label={t("adminModels.editModal.descriptionLabel")}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="is_active"
            label={t("adminModels.editModal.active")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="default_temperature"
                label={t("adminModels.editModal.temperature")}
              >
                <InputNumber min={0} max={2} step={0.05} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="default_top_p" label={t("adminModels.editModal.topP")}>
                <InputNumber min={0} max={1} step={0.05} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="benchmark_tps" label={t("adminModels.editModal.benchTps")}>
                <InputNumber min={0} step={0.1} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="benchmark_ttft_ms" label={t("adminModels.editModal.ttft")}>
                <InputNumber min={0} step={1} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label={t("adminModels.editModal.notesLabel")}>
            <Input.TextArea
              rows={2}
              placeholder={t("adminModels.editModal.notesPlaceholder")}
            />
          </Form.Item>
        </Form>
      )}
    </Modal>
  );
}
