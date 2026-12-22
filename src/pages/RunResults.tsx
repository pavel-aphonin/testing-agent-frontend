import {
  DownloadOutlined,
  EyeOutlined,
  FilterOutlined,
  PlayCircleOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Col,
  Input,
  Row,
  Segmented,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";

import { listRunDefects } from "@/api/defects";
import { getRunResults } from "@/api/runs";
import { AppSlots } from "@/components/AppSlots";
import { DefectsPanel } from "@/components/DefectsPanel";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { RunDiff } from "@/components/RunDiff";
import { RunTimeline } from "@/components/RunTimeline";
import { ScreenDetailDrawer } from "@/components/ScreenDetailDrawer";
import { StartFromScreenModal } from "@/components/StartFromScreenModal";
import { PathFinder } from "@/components/graph/PathFinder";
import { StateGraph } from "@/components/graph/StateGraph";
import {
  buildDisambiguatedScreenNames,
  normalizeGraphActionDetail,
} from "@/components/graph/graphTextUtils";
import { useActionLabel, useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { Run, RunEdgeSummary, RunScreenSummary, RunStatus } from "@/types";
import { compactDictLabel } from "@/utils/dictFormat";
import {
  formatHumanDeviceAndOs,
  formatHumanRunTiming,
  humanizeAppDisplayName,
} from "@/utils/humanize";
import { useTagColorProps } from "@/utils/tagColor";

const STATUS_COLOR: Record<string, string> = {
  pending: "default",
  queued: "default",
  starting: "processing",
  booting: "processing",
  installing: "processing",
  running: "processing",
  completed: "success",
  failed: "error",
  cancelled: "warning",
};

const VALID_RESULT_TABS = new Set(["summary", "graph", "defects", "screens"]);

/** Format date respecting locale — DD.MM.YYYY HH:MM:SS for Russian */
function formatDate(iso: string | null, lang?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (!lang || lang.startsWith("ru")) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const time = d.toLocaleTimeString("ru-RU", { hour12: false });
    return `${day}.${month}.${year} ${time}`;
  }
  return d.toLocaleString("en-US", { hour12: false });
}

function sanitizeCancelledDescription(
  raw: string | null | undefined,
): string | undefined {
  const s = (raw ?? "").trim();
  if (!s) return undefined;
  const internalPatterns = [
    /^cancel(led|ed)?(\b|\s|$)/i,
    /run\s+(was\s+)?cancel(led|ed)/i,
    /cancel(led|ed)\s+by\s+(user|operator|client|api)/i,
    /409\s*conflict/i,
    /cancellederror/i,
    /keyboardinterrupt/i,
    /traceback\s*\(/i,
    /asyncio\.exceptions/i,
    /worker\s+stopped/i,
    /aborted/i,
  ];
  if (internalPatterns.some((re) => re.test(s))) {
    return undefined;
  }
  return s;
}

function renderTransitionTooltip(
  edge: RunEdgeSummary,
  actionTitle: string,
  t: (k: string, opts?: Record<string, unknown>) => string,
): React.ReactNode | undefined {
  const details = edge.action_details_json;
  const rows: { label: string; value: string }[] = [];

  if (details && typeof details === "object") {
    const seenValues = new Set<string>();
    for (const [k, raw] of Object.entries(details)) {
      if (raw === null || raw === undefined || raw === "") continue;
      if (k === "start" || k === "end") continue;
      const strVal =
        typeof raw === "object" ? JSON.stringify(raw) : String(raw).trim();
      if (!strVal) continue;
      const fieldLabel = t(`runResults.tooltipFields.${k}`, {
        defaultValue: k,
      });
      const dedupKey = `${fieldLabel}:${strVal}`;
      if (seenValues.has(dedupKey)) continue;
      seenValues.add(dedupKey);
      rows.push({ label: fieldLabel, value: strVal });
    }
    const start = Array.isArray((details as Record<string, unknown>).start)
      ? ((details as Record<string, unknown>).start as unknown[])
      : null;
    const end = Array.isArray((details as Record<string, unknown>).end)
      ? ((details as Record<string, unknown>).end as unknown[])
      : null;
    if (start && start.length >= 2 && end && end.length >= 2) {
      rows.push({
        label: t("runResults.tooltipFields.trajectory"),
        value: `(${Math.round(Number(start[0]))}, ${Math.round(Number(start[1]))}) → (${Math.round(Number(end[0]))}, ${Math.round(Number(end[1]))})`,
      });
    }
  }

  if (edge.llm_reasoning) {
    rows.push({
      label: t("runResults.tooltipFields.reasoning"),
      value: edge.llm_reasoning,
    });
  }

  if (rows.length === 0) return undefined;

  return (
    <div style={{ maxWidth: 340, fontSize: 12, lineHeight: 1.45 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{actionTitle}</div>
      {rows.map((r, idx) => (
        <div key={idx} style={{ marginBottom: 2 }}>
          <span style={{ opacity: 0.75 }}>{r.label}:</span>{" "}
          <span style={{ wordBreak: "break-word" }}>{r.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Build a small Mermaid flowchart from the discovered edges. */
function buildMermaid(
  screens: RunScreenSummary[],
  edges: RunEdgeSummary[],
): string {
  const idFor = new Map<string, string>();
  screens.forEach((s, i) => idFor.set(s.screen_id_hash, `S${i}`));
  const lines: string[] = ["flowchart LR"];
  screens.forEach((s) => {
    const sid = idFor.get(s.screen_id_hash) ?? "?";
    const safeName = (s.name || s.screen_id_hash.slice(0, 8)).replace(
      /[^\w\s.\u0400-\u04FF-]/g,
      "",
    );
    lines.push(`  ${sid}["${safeName}"]`);
  });
  edges.forEach((e) => {
    const a = idFor.get(e.source_screen_hash);
    const b = idFor.get(e.target_screen_hash);
    if (!a || !b) return;
    const ok = e.success ? "" : ":::failed";
    lines.push(`  ${a} -- ${e.action_type} --> ${b}${ok}`);
  });
  lines.push("  classDef failed stroke:#cf1322,color:#cf1322;");
  return lines.join("\n");
}

type TablesViewMode = "both" | "screens" | "edges";

export function RunResults() {
  const { token } = theme.useToken();
  const currentWs = useWorkspaceStore((s) => s.current);
  const user = useAuthStore((s) => s.user);
  const canCreateRun = Boolean(
    user?.is_superuser ||
      (user?.permissions ? user.permissions.includes("runs.create") : user?.role === "admin"),
  );
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage || i18n.language || "ru";
  const isEn = lang.startsWith("en");
  const { id: runId } = useParams<{ id: string }>();

  const [rawTab, setTabParam] = useUrlParam("tab", "summary", { replace: true });
  const activeTab = VALID_RESULT_TABS.has(rawTab) ? rawTab : "summary";

  const [inspectScreenParam, setInspectScreenParam] = useUrlParam("screen", "", {
    replace: true,
  });
  const inspectScreenHash = inspectScreenParam || null;

  const [rawEdgeFilter, setRawEdgeFilter] = useUrlParam("edges", "all", {
    replace: true,
  });
  const edgeFilter: "all" | "success" | "failed" =
    rawEdgeFilter === "success" || rawEdgeFilter === "failed"
      ? rawEdgeFilter
      : "all";
  const setEdgeFilter = (
    next:
      | "all"
      | "success"
      | "failed"
      | ((prev: "all" | "success" | "failed") => "all" | "success" | "failed"),
  ) => {
    const resolved = typeof next === "function" ? next(edgeFilter) : next;
    setRawEdgeFilter(resolved === "all" ? "" : resolved);
  };

  const [tablesView, setTablesView] = useState<TablesViewMode>("both");
  const [screenSearch, setScreenSearch] = useState("");
  const [edgeSearch, setEdgeSearch] = useState("");
  const [startFromHash, setStartFromHash] = useState<string | null>(null);

  const modesDict = useSystemDict("exploration-modes");
  const statusesDict = useSystemDict("run-statuses");
  const platformsDict = useSystemDict("platforms");
  const { formatAction } = useActionLabel();
  const tagColorProps = useTagColorProps();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["run-results", runId],
    queryFn: () => getRunResults(runId!),
    enabled: !!runId,
  });

  const defectsQuery = useQuery({
    queryKey: ["run-defects", runId],
    queryFn: () => listRunDefects(runId!),
    enabled: !!runId,
    staleTime: 15_000,
  });

  const mermaid = useMemo(() => {
    if (!data) return "";
    return buildMermaid(data.screens, data.edges);
  }, [data]);

  const screenNames = useMemo(() => {
    if (!data) return new Map<string, string>();
    return buildDisambiguatedScreenNames(data.screens, {
      untitledFallback: t("runProgress.untitledScreen"),
      variantPrefix: t("runProgress.variantPrefix"),
    });
  }, [data, t]);

  if (!runId) return <Alert type="error" showIcon title={t("common.error")} />;
  if (isLoading) return <Card loading />;
  if (isError || !data) {
    return (
      <>
        <PageHeader backTo="/runs" title={t("runResults.title")} />
        <QueryErrorAlert
          error={error}
          onRetry={() => refetch()}
          title={t("runResults.loadFailed")}
        />
      </>
    );
  }

  const { run, screens, edges } = data;
  const runWithWs = run as Run & { workspace_id?: string | null };
  const effectiveWorkspaceId = runWithWs.workspace_id ?? currentWs?.id ?? null;

  const successfulEdges = edges.filter((e) => e.success).length;
  const failedEdges = edges.length - successfulEdges;
  const defectsCount = defectsQuery.data?.length ?? 0;

  const filteredEdges =
    edgeFilter === "all"
      ? edges
      : edgeFilter === "success"
        ? edges.filter((e) => e.success)
        : edges.filter((e) => !e.success);

  const platCode = String(run.platform ?? "").toLowerCase();
  const platRef = platformsDict.byCode.get(platCode);
  const platLabel =
    platRef?.name ??
    (platCode === "ios"
      ? "iOS"
      : platCode === "android"
        ? "Android"
        : run.platform);

  const deviceWithOs = formatHumanDeviceAndOs({
    deviceType: run.device_type,
    osVersion: run.os_version,
    deviceId: run.device_id,
    platformLabel: platLabel,
    isEn,
  });

  const appDisplay = humanizeAppDisplayName({
    bundleId: run.bundle_id,
    appFilePath: run.app_file_path,
    isEn,
  });

  const runTiming = formatHumanRunTiming({
    startedAt: run.started_at,
    finishedAt: run.finished_at,
    createdAt: run.created_at,
    isEn,
  });

  const statusRef = statusesDict.byCode.get(run.status);
  const statusLabel =
    statusRef?.name ??
    t(`runStatus.${run.status as RunStatus}`, {
      defaultValue: run.status,
    });

  const modeRef = modesDict.byCode.get(run.mode);
  const fullModeLabel =
    modeRef?.name ??
    t(`newRunModal.modes.${run.mode}`, {
      defaultValue: run.mode,
    });
  const compactMode = (compactDictLabel(fullModeLabel) || fullModeLabel).replace(
    /\bAI-only\b/gi,
    "AI Only",
  );
  const modeTooltip =
    modeRef?.description ||
    (compactMode !== fullModeLabel ? fullModeLabel : undefined);

  const mainTitle =
    run.title ||
    t("runResults.defaultTitle", {
      date: formatDate(run.created_at, lang),
    });

  const formatEdgeAction = (edge: RunEdgeSummary): string => {
    const base = formatAction(edge.action_type, normalizeGraphActionDetail(edge));
    const d = edge.action_details_json;
    if (!d) return base;
    const code = (edge.action_type ?? "").trim().toLowerCase();
    const el =
      (typeof d.element === "string" && d.element.trim()) ||
      (typeof d.target_label === "string" && d.target_label.trim()) ||
      "";
    const val =
      (typeof d.value === "string" && d.value.trim()) ||
      (typeof d.input_text === "string" && d.input_text.trim()) ||
      "";
    if ((code === "input" || code === "type") && val && el && el !== val) {
      return t("events.inField", { action: base, field: el });
    }
    return base;
  };

  const renderScreenTag = (hash: string) => {
    const label = screenNames.get(hash) || hash.slice(0, 8);
    return (
      <Tooltip title={`${label} (${hash.slice(0, 8)})`}>
        <Tag
          role="button"
          tabIndex={0}
          aria-label={t("runResults.openScreenAria", { name: label })}
          style={{
            margin: 0,
            maxWidth: 185,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            verticalAlign: "bottom",
            cursor: "pointer",
          }}
          onClick={(e) => {
            e.stopPropagation();
            setInspectScreenParam(hash);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              setInspectScreenParam(hash);
            }
          }}
        >
          {label}
        </Tag>
      </Tooltip>
    );
  };

  const screenColumns: ColumnsType<RunScreenSummary> = [
    {
      title: "#",
      key: "idx",
      width: 48,
      render: (_, __, i) => i + 1,
    },
    {
      title: t("runResults.screenColumns.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 220,
      render: (_: unknown, record: RunScreenSummary) => {
        const displayName =
          screenNames.get(record.screen_id_hash) ||
          record.name ||
          record.screen_id_hash.slice(0, 8);
        return (
          <Tooltip
            title={`${displayName} · ID: ${record.screen_id_hash.slice(0, 8)}`}
          >
            <Typography.Text
              strong
              ellipsis
              style={{ display: "block", maxWidth: 420 }}
            >
              {displayName}
            </Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      title: t("runResults.screenColumns.visits"),
      dataIndex: "visit_count",
      key: "visits",
      width: 110,
      align: "right",
      sorter: (a, b) => a.visit_count - b.visit_count,
    },
    {
      title: t("runResults.screenColumns.firstSeen"),
      dataIndex: "first_seen_at",
      key: "first_seen_at",
      width: 165,
      render: (iso: string) => formatDate(iso, lang),
    },
    {
      title: t("common.actions"),
      key: "actions",
      width: canCreateRun ? 118 : 88,
      fixed: "right",
      align: "right",
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (_: unknown, record: RunScreenSummary) => (
        <Space size={4} style={{ whiteSpace: "nowrap" }}>
          <Tooltip title={t("runResults.inspectScreenTooltip")}>
            <Button
              size="small"
              icon={<EyeOutlined />}
              style={{ fontSize: 12, paddingInline: 6 }}
              onClick={(e) => {
                e.stopPropagation();
                setInspectScreenParam(record.screen_id_hash);
              }}
            >
              {t("runResults.detailsBtn")}
            </Button>
          </Tooltip>
          {canCreateRun && (
            <Tooltip title={t("runResults.startFromScreenTooltip")}>
              <Button
                size="small"
                type="primary"
                ghost
                icon={<PlayCircleOutlined />}
                aria-label={t("runResults.startFromScreenAria")}
                onClick={(e) => {
                  e.stopPropagation();
                  setStartFromHash(record.screen_id_hash);
                }}
              />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const edgeColumns: ColumnsType<RunEdgeSummary> = [
    {
      title: t("runResults.edgeColumns.step"),
      dataIndex: "step_idx",
      key: "step",
      width: 68,
      sorter: (a, b) => a.step_idx - b.step_idx,
    },
    {
      title: t("runResults.edgeColumns.action"),
      key: "action_desc",
      minWidth: 220,
      render: (_, edge) => {
        const desc = formatEdgeAction(edge);
        const tip = renderTransitionTooltip(edge, desc, t);
        const textNode = (
          <span
            style={{
              fontSize: 13,
              display: "block",
              maxWidth: 380,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {desc}
          </span>
        );
        return (
          <Tooltip title={tip || desc} placement="topLeft">
            {textNode}
          </Tooltip>
        );
      },
    },
    {
      title: t("runResults.edgeColumns.source"),
      dataIndex: "source_screen_hash",
      key: "src",
      minWidth: 170,
      width: 200,
      render: (h: string) => renderScreenTag(h),
    },
    {
      title: t("runResults.edgeColumns.target"),
      dataIndex: "target_screen_hash",
      key: "tgt",
      minWidth: 170,
      width: 200,
      render: (h: string) => renderScreenTag(h),
    },
    {
      title: t("runResults.edgeColumns.ok"),
      dataIndex: "success",
      key: "ok",
      width: 116,
      minWidth: 116,
      align: "center",
      render: (b: boolean) =>
        b ? (
          <Tag color="success" style={{ margin: 0, whiteSpace: "nowrap", fontWeight: 600 }}>
            {t("runResults.badgeOk", { defaultValue: "OK" })}
          </Tag>
        ) : (
          <Tag color="error" style={{ margin: 0, whiteSpace: "nowrap", fontWeight: 600 }}>
            {t("runResults.badgeFail", { defaultValue: "Ошибка" })}
          </Tag>
        ),
    },
  ];

  const downloadMermaid = () => {
    const blob = new Blob([mermaid], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `run-${runId}.mermaid`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const humanHeaderSubtitle = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        columnGap: 10,
        rowGap: 4,
      }}
    >
      <Tooltip
        title={
          appDisplay.technicalId
            ? t("runResults.appIdTooltip", {
                id: appDisplay.technicalId,
                defaultValue: isEn
                  ? `Package ID: ${appDisplay.technicalId}`
                  : `Идентификатор приложения: ${appDisplay.technicalId}`,
              })
            : undefined
        }
      >
        <span style={{ color: token.colorText, fontWeight: 500 }}>
          {appDisplay.title}
        </span>
      </Tooltip>
      <span aria-hidden="true" style={{ opacity: 0.45 }}>
        ·
      </span>
      <span>{deviceWithOs}</span>
      <span aria-hidden="true" style={{ opacity: 0.45 }}>
        ·
      </span>
      <Tooltip title={modeTooltip}>
        <Tag
          {...tagColorProps(modeRef?.color, {
            margin: 0,
            fontSize: 12,
            lineHeight: "18px",
          })}
        >
          {compactMode}
        </Tag>
      </Tooltip>
      <span aria-hidden="true" style={{ opacity: 0.45 }}>
        ·
      </span>
      <Tooltip title={runTiming.tooltip}>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {runTiming.summary}
        </span>
      </Tooltip>
    </div>
  );

  const cancelledCustomDesc = sanitizeCancelledDescription(run.error_message);

  const edgeFilterBanner =
    edgeFilter !== "all" ? (
      <Alert
        type="info"
        showIcon
        icon={<FilterOutlined />}
        style={{ marginBottom: 16 }}
        title={
          edgeFilter === "success"
            ? t("runResults.filterBannerSuccess", { count: successfulEdges })
            : t("runResults.filterBannerFailed", { count: failedEdges })
        }
        action={
          <Button size="small" onClick={() => setEdgeFilter("all")}>
            {t("runResults.showAllEdges")}
          </Button>
        }
      />
    ) : null;

  const makeKpiKeyHandler = (handler: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handler();
    }
  };

  const summaryTabContent = (
    <div style={{ paddingTop: 4 }}>
      {/* Uniform 4-card KPI row — keyboard focusable and consistent border styling */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={12} md={6}>
          <Card
            hoverable
            role="button"
            tabIndex={0}
            onClick={() => {
              setTablesView("screens");
              setTabParam("screens");
            }}
            onKeyDown={makeKpiKeyHandler(() => {
              setTablesView("screens");
              setTabParam("screens");
            })}
            style={{
              height: "100%",
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Statistic
              title={t("runResults.screensDiscovered")}
              value={screens.length}
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card
            hoverable
            role="button"
            tabIndex={0}
            aria-pressed={edgeFilter === "all"}
            onClick={() => setEdgeFilter("all")}
            onKeyDown={makeKpiKeyHandler(() => setEdgeFilter("all"))}
            style={{
              height: "100%",
              border: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Statistic
              title={t("runResults.totalEdges")}
              value={edges.length}
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card
            hoverable
            role="button"
            tabIndex={0}
            aria-pressed={edgeFilter === "success"}
            onClick={() =>
              setEdgeFilter((prev) => (prev === "success" ? "all" : "success"))
            }
            onKeyDown={makeKpiKeyHandler(() =>
              setEdgeFilter((prev) => (prev === "success" ? "all" : "success")),
            )}
            style={{
              height: "100%",
              border: `1px solid ${
                edgeFilter === "success"
                  ? token.colorSuccess
                  : token.colorBorderSecondary
              }`,
            }}
          >
            <Statistic
              title={t("runResults.successful")}
              value={successfulEdges}
              styles={
                edgeFilter === "success"
                  ? { content: { color: token.colorSuccess } }
                  : undefined
              }
            />
          </Card>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <Card
            hoverable
            role="button"
            tabIndex={0}
            aria-pressed={edgeFilter === "failed"}
            onClick={() =>
              setEdgeFilter((prev) => (prev === "failed" ? "all" : "failed"))
            }
            onKeyDown={makeKpiKeyHandler(() =>
              setEdgeFilter((prev) => (prev === "failed" ? "all" : "failed")),
            )}
            style={{
              height: "100%",
              border: `1px solid ${
                edgeFilter === "failed"
                  ? token.colorError
                  : token.colorBorderSecondary
              }`,
            }}
          >
            <Statistic
              title={t("runResults.failed")}
              value={failedEdges}
              styles={
                failedEdges > 0 || edgeFilter === "failed"
                  ? { content: { color: token.colorError } }
                  : undefined
              }
            />
          </Card>
        </Col>
      </Row>

      {edgeFilterBanner}

      {runId && (
        <Card
          title={t("runResults.stepTimelineTitle", {
            count: filteredEdges.length,
          })}
          size="small"
          style={{ marginBottom: 16 }}
        >
          <RunTimeline runId={runId} edges={filteredEdges} />
        </Card>
      )}

      {runId && (
        <Card
          title={t("runResults.diffCardTitle")}
          size="small"
          style={{ marginBottom: 16 }}
        >
          <RunDiff
            runId={runId}
            workspaceId={effectiveWorkspaceId}
            currentBundleId={run.bundle_id}
            screenNames={screenNames}
          />
        </Card>
      )}
    </div>
  );

  const graphTabContent = (
    <div style={{ paddingTop: 4 }}>
      <Card
        title={t("runResults.stateGraph")}
        size="small"
        style={{ marginBottom: 16 }}
        extra={
          <Tooltip title={t("runResults.downloadMermaidHint")}>
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={downloadMermaid}
              disabled={!mermaid}
            >
              {t("runResults.downloadMermaid")}
            </Button>
          </Tooltip>
        }
        styles={{ body: { padding: 0 } }}
      >
        <StateGraph
          screens={screens}
          edges={edges}
          height={540}
          runId={runId}
          workspaceId={effectiveWorkspaceId}
          onInspectScreen={(hash) => setInspectScreenParam(hash)}
          onStartFromScreen={
            canCreateRun ? (hash) => setStartFromHash(hash) : undefined
          }
          contextMenuItems={
            runId && canCreateRun
              ? [
                  {
                    key: "start-from-here",
                    label: t("runResults.startFromHereMenu"),
                    onClick: (hash) => setStartFromHash(hash),
                  },
                ]
              : []
          }
        />
      </Card>

      {screens.length > 1 && (
        <div style={{ marginBottom: 16 }}>
          <PathFinder screens={screens} edges={edges} runId={runId} />
        </div>
      )}
    </div>
  );

  const defectsTabContent = (
    <div style={{ paddingTop: 4 }}>
      <Card size="small">
        <DefectsPanel
          quiet={run.app_file_path?.startsWith("local:")}
          runId={runId}
          screenNames={screenNames}
          onInspectScreen={(hash) => setInspectScreenParam(hash)}
        />
      </Card>
    </div>
  );

  const screenQuery = screenSearch.trim().toLowerCase();
  const searchedScreens = screenQuery
    ? screens.filter((s) => {
        const display = (screenNames.get(s.screen_id_hash) ?? s.name ?? "").toLowerCase();
        return (
          display.includes(screenQuery) ||
          s.screen_id_hash.toLowerCase().includes(screenQuery)
        );
      })
    : screens;

  const edgeQuery = edgeSearch.trim().toLowerCase();
  const searchedEdges = edgeQuery
    ? filteredEdges.filter((e) => {
        const actionDesc = formatEdgeAction(e).toLowerCase();
        const srcName = (screenNames.get(e.source_screen_hash) ?? "").toLowerCase();
        const tgtName = (screenNames.get(e.target_screen_hash) ?? "").toLowerCase();
        return (
          String(e.step_idx).includes(edgeQuery) ||
          actionDesc.includes(edgeQuery) ||
          srcName.includes(edgeQuery) ||
          tgtName.includes(edgeQuery) ||
          e.source_screen_hash.toLowerCase().includes(edgeQuery) ||
          e.target_screen_hash.toLowerCase().includes(edgeQuery)
        );
      })
    : filteredEdges;

  const edgesCountDisplay = `${searchedEdges.length}${
    edgeFilter !== "all" || edgeQuery ? ` / ${edges.length}` : ""
  }`;
  const screensCountDisplay = `${searchedScreens.length}${
    screenQuery ? ` / ${screens.length}` : ""
  }`;
  const transitionsHeading = t("runResults.transitionsLabel", {
    defaultValue: "Переходы",
  });

  const screensTabContent = (
    <div style={{ paddingTop: 4 }}>
      {edgeFilterBanner}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t("runResults.traversalTablesTitle")}
        </Typography.Title>
        <Segmented
          value={tablesView}
          onChange={(val) => setTablesView(val as TablesViewMode)}
          options={[
            { label: t("runResults.bothTables"), value: "both" },
            {
              label: `${t("runResults.screens")} (${screensCountDisplay})`,
              value: "screens",
            },
            {
              label: `${transitionsHeading} (${edgesCountDisplay})`,
              value: "edges",
            },
          ]}
        />
      </div>

      <Row gutter={[16, 16]}>
        {(tablesView === "both" || tablesView === "screens") && (
          <Col xs={24} xxl={tablesView === "both" ? 12 : 24}>
            <Card
              title={`${t("runResults.screens")} (${screensCountDisplay})`}
              size="small"
              extra={
                <Input.Search
                  allowClear
                  size="small"
                  value={screenSearch}
                  onChange={(e) => setScreenSearch(e.target.value)}
                  placeholder={t("runResults.searchScreensPlaceholder", {
                    defaultValue: "Поиск экрана…",
                  })}
                  aria-label={t("runResults.searchScreensPlaceholder", {
                    defaultValue: "Поиск экрана…",
                  })}
                  style={{ width: 200, maxWidth: "100%" }}
                />
              }
            >
              <Table<RunScreenSummary>
                rowKey="id"
                columns={screenColumns}
                dataSource={searchedScreens}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 20, 50, 100],
                  showTotal: (tot, [from, to]) =>
                    t("runResults.paginationTotal", { from, to, total: tot }),
                }}
                size="small"
                scroll={{ x: "max-content" }}
                onRow={(record) => ({
                  tabIndex: 0,
                  onClick: () => setInspectScreenParam(record.screen_id_hash),
                  onKeyDown: (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setInspectScreenParam(record.screen_id_hash);
                    }
                  },
                  style: { cursor: "pointer" },
                })}
              />
            </Card>
          </Col>
        )}

        {(tablesView === "both" || tablesView === "edges") && (
          <Col xs={24} xxl={tablesView === "both" ? 12 : 24}>
            <Card
              title={`${transitionsHeading} (${edgesCountDisplay})`}
              size="small"
              extra={
                <Input.Search
                  allowClear
                  size="small"
                  value={edgeSearch}
                  onChange={(e) => setEdgeSearch(e.target.value)}
                  placeholder={t("runResults.searchTransitionsPlaceholder", {
                    defaultValue: "Поиск перехода…",
                  })}
                  aria-label={t("runResults.searchTransitionsPlaceholder", {
                    defaultValue: "Поиск перехода…",
                  })}
                  style={{ width: 200, maxWidth: "100%" }}
                />
              }
            >
              <Table<RunEdgeSummary>
                rowKey="id"
                columns={edgeColumns}
                dataSource={searchedEdges}
                pagination={{
                  pageSize: 10,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 20, 50, 100],
                  showTotal: (tot, [from, to]) =>
                    t("runResults.paginationTotal", { from, to, total: tot }),
                }}
                size="small"
                scroll={{ x: "max-content" }}
              />
            </Card>
          </Col>
        )}
      </Row>
    </div>
  );

  return (
    <div style={{ width: "100%" }}>
      <PageHeader
        backTo="/runs"
        title={mainTitle}
        subtitle={humanHeaderSubtitle}
        badge={
          <Space size={6} wrap>
            <Tag
              {...tagColorProps(
                statusRef?.color ??
                  STATUS_COLOR[run.status as RunStatus] ??
                  "default",
                { margin: 0 },
              )}
            >
              {statusLabel}
            </Tag>
            {(run.parallel_workers ?? 1) > 1 && (
              <Tag {...tagColorProps("geekblue", { margin: 0 })}>
                {t("runResults.parallelBadge", {
                  count: run.parallel_workers,
                })}
              </Tag>
            )}
          </Space>
        }
        actions={<AppSlots slot="run_actions" contextData={{ run_id: run.id }} />}
      />

      {run.status === "cancelled" ? (
        <Alert
          type="warning"
          showIcon
          title={t("runResults.cancelledBannerTitle")}
          description={cancelledCustomDesc}
          style={{ marginBottom: 16 }}
        />
      ) : (
        run.error_message && (
          <Alert
            type="error"
            showIcon
            title={t("runResults.failedBannerTitle")}
            description={run.error_message}
            style={{ marginBottom: 16 }}
          />
        )
      )}

      {(run.replay_of || run.started_from_screen_hash) && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={
            run.started_from_screen_hash ? (
              <span>
                {t("runResults.startedFromScreenPrefix")}{" "}
                <Typography.Text strong>
                  {isEn
                    ? `"${screenNames.get(run.started_from_screen_hash) ?? run.started_from_screen_hash.slice(0, 8)}"`
                    : `«${screenNames.get(run.started_from_screen_hash) ?? run.started_from_screen_hash.slice(0, 8)}»`}
                </Typography.Text>
                {run.replay_of && (
                  <>
                    {" "}
                    {t("runResults.fromSourceRun")}{" "}
                    <Link to={`/runs/${run.replay_of}/results`}>
                      {t("runResults.sourceRunLink", {
                        id: String(run.replay_of).slice(0, 8),
                      })}
                    </Link>
                  </>
                )}
              </span>
            ) : (
              <span>
                {t("runResults.replayPrefix")}{" "}
                <Link to={`/runs/${run.replay_of}/results`}>
                  {t("runResults.sourceRunLink", {
                    id: String(run.replay_of).slice(0, 8),
                  })}
                </Link>
              </span>
            )
          }
        />
      )}

      <Tabs
        activeKey={activeTab}
        onChange={(nextKey) => setTabParam(nextKey)}
        items={[
          {
            key: "summary",
            label: t("runResults.tabs.summary"),
            children: summaryTabContent,
          },
          {
            key: "graph",
            label: t("runResults.tabs.graph"),
            children: graphTabContent,
          },
          {
            key: "defects",
            label: (
              <Space size={6}>
                <span>{t("runResults.tabs.defects")}</span>
                <Tag
                  {...tagColorProps(defectsCount > 0 ? "error" : "default", {
                    margin: 0,
                    fontSize: 11,
                    lineHeight: "16px",
                    paddingInline: 6,
                    borderRadius: 10,
                  })}
                >
                  {defectsCount}
                </Tag>
              </Space>
            ),
            children: defectsTabContent,
          },
          {
            key: "screens",
            label: (
              <Space size={6}>
                <span>{t("runResults.tabs.screens")}</span>
                <Tag
                  {...tagColorProps("default", {
                    margin: 0,
                    fontSize: 11,
                    lineHeight: "16px",
                    paddingInline: 6,
                    borderRadius: 10,
                  })}
                >
                  {screens.length}
                </Tag>
              </Space>
            ),
            children: screensTabContent,
          },
        ]}
      />

      <ScreenDetailDrawer
        open={inspectScreenHash !== null}
        runId={runId}
        screenHash={inspectScreenHash}
        edges={edges}
        screenNames={screenNames}
        onStartFromScreen={
          canCreateRun ? (hash) => setStartFromHash(hash) : undefined
        }
        onClose={() => setInspectScreenParam(null)}
      />

      {runId && (
        <StartFromScreenModal
          open={startFromHash !== null}
          sourceRunId={runId}
          screenHash={startFromHash}
          screenName={
            startFromHash ? screenNames.get(startFromHash) ?? null : null
          }
          defaultMode={run.mode}
          onClose={() => setStartFromHash(null)}
        />
      )}
    </div>
  );
}
