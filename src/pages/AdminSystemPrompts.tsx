/**
 * Admin page «Системные промпты» (PER-111).
 */

import {
  EditOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  listSystemPrompts,
  resetSystemPrompt,
  updateSystemPrompt,
} from "@/api/systemPrompts";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useUrlParam } from "@/hooks/useUrlState";
import type { SystemPromptRead, SystemPromptUpdate } from "@/types";
import { notify } from "@/utils/notify";

interface EditFormValues {
  name: string;
  description: string;
  content: string;
}

function formatDate(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (isEn) {
    return d.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const time = d.toLocaleTimeString("ru-RU", { hour12: false });
  return `${day}.${month}.${year} ${time}`;
}

export function AdminSystemPrompts({ embedded = false }: { embedded?: boolean } = {}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const queryClient = useQueryClient();
  const { token } = theme.useToken();
  const [form] = Form.useForm<EditFormValues>();
  const [editing, setEditing] = useState<SystemPromptRead | null>(null);
  const [search, setSearch] = useUrlParam("q", "", { replace: true });

  const promptsQuery = useQuery({
    queryKey: ["system-prompts"],
    queryFn: listSystemPrompts,
  });

  const updateMutation = useMutation({
    mutationFn: ({ code, payload }: { code: string; payload: SystemPromptUpdate }) =>
      updateSystemPrompt(code, payload),
    onSuccess: () => {
      notify.success(t("systemPrompts.savedToast"));
      queryClient.invalidateQueries({ queryKey: ["system-prompts"] });
      setEditing(null);
      form.resetFields();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      if (
        detail &&
        typeof detail === "object" &&
        (detail as { code?: string }).code === "missing_placeholders"
      ) {
        const d = detail as { message?: string; missing?: string[] };
        const list = (d.missing ?? []).map((m) => `{{${m}}}`).join(", ");
        notify.error(d.message ?? t("systemPrompts.missingPlaceholdersToast"), list);
      } else {
        notify.error(t("systemPrompts.saveFailedToast"));
      }
    },
  });

  const resetMutation = useMutation({
    mutationFn: (code: string) => resetSystemPrompt(code),
    onSuccess: () => {
      notify.success(t("systemPrompts.resetToast"));
      queryClient.invalidateQueries({ queryKey: ["system-prompts"] });
      setEditing(null);
      form.resetFields();
    },
    onError: () => notify.error(t("systemPrompts.resetFailedToast")),
  });

  useEffect(() => {
    if (editing) {
      form.setFieldsValue({
        name: editing.name,
        description: editing.description ?? "",
        content: editing.content,
      });
    }
  }, [editing, form]);

  const rows = useMemo(() => {
    const all = promptsQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q),
    );
  }, [promptsQuery.data, search]);

  const columns: DataTableColumn<SystemPromptRead>[] = [
    {
      title: t("systemPrompts.columns.code"),
      dataIndex: "code",
      key: "code",
      width: 168,
      ellipsis: { showTitle: true },
      render: (code: unknown) => {
        const val = String(code ?? "");
        return (
          <Typography.Text
            code
            ellipsis={{ tooltip: val }}
            style={{ fontSize: 12, display: "block", maxWidth: "100%" }}
          >
            {val}
          </Typography.Text>
        );
      },
    },
    {
      title: t("systemPrompts.columns.name"),
      dataIndex: "name",
      key: "name",
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (name: unknown, row) => {
        const val = String(name ?? "");
        const previewSnippet =
          row.content.length > 360 ? `${row.content.slice(0, 360)}…` : row.content;
        return (
          <div style={{ minWidth: 0, maxWidth: "100%" }}>
            <Typography.Text
              strong
              ellipsis={{ tooltip: val }}
              style={{ display: "block", maxWidth: "100%" }}
            >
              {val}
            </Typography.Text>
            {row.description ? (
              <Typography.Paragraph
                type="secondary"
                style={{ marginBottom: 2, fontSize: 12 }}
                ellipsis={{ rows: 1, tooltip: row.description }}
              >
                {row.description}
              </Typography.Paragraph>
            ) : null}
            <Tooltip
              title={
                <pre
                  style={{
                    margin: 0,
                    maxWidth: 420,
                    maxHeight: 220,
                    overflow: "auto",
                    whiteSpace: "pre-wrap",
                    fontSize: 11,
                    fontFamily: "ui-monospace, SFMono-Regular, monospace",
                  }}
                >
                  {previewSnippet}
                </pre>
              }
            >
              <Typography.Text
                type="secondary"
                ellipsis
                style={{
                  display: "block",
                  maxWidth: "100%",
                  fontSize: 11,
                  fontFamily: "ui-monospace, SFMono-Regular, monospace",
                  opacity: 0.78,
                }}
              >
                {row.content.replace(/\s+/g, " ").trim()}
              </Typography.Text>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: t("systemPrompts.columns.placeholders"),
      dataIndex: "placeholders",
      key: "placeholders",
      width: 240,
      render: (placeholders: unknown) => {
        const ph = (placeholders as string[] | undefined) ?? [];
        if (ph.length === 0) {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t("systemPrompts.staticText")}
            </Typography.Text>
          );
        }
        const MAX_VISIBLE = 6;
        const visible = ph.slice(0, MAX_VISIBLE);
        const hidden = ph.slice(MAX_VISIBLE);
        return (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 4,
              maxWidth: "100%",
            }}
          >
            {visible.map((p) => (
              <Tooltip key={p} title={`{{${p}}}`}>
                <Tag
                  style={{
                    fontFamily: "monospace",
                    fontSize: 11,
                    margin: 0,
                    maxWidth: "100%",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {`{{${p}}}`}
                </Tag>
              </Tooltip>
            ))}
            {hidden.length > 0 && (
              <Tooltip
                title={
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 4,
                      maxWidth: 360,
                    }}
                  >
                    {hidden.map((p) => (
                      <code key={p} style={{ fontSize: 11 }}>
                        {`{{${p}}}`}
                      </code>
                    ))}
                  </div>
                }
              >
                <Tag
                  style={{
                    fontSize: 11,
                    margin: 0,
                    cursor: "help",
                    fontWeight: 600,
                  }}
                >
                  +{hidden.length}
                </Tag>
              </Tooltip>
            )}
          </div>
        );
      },
    },
    {
      title: t("systemPrompts.columns.updatedAt"),
      dataIndex: "updated_at",
      key: "updated_at",
      width: 148,
      sorter: (a, b) =>
        new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime(),
      render: (v: unknown) => (
        <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
          {formatDate(v as string, isEn)}
        </Typography.Text>
      ),
    },
    {
      title: t("systemPrompts.columns.actions"),
      key: "actions",
      width: 96,
      toggleable: false,
      render: (_: unknown, row) => (
        <Space size={4}>
          <Tooltip title={t("systemPrompts.editTooltip")}>
            <Button
              icon={<EditOutlined />}
              size="small"
              aria-label={t("systemPrompts.editAria", { code: row.code })}
              onClick={() => setEditing(row)}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          <Popconfirm
            title={t("systemPrompts.resetConfirmTitle")}
            description={t("systemPrompts.resetConfirmDesc")}
            okText={t("common.reset")}
            cancelText={t("common.cancel")}
            okButtonProps={{ danger: true }}
            onConfirm={() => resetMutation.mutate(row.code)}
          >
            <Tooltip title={t("systemPrompts.resetTooltip")}>
              <Button
                icon={<UndoOutlined />}
                size="small"
                danger
                aria-label={t("systemPrompts.resetAria", { code: row.code })}
                loading={
                  resetMutation.isPending && resetMutation.variables === row.code
                }
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const onSubmit = (values: EditFormValues) => {
    if (!editing) return;
    const patch: SystemPromptUpdate = {};
    if (values.name !== editing.name) patch.name = values.name;
    if ((values.description ?? "") !== (editing.description ?? "")) {
      patch.description = values.description || null;
    }
    if (values.content !== editing.content) patch.content = values.content;
    if (Object.keys(patch).length === 0) {
      notify.info(t("systemPrompts.noChangesToast"));
      setEditing(null);
      return;
    }
    updateMutation.mutate({ code: editing.code, payload: patch });
  };

  const handleRequestClose = () => {
    if (editing) {
      const vals = form.getFieldsValue(true) as Partial<EditFormValues>;
      const hasUnsaved =
        (vals.name ?? editing.name) !== editing.name ||
        (vals.description ?? editing.description ?? "") !==
          (editing.description ?? "") ||
        (vals.content ?? editing.content) !== editing.content;
      if (hasUnsaved) {
        Modal.confirm({
          title: t("systemPrompts.unsavedConfirmTitle", {
            defaultValue: "Закрыть без сохранения?",
          }),
          content: t("systemPrompts.unsavedConfirmDesc", {
            defaultValue:
              "В системном промпте есть несохранённые изменения. Они будут потеряны.",
          }),
          okText: t("systemPrompts.discardBtn", {
            defaultValue: "Закрыть без сохранения",
          }),
          okButtonProps: { danger: true },
          cancelText: t("common.cancel"),
          onOk: () => {
            setEditing(null);
            form.resetFields();
          },
        });
        return;
      }
    }
    setEditing(null);
    form.resetFields();
  };

  const handleRefresh = () =>
    queryClient.invalidateQueries({ queryKey: ["system-prompts"] });

  return (
    <>
      {!embedded && (
        <PageHeader
          title={t("systemPrompts.title")}
          subtitle={t("systemPrompts.subtitle")}
          onRefresh={handleRefresh}
          refreshLoading={promptsQuery.isFetching}
        />
      )}

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title={t("systemPrompts.infoTitle")}
        description={t("systemPrompts.infoDescPrefix")}
      />

      <DataTable<SystemPromptRead>
        tableKey="system-prompts"
        rowKey="code"
        fitContainer
        columns={columns}
        dataSource={rows}
        loading={promptsQuery.isLoading}
        error={promptsQuery.error}
        onRetry={() => promptsQuery.refetch()}
        size="small"
        pagination={false}
        leftToolbar={
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
            placeholder={t("systemPrompts.searchPlaceholder")}
            aria-label={t("systemPrompts.searchAria")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 340 }}
          />
        }
        toolbar={
          embedded ? (
            <Button
              icon={<ReloadOutlined />}
              onClick={handleRefresh}
              loading={promptsQuery.isFetching}
              aria-label={t("common.refresh")}
            >
              {t("common.refresh")}
            </Button>
          ) : undefined
        }
        locale={{
          emptyText: promptsQuery.isLoading ? undefined : (
            <EmptyState
              compact
              title={t("systemPrompts.emptyTitle")}
              description={t("systemPrompts.emptyDesc")}
            />
          ),
        }}
      />

      <Modal
        open={editing !== null}
        title={editing ? t("systemPrompts.modalTitle", { code: editing.code }) : ""}
        onCancel={handleRequestClose}
        onOk={() => form.submit()}
        okText={t("common.save")}
        cancelText={t("common.cancel")}
        confirmLoading={updateMutation.isPending}
        width="min(960px, calc(100vw - 24px))"
        destroyOnHidden
      >
        {editing && (
          <Form
            form={form}
            layout="vertical"
            onFinish={onSubmit}
            initialValues={{
              name: editing.name,
              description: editing.description ?? "",
              content: editing.content,
            }}
          >
            <Form.Item label={t("systemPrompts.codeLabel")}>
              <Input value={editing.code} disabled />
            </Form.Item>
            <Form.Item
              label={t("systemPrompts.nameLabel")}
              name="name"
              rules={[{ required: true, message: t("systemPrompts.nameRequired") }]}
            >
              <Input autoFocus maxLength={160} />
            </Form.Item>
            <Form.Item label={t("systemPrompts.descriptionLabel")} name="description">
              <Input.TextArea rows={2} maxLength={2000} />
            </Form.Item>
            {editing.placeholders.length > 0 && (
              <Form.Item
                label={
                  <span>
                    <ExclamationCircleOutlined
                      style={{ color: token.colorWarning, marginRight: 6 }}
                    />
                    {t("systemPrompts.requiredPlaceholders")}
                  </span>
                }
              >
                <Space size={[4, 4]} wrap>
                  {editing.placeholders.map((p) => (
                    <Tag key={p} style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {`{{${p}}}`}
                    </Tag>
                  ))}
                </Space>
              </Form.Item>
            )}
            <Form.Item
              label={t("systemPrompts.contentLabel")}
              name="content"
              rules={[{ required: true, message: t("systemPrompts.contentRequired") }]}
            >
              <Input.TextArea
                rows={20}
                style={{
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 12,
                }}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </>
  );
}
