import {
  BookOutlined,
  CopyOutlined,
  DeleteOutlined,
  EyeOutlined,
  InboxOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Descriptions,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Skeleton,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createKnowledgeDocument,
  deleteKnowledgeDocument,
  getKnowledgeDocument,
  listKnowledgeDocuments,
  queryKnowledgeBase,
  reembedKnowledgeDocument,
  uploadKnowledgeDocumentFile,
  type KnowledgeQueryFullResponse,
} from "@/api/knowledge";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type {
  KnowledgeDocumentCreate,
  KnowledgeDocumentSummary,
} from "@/types";
import { formatBytes } from "@/utils/dictFormat";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

function formatDate(iso: string, lang: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const isEn = lang.toLowerCase().startsWith("en");
  if (isEn) {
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

function isFakeEmbedding(name: string): boolean {
  return name.startsWith("fake-hash-");
}

/** Escape HTML and highlight LLM-provided citations with yellow marker. */
function highlightCitations(text: string, citations: string[]): string {
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escaped = escape(text);

  const clean = citations.map((c) => c.trim()).filter((c) => c.length >= 4);
  if (clean.length === 0) return escaped;

  const patterns = clean
    .sort((a, b) => b.length - a.length)
    .map((c) => escape(c).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

  const regex = new RegExp(`(${patterns.join("|")})`, "gi");
  return escaped.replace(
    regex,
    '<mark style="background:rgba(250, 173, 20, 0.35);color:inherit;border-radius:3px;padding:0 2px">$1</mark>',
  );
}

export function AdminKnowledge() {
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage || i18n.language || "ru";
  const queryClient = useQueryClient();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useUrlParam("q", "", { replace: true });
  const [viewingDoc, setViewingDoc] = useState<KnowledgeDocumentSummary | null>(
    null,
  );
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchResults, setSearchResults] =
    useState<KnowledgeQueryFullResponse | null>(null);

  const [uploadForm] = Form.useForm<KnowledgeDocumentCreate>();
  const [searchForm] = Form.useForm<{ query: string; top_k: number }>();

  const me = useAuthStore((s) => s.user);
  const hasPermission = (perm: string) =>
    Boolean(
      me?.is_superuser ||
        (me?.permissions ? me.permissions.includes(perm) : me?.role === "admin"),
    );
  const canCreate = hasPermission("knowledge.create");
  const canDelete = hasPermission("knowledge.delete");
  const canReembed = hasPermission("knowledge.reembed");

  const workspace = useWorkspaceStore((s) => s.current);

  const documentsQuery = useQuery({
    queryKey: ["knowledge-documents", workspace?.id ?? "none"],
    queryFn: () => listKnowledgeDocuments(workspace?.id),
    enabled: Boolean(workspace?.id),
  });

  const detailQuery = useQuery({
    queryKey: ["knowledge-document-detail", viewingDoc?.id ?? "none"],
    queryFn: () => getKnowledgeDocument(viewingDoc!.id),
    enabled: Boolean(viewingDoc?.id),
  });

  const formatSourceType = (raw: string): string => {
    const key = (raw || "").trim().toLowerCase();
    return t(`knowledge.sourceTypes.${key}`, { defaultValue: raw });
  };

  const createMutation = useMutation({
    mutationFn: (payload: Omit<KnowledgeDocumentCreate, "workspace_id">) => {
      if (!workspace?.id) {
        return Promise.reject(new Error(t("knowledge.selectWorkspaceTitle")));
      }
      return createKnowledgeDocument({ ...payload, workspace_id: workspace.id });
    },
    onSuccess: (doc) => {
      notify.success(
        t("knowledge.uploaded", { title: doc.title, count: doc.chunk_count }),
      );
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      setUploadOpen(false);
      setUploadedFileName(null);
      uploadForm.resetFields();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("knowledge.uploadFailed");
      notify.error(t("knowledge.uploadFailed"), detail);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteKnowledgeDocument,
    onSuccess: (_res, deletedId) => {
      notify.success(t("knowledge.deleted"));
      if (viewingDoc?.id === deletedId) {
        setViewingDoc(null);
      }
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
    },
    onError: () => {
      notify.error(t("knowledge.deleteFailed"));
    },
  });

  const reembedMutation = useMutation({
    mutationFn: reembedKnowledgeDocument,
    onSuccess: (doc) => {
      notify.success(
        t("knowledge.reembedSuccessTitle"),
        t("knowledge.reembedSuccessDesc", {
          count: doc.chunk_count,
          model: doc.embedding_model,
        }),
      );
      queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
      queryClient.invalidateQueries({
        queryKey: ["knowledge-document-detail", doc.id],
      });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("knowledge.reembedFailed");
      notify.error(t("knowledge.reembedErrorTitle"), detail);
    },
  });

  const queryMutation = useMutation({
    mutationFn: (vars: { query: string; top_k: number }) =>
      queryKnowledgeBase({
        ...vars,
        workspace_id: workspace?.id ?? null,
      }),
    onSuccess: (response) => {
      setSearchResults(response);
    },
    onError: () => {
      notify.error(t("knowledge.queryFailed"));
    },
  });

  const docs = Array.isArray(documentsQuery.data) ? documentsQuery.data : [];
  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        (d.source_filename ?? "").toLowerCase().includes(q) ||
        d.source_type.toLowerCase().includes(q) ||
        d.embedding_model.toLowerCase().includes(q),
    );
  }, [docs, search]);
  const fakeEmbeddingDocs = docs.filter((d) =>
    isFakeEmbedding(d.embedding_model),
  );

  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const processSelectedFile = async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const textFormats = [
      "txt",
      "md",
      "csv",
      "text",
      "markdown",
      "json",
      "xml",
      "yaml",
      "yml",
      "rst",
      "html",
      "htm",
      "rtf",
    ];
    if (textFormats.includes(ext)) {
      try {
        const text = await file.text();
        const title = file.name.replace(/\.[^.]+$/, "");
        const resolvedSourceType: KnowledgeDocumentCreate["source_type"] =
          ext === "md" || ext === "markdown" ? "markdown" : "text";
        uploadForm.setFieldsValue({
          content: text,
          source_filename: file.name,
          source_type: resolvedSourceType,
          title,
        });
        setUploadedFileName(file.name);
        notify.success(
          t("knowledge.fileLoadedTitle", { name: file.name }),
          t("knowledge.fileLoadedDesc"),
        );
      } catch {
        notify.error(
          t("knowledge.fileReadErrorTitle"),
          t("knowledge.fileReadErrorDesc"),
        );
      }
    } else {
      if (!workspace?.id) {
        notify.error(
          t("knowledge.uploadFailed"),
          t("knowledge.selectWorkspaceTitle"),
        );
        return;
      }
      try {
        setUploading(true);
        const doc = await uploadKnowledgeDocumentFile(file, workspace.id);
        notify.success(
          t("knowledge.uploaded", {
            title: doc.title,
            count: doc.chunk_count,
          }),
        );
        queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] });
        setUploadOpen(false);
        setUploadedFileName(null);
        setIsDragging(false);
        uploadForm.resetFields();
      } catch (err: unknown) {
        const detail =
          (err as { response?: { data?: { detail?: string } } })?.response?.data
            ?.detail ?? t("knowledge.fileProcessFailed");
        notify.error(t("knowledge.uploadFailed"), detail);
      } finally {
        setUploading(false);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    await processSelectedFile(file);
  };

  const embedModelFilters = Array.from(
    new Set(docs.map((d) => d.embedding_model)),
  ).map((m) => ({
    text: isFakeEmbedding(m) ? t("knowledge.fakeHashFilter") : m,
    value: m,
  }));

  const sourceTypeFilters = Array.from(
    new Set(docs.map((d) => d.source_type)),
  ).map((m) => ({ text: formatSourceType(m), value: m }));

  const columns: DataTableColumn<KnowledgeDocumentSummary>[] = [
    {
      title: t("knowledge.columns.title"),
      dataIndex: "title",
      key: "title",
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.title.localeCompare(b.title),
      render: (title: unknown, doc: KnowledgeDocumentSummary) => {
        const label = String(title ?? "");
        return (
          <button
            type="button"
            onClick={() => setViewingDoc(doc)}
            title={label}
            aria-label={`${t("knowledge.viewDocument")}: ${label}`}
            style={{
              background: "transparent",
              border: 0,
              padding: 0,
              margin: 0,
              textAlign: "left",
              color: token.colorLink,
              fontWeight: 600,
              fontFamily: "inherit",
              fontSize: "inherit",
              cursor: "pointer",
              maxWidth: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              display: "block",
            }}
          >
            {label}
          </button>
        );
      },
    },
    {
      title: t("knowledge.columns.type"),
      dataIndex: "source_type",
      key: "type",
      width: 118,
      ellipsis: { showTitle: true },
      filters: sourceTypeFilters,
      onFilter: (v, r) => r.source_type === v,
      render: (typeName: unknown) => (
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
          {formatSourceType(String(typeName ?? ""))}
        </Tag>
      ),
    },
    {
      title: t("knowledge.columns.chunks"),
      dataIndex: "chunk_count",
      key: "chunks",
      width: 124,
      sorter: (a, b) => a.chunk_count - b.chunk_count,
    },
    {
      title: t("knowledge.columns.embeddingModel"),
      dataIndex: "embedding_model",
      key: "embed",
      width: 226,
      ellipsis: { showTitle: true },
      sorter: (a, b) => a.embedding_model.localeCompare(b.embedding_model),
      filters: embedModelFilters,
      onFilter: (v, r) => r.embedding_model === v,
      render: (name: unknown) => {
        const val = String(name ?? "");
        return isFakeEmbedding(val) ? (
          <Tooltip title={val}>
            <Tag
              {...tagColorProps("orange", {
                marginRight: 0,
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                verticalAlign: "bottom",
              })}
            >
              {t("knowledge.needsReembed")}
            </Tag>
          </Tooltip>
        ) : (
          <Tooltip title={val}>
            <Tag
              {...tagColorProps("green", {
                marginRight: 0,
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                verticalAlign: "bottom",
              })}
            >
              {val}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: t("knowledge.columns.uploaded"),
      dataIndex: "uploaded_at",
      key: "uploaded_at",
      width: 152,
      sorter: (a, b) =>
        new Date(a.uploaded_at).getTime() - new Date(b.uploaded_at).getTime(),
      render: (v: unknown) => (
        <Typography.Text
          type="secondary"
          style={{ fontSize: 12, whiteSpace: "nowrap" }}
        >
          {formatDate(v as string, lang)}
        </Typography.Text>
      ),
    },
    {
      title: t("common.actions"),
      key: "actions",
      width: 112,
      toggleable: false,
      render: (_: unknown, doc: KnowledgeDocumentSummary) => (
        <Space size={2}>
          <Tooltip title={t("knowledge.viewDocument")}>
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              aria-label={`${t("knowledge.viewDocument")}: ${doc.title}`}
              style={{ minWidth: 28, minHeight: 28 }}
              onClick={() => setViewingDoc(doc)}
            />
          </Tooltip>
          {canReembed && isFakeEmbedding(doc.embedding_model) && (
            <Tooltip title={t("knowledge.reembedTooltip")}>
              <Button
                type="text"
                icon={
                  <SyncOutlined
                    spin={
                      reembedMutation.isPending &&
                      reembedMutation.variables === doc.id
                    }
                  />
                }
                size="small"
                onClick={() => reembedMutation.mutate(doc.id)}
                style={{ color: token.colorWarning, minWidth: 28, minHeight: 28 }}
                disabled={reembedMutation.isPending}
                aria-label={`${t("knowledge.reembedAction")}: ${doc.title}`}
              />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm
              title={t("knowledge.deleteConfirm")}
              description={t("knowledge.deleteDescription")}
              onConfirm={() => deleteMutation.mutateAsync(doc.id)}
              okText={t("common.delete")}
              cancelText={t("common.cancel")}
              okButtonProps={{ danger: true }}
            >
              <Tooltip title={t("common.delete")}>
                <Button
                  danger
                  type="text"
                  icon={<DeleteOutlined />}
                  size="small"
                  aria-label={`${t("common.delete")}: ${doc.title}`}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const rawAnswer = searchResults?.answer?.trim() || null;
  const synthesisUnavailable =
    Boolean(searchResults && searchResults.matches.length > 0) &&
    (!rawAnswer || rawAnswer.startsWith("Не удалось"));
  const validAnswer =
    rawAnswer && !rawAnswer.startsWith("Не удалось") ? rawAnswer : null;

  if (!workspace) {
    return (
      <Alert
        type="info"
        showIcon
        title={t("knowledge.selectWorkspaceTitle")}
        description={t("knowledge.selectWorkspaceDesc")}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={t("knowledge.title")}
        subtitle={t("knowledge.subtitle")}
        onRefresh={() =>
          queryClient.invalidateQueries({ queryKey: ["knowledge-documents"] })
        }
        refreshLoading={documentsQuery.isFetching && !documentsQuery.isLoading}
        actions={
          <Space size={8} wrap>
            <Tooltip
              title={
                docs.length === 0
                  ? t("knowledge.testQueryEmptyHint", {
                      defaultValue:
                        "Сначала загрузите хотя бы один документ в базу знаний",
                    })
                  : undefined
              }
            >
              <Button
                icon={<SearchOutlined />}
                disabled={docs.length === 0}
                onClick={() => {
                  setSearchOpen(true);
                  setSearchResults(null);
                }}
              >
                {t("knowledge.testQuery")}
              </Button>
            </Tooltip>
            {canCreate && (
              <Button
                type={
                  !documentsQuery.isLoading && docs.length === 0
                    ? "default"
                    : "primary"
                }
                icon={<PlusOutlined />}
                onClick={() => setUploadOpen(true)}
              >
                {t("knowledge.uploadDocument")}
              </Button>
            )}
          </Space>
        }
      />

      {fakeEmbeddingDocs.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title={t("knowledge.fakeEmbeddingWarning", {
            count: fakeEmbeddingDocs.length,
          })}
          description={t("knowledge.fakeEmbeddingDescription")}
        />
      )}

      <DataTable<KnowledgeDocumentSummary>
        tableKey="knowledge"
        rowKey="id"
        fitContainer
        loading={documentsQuery.isLoading}
        error={documentsQuery.error}
        onRetry={() => documentsQuery.refetch()}
        columns={columns}
        dataSource={filteredDocs}
        pagination={{ pageSize: 20 }}
        size="small"
        leftToolbar={
          <Input.Search
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onSearch={(v) => setSearch(v)}
            placeholder={t("knowledge.searchPlaceholder", {
              defaultValue: "Поиск по названию, файлу, модели…",
            })}
            aria-label={t("knowledge.searchPlaceholder", {
              defaultValue: "Поиск по названию, файлу, модели…",
            })}
            style={{ width: 280, maxWidth: "100%" }}
          />
        }
        locale={{
          emptyText: documentsQuery.isLoading ? undefined : search.trim() &&
            docs.length > 0 ? (
            <EmptyState
              icon={<BookOutlined />}
              title={t("knowledge.emptyFilteredTitle", {
                defaultValue: "Документы не найдены",
              })}
              description={t("knowledge.emptyFilteredDesc", {
                defaultValue: "По вашему запросу нет подходящих документов.",
              })}
              primaryAction={
                <Button onClick={() => setSearch("")}>
                  {t("knowledge.resetSearch", {
                    defaultValue: "Сбросить поиск",
                  })}
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<BookOutlined />}
              title={t("knowledge.emptyTitle")}
              description={t("knowledge.emptyDesc")}
              primaryAction={
                canCreate ? (
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => setUploadOpen(true)}
                  >
                    {t("knowledge.uploadDocument")}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
      />

      {/* Document Viewer Drawer */}
      <Drawer
        title={viewingDoc?.title ?? t("knowledge.viewerTitle")}
        open={Boolean(viewingDoc)}
        onClose={() => setViewingDoc(null)}
        size="min(680px, 100vw)"
        styles={{
          wrapper: { maxWidth: "100vw" },
          body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
        }}
        destroyOnHidden
        extra={
          detailQuery.data ? (
            <Button
              size="small"
              icon={<CopyOutlined />}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(detailQuery.data.content);
                  notify.success(t("knowledge.copied"));
                } catch {
                  /* ignore clipboard permission errors */
                }
              }}
            >
              {t("knowledge.copyContent")}
            </Button>
          ) : null
        }
      >
        {detailQuery.isLoading ? (
          <Skeleton active paragraph={{ rows: 10 }} />
        ) : detailQuery.isError ? (
          <QueryErrorAlert
            error={detailQuery.error}
            onRetry={() => detailQuery.refetch()}
          />
        ) : detailQuery.data ? (
          <div>
            <Descriptions
              column={2}
              size="small"
              bordered
              style={{ marginBottom: 16 }}
              items={[
                {
                  key: "type",
                  label: t("knowledge.metaType"),
                  children: (
                    <Tag style={{ marginRight: 0 }}>
                      {formatSourceType(detailQuery.data.source_type)}
                    </Tag>
                  ),
                },
                {
                  key: "filename",
                  label: t("knowledge.metaFilename"),
                  children: detailQuery.data.source_filename || "—",
                },
                {
                  key: "chunks",
                  label: t("knowledge.metaChunks"),
                  children: detailQuery.data.chunk_count,
                },
                {
                  key: "size",
                  label: t("knowledge.metaSize"),
                  children: formatBytes(
                    new TextEncoder().encode(detailQuery.data.content).length,
                    lang,
                  ),
                },
                {
                  key: "model",
                  label: t("knowledge.metaModel"),
                  children: (
                    <Space size={4} wrap>
                      <Tag
                        {...tagColorProps(
                          isFakeEmbedding(detailQuery.data.embedding_model)
                            ? "orange"
                            : "green",
                          { marginRight: 0 },
                        )}
                      >
                        {isFakeEmbedding(detailQuery.data.embedding_model)
                          ? t("knowledge.needsReembed")
                          : detailQuery.data.embedding_model}
                      </Tag>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        ({detailQuery.data.embedding_dim}d)
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  key: "uploaded",
                  label: t("knowledge.metaUploaded"),
                  children: formatDate(detailQuery.data.uploaded_at, lang),
                },
              ]}
            />

            <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 8 }}>
              {t("knowledge.extractedContent")}
            </Typography.Title>
            <div
              style={{
                background: token.colorFillQuaternary,
                border: `1px solid ${token.colorBorderSecondary}`,
                borderRadius: 8,
                padding: "14px 16px",
                fontSize: 13,
                lineHeight: 1.65,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                maxHeight: "calc(100vh - 290px)",
                overflowY: "auto",
              }}
            >
              {detailQuery.data.content}
            </div>
          </div>
        ) : null}
      </Drawer>

      {/* Upload modal */}
      <Modal
        open={uploadOpen}
        title={t("knowledge.uploadModalTitle")}
        onCancel={() => {
          setUploadOpen(false);
          setUploadedFileName(null);
          setIsDragging(false);
          uploadForm.resetFields();
        }}
        onOk={() => uploadForm.submit()}
        okText={t("knowledge.upload")}
        cancelText={t("common.cancel")}
        confirmLoading={createMutation.isPending || uploading}
        width="min(680px, calc(100vw - 24px))"
        destroyOnHidden
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.csv,.pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.odt,.ods,.odp,.rtf,.json,.xml,.yaml,.yml,.rst,.html,.htm"
          style={{ display: "none" }}
          onChange={handleFileChange}
        />

        <div
          role="button"
          tabIndex={0}
          aria-label={t("knowledge.dropzoneAriaLabel")}
          onClick={handleFileSelect}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleFileSelect();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void processSelectedFile(f);
          }}
          style={{
            border: `2px dashed ${isDragging ? token.colorPrimary : token.colorBorder}`,
            borderRadius: 8,
            padding: "28px 16px",
            textAlign: "center",
            cursor: "pointer",
            transition: "border-color 0.2s, background-color 0.2s",
            marginBottom: 8,
            background: isDragging
              ? token.colorPrimaryBg
              : token.colorFillQuaternary,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = token.colorPrimary;
          }}
          onMouseLeave={(e) => {
            if (!isDragging) e.currentTarget.style.borderColor = token.colorBorder;
          }}
        >
          {uploading ? (
            <Space orientation="vertical" size={8} align="center">
              <Spin />
              <Typography.Text>
                {t("knowledge.dropzoneUploading")}
              </Typography.Text>
            </Space>
          ) : uploadedFileName ? (
            <div>
              <InboxOutlined
                style={{
                  fontSize: 32,
                  color: token.colorSuccess,
                  marginBottom: 8,
                }}
              />
              <br />
              <Tag
                {...tagColorProps("green", {
                  fontSize: 14,
                  padding: "4px 12px",
                })}
              >
                {uploadedFileName}
              </Tag>
              <br />
              <Typography.Text
                type="secondary"
                style={{ fontSize: 12, marginTop: 8, display: "inline-block" }}
              >
                {t("knowledge.dropzoneLoadedHint")}
              </Typography.Text>
            </div>
          ) : (
            <div>
              <InboxOutlined
                style={{
                  fontSize: 32,
                  color: token.colorTextTertiary,
                  marginBottom: 8,
                }}
              />
              <br />
              <Typography.Text strong>
                {t("knowledge.dropzoneTitle")}
              </Typography.Text>
              <br />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t("knowledge.dropzoneFormats")}
              </Typography.Text>
              <br />
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                {t("knowledge.dropzoneBinaryHint")}
              </Typography.Text>
            </div>
          )}
        </div>

        <Divider plain style={{ margin: "16px 0" }}>
          <Typography.Text type="secondary">
            {t("knowledge.orPasteManually")}
          </Typography.Text>
        </Divider>

        <Form
          form={uploadForm}
          layout="vertical"
          initialValues={{ source_type: "text" }}
          onFinish={(values) => createMutation.mutate(values)}
        >
          <Form.Item name="source_filename" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="source_type" hidden initialValue="text">
            <Input />
          </Form.Item>
          <Form.Item
            name="title"
            label={
              <span>
                {t("knowledge.documentTitle")}&nbsp;
                <Tooltip title={t("knowledge.titleTooltip")}>
                  <QuestionCircleOutlined
                    style={{ color: token.colorTextTertiary }}
                  />
                </Tooltip>
              </span>
            }
            rules={[
              { required: true, message: t("knowledge.titleRequired") },
            ]}
          >
            <Input placeholder={t("knowledge.documentTitlePlaceholder")} />
          </Form.Item>
          <Form.Item
            name="content"
            label={
              <span>
                {t("knowledge.content")}&nbsp;
                <Tooltip title={t("knowledge.contentHelp")}>
                  <QuestionCircleOutlined
                    style={{ color: token.colorTextTertiary }}
                  />
                </Tooltip>
              </span>
            }
            rules={[
              { required: true, message: t("knowledge.contentRequired") },
            ]}
          >
            <Input.TextArea
              rows={10}
              placeholder={t("knowledge.contentPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Test query modal */}
      <Modal
        open={searchOpen}
        title={t("knowledge.queryModalTitle")}
        onCancel={() => {
          setSearchOpen(false);
          setSearchResults(null);
          searchForm.resetFields();
        }}
        footer={null}
        width="min(720px, calc(100vw - 24px))"
        destroyOnHidden
      >
        <Form
          form={searchForm}
          layout="vertical"
          initialValues={{ top_k: 5 }}
          onFinish={(values) => queryMutation.mutate(values)}
        >
          <Form.Item
            name="query"
            label={t("knowledge.query")}
            rules={[{ required: true, message: t("knowledge.queryRequired") }]}
          >
            <Input.TextArea
              autoFocus
              rows={2}
              placeholder={t("knowledge.queryPlaceholder")}
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  searchForm.submit();
                }
              }}
            />
          </Form.Item>
          <Form.Item name="top_k" hidden>
            <InputNumber />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={queryMutation.isPending}
            icon={<SearchOutlined />}
          >
            {t("common.search")}
          </Button>
        </Form>

        {searchResults && (
          <div style={{ marginTop: 16 }}>
            {validAnswer ? (
              <div
                style={{
                  background: token.colorSuccessBg,
                  border: `1px solid ${token.colorSuccessBorder}`,
                  borderRadius: 8,
                  padding: "16px 20px",
                  marginBottom: 12,
                }}
              >
                <Typography.Paragraph style={{ marginBottom: 0, fontSize: 15 }}>
                  {validAnswer}
                </Typography.Paragraph>
              </div>
            ) : synthesisUnavailable ? (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                title={t("knowledge.synthesisUnavailable")}
              />
            ) : searchResults.matches.length === 0 ? (
              <Typography.Text type="secondary">
                {t("knowledge.noMatches")}
              </Typography.Text>
            ) : null}

            {searchResults.matches.length > 0 && (
              <details
                open={synthesisUnavailable || undefined}
                style={{ marginTop: 8 }}
              >
                <summary
                  style={{
                    cursor: "pointer",
                    color: token.colorTextTertiary,
                    fontSize: 13,
                    userSelect: "none",
                  }}
                >
                  {t("knowledge.sourcesCount", {
                    count: searchResults.matches.length,
                  })}
                </summary>
                <div style={{ marginTop: 8 }}>
                  {searchResults.matches.map((m) => {
                    const similarityPct = Math.max(
                      0,
                      Math.min(100, Math.round((1 - m.distance) * 100)),
                    );
                    return (
                      <details
                        key={m.chunk_id}
                        open={synthesisUnavailable || undefined}
                        style={{ marginBottom: 6 }}
                      >
                        <summary
                          style={{
                            cursor: "pointer",
                            fontSize: 12,
                            color: token.colorTextSecondary,
                            padding: "4px 0",
                            userSelect: "none",
                          }}
                        >
                          <Typography.Text strong style={{ fontSize: 12 }}>
                            {m.document_title}
                          </Typography.Text>
                          {" · "}
                          <Tooltip
                            title={`Cosine distance: ${m.distance.toFixed(4)}`}
                          >
                            <span
                              style={{
                                borderBottom: `1px dotted ${token.colorTextTertiary}`,
                              }}
                            >
                              {t("knowledge.chunkSimilarity", {
                                idx: m.chunk_idx,
                                pct: similarityPct,
                              })}
                            </span>
                          </Tooltip>
                        </summary>
                        <div
                          style={{
                            padding: "8px 12px",
                            background: token.colorFillQuaternary,
                            borderRadius: 6,
                            border: `1px solid ${token.colorBorderSecondary}`,
                            fontSize: 12,
                            lineHeight: 1.6,
                            marginTop: 4,
                          }}
                          dangerouslySetInnerHTML={{
                            __html: highlightCitations(
                              m.text,
                              searchResults.citations ?? [],
                            ),
                          }}
                        />
                      </details>
                    );
                  })}
                </div>
              </details>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
