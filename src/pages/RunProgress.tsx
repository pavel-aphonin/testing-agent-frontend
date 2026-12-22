import { BarChartOutlined, StopOutlined } from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Col,
  Image,
  Popconfirm,
  Progress,
  Row,
  Skeleton,
  Space,
  Statistic,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { apiClient, toWsBaseUrl } from "@/api/client";
import { cancelRun, getRunResults } from "@/api/runs";
import { BootProgress } from "@/components/BootProgress";
import { EventsTimeline, type TimelineEvent } from "@/components/EventsTimeline";
import { forgetView, viewKey } from "@/api/localDemo";
import { LiveMirror } from "@/components/LiveMirror";
import { PageHeader } from "@/components/PageHeader";
import { buildDisambiguatedScreenNames } from "@/components/graph/graphTextUtils";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { RunStatus } from "@/types";
import { compactDictLabel } from "@/utils/dictFormat";
import {
  formatHumanDeviceAndOs,
  formatHumanRunTiming,
  humanizeAppDisplayName,
} from "@/utils/humanize";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface SnapshotEvent {
  type: "snapshot";
  run: {
    id: string;
    status: RunStatus;
    title: string | null;
    bundle_id: string;
    mode: string;
    max_steps?: number;
    parallel_workers?: number;
    created_at: string | null;
    started_at: string | null;
    finished_at: string | null;
    error_message: string | null;
    stats: Record<string, unknown> | null;
    device_type: string | null;
    os_version: string | null;
    app_file_path: string | null;
    platform: string | null;
  };
  screens: ScreenSummary[];
  edges: EdgeSummary[];
}

interface ScreenSummary {
  id: number;
  screen_id_hash: string;
  name: string;
  visit_count: number;
  screenshot_path: string | null;
  first_seen_at: string | null;
}

interface EdgeSummary {
  id: number;
  source_screen_hash: string;
  target_screen_hash: string;
  action_type: string;
  action_details: { element?: string | null; value?: string | null } | null;
  step_idx: number;
  success: boolean;
  created_at: string | null;
}

interface LiveEvent {
  type:
    | "status_change"
    | "screen_discovered"
    | "edge_discovered"
    | "log"
    | "error"
    | "stats_update";
  step_idx?: number;
  timestamp?: string;
  new_status?: RunStatus;
  screen_id_hash?: string;
  screen_name?: string;
  is_new?: boolean;
  source_screen_hash?: string;
  target_screen_hash?: string;
  action_type?: string;
  action_details?: { element?: string | null; value?: string | null } | null;
  message?: string;
  stats?: Record<string, unknown>;
}

const TERMINAL_STATUSES: ReadonlySet<RunStatus> = new Set([
  "completed",
  "failed",
  "cancelled",
]);

const ACTIVE_MIRROR_STATUSES: ReadonlySet<string> = new Set([
  "queued",
  "starting",
  "booting",
  "installing",
  "running",
]);

const LIVE_RUNNING_STATUSES: ReadonlySet<string> = new Set([
  "starting",
  "booting",
  "installing",
  "running",
]);

/** DD.MM.YYYY HH:MM:SS for ru, locale toLocaleString otherwise. */
function fmtDateTime(iso: string | null, lang: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (lang.startsWith("ru")) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const time = d.toLocaleTimeString("ru-RU", { hour12: false });
    return `${day}.${month}.${year} ${time}`;
  }
  return d.toLocaleString("en-US", { hour12: false });
}

/**
 * Filter out internal English debug / worker cancellation strings so a
 * user-cancelled run never displays raw stack/HTTP/worker debug text.
 */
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
    /task\s+was\s+destroyed/i,
    /aborted/i,
  ];
  if (internalPatterns.some((re) => re.test(s))) {
    return undefined;
  }
  return s;
}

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

const CANCELLABLE_STATUSES = new Set<string>([
  "pending",
  "queued",
  "starting",
  "booting",
  "installing",
  "running",
]);

function buildWebSocketUrl(runId: string, token: string): string {
  const wsBase = toWsBaseUrl();
  return `${wsBase}/ws/runs/${runId}?token=${encodeURIComponent(token)}`;
}

