import { track, useView } from "@/observability/product";
import {
  DownloadOutlined,
  ArrowRightOutlined,
  ArrowLeftOutlined,
  NodeIndexOutlined,
  ExportOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  InfoCircleOutlined,
  MobileOutlined,
  EyeOutlined,
  SearchOutlined,
  FilterOutlined,
  PlayCircleOutlined,
} from "@ant-design/icons";
import "@/components/runs/report-details.css";
import {isAxiosError} from "axios";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Input,
  Segmented,
  Modal,
  Progress,
  Select,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import type React from "react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { listRunDefects } from "@/api/defects";
import { getRunResults } from "@/api/runs";
import { AppSlots } from "@/components/AppSlots";
import { DefectsPanel } from "@/components/DefectsPanel";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { RunDiff, RunComparisonPicker } from "@/components/RunDiff";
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
import {
  RunMetric,
  RunStatusPill,
  useRunCopy,
  clockDuration,
} from "@/components/runs/RunDesign";
import { RunJourney } from "@/components/runs/RunJourney";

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
    const action = e.action_type.replace(/[^a-z0-9_ -]/gi, "");
    lines.push(`  ${a} -- ${action || "action"} --> ${b}${ok}`);
  });
  lines.push("  classDef failed stroke:#cf1322,color:#cf1322;");
  return lines.join("\n");
}

type TablesViewMode = "both" | "screens" | "edges";

