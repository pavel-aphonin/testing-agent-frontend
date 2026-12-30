import { watchSocket } from "@/observability/product";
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
  Select,
  Switch,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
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
  const { t, i18n } = useTranslation();
  const [configure, setConfigure] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [selectedRepo, setSelectedRepo] = useState<HfRepoSummary | null>(null);
  const [selectedFile, setSelectedFile] = useState<HfFile | null>(null);
  const [resumeDownloadId, setResumeDownloadId] = useState<string | null>(null);

  const resetPicker = () => {
    setConfigure(false);
    setQuery("");
    setSearch("");
    setSelectedRepo(null);
    setSelectedFile(null);
    setResumeDownloadId(null);
  };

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
    setConfigure(true);
  };

  const isEn = i18n.language.startsWith("en");
  const term = query.trim();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(term), 300);
    return () => window.clearTimeout(timer);
  }, [term]);

  const canSearch = open && !configure && term.length >= 3 && term === search;
  const repos = useQuery({
    queryKey: ["hf-search", search],
    queryFn: () => searchHfModels(search, 20),
    enabled: canSearch,
    staleTime: 60_000,
    retry: false,
  });
  const repoId = selectedRepo?.repo_id;
  const files = useQuery({
    queryKey: ["hf-files", repoId],
    queryFn: () => listHfRepoFiles(repoId!),
    enabled: canSearch && !!repoId,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const searching = term.length >= 3 && (term !== search || repos.isFetching);
  const isProjector = (name: string) => /(^|[/ _-])mmproj/i.test(name);
  const size = (bytes: number | null | undefined) => {
    const formatted = formatBytes(bytes, i18n.language);
    return isEn ? formatted : formatted.replace(".", ",");
  };

  const { data: activeDownloads } = useQuery({
    queryKey: ["hf-active-downloads"],
    queryFn: listActiveDownloads,
    enabled: open && !configure,
    refetchInterval: 5_000,
    staleTime: 0,
  });
  const runningDownloads = (activeDownloads ?? []).filter(
    (d) => d.status === "running",
  );

  const failure = canSearch && (repos.isError ? repos : files.isError ? files : null);
  const repositories = canSearch ? repos.data ?? [] : [];
  const availableFiles = repoId ? files.data ?? [] : [];
  const canSelect = selectedRepo && selectedFile && !failure && !searching &&
    !files.isFetching && availableFiles.some((f) => f.filename === selectedFile.filename);

  return (
    <Modal
      rootClassName={configure ? "admin-editor" : "admin-editor mk-admin-form"}
      centered
      title={configure
        ? t("browseHf.downloadTitle", { filename: selectedFile?.filename ?? "" })
        : isEn ? "Search Hugging Face" : "Поиск на Hugging Face"}
      open={open}
      onCancel={onClose}
      afterClose={resetPicker}
      onOk={() => { if (canSelect) setConfigure(true); }}
      okText={isEn ? "Select" : "Выбрать"}
      okButtonProps={{ disabled: !canSelect }}
      cancelText={t("common.cancel")}
      footer={configure ? null : undefined}
      width={configure ? "min(960px, calc(100vw - 32px))" : "min(612px, calc(100vw - 24px))"}
      destroyOnHidden
    >
      {configure && selectedRepo && selectedFile ? (
        <DownloadStep
          repo={selectedRepo}
          file={selectedFile}
          resumeDownloadId={resumeDownloadId}
          onBack={() => {
            setConfigure(false);
            setResumeDownloadId(null);
          }}
          onDone={onClose}
        />
      ) : (
        <Form layout="vertical" component="div">
          <Form.Item
            label={isEn ? "Search" : "Поиск"}
            htmlFor="hf-search"
            help={term.length > 0 && term.length < 3 ? t("browseHf.searchMinChars") : undefined}
          >
            <Input
              id="hf-search"
              autoFocus
              allowClear
              maxLength={200}
              placeholder={t("browseHf.searchPlaceholder")}
              prefix={<SearchOutlined />}
              value={query}
              onChange={(event) => {
                const input = event.target.value;
                setQuery(input);
                if (input.trim() !== term) {
                  setSelectedRepo(null);
                  setSelectedFile(null);
                }
              }}
              onPressEnter={() => {
                if (term.length < 3) return;
                if (term !== search) setSearch(term);
                else void repos.refetch();
              }}
            />
          </Form.Item>
          <Form.Item label={t("browseHf.columns.repository")} htmlFor="hf-repository">
            <Select
              id="hf-repository"
              loading={searching}
              disabled={!repositories.length}
              placeholder={canSearch && !searching && !repositories.length && !failure
                ? t("browseHf.noResults") : isEn ? "Select a repository" : "Выберите репозиторий"}
              value={repoId}
              options={repositories.map((repo) => ({
                label: repo.repo_id,
                value: repo.repo_id,
                repo,
              }))}
              optionRender={({ data: { repo } }) => (
                <div className="mk-hf-option">
                  {repo.repo_id}
                  <small>
                    {t("browseHf.columns.downloads")} {repo.downloads?.toLocaleString(i18n.language) ?? "—"}
                    {" · "}{t("browseHf.columns.likes")} {repo.likes?.toLocaleString(i18n.language) ?? "—"}
                    {" · "}{repo.tags.filter((v) => v.length < 20 && !v.includes(":")).slice(0, 6).join(" ")}
                  </small>
                </div>
              )}
              onChange={(value) => {
                setSelectedRepo(repositories.find((repo) => repo.repo_id === value) ?? null);
                setSelectedFile(null);
              }}
            />
          </Form.Item>
          <Form.Item label={t("browseHf.columns.file")} htmlFor="hf-file">
            <Select
              id="hf-file"
              loading={files.isFetching}
              disabled={!availableFiles.length}
              placeholder={files.isSuccess && repoId && !availableFiles.length
                ? isEn ? "No GGUF files" : "Нет файлов GGUF"
                : isEn ? "Select a file" : "Выберите файл"}
              value={selectedFile?.filename}
              options={availableFiles.map(({ filename, size_bytes }) => ({
                label: filename,
                value: filename,
                disabled: isProjector(filename),
                detail: isProjector(filename) ? t("browseHf.mmprojNotMain") : size(size_bytes),
              }))}
              optionRender={({ data }) => (
                <div className="mk-hf-option">{data.label}<small>{data.detail}</small></div>
              )}
              onChange={(value) =>
                setSelectedFile(availableFiles.find((file) => file.filename === value) ?? null)}
            />
          </Form.Item>
          <Form.Item label={t("browseHf.columns.size")} htmlFor="hf-size">
            <Input id="hf-size" readOnly value={size(selectedFile?.size_bytes)} />
          </Form.Item>
          {failure && (
            <Alert type="error" showIcon
              title={t(repos.isError ? "browseHf.searchFailed" : "browseHf.loadFilesFailed")}
              action={<Button onClick={() => void failure.refetch()}>{isEn ? "Retry" : "Повторить"}</Button>}
            />
          )}
          {availableFiles.some((f) => isProjector(f.filename)) && (
            <Alert type="info" showIcon title={t("browseHf.mmprojBannerTitle")}
              description={t("browseHf.mmprojBannerDescr")} />
          )}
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
                        <Button size="small" type="primary" onClick={() => handleResume(d)}>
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
        </Form>
      )}
    </Modal>
  );
}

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
    // An immediate unmount (including StrictMode's remount) must not subscribe twice.
    let ws: WebSocket | undefined;
    let finished = false;
    const connect = window.setTimeout(() => {
      ws = new WebSocket(url);
      watchSocket(ws);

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
            finished = true;
            setTerminal({ kind: "done", model_name: ev.model_name });
            queryClient.invalidateQueries({ queryKey: ["admin-models"] });
            queryClient.invalidateQueries({ queryKey: ["public-models"] });
            queryClient.invalidateQueries({ queryKey: ["active-llm-models"] });
            queryClient.invalidateQueries({ queryKey: ["all-llm-models"] });
          } else if (ev.type === "download_failed") {
            finished = true;
            setTerminal({ kind: "error", error: ev.error });
          }
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (finished) return;
        setTerminal({
          kind: "error",
          error: t("browseHf.wsInterrupted"),
        });
      };
    }, 0);

    return () => {
      window.clearTimeout(connect);
      if (!ws) return;
      ws.onmessage = null;
      ws.onclose = null;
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
