import { ArrowLeftOutlined, DownloadOutlined, SearchOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Row,
  Space,
  Steps,
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { toWsBaseUrl } from "@/api/client";
import {
  listActiveDownloads,
  listHfRepoFiles,
  searchHfModels,
  startHfDownload,
} from "@/api/hf";
import { useAuthStore } from "@/store/auth";
import type {
  HfActiveDownload,
  HfDownloadEvent,
  HfDownloadRequest,
  HfFile,
  HfRepoSummary,
} from "@/types";
import { formatBytes } from "@/utils/dictFormat";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

function guessDefaults(
  filename: string,
): Pick<HfDownloadRequest, "name" | "family" | "quantization"> {
  const base = filename.replace(/\.gguf$/i, "");

  const quantMatch = base.match(
    /(UD-)?(IQ?\d_[KS]?_?[A-Z0-9]*|Q\d_[KS]?_?[A-Z0-9]*|F16|BF16|F32)/i,
  );
  const quantization = quantMatch ? quantMatch[0] : "";

  const lower = base.toLowerCase();
  let family = "";
  if (lower.startsWith("gemma")) family = lower.match(/gemma-?\d+/)?.[0] ?? "gemma";
  else if (lower.startsWith("ministral")) family = "ministral";
  else if (lower.startsWith("shieldstral") || lower.startsWith("mistral")) family = "mistral";
  else if (lower.startsWith("granite")) family = "granite";
  else if (lower.startsWith("nomic")) family = "nomic-embed";
  else if (lower.startsWith("llama")) family = lower.match(/llama-?\d/)?.[0] ?? "llama";
  else if (lower.startsWith("phi")) family = "phi";

  let name = base;
  if (quantization) {
    name = base.replace(new RegExp(`[-_]?${quantization}.*$`, "i"), "");
  }
  name = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return { name, family, quantization };
}

export function BrowseHfModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [query, setQuery] = useState("");
  const [selectedRepo, setSelectedRepo] = useState<HfRepoSummary | null>(null);
  const [selectedFile, setSelectedFile] = useState<HfFile | null>(null);
  const [resumeDownloadId, setResumeDownloadId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep(0);
      setQuery("");
      setSelectedRepo(null);
      setSelectedFile(null);
      setResumeDownloadId(null);
    }
  }, [open]);

  const handleResume = (row: HfActiveDownload) => {
    setSelectedRepo({
      repo_id: row.repo_id,
      downloads: null,
      likes: null,
      last_modified: null,
      library_name: null,
      tags: [],
    });
    setSelectedFile({
      filename: row.filename,
      size_bytes: row.total ?? null,
    });
    setResumeDownloadId(row.download_id);
    setStep(2);
  };

  const titleText = useMemo(() => {
    if (step === 0) return t("browseHf.title");
    if (step === 1) return t("browseHf.filesIn", { repo: selectedRepo?.repo_id ?? "" });
    return t("browseHf.downloadTitle", { filename: selectedFile?.filename ?? "" });
  }, [step, selectedRepo, selectedFile, t]);

  return (
    <Modal
      title={
        <Typography.Text
          strong
          ellipsis={{ tooltip: titleText }}
          style={{ maxWidth: "calc(100% - 36px)", display: "inline-block", verticalAlign: "bottom" }}
        >
          {titleText}
        </Typography.Text>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width="min(960px, calc(100vw - 48px))"
      destroyOnHidden
    >
      <Steps
        size="small"
        current={step}
        style={{ marginBottom: 16 }}
        items={[
          { title: t("browseHf.step1Search") },
          { title: t("browseHf.step2Files") },
          { title: t("browseHf.step3Download") },
        ]}
      />

      {step === 0 && (
        <SearchStep
          query={query}
          onQueryChange={setQuery}
          onPick={(repo) => {
            setSelectedRepo(repo);
            setStep(1);
          }}
          onResume={handleResume}
        />
      )}

      {step === 1 && selectedRepo && (
        <FilesStep
          repo={selectedRepo}
          onBack={() => setStep(0)}
          onPick={(file) => {
            setSelectedFile(file);
            setStep(2);
          }}
        />
      )}

      {step === 2 && selectedRepo && selectedFile && (
        <DownloadStep
          repo={selectedRepo}
          file={selectedFile}
          resumeDownloadId={resumeDownloadId}
          onBack={() => setStep(resumeDownloadId ? 0 : 1)}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- Step 1: search

function SearchStep({
  query,
  onQueryChange,
  onPick,
  onResume,
}: {
  query: string;
  onQueryChange: (q: string) => void;
  onPick: (repo: HfRepoSummary) => void;
  onResume: (row: HfActiveDownload) => void;
}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["hf-search", query],
    queryFn: () => searchHfModels(query, 20),
    enabled: query.trim().length >= 3,
    staleTime: 60_000,
  });

  const { data: activeDownloads } = useQuery({
    queryKey: ["hf-active-downloads"],
    queryFn: listActiveDownloads,
    refetchInterval: 5_000,
    staleTime: 0,
  });
  const runningDownloads = (activeDownloads ?? []).filter(
    (d) => d.status === "running",
  );

  const columns: ColumnsType<HfRepoSummary> = [
    {
      title: t("browseHf.columns.repository"),
      dataIndex: "repo_id",
      key: "repo_id",
      render: (id: string, record) => (
        <Space orientation="vertical" size={2}>
          <Typography.Text strong>{id}</Typography.Text>
          <Space size={4} wrap>
            {record.tags
              .filter(
                (tg) =>
                  tg === "gguf" ||
                  (tg.startsWith("base_model:") === false &&
                    tg.length < 20 &&
                    !tg.startsWith("region:") &&
                    !tg.startsWith("license:")),
              )
              .slice(0, 6)
              .map((tg) => (
                <Tag key={tg} style={{ fontSize: 10 }}>
                  {tg}
                </Tag>
              ))}
          </Space>
        </Space>
      ),
    },
    {
      title: t("browseHf.columns.downloads"),
      dataIndex: "downloads",
      key: "downloads",
      width: 130,
      align: "right",
      render: (n: number | null) =>
        n != null ? n.toLocaleString(isEn ? "en-US" : "ru-RU") : "—",
    },
    {
      title: t("browseHf.columns.likes"),
      dataIndex: "likes",
      key: "likes",
      width: 80,
      align: "right",
      render: (n: number | null) =>
        n != null ? n.toLocaleString(isEn ? "en-US" : "ru-RU") : "—",
    },
    {
      title: "",
      key: "pick",
      width: 120,
      render: (_, record) => (
        <Button
          type="link"
          onClick={() => onPick(record)}
          aria-label={`${t("browseHf.browseFiles")}: ${record.repo_id}`}
        >
          {t("browseHf.browseFiles")}
        </Button>
      ),
    },
  ];

  return (
    <>
      <Space.Compact style={{ width: "100%", marginBottom: 16 }}>
        <Input
          autoFocus
          placeholder={t("browseHf.searchPlaceholder")}
          aria-label={t("browseHf.searchAria")}
          prefix={<SearchOutlined />}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onPressEnter={() => refetch()}
          allowClear
        />
        <Button
          type="primary"
          onClick={() => refetch()}
          loading={isFetching}
          aria-label={t("common.search")}
        >
          {t("common.search")}
        </Button>
      </Space.Compact>

      {runningDownloads.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={t("browseHf.activeDownloadsTitle", {
            count: runningDownloads.length,
          })}
          description={
            <Space orientation="vertical" size={4} style={{ width: "100%" }}>
              {runningDownloads.map((d) => {
                const percent =
                  d.total && d.total > 0
                    ? Math.round((d.downloaded / d.total) * 100)
                    : null;
                return (
                  <Space
                    key={d.download_id}
                    style={{ width: "100%", justifyContent: "space-between" }}
                  >
                    <Typography.Text>
                      <Typography.Text code>{d.filename}</Typography.Text>
                      {" — "}
                      {d.repo_id}
                      {percent != null && (
                        <Typography.Text type="secondary">
                          {" "}
                          · {percent}%
                        </Typography.Text>
                      )}
                    </Typography.Text>
                    <Button size="small" type="primary" onClick={() => onResume(d)}>
                      {t("browseHf.resumeDownload")}
                    </Button>
                  </Space>
                );
              })}
            </Space>
          }
          style={{ marginBottom: 12 }}
        />
      )}

      {query.length > 0 && query.length < 3 && (
        <Alert
          type="info"
          showIcon
          title={t("browseHf.searchMinChars")}
          style={{ marginBottom: 12 }}
        />
      )}
      {isError && (
        <Alert
          type="error"
          showIcon
          title={t("browseHf.searchFailed")}
          style={{ marginBottom: 12 }}
        />
      )}

      <Table<HfRepoSummary>
        rowKey="repo_id"
        columns={columns}
        dataSource={data ?? []}
        loading={isFetching && query.length >= 3}
        pagination={{ pageSize: 10, size: "small" }}
        size="small"
        scroll={{ x: "max-content" }}
        locale={{
          emptyText:
            query.trim().length >= 3 ? t("browseHf.noResults") : t("browseHf.enterQuery"),
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------- Step 2: files

function FilesStep({
  repo,
  onBack,
  onPick,
}: {
  repo: HfRepoSummary;
  onBack: () => void;
  onPick: (file: HfFile) => void;
}) {
  const { t, i18n } = useTranslation();
  const tagColorProps = useTagColorProps();

  const { data, isFetching, isError } = useQuery({
    queryKey: ["hf-files", repo.repo_id],
    queryFn: () => listHfRepoFiles(repo.repo_id),
    staleTime: 5 * 60_000,
  });

  const isMmproj = (filename: string): boolean =>
    /(^|[/ _-])mmproj/i.test(filename);

  const repoHasMmproj = (data ?? []).some((f) => isMmproj(f.filename));

  const columns: ColumnsType<HfFile> = [
    {
      title: t("browseHf.columns.file"),
      dataIndex: "filename",
      key: "filename",
      render: (name: string) => (
        <Space wrap>
          <Typography.Text code>{name}</Typography.Text>
          {isMmproj(name) && (
            <Tag {...tagColorProps("purple", { marginRight: 0 })}>
              {t("browseHf.visionProjectorTag")}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t("browseHf.columns.size"),
      dataIndex: "size_bytes",
      key: "size",
      width: 140,
      align: "right",
      render: (val: number | null | undefined) => formatBytes(val, i18n.language),
    },
    {
      title: "",
      key: "pick",
      width: 160,
      render: (_, record) => {
        if (isMmproj(record.filename)) {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t("browseHf.mmprojNotMain")}
            </Typography.Text>
          );
        }
        return (
          <Button
            type="primary"
            size="small"
            onClick={() => onPick(record)}
            aria-label={`${t("browseHf.useThis")}: ${record.filename}`}
          >
            {t("browseHf.useThis")}
          </Button>
        );
      },
    },
  ];

  return (
    <>
      <Space style={{ marginBottom: 12 }} wrap>
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={onBack}
          aria-label={t("common.back")}
        >
          {t("common.back")}
        </Button>
        <Typography.Text type="secondary">
          {t("browseHf.showingGguf")} <Typography.Text code>{repo.repo_id}</Typography.Text>
        </Typography.Text>
      </Space>

      {isError && (
        <Alert
          type="error"
          showIcon
          title={t("browseHf.loadFilesFailed")}
          style={{ marginBottom: 12 }}
        />
      )}

      {repoHasMmproj && (
        <Alert
          type="info"
          showIcon
          title={t("browseHf.mmprojBannerTitle")}
          description={t("browseHf.mmprojBannerDescr")}
          style={{ marginBottom: 12 }}
        />
      )}

      <Table<HfFile>
        rowKey="filename"
        columns={columns}
        dataSource={data ?? []}
        loading={isFetching}
        pagination={{ pageSize: 20, size: "small" }}
        size="small"
        scroll={{ x: "max-content" }}
      />
    </>
  );
}

// ---------------------------------------------------------- Step 3: download + WS

function DownloadStep({
  repo,
  file,
  resumeDownloadId = null,
  onBack,
  onDone,
}: {
  repo: HfRepoSummary;
  file: HfFile;
  resumeDownloadId?: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token);
  const [form] = Form.useForm<HfDownloadRequest>();

  const [downloadId, setDownloadId] = useState<string | null>(
    resumeDownloadId,
  );
  const [progress, setProgress] = useState<{
    downloaded: number;
    total: number | null;
    file: string;
  } | null>(null);
  const [terminal, setTerminal] = useState<
    | { kind: "done"; model_name: string }
    | { kind: "error"; error: string }
    | null
  >(null);
  const wsRef = useRef<WebSocket | null>(null);

  const { data: allFiles } = useQuery({
    queryKey: ["hf-files", repo.repo_id],
    queryFn: () => listHfRepoFiles(repo.repo_id),
    staleTime: 5 * 60_000,
  });
  const mmprojCandidates = (allFiles ?? [])
    .filter((f) => f.filename.toLowerCase().includes("mmproj"))
    .map((f) => f.filename);
  const defaultMmproj =
    mmprojCandidates.find((f) => /f16/i.test(f)) ?? mmprojCandidates[0] ?? null;

  const defaults = useMemo(
    () => guessDefaults(file.filename),
    [file],
  );

  useEffect(() => {
    if (downloadId || !allFiles) return;
    const updates: Partial<HfDownloadRequest> = {};
    if (!form.isFieldTouched("mmproj_filename")) {
      updates.mmproj_filename = defaultMmproj;
    }
    if (!form.isFieldTouched("supports_vision")) {
      updates.supports_vision = Boolean(defaultMmproj);
    }
    if (Object.keys(updates).length > 0) {
      form.setFieldsValue(updates);
    }
  }, [allFiles, defaultMmproj, downloadId, form]);

  const startMutation = useMutation({
    mutationFn: startHfDownload,
    onSuccess: (resp) => {
      setDownloadId(resp.download_id);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("browseHf.downloadFailed");
      notify.error(detail);
    },
  });

  useEffect(() => {
    if (!downloadId || !token) return;
    const url = `${toWsBaseUrl()}/ws/admin/downloads/${downloadId}?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onmessage = (msg) => {
      try {
        const ev = JSON.parse(msg.data) as HfDownloadEvent;
        if (ev.type === "progress") {
          setProgress({
            downloaded: ev.downloaded,
            total: ev.total,
            file: ev.file,
          });
        } else if (ev.type === "download_complete") {
          setTerminal({ kind: "done", model_name: ev.model_name });
          queryClient.invalidateQueries({ queryKey: ["admin-models"] });
          queryClient.invalidateQueries({ queryKey: ["public-models"] });
          queryClient.invalidateQueries({ queryKey: ["active-llm-models"] });
          queryClient.invalidateQueries({ queryKey: ["all-llm-models"] });
        } else if (ev.type === "download_failed") {
          setTerminal({ kind: "error", error: ev.error });
        }
      } catch {
        // ignore malformed frames
      }
    };
    ws.onerror = () => {
      setTerminal({
        kind: "error",
        error: t("browseHf.wsInterrupted"),
      });
    };

    return () => {
      wsRef.current = null;
      ws.close();
    };
  }, [downloadId, token, queryClient, t]);

  const pct = useMemo(() => {
    if (!progress || !progress.total) return 0;
    return Math.floor((progress.downloaded / progress.total) * 100);
  }, [progress]);

  if (!downloadId) {
    return (
      <>
        <Space style={{ marginBottom: 12 }} wrap>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
            aria-label={t("common.back")}
          >
            {t("common.back")}
          </Button>
          <Typography.Text type="secondary">
            {repo.repo_id} / <Typography.Text code>{file.filename}</Typography.Text>
            {file.size_bytes ? ` · ${formatBytes(file.size_bytes, i18n.language)}` : ""}
          </Typography.Text>
        </Space>

        <Form<HfDownloadRequest>
          form={form}
          layout="vertical"
          onFinish={(values) =>
            startMutation.mutate({
              ...values,
              repo_id: repo.repo_id,
              filename: file.filename,
            })
          }
          initialValues={{
            name: defaults.name,
            family: defaults.family,
            quantization: defaults.quantization,
            context_length: 32768,
            supports_vision: !!defaultMmproj,
            supports_tool_use: true,
            default_temperature: 0.7,
            default_top_p: 0.9,
            mmproj_filename: defaultMmproj,
          }}
        >
          <Form.Item
            name="name"
            label={t("browseHf.form.nameLabel")}
            rules={[{ required: true, message: t("browseHf.form.nameRequired") }]}
            extra={t("browseHf.form.namePlaceholder")}
          >
            <Input autoFocus placeholder={t("browseHf.form.namePlaceholder")} />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="family"
                label={t("browseHf.form.familyLabel")}
                rules={[{ required: true }]}
              >
                <Input placeholder={t("browseHf.form.familyPlaceholder")} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="quantization"
                label={t("browseHf.form.quantLabel")}
                rules={[{ required: true }]}
              >
                <Input placeholder={t("browseHf.form.quantPlaceholder")} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="context_length"
                label={t("browseHf.form.contextLabel")}
                rules={[{ required: true }]}
              >
                <InputNumber min={128} max={1_000_000} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="mmproj_filename"
            label={t("browseHf.form.mmprojLabel")}
            extra={
              mmprojCandidates.length === 0
                ? t("browseHf.form.mmprojNone")
                : t("browseHf.form.mmprojHelp")
            }
          >
            <Input
              placeholder={
                mmprojCandidates.length === 0
                  ? t("browseHf.form.mmprojPlaceholder")
                  : mmprojCandidates.join(" · ")
              }
              disabled={mmprojCandidates.length === 0}
            />
          </Form.Item>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="supports_tool_use"
                label={t("browseHf.form.toolUse")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="supports_vision"
                label={t("browseHf.form.vision")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="description" label={t("browseHf.form.descriptionLabel")}>
            <Input.TextArea
              rows={2}
              placeholder={t("browseHf.form.descriptionPlaceholder")}
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              htmlType="submit"
              loading={startMutation.isPending}
              block
            >
              {t("browseHf.startDownload")}
            </Button>
          </Form.Item>
        </Form>
      </>
    );
  }

  return (
    <div style={{ padding: "16px 8px" }}>
      <Typography.Title level={5}>
        {t("browseHf.downloading", { filename: file.filename })}
      </Typography.Title>
      <Typography.Text type="secondary">
        {t("browseHf.from")} <Typography.Text code>{repo.repo_id}</Typography.Text>
      </Typography.Text>

      <Progress
        percent={terminal?.kind === "done" ? 100 : pct}
        status={
          terminal?.kind === "error"
            ? "exception"
            : terminal?.kind === "done"
              ? "success"
              : "active"
        }
        style={{ marginTop: 16 }}
      />
      {progress && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {progress.file}: {formatBytes(progress.downloaded, i18n.language)} /{" "}
          {formatBytes(progress.total, i18n.language)}
        </Typography.Text>
      )}

      {terminal?.kind === "done" && (
        <Alert
          type="success"
          showIcon
          title={t("browseHf.downloadComplete", { name: terminal.model_name })}
          style={{ marginTop: 16 }}
          action={
            <Button type="primary" onClick={onDone}>
              {t("common.close")}
            </Button>
          }
        />
      )}
      {terminal?.kind === "error" && (
        <Alert
          type="error"
          showIcon
          title={t("browseHf.downloadFailed")}
          description={terminal.error}
          style={{ marginTop: 16 }}
          action={<Button onClick={onDone}>{t("common.close")}</Button>}
        />
      )}
    </div>
  );
}