export function RunResults() {
  const tr = useRunCopy();
  const [reportParams,setReportParams]=useSearchParams();
  const [failedShot,setFailedShot]=useState<{run:string;hash:string}>();
  const [mobileReport,setMobileReport]=useState("");
  const [exportFormat, setExportFormat] = useState("mmd");
  const [exportName, setExportName] = useState("");
  const [panel, setPanel] = useState<"compare" | "export" | "timeline" | null>(
    null,
  );

  const currentWs = useWorkspaceStore((s) => s.current);
  const user = useAuthStore((s) => s.user);
  const canCreateRun = Boolean(
    user?.is_superuser ||
    (user?.permissions
      ? user.permissions.includes("runs.create")
      : user?.role === "admin"),
  );
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage || i18n.language || "ru";
  const isEn = lang.startsWith("en");
  const { id: runId } = useParams<{ id: string }>();

  const [rawTab, setTabParam] = useUrlParam("tab", "summary", {
    replace: true,
  });
  const activeTab = VALID_RESULT_TABS.has(rawTab) ? rawTab : "summary";
  const baseline=reportParams.get("against");
  const against = baseline && baseline!==runId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(baseline) ? baseline : undefined;
  const compareWith = (id?:string) => {
    setPanel(null);
    setFailedShot(undefined);
    setReportParams(prev=>{
      const next=new URLSearchParams(prev);
      next.delete("tab");next.delete("screen");
      if(id)next.set("against",id);else next.delete("against");
      return next;
    },{replace:true});
  };
  const showMissing = useCallback((hash:string)=>{
    if(!runId)return;
    setFailedShot({run:runId,hash});
    setReportParams(prev=>{
      const next=new URLSearchParams(prev);
      next.delete("screen");next.set("tab","graph");return next;
    },{replace:true});
  },[runId,setReportParams]);

  const [inspectScreenParam, setInspectScreenParam] = useUrlParam(
    "screen",
    "",
    {
      replace: true,
    },
  );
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

  const [journeyTimeline,setJourneyTimeline] = useState<string>();
  const [bugDetails,setBugDetails] = useState<string>();
  const [selectedStep,setSelectedStep]=useState<RunEdgeSummary>();
  const [tablesView, setTablesView] = useState<TablesViewMode>("both");
  const [screenPage, setScreenPage] = useState({current:1, pageSize:10});
  const [screenSearch, setScreenSearch] = useState("");
  const [edgeSearch, setEdgeSearch] = useState("");
  const [startFromHash, setStartFromHash] = useState<string | null>(null);

  const modesDict = useSystemDict("exploration-modes");
  const statusesDict = useSystemDict("run-statuses");
  const platformsDict = useSystemDict("platforms");
  const { formatAction } = useActionLabel();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["run-results", runId],
    queryFn: () => getRunResults(runId!),
    retry:(count,failure)=>count<1&&(!isAxiosError(failure)||!failure.response||failure.response.status>=500),
    enabled: !!runId,
  });

  useView("results_viewed", !!data, runId);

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
  if (isLoading) return <Card className="mk-report-loading" aria-busy="true"><h2>{tr("Подготовка отчёта","Preparing report")}</h2><Card loading /></Card>;
  if (isAxiosError(error) && error.response?.status===410)return <Card><section className="mk-expired">
    <ClockCircleOutlined/><h2>{tr("Срок хранения истёк","Retention period expired")}</h2>
    <p>{tr("Начните новое исследование, чтобы получить отчёт.","Start a new run to generate a report.")}</p>
    <Link to="/runs">{tr("К запускам","Back to runs")}</Link>
  </section></Card>;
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
  const compactMode = (
    compactDictLabel(fullModeLabel) || fullModeLabel
  ).replace(/\bAI-only\b/gi, "AI Only");
  const modeTooltip =
    modeRef?.description ||
    (compactMode !== fullModeLabel ? fullModeLabel : undefined);

  const mainTitle =
    run.title ||
    t("runResults.defaultTitle", {
      date: formatDate(run.created_at, lang),
    });

  const formatEdgeAction = (edge: RunEdgeSummary): string => {
    const base = formatAction(
      edge.action_type,
      normalizeGraphActionDetail(edge),
    );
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
            maxWidth: "100%",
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
      width: 38,
      render: (_, __, i) => (screenPage.current - 1) * screenPage.pageSize + i + 1,
    },
    {
      title: t("runResults.screenColumns.name"),
      dataIndex: "name",
      key: "name",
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
              style={{ display: "block", maxWidth: "100%" }}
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
      width: 116,
      align: "right",
      sorter: (a, b) => a.visit_count - b.visit_count,
    },
    {
      title: t("runResults.screenColumns.firstSeen"),
      dataIndex: "first_seen_at",
      key: "first_seen_at",
      width: 164,
      render: (iso: string) => <><span className="mk-cell-label">{t("runResults.screenColumns.firstSeen")}</span>{formatDate(iso, lang)}</>,
    },
    {
      title: t("common.actions"),
      key: "actions",
      width: canCreateRun ? 154 : 108,
      align: "right",
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" } }),
      render: (_: unknown, record: RunScreenSummary) => (
        <div className="mk-screen-actions">
          <Tooltip title={t("runResults.inspectScreenTooltip")}>
            <Button
              icon={<EyeOutlined />}
              aria-label={t("runResults.inspectScreenTooltip")}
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
                type="default"
                icon={<PlayCircleOutlined />}
                aria-label={t("runResults.startFromScreenAria")}
                onClick={(e) => {
                  e.stopPropagation();
                  setStartFromHash(record.screen_id_hash);
                }}
              />
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const edgeColumns: ColumnsType<RunEdgeSummary> = [
    {
      title: t("runResults.edgeColumns.step"),
      dataIndex: "step_idx",
      key: "step",
      width: 66,
      sorter: (a, b) => a.step_idx - b.step_idx,
    },
    {
      title: t("runResults.edgeColumns.action"),
      key: "action_desc",
      render: (_, edge) => {
        const desc = formatEdgeAction(edge);
        const tip = renderTransitionTooltip(edge, desc, t);
        const textNode = (
          <span
            style={{
              fontSize: 13,
              display: "block",
              maxWidth: "100%",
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
      width: "19%",
      render: (h: string) => <><span className="mk-cell-label">{t("runResults.edgeColumns.source")}</span>{renderScreenTag(h)}</>,
    },
    {
      title: t("runResults.edgeColumns.target"),
      dataIndex: "target_screen_hash",
      key: "tgt",
      width: "19%",
      render: (h: string) => <><span className="mk-cell-label">{t("runResults.edgeColumns.target")}</span>{renderScreenTag(h)}</>,
    },
    {
      title: t("runResults.edgeColumns.ok"),
      dataIndex: "success",
      key: "ok",
      width: 104,
      align: "center",
      render: (b: boolean) =>
        b ? (
          <Tag
            color="success"
            style={{ margin: 0, whiteSpace: "nowrap", fontWeight: 600 }}
          >
            {t("runResults.badgeOk", { defaultValue: "OK" })}
          </Tag>
        ) : (
          <Tag
            color="error"
            style={{ margin: 0, whiteSpace: "nowrap", fontWeight: 600 }}
          >
            {t("runResults.badgeFail", { defaultValue: "Ошибка" })}
          </Tag>
        ),
    },
  ];

  const safeFilename = (name: string) =>
    name
      .replace(/[\\/:*?"<>|]/g, "_")
      .replace(/\.(json|mmd|mermaid)$/i, "")
      .trim()
      .slice(0, 120);
  const openExport = () => {
    setExportName((safeFilename(appDisplay.title) || "run-" + runId) + ".mmd");
    setExportFormat("mmd");
    track("export_clicked");
    setPanel("export");
  };
  const downloadMermaid = (name?: string) => {
    const blob = new Blob([mermaid], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name || `run-${runId}.mmd`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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

  const first = defectsQuery.data?.[0];
  const step =
    first?.step_idx != null
      ? edges.find((e) => e.step_idx === first.step_idx)
      : undefined;
  const time = clockDuration(run.started_at, run.finished_at);
  const compactSummary=!against&&activeTab==="summary" && mobileReport!==runId && !inspectScreenParam && !!edges.length &&
    ["completed","cancelled"].includes(run.status);
  const defectNumber = defectsQuery.data ? defectsCount : "—";
  const timelineVisible = journeyTimeline === runId;
  const inlineBug = !compactSummary && first && bugDetails === first.id && activeTab === "summary";
  const analysisField = (key:string) => {
    const value = (first?.llm_analysis_json as Record<string,unknown>|null)?.[key];
    if (Array.isArray(value)) return value.filter(item => typeof item === "string").join("\n");
    return typeof value === "string" ? value : "";
  };
  const inspectGraph = (hash:string) => {
    setReportParams(prev => {
      const params = new URLSearchParams(prev);
      params.set("tab", "graph");
      params.set("screen", hash);
      return params;
    }, {replace:true});
  };
  const downloadSummary = (name: string) => {
    // Never export raw action details, entered text, file paths or credentials.
    const summary = {
      run_id: runId,
      status: run.status,
      started_at: run.started_at,
      finished_at: run.finished_at,
      screen_count: screens.length,
      action_count: edges.length,
      success_count: successfulEdges,
      defect_count: defectsQuery.data?.length ?? null,
      transitions: edges.map((e) => ({
        step: e.step_idx,
        from: e.source_screen_hash,
        to: e.target_screen_hash,
        action: e.action_type,
        success: e.success,
      })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(summary, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const summaryTabContent = (
    <>
      <div className="mk-wide">
        <div className="mk-metrics">
          <button
            className="mk-click-metric"
            onClick={() => {
              setTablesView("screens");
              setTabParam("screens");
            }}
          >
            <RunMetric name={tr("Экраны", "Screens")} icon={<MobileOutlined />}>
              {screens.length}
            </RunMetric>
          </button>
          <button
            className="mk-click-metric"
            onClick={() => {
              setTablesView("edges");
              setTabParam("screens");
            }}
          >
            <RunMetric
              name={tr("Действия", "Actions")}
              icon={<NodeIndexOutlined />}
            >
              {edges.length}
            </RunMetric>
          </button>
          <button
            className="mk-click-metric"
            aria-pressed={edgeFilter === "success"}
            onClick={() =>
              setEdgeFilter(edgeFilter === "success" ? "all" : "success")
            }
          >
            <RunMetric
              name={tr("С результатом", "Successful")}
              icon={<CheckCircleOutlined />}
            >
              {successfulEdges}
            </RunMetric>
          </button>
          <button
            className="mk-click-metric"
            onClick={() => setTabParam("defects")}
          >
            <RunMetric
              name={tr("Дефекты", "Defects")}
              icon={<WarningOutlined />}
            >
              {defectNumber}
              {first && <span title={first.title}>{first.title} →</span>}
            </RunMetric>
          </button>
        </div>
      </div>
      <div className="mk-compact">
        <div className="mk-mobile-info">
          <h2>
            {inlineBug ? first.title : compactSummary ? run.status==="cancelled"?tr("Запуск остановлен","Run stopped"):tr("Исследование завершено","Exploration complete"):run.status === "completed"
              ? tr("Завершено", "Completed")
              : statusLabel}
          </h2>
          <p>
            {[tr("Действия","Actions")+" "+edges.length,
              compactSummary&&run.status==="cancelled"?tr("Лимит ","Limit ")+run.max_steps:tr("Экраны ","Screens ")+screens.length,
              time].join(" · ")}
          </p>
          <Progress
            className="mk-step-bar"
            percent={
              run.status === "completed"
                ? 100
                : Math.min(
                    100,
                    Math.round(
                      (edges.length / Math.max(1, run.max_steps)) * 100,
                    ),
                  )
            }
            showInfo={false}
            strokeColor={
              compactSummary&&(first||run.status==="cancelled")?"var(--mk-yellow)":run.status === "completed" ? "var(--mk-green)" : "var(--mk-red)"
            }
            railColor="var(--mk-soft)"
          />
          <button
            className={first ? "mk-has-defect" : ""}
            onClick={() => setTabParam("defects")}
          >
            {inlineBug ? tr("Расхождения", "Mismatches") + " · " + defectNumber : compactSummary && defectsQuery.isSuccess && !first ?
              run.status==="cancelled"?tr("Шаги сохранены","Steps saved"):tr("Расхождений нет","No mismatches"):
              tr("Дефекты", "Defects")+" · "+defectNumber}
          </button>
        </div>
        {compactSummary && <>
          <div className="mk-final-steps">
            {edges.slice(-3).map(edge=>
              <button key={edge.id} type="button" onClick={()=>setSelectedStep(edge)}>
                <span>{tr("Шаг","Step")} {edge.step_idx}</span>
                <strong>{edge.step_idx===first?.step_idx?first.title:formatEdgeAction(edge)}</strong>
              </button>)}
          </div>
          <Button block type="primary" icon={<ArrowRightOutlined/>} onClick={()=>setMobileReport(runId)}>{tr("Открыть отчёт","Open report")}</Button>
        </>}
        {inlineBug && <>
          <dl className="mk-mobile-defect">
            <dt>{tr("Ожидается","Expected")}</dt><dd>{analysisField("expected") || "—"}</dd>
            <dt>{tr("Получено","Actual")}</dt><dd>{analysisField("actual") || first.description || "—"}</dd>
            <dt>{tr("Как повторить","Steps to reproduce")}</dt><dd>{analysisField("steps") || (step ? formatEdgeAction(step) : "—")}</dd>
          </dl>
          <Button block type="primary" icon={<ArrowRightOutlined />} onClick={() => setBugDetails(undefined)}>
            {tr("Назад к отчёту","Back to report")}
          </Button>
        </>}
        {first && !compactSummary && !inlineBug && (
          <>
            <dl className="mk-mobile-defect">
              <dt>{tr("Найдено расхождение", "Mismatch detected")}</dt>
              <dd>{first.title}</dd>
              {(first.screen_name || first.screen_id_hash) && (
                <>
                  <dt>{tr("Экран", "Screen")}</dt>
                  <dd>
                    {first.screen_name ||
                      screenNames.get(first.screen_id_hash!) ||
                      first.screen_id_hash?.slice(0, 8)}
                  </dd>
                </>
              )}
              {step && (
                <>
                  <dt>{tr("Действие", "Action")}</dt>
                  <dd>{formatEdgeAction(step)}</dd>
                </>
              )}
            </dl>
            <Button
              block
              type="primary"
              icon={<ArrowRightOutlined />}
              onClick={() => setBugDetails(first.id)}
            >
              {tr("Подробнее", "Details")}
            </Button>
          </>
        )}
      </div>
      {defectsQuery.isError && (
        <QueryErrorAlert
          error={defectsQuery.error}
          onRetry={() => defectsQuery.refetch()}
          title={tr("Не удалось загрузить дефекты", "Could not load defects")}
        />
      )}
      {edgeFilterBanner}
      {against?<RunDiff key={against} run={run} against={against}
        counts={[screens.length,edges.length,defectsQuery.data?.length]}
        screenNames={screenNames} close={()=>compareWith()}
        timeline={<Button icon={<ClockCircleOutlined/>} onClick={()=>setPanel("timeline")}>{tr("Хронология","Timeline")}</Button>}
      />:<div className="mk-journey">
        <header>
          <h2>{timelineVisible ? tr("Хронология действий", "Action timeline") : tr("Путь пользователя", "User journey")}</h2>
          <Button
            icon={<ClockCircleOutlined />}
            aria-pressed={timelineVisible}
            onClick={() => setJourneyTimeline(timelineVisible ? undefined : runId)}
          >
            {timelineVisible ? tr("Путь пользователя","User journey") : tr("Хронология", "Timeline")}
          </Button>
        </header>
        {timelineVisible ? <>
          <Table<RunEdgeSummary>
            className="mk-action-history"
            rowKey="id"
            dataSource={filteredEdges}
            pagination={{defaultPageSize: 10, hideOnSinglePage:true}}
            columns={[
              {title:tr("Время","Time"), width:"20%", render:(_,edge)=>clockDuration(run.started_at,edge.created_at)},
              {title:tr("Событие","Event"), render:(_,edge)=>formatEdgeAction(edge)},
              {title:tr("Шаг","Step"), dataIndex:"step_idx",width:"16%"},
              {title:tr("Действие","Action"), width:"24%", render:(_,edge)=><Button type="link"
                onClick={()=>inspectGraph(edge.target_screen_hash)}>{tr("Снимок","Screenshot")} →</Button>},
            ]}
          />
          <Button onClick={()=>setPanel("timeline")}>{tr("Фильтры и детали шагов","Filters and step details")}</Button>
        </> : <RunJourney key={runId}
          runId={runId}
          names={screenNames}
          screens={screens}
          edges={edges}
          inspect={inspectGraph}
        />}
      </div>}
    </>
  );

  const unavailable=failedShot?.run===runId?failedShot.hash:undefined;
  const graphTabContent = unavailable||!screens.length?(
    <section className={"mk-inline-unavailable "+(unavailable?"mk-shot-missing":"mk-graph-empty")} role="status">
      <InfoCircleOutlined/>
      <h2>{unavailable?tr("Снимок недоступен","Screenshot unavailable"):tr("Граф пока пуст","No graph yet")}</h2>
      <p>{unavailable?tr("Действия доступны в списке переходов. Повторите получение снимка.","Actions are available in the transitions list. Try loading the screenshot again."):tr("Данные можно запросить повторно.","You can request the data again.")}</p>
      <Button type="primary" onClick={()=>{
        if(unavailable){setFailedShot(undefined);setInspectScreenParam(unavailable)}
        else void refetch()
      }}>{tr("Повторить","Retry")}</Button>
    </section>
  ):(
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
              onClick={() => downloadMermaid()}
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
        const display = (
          screenNames.get(s.screen_id_hash) ??
          s.name ??
          ""
        ).toLowerCase();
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
        const srcName = (
          screenNames.get(e.source_screen_hash) ?? ""
        ).toLowerCase();
        const tgtName = (
          screenNames.get(e.target_screen_hash) ?? ""
        ).toLowerCase();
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
      {tablesView !== "screens" && edgeFilterBanner}
      <div className="mk-traversal-toolbar">
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t("runResults.traversalTablesTitle")}
        </Typography.Title>
        {tablesView !== "screens" && <Segmented
          aria-label={tr("Результат шага", "Step outcome")}
          value={edgeFilter}
          onChange={(value) => setEdgeFilter(value as typeof edgeFilter)}
          options={[
            { value: "all", label: tr("Все", "All") },
            { value: "success", label: tr("Успешные", "Successful") },
            { value: "failed", label: tr("Ошибки", "Failed") },
          ]}
        />}
        <Segmented
          aria-label={tr("Отображение таблиц", "Table view")}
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

      <div className="mk-traversal-grid">
        {(tablesView === "both" || tablesView === "screens") && (
            <Card className="mk-traversal-card"
              title={`${t("runResults.screens")} (${screensCountDisplay})`}
              size="small"
              extra={
                <Input
                  allowClear
                  prefix={<SearchOutlined aria-hidden />}
                  value={screenSearch}
                  onChange={(e) => {setScreenPage(page=>({...page,current:1}));setScreenSearch(e.target.value)}}
                  placeholder={t("runResults.searchScreensPlaceholder", {
                    defaultValue: "Поиск экрана…",
                  })}
                  aria-label={t("runResults.searchScreensPlaceholder", {
                    defaultValue: "Поиск экрана…",
                  })}
                  className="mk-traversal-search"
                />
              }
            >
              <Table<RunScreenSummary>
                rowKey="id"
                className="mk-screens-table"
                columns={screenColumns}
                dataSource={searchedScreens}
                pagination={{
                  ...screenPage,
                  onChange:(current,pageSize)=>setScreenPage({current,pageSize}),
                  hideOnSinglePage: screens.length <= 10,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 20, 50, 100],
                  showTotal: (tot, [from, to]) =>
                    t("runResults.paginationTotal", { from, to, total: tot }),
                }}
                size="small"
                tableLayout="fixed"
                onRow={(record) => ({
                  tabIndex: 0,
                  onClick: () => setInspectScreenParam(record.screen_id_hash),
                  onKeyDown: (e) => {
                    if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      setInspectScreenParam(record.screen_id_hash);
                    }
                  },
                  style: { cursor: "pointer" },
                })}
              />
            </Card>
        )}

        {(tablesView === "both" || tablesView === "edges") && (
            <Card className="mk-traversal-card"
              title={`${transitionsHeading} (${edgesCountDisplay})`}
              size="small"
              extra={
                <Input
                  allowClear
                  prefix={<SearchOutlined aria-hidden />}
                  value={edgeSearch}
                  onChange={(e) => setEdgeSearch(e.target.value)}
                  placeholder={t("runResults.searchTransitionsPlaceholder", {
                    defaultValue: "Поиск перехода…",
                  })}
                  aria-label={t("runResults.searchTransitionsPlaceholder", {
                    defaultValue: "Поиск перехода…",
                  })}
                  className="mk-traversal-search"
                />
              }
            >
              <Table<RunEdgeSummary>
                rowKey="id"
                className="mk-edge-table"
                onRow={record=>({
                  tabIndex:0,
                  onClick:(event)=>{if(!(event.target as HTMLElement).closest("button,a"))setSelectedStep(record)},
                  onKeyDown:(event)=>{if(event.target===event.currentTarget&&(event.key==="Enter"||event.key===" ")){event.preventDefault();setSelectedStep(record)}}
                })}
                columns={edgeColumns}
                dataSource={searchedEdges}
                pagination={{
                  defaultPageSize: 10,
                  hideOnSinglePage: edges.length <= 10,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 20, 50, 100],
                  showTotal: (tot, [from, to]) =>
                    t("runResults.paginationTotal", { from, to, total: tot }),
                }}
                size="small"
                tableLayout="fixed"
              />
            </Card>
        )}
      </div>
    </div>
  );

  return (
    <div className={"run-page mk-report"+(compactSummary?" mk-summary-preview":"")+(inlineBug?" mk-bug-preview":"")}>
      <header className="mk-heading">
        <div>
          <h1 className="mk-wide">{mainTitle}</h1>
          <p
            className="mk-wide"
            title={[
              appDisplay.technicalId,
              runTiming.tooltip,
              modeTooltip,
              compactMode,
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {appDisplay.title}　/　{deviceWithOs}　·　{runTiming.summary}
            {(run.parallel_workers ?? 1) > 1 &&
              " · " +
                t("runResults.parallelBadge", { count: run.parallel_workers })}
          </p>
          <h1 className="mk-compact">{inlineBug?tr("Подробности","Details"):compactSummary?tr("Исследование","Exploration"):tr("Результаты", "Results")}</h1>
          <p className="mk-compact">
            {mainTitle}{mainTitle!==appDisplay.title&&"　/　"+appDisplay.title}
          </p>
        </div>
        <div className="mk-heading-actions">
          <AppSlots slot="run_actions" contextData={{ run_id: run.id }} />
          <Button
            icon={<NodeIndexOutlined />}
            onClick={() => setPanel("compare")}
          >
            {tr("Сравнить", "Compare")}
          </Button>
          <Button icon={<ExportOutlined />} onClick={openExport}>
            {tr("Экспорт", "Export")}
          </Button>
        </div>
      </header>
      {run.status === "cancelled" ? (
        <Alert
          type="warning"
          showIcon
          className={cancelledCustomDesc?undefined:"mk-wide"}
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

      <div className="mk-report-tabs">
        <Segmented
          block
          value={activeTab}
          onChange={(value) => {
            setFailedShot(undefined);
            setTabParam(value);
          }}
          options={[
            { label: tr("Обзор", "Overview"), value: "summary" },
            { label: tr("Граф состояний", "State graph"), value: "graph" },
            {
              label: tr("Дефекты", "Defects") + " · " + defectNumber,
              value: "defects",
            },
            {
              label: tr("Экраны и переходы", "Screens and transitions"),
              value: "screens",
            },
          ]}
        />
        <div className="mk-wide">
          <RunStatusPill status={run.status}>{statusLabel}</RunStatusPill>
        </div>
      </div>

      {activeTab === "summary"
        ? summaryTabContent
        : activeTab === "graph"
          ? graphTabContent
          : activeTab === "defects"
            ? defectsTabContent
            : screensTabContent}
      <Link to="/runs" className="mk-all-runs">
        <ArrowLeftOutlined />
        {tr("Все запуски", "All runs")}
      </Link>
      <Modal
        centered
        destroyOnHidden
        open={!!panel}
        footer={panel === "export" ? undefined : null}
        onCancel={() => setPanel(null)}
        okText={tr("Скачать", "Download")}
        cancelText={t("common.cancel")}
        okButtonProps={{ disabled: !safeFilename(exportName) }}
        onOk={() => {
          if (!safeFilename(exportName)) return;
          const file = safeFilename(exportName) + "." + exportFormat;
          if (exportFormat === "mmd") downloadMermaid(file);
          else downloadSummary(file);
          setPanel(null);
        }}
        className="mk-run-modal mk-report-modal"
        width={panel === "timeline" ? 900 : 612}
        styles={{ body: { maxHeight: "70dvh", overflow: "auto" } }}
        title={
          panel === "compare"
            ? tr("Сравнение запусков","Compare runs")
            : panel === "timeline"
              ? t("runResults.stepTimelineTitle", {
                  count: filteredEdges.length,
                })
              : tr("Экспорт отчёта", "Export report")
        }
      >
        {panel === "compare" && (
          <RunComparisonPicker run={run} workspaceId={effectiveWorkspaceId} against={against}
            submit={compareWith} cancel={()=>setPanel(null)} />
        )}
        {panel === "timeline" && (
          <>
            <Segmented
              value={edgeFilter}
              onChange={(value) => setEdgeFilter(value as typeof edgeFilter)}
              options={[
                { value: "all", label: tr("Все", "All") },
                { value: "success", label: tr("Успешные", "Successful") },
                { value: "failed", label: tr("Ошибки", "Failed") },
              ]}
            />
            <RunTimeline runId={runId} edges={filteredEdges} />
          </>
        )}
        {panel === "export" && (
          <div className="mk-export">
            <label htmlFor="mk-export-format">
              {tr("Граф состояний", "State graph")}
            </label>
            <Select
              id="mk-export-format"
              autoFocus
              value={exportFormat}
              options={[
                { label: "Mermaid", value: "mmd" },
                {
                  label: tr(
                    "Сводка и переходы · JSON",
                    "Summary and transitions · JSON",
                  ),
                  value: "json",
                },
              ]}
              onChange={(next) => {
                setExportFormat(next);
                setExportName(safeFilename(exportName) + "." + next);
              }}
            />
            <label htmlFor="mk-export-name">
              {tr("Имя файла", "File name")}
            </label>
            <Input
              id="mk-export-name"
              maxLength={125}
              value={exportName}
              onChange={(e) => setExportName(e.target.value)}
            />
          </div>
        )}
      </Modal>

      <Modal centered destroyOnHidden className="mk-run-modal mk-step-details" title={tr("Подробности шага","Step details")}
        width={610} open={!!selectedStep} onCancel={()=>setSelectedStep(undefined)} okText={tr("К хронологии","View timeline")}
        onOk={()=>{setSelectedStep(undefined);setPanel("timeline")}}>
        {selectedStep&&<dl className="mk-step-details-list">
          <dt>{tr("Шаг","Step")}</dt><dd>{selectedStep.step_idx}</dd>
          <dt>{tr("Действие","Action")}</dt><dd>{formatEdgeAction(selectedStep)}</dd>
          <dt>{tr("Исходный экран","Source screen")}</dt><dd>{screenNames.get(selectedStep.source_screen_hash)||selectedStep.source_screen_hash.slice(0,8)}</dd>
          <dt>{tr("Конечный экран","Destination screen")}</dt><dd>{screenNames.get(selectedStep.target_screen_hash)||selectedStep.target_screen_hash.slice(0,8)}</dd>
        </dl>}
      </Modal>
      <ScreenDetailDrawer
        open={inspectScreenHash !== null}
        runId={runId}
        screenHash={inspectScreenHash}
        visits={screens.find(s=>s.screen_id_hash === inspectScreenHash)?.visit_count}
        edges={edges}
        screenNames={screenNames}
        onStartFromScreen={
          canCreateRun ? (hash) => setStartFromHash(hash) : undefined
        }
        onMissing={showMissing}
        onGraph={()=>setReportParams(prev=>{
          const params=new URLSearchParams(prev);params.delete("screen");params.set("tab","graph");return params
        },{replace:true})}
        onClose={() => setInspectScreenParam(null)}
      />

      {runId && (
        <StartFromScreenModal
          open={startFromHash !== null}
          sourceRunId={runId}
          screenHash={startFromHash}
          screenName={
            startFromHash ? (screenNames.get(startFromHash) ?? null) : null
          }
          defaultMode={run.mode}
          source={run}
          workspaceId={effectiveWorkspaceId}
          edges={edges}
          names={screenNames}
          onClose={() => setStartFromHash(null)}
        />
      )}
    </div>
  );
}