export function RunProgress() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage || i18n.language || "ru";
  const { id: runId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const modesDict = useSystemDict("exploration-modes");
  const statusesDict = useSystemDict("run-statuses");
  const platformsDict = useSystemDict("platforms");
  const tagColorProps = useTagColorProps();

  const { token: themeToken } = theme.useToken();
  const [snapshot, setSnapshot] = useState<SnapshotEvent | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [connState, setConnState] = useState<
    "connecting" | "open" | "closed" | "error"
  >("connecting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const localDemo = Boolean(runId && viewKey(runId)) ||
    Boolean(snapshot && snapshot.run.id === runId && snapshot.run.app_file_path?.startsWith("local:"));
  const terminalRef = useRef(false);

  useEffect(() => {
    terminalRef.current = false;
    setSnapshot(null);
    setEvents([]);
    setErrorMsg(null);
    setConnState("connecting");

    if (!runId || !token) return;
    if (viewKey(runId)) {
      setConnState("closed");
      return;
    }
    let unmounted = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connectWs = () => {
      if (unmounted || terminalRef.current) return;
      setConnState("connecting");
      const url = buildWebSocketUrl(runId, token);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) {
          setConnState("open");
          setErrorMsg(null);
        }
      };

      ws.onmessage = (msgEvent) => {
        try {
          const parsed = JSON.parse(msgEvent.data);
          if (parsed.type === "snapshot") {
            setSnapshot(parsed as SnapshotEvent);
            if (TERMINAL_STATUSES.has(parsed.run?.status)) {
              terminalRef.current = true;
            }
          } else {
            if (
              (parsed.type === "status_change" &&
                TERMINAL_STATUSES.has(parsed.new_status)) ||
              parsed.type === "error"
            ) {
              terminalRef.current = true;
            }
            setEvents((prev) => [...prev, parsed as LiveEvent]);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (!unmounted) {
          setConnState("error");
        }
      };

      ws.onclose = (e) => {
        if (unmounted) return;
        setConnState("closed");
        if (e.code === 1008 && e.reason) {
          setErrorMsg(e.reason);
          return;
        }
        if (!terminalRef.current) {
          reconnectTimer = setTimeout(connectWs, 1500);
        }
      };
    };

    connectWs();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      const cur = wsRef.current;
      wsRef.current = null;
      if (cur) cur.close();
    };
  }, [runId, token]);

  // Derive the current run state from snapshot + status_change / error events.
  const currentStatus: RunStatus = useMemo(() => {
    if (!snapshot) return "pending";
    const lastTerminalOrStatus = [...events]
      .reverse()
      .find(
        (e) =>
          (e.type === "status_change" && e.new_status) || e.type === "error",
      );
    if (lastTerminalOrStatus?.type === "error") return "failed";
    return (lastTerminalOrStatus?.new_status ?? snapshot.run.status) as RunStatus;
  }, [snapshot, events]);

  // Periodic 5s lightweight status sync while active (3s when WS is reconnecting)
  useEffect(() => {
    if (!runId || !token) return;
    if (TERMINAL_STATUSES.has(currentStatus)) {
      terminalRef.current = true;
      return;
    }
    const intervalMs = localDemo ? 20_000 : connState === "open" ? 5000 : 3000;
    let disposed = false;
    let busy = false;
    const sync = async () => {
      if (busy || (localDemo && document.hidden)) return;
      busy = true;
      try {
        const res = await getRunResults(runId);
        if (disposed) return;
        if (TERMINAL_STATUSES.has(res.run.status)) {
          if (localDemo) forgetView(runId);
          terminalRef.current = true;
        }
        if (TERMINAL_STATUSES.has(res.run.status) || connState !== "open") {
          setSnapshot({
            type: "snapshot",
            run: {
              id: res.run.id,
              status: res.run.status,
              title: res.run.title,
              bundle_id: res.run.bundle_id,
              mode: res.run.mode,
              max_steps: res.run.max_steps,
              parallel_workers: res.run.parallel_workers,
              created_at: res.run.created_at,
              started_at: res.run.started_at,
              finished_at: res.run.finished_at,
              error_message: res.run.error_message,
              stats: res.run.stats_json,
              device_type: res.run.device_type,
              os_version: res.run.os_version,
              app_file_path: res.run.app_file_path,
              platform: res.run.platform,
            },
            screens: res.screens,
            edges: res.edges.map((e) => ({
              id: e.id,
              source_screen_hash: e.source_screen_hash,
              target_screen_hash: e.target_screen_hash,
              action_type: e.action_type,
              action_details: e.action_details_json as {
                element?: string | null;
                value?: string | null;
              } | null,
              step_idx: e.step_idx,
              success: e.success,
              created_at: e.created_at,
            })),
          });
        }
      } catch {
        // Ignore transient network hiccups during poll fallback
      } finally {
        busy = false;
      }
    };
    if (localDemo && !snapshot) void sync();
    const timer = setInterval(sync, intervalMs);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [runId, token, connState, currentStatus, localDemo]);

  // Aggregate screens (snapshot + screen_discovered events, deduped by hash).
  const allScreens = useMemo(() => {
    const map = new Map<string, { name: string; screen_id_hash: string }>();
    snapshot?.screens.forEach((s) =>
      map.set(s.screen_id_hash, {
        name: s.name || t("runProgress.untitledScreen"),
        screen_id_hash: s.screen_id_hash,
      }),
    );
    events.forEach((e) => {
      if (e.type === "screen_discovered" && e.screen_id_hash) {
        map.set(e.screen_id_hash, {
          name: e.screen_name || t("runProgress.untitledScreen"),
          screen_id_hash: e.screen_id_hash,
        });
      }
    });
    return Array.from(map.values());
  }, [snapshot, events, t]);

  // Disambiguate screen names so multiple variants of e.g. "Между счетами"
  // render as "Между счетами · вар. 1", "Между счетами · вар. 2", etc.
  const screenNamesMap = useMemo(
    () =>
      buildDisambiguatedScreenNames(allScreens, {
        untitledFallback: t("runProgress.untitledScreen"),
        variantPrefix: t("runProgress.variantPrefix"),
      }),
    [allScreens, t],
  );

  // Edges count (snapshot + edge_discovered events, deduplicated by step_idx).
  const edgesCount = useMemo(() => {
    const steps = new Set<number>();
    let unindexed = 0;
    snapshot?.edges.forEach((e) => steps.add(e.step_idx));
    events.forEach((e) => {
      if (e.type === "edge_discovered") {
        if (typeof e.step_idx === "number") {
          steps.add(e.step_idx);
        } else {
          unindexed += 1;
        }
      }
    });
    return steps.size + unindexed;
  }, [snapshot, events]);

  // Build unified timeline
  const timelineEvents: TimelineEvent[] = useMemo(() => {
    const items: TimelineEvent[] = [];

    if (snapshot) {
      if (snapshot.run.started_at) {
        items.push({
          type: "status_change",
          new_status: "running",
          step_idx: 0,
          timestamp: snapshot.run.started_at,
        });
      }
      snapshot.screens.forEach((s) => {
        items.push({
          type: "screen_discovered",
          step_idx: 0,
          timestamp: s.first_seen_at,
          screen_id_hash: s.screen_id_hash,
          screen_name: s.name,
          is_new: true,
        });
      });
      snapshot.edges.forEach((e) => {
        items.push({
          type: "edge_discovered",
          step_idx: e.step_idx,
          timestamp: e.created_at,
          source_screen_hash: e.source_screen_hash,
          target_screen_hash: e.target_screen_hash,
          action_type: e.action_type,
          action_details: e.action_details,
        });
      });
      if (snapshot.run.finished_at && snapshot.run.status !== "running") {
        items.push({
          type: "status_change",
          new_status: snapshot.run.status,
          timestamp: snapshot.run.finished_at,
        });
      }
    }

    const seenEdgeSteps = new Set(snapshot?.edges.map((e) => e.step_idx) ?? []);
    const seenScreenHashes = new Set(
      snapshot?.screens.map((s) => s.screen_id_hash) ?? [],
    );
    events.forEach((e) => {
      if (
        e.type === "edge_discovered" &&
        e.step_idx != null &&
        seenEdgeSteps.has(e.step_idx)
      ) {
        return;
      }
      if (
        e.type === "screen_discovered" &&
        e.is_new &&
        e.screen_id_hash &&
        seenScreenHashes.has(e.screen_id_hash)
      ) {
        return;
      }
      items.push(e as TimelineEvent);
    });

    items.sort((a, b) => {
      if (!a.timestamp || !b.timestamp) return 0;
      return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    });

    const seenStatusChange = new Set<string>();
    const deduped: TimelineEvent[] = [];
    for (const item of items) {
      if (item.type === "status_change" && item.new_status) {
        const key = item.new_status;
        if (seenStatusChange.has(key)) continue;
        seenStatusChange.add(key);
      }
      deduped.push(item);
    }

    return deduped;
  }, [snapshot, events]);

  const latestStats = useMemo(() => {
    const lastStatsUpdate = [...events]
      .reverse()
      .find((e) => e.type === "stats_update" && e.stats);
    return lastStatsUpdate?.stats ?? snapshot?.run.stats ?? null;
  }, [snapshot, events]);

  const cancelMutation = useMutation({
    mutationFn: () => cancelRun(runId!),
    onSuccess: () => {
      notify.success(t("runProgress.cancelledSuccess"));
      terminalRef.current = true;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              run: {
                ...prev.run,
                status: "cancelled",
                finished_at: prev.run.finished_at ?? new Date().toISOString(),
              },
            }
          : prev,
      );
      setEvents((prev) => [
        ...prev,
        {
          type: "status_change",
          new_status: "cancelled",
          timestamp: new Date().toISOString(),
        },
      ]);
      queryClient.invalidateQueries({ queryKey: ["run", runId] });
      queryClient.invalidateQueries({ queryKey: ["run-results", runId] });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("runProgress.cancelFailed");
      notify.error(detail);
    },
  });

  const isTerminal = Boolean(snapshot) && TERMINAL_STATUSES.has(currentStatus);
  const showLiveMirror =
    Boolean(snapshot) &&
    !isTerminal &&
    !terminalRef.current &&
    ACTIVE_MIRROR_STATUSES.has(String(currentStatus));

  const finalCapturedScreen = useMemo(() => {
    if (!isTerminal || !snapshot) return null;
    const screensWithShot = snapshot.screens.filter((s) =>
      Boolean(s.screenshot_path),
    );
    if (screensWithShot.length === 0) return null;
    const byHash = new Map(screensWithShot.map((s) => [s.screen_id_hash, s]));
    if (snapshot.edges.length > 0) {
      const sortedEdges = [...snapshot.edges].sort(
        (a, b) => b.step_idx - a.step_idx,
      );
      for (const e of sortedEdges) {
        const tgt = byHash.get(e.target_screen_hash);
        if (tgt) return tgt;
        const src = byHash.get(e.source_screen_hash);
        if (src) return src;
      }
    }
    return screensWithShot[screensWithShot.length - 1] ?? null;
  }, [isTerminal, snapshot]);

  const [finalShotUrl, setFinalShotUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!runId || !finalCapturedScreen) {
      setFinalShotUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    apiClient
      .get(
        `/api/runs/${runId}/screens/${finalCapturedScreen.screen_id_hash}/screenshot`,
        {
          responseType: "blob",
        },
      )
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data as Blob);
        setFinalShotUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFinalShotUrl(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [runId, finalCapturedScreen]);

  if (!runId) {
    return <Alert type="error" showIcon title={t("runProgress.noRunId")} />;
  }

  const perms = user?.permissions ?? [];
  const hasCancelPerm = perms.length === 0 || perms.includes("runs.cancel");
  const canCancel =
    hasCancelPerm &&
    Boolean(snapshot) &&
    !isTerminal &&
    CANCELLABLE_STATUSES.has(String(currentStatus));
  const statusRef = statusesDict.byCode.get(currentStatus);
  const statusLabel =
    statusRef?.name ??
    t(`runStatus.${currentStatus}`, {
      defaultValue: currentStatus,
    });

  const modeCode = snapshot?.run.mode ?? "";
  const modeRef = snapshot ? modesDict.byCode.get(modeCode) : undefined;
  const fullModeLabel =
    modeRef?.name ??
    t(`newRunModal.modes.${modeCode}`, {
      defaultValue: modeCode,
    });
  const compactMode = (compactDictLabel(fullModeLabel) || fullModeLabel).replace(
    /\bAI-only\b/gi,
    "AI Only",
  );
  const modeTooltip =
    modeRef?.description ||
    (compactMode !== fullModeLabel ? fullModeLabel : undefined);

  const platCode = String(snapshot?.run.platform ?? "").toLowerCase();
  const platRef = platCode ? platformsDict.byCode.get(platCode) : undefined;
  const platLabel =
    platRef?.name ??
    (platCode === "ios"
      ? "iOS"
      : platCode === "android"
        ? "Android"
        : snapshot?.run.platform);
  const isEn = lang.toLowerCase().startsWith("en");
  const deviceAndOs = formatHumanDeviceAndOs({
    deviceType: snapshot?.run.device_type,
    osVersion: snapshot?.run.os_version,
    platformLabel: platLabel,
    isEn,
  });

  const appDisplay = humanizeAppDisplayName({
    bundleId: snapshot?.run.bundle_id,
    isEn,
  });

  const runTiming = formatHumanRunTiming({
    startedAt: snapshot?.run.started_at,
    finishedAt: snapshot?.run.finished_at,
    createdAt: snapshot?.run.created_at,
    isEn,
  });

  const humanProgressSubtitle = snapshot ? (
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
            ? isEn
              ? `Package ID: ${appDisplay.technicalId}`
              : `Идентификатор приложения: ${appDisplay.technicalId}`
            : undefined
        }
      >
        <span style={{ color: themeToken.colorText, fontWeight: 500 }}>
          {appDisplay.title}
        </span>
      </Tooltip>
      <span aria-hidden="true" style={{ opacity: 0.45 }}>
        ·
      </span>
      <span>{deviceAndOs}</span>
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
      {(snapshot.run.parallel_workers ?? 1) > 1 && (
        <Tag {...tagColorProps("geekblue", { margin: 0, fontSize: 12 })}>
          {t("runProgress.parallelBadge", {
            count: snapshot.run.parallel_workers,
          })}
        </Tag>
      )}
      <span aria-hidden="true" style={{ opacity: 0.45 }}>
        ·
      </span>
      <Tooltip title={runTiming.tooltip}>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {runTiming.summary}
        </span>
      </Tooltip>
    </div>
  ) : undefined;

  const pageTitle = snapshot?.run.title
    ? snapshot.run.title
    : snapshot?.run.created_at
      ? t("runProgress.defaultTitle", {
          date: fmtDateTime(snapshot.run.created_at, lang),
        })
      : t("runProgress.title");

  const cancelledCustomDesc = sanitizeCancelledDescription(
    snapshot?.run.error_message,
  );

  return (
    <div style={{ width: "100%" }}>
      <PageHeader
        backTo="/runs"
        title={pageTitle}
        subtitle={humanProgressSubtitle}
        badge={
          <Space size={8} wrap>
            <Tag
              {...tagColorProps(
                statusRef?.color ?? STATUS_COLOR[currentStatus] ?? "default",
                { margin: 0 },
              )}
            >
              {!isTerminal && LIVE_RUNNING_STATUSES.has(currentStatus) && (
                <span className="ta-live-dot" />
              )}
              {statusLabel}
            </Tag>
            {!isTerminal && (
              <Tag
                {...tagColorProps(connState === "open" ? "green" : "default", {
                  margin: 0,
                })}
              >
                {localDemo ? t("newRunModal.localProgress") : connState === "open" ? (
                  <>
                    <span className="ta-live-dot" />
                    {t("runProgress.wsConnected")}
                  </>
                ) : connState === "connecting" ? (
                  t("runProgress.wsReconnecting")
                ) : (
                  t("runProgress.wsLost")
                )}
              </Tag>
            )}
          </Space>
        }
        actions={
          <>
            {canCancel && (
              <Popconfirm
                title={t("runProgress.cancelConfirmTitle")}
                description={t("runProgress.cancelConfirmDesc")}
                onConfirm={() => cancelMutation.mutateAsync()}
                okText={t("runProgress.cancelButton")}
                cancelText={t("runProgress.continueButton")}
                okButtonProps={{ danger: true }}
              >
                <Button
                  danger
                  icon={<StopOutlined />}
                  loading={cancelMutation.isPending}
                >
                  {t("runProgress.cancelButton")}
                </Button>
              </Popconfirm>
            )}
            {isTerminal && (
              <Button
                type="primary"
                icon={<BarChartOutlined />}
                onClick={() => navigate(`/runs/${runId}/results`)}
              >
                {t("runProgress.goToResults")}
              </Button>
            )}
          </>
        }
      />

      {errorMsg && (
        <Alert
          type="error"
          title={errorMsg}
          showIcon
          closable={{ onClose: () => setErrorMsg(null) }}
          style={{ marginBottom: 16 }}
        />
      )}

      {currentStatus === "cancelled" ? (
        <Alert
          type="warning"
          showIcon
          title={t("runProgress.cancelledBannerTitle")}
          description={cancelledCustomDesc}
          style={{ marginBottom: 16 }}
        />
      ) : (
        snapshot?.run.error_message && (
          <Alert
            type="error"
            showIcon
            title={t("runProgress.failedBannerTitle")}
            description={snapshot.run.error_message}
            style={{ marginBottom: 16 }}
          />
        )
      )}

      {!snapshot && !errorMsg ? (
        <Card>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      ) : (
        <>
          <BootProgress events={timelineEvents} status={currentStatus} />

      <Row gutter={[16, 16]}>
        {/* Left column: stats + screens + live events */}
        <Col
          xs={24}
          xl={showLiveMirror || (isTerminal && finalShotUrl) ? 14 : 24}
        >
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={8}>
              <Card style={{ height: "100%" }}>
                <Statistic
                  title={t("runProgress.screensDiscovered")}
                  value={allScreens.length}
                />
              </Card>
            </Col>
            <Col xs={24} sm={8}>
              <Card style={{ height: "100%" }}>
                <Statistic
                  title={t("runProgress.edges")}
                  value={edgesCount}
                />
              </Card>
            </Col>
            <Col xs={24} sm={8}>
              <Card style={{ height: "100%" }}>
                {(() => {
                  const st = latestStats;
                  const stepVal =
                    typeof st?.step === "number"
                      ? st.step
                      : typeof st?.steps_completed === "number"
                        ? st.steps_completed
                        : edgesCount > 0
                          ? edgesCount
                          : null;
                  const maxSteps =
                    typeof st?.max_steps === "number"
                      ? st.max_steps
                      : typeof snapshot?.run.max_steps === "number"
                        ? snapshot.run.max_steps
                        : null;
                  const exceedsBudget =
                    stepVal !== null &&
                    maxSteps !== null &&
                    maxSteps > 0 &&
                    stepVal > maxSteps;
                  const displayValue =
                    stepVal === null
                      ? "—"
                      : exceedsBudget
                        ? `${stepVal}`
                        : maxSteps !== null && maxSteps > 0
                          ? `${stepVal} / ${maxSteps}`
                          : `${stepVal}`;

                  const showBar =
                    !exceedsBudget &&
                    stepVal !== null &&
                    maxSteps !== null &&
                    maxSteps > 0;

                  const rawPct =
                    showBar && maxSteps
                      ? Math.round((stepVal / maxSteps) * 100)
                      : 0;
                  const progressPct =
                    currentStatus === "completed"
                      ? 100
                      : Math.max(0, Math.min(isTerminal ? 100 : 99, rawPct));

                  const progressStatus:
                    | "exception"
                    | "success"
                    | "active"
                    | "normal" =
                    currentStatus === "failed"
                      ? "exception"
                      : currentStatus === "completed"
                        ? "success"
                        : !isTerminal && LIVE_RUNNING_STATUSES.has(currentStatus)
                          ? "active"
                          : "normal";

                  const stepTitle =
                    currentStatus === "completed"
                      ? t("runProgress.totalSteps", { defaultValue: "Всего шагов" })
                      : currentStatus === "cancelled" || currentStatus === "failed"
                        ? t("runProgress.stoppedAtStep", {
                            defaultValue: "Остановлен на шаге",
                          })
                        : t("runProgress.currentStep");

                  return (
                    <>
                      <Statistic
                        title={stepTitle}
                        value={displayValue}
                        suffix={
                          exceedsBudget ? (
                            <Typography.Text
                              type="secondary"
                              style={{ fontSize: 12, fontWeight: 400 }}
                            >
                              {t("runProgress.scenarioAndExplore")}
                            </Typography.Text>
                          ) : undefined
                        }
                        styles={
                          exceedsBudget
                            ? {
                                content: {
                                  whiteSpace: "normal",
                                  display: "flex",
                                  flexWrap: "wrap",
                                  alignItems: "baseline",
                                  columnGap: 6,
                                  rowGap: 2,
                                },
                              }
                            : undefined
                        }
                      />
                      {showBar && (
                        <Progress
                          percent={progressPct}
                          size="small"
                          showInfo={false}
                          status={progressStatus}
                          strokeColor={
                            currentStatus === "cancelled"
                              ? themeToken.colorTextTertiary
                              : undefined
                          }
                          style={{ marginTop: 6, marginBottom: -4 }}
                        />
                      )}
                    </>
                  );
                })()}
              </Card>
            </Col>
          </Row>

          <Row gutter={[16, 16]}>
            <Col xs={24} xl={11}>
              <Card
                title={`${t("runResults.screens")} (${allScreens.length})`}
                size="small"
                style={{ height: 480, display: "flex", flexDirection: "column" }}
                styles={{
                  body: {
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    padding: "6px 12px",
                  },
                }}
              >
                {allScreens.length === 0 ? (
                  <Typography.Paragraph
                    type="secondary"
                    style={{ padding: 24, textAlign: "center", margin: 0 }}
                  >
                    {t("runProgress.noScreensYet")}
                  </Typography.Paragraph>
                ) : (
                  <div role="list" aria-label={t("runResults.screens")}>
                    {allScreens.map((item, idx) => {
                      const disambiguated =
                        screenNamesMap.get(item.screen_id_hash) ?? item.name;
                      return (
                        <div
                          key={item.screen_id_hash}
                          role="listitem"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "7px 2px",
                            borderBottom:
                              idx < allScreens.length - 1
                                ? `1px solid ${themeToken.colorSplit}`
                                : undefined,
                          }}
                        >
                          <Tooltip title={`${idx + 1}. ${disambiguated}`}>
                            <Typography.Text
                              strong
                              ellipsis
                              style={{
                                flex: 1,
                                minWidth: 0,
                                marginRight: 4,
                                fontSize: 13,
                                lineHeight: 1.35,
                              }}
                            >
                              <Typography.Text
                                type="secondary"
                                style={{
                                  fontWeight: 400,
                                  marginRight: 5,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {idx + 1}.
                              </Typography.Text>{" "}
                              {disambiguated}
                            </Typography.Text>
                          </Tooltip>{" "}
                          <Tooltip title={item.screen_id_hash}>
                            <span
                              style={{
                                fontSize: 10.5,
                                lineHeight: "18px",
                                paddingInline: 6,
                                borderRadius: 4,
                                fontFamily: "monospace",
                                color: themeToken.colorTextSecondary,
                                background: themeToken.colorFillQuaternary,
                                flexShrink: 0,
                                marginLeft: 4,
                              }}
                            >
                              {item.screen_id_hash.slice(0, 8)}
                            </span>
                          </Tooltip>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </Col>
            <Col xs={24} xl={13}>
              <Card
                title={t("runProgress.events")}
                size="small"
                style={{ height: 480, display: "flex", flexDirection: "column" }}
                styles={{ body: { padding: 0, flex: 1, minHeight: 0 } }}
              >
                <EventsTimeline
                  events={timelineEvents}
                  language={lang}
                  autoScroll={!isTerminal}
                  emptyText={t("runProgress.noEvents")}
                  screenNames={screenNamesMap}
                />
              </Card>
            </Col>
          </Row>
        </Col>

        {/* Right column: live simulator mirror ONLY while actively running; final captured screenshot once terminal */}
        {showLiveMirror ? (
          <Col xs={24} xl={10}>
            <Card
              title={t("liveMirror.title")}
              size="small"
              styles={{ body: { padding: 8 } }}
              style={{ position: "sticky", top: 80 }}
            >
              <LiveMirror runId={runId} local={localDemo} />
            </Card>
          </Col>
        ) : isTerminal && finalShotUrl ? (
          <Col xs={24} xl={10}>
            <Card
              title={
                finalCapturedScreen
                  ? t("runProgress.finalScreenNamed", {
                      name:
                        screenNamesMap.get(finalCapturedScreen.screen_id_hash) ??
                        finalCapturedScreen.name ??
                        finalCapturedScreen.screen_id_hash.slice(0, 8),
                    })
                  : t("runProgress.finalScreen")
              }
              size="small"
              styles={{ body: { padding: 12, textAlign: "center" } }}
              style={{ position: "sticky", top: 80 }}
            >
              <Image
                src={finalShotUrl}
                alt={
                  finalCapturedScreen?.name ?? t("runProgress.finalScreen")
                }
                style={{
                  maxHeight: 460,
                  maxWidth: "100%",
                  objectFit: "contain",
                  borderRadius: 8,
                  background: themeToken.colorFillQuaternary,
                }}
                preview
              />
            </Card>
          </Col>
        ) : null}
      </Row>
        </>
      )}
    </div>
  );
}
