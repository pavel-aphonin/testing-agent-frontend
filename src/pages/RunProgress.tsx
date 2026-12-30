import { watchSocket, track as socketEvent } from "@/observability/product";
import {
  ReloadOutlined,
  BarChartOutlined,
  StopOutlined,
  ArrowRightOutlined,
  AimOutlined,
  MobileOutlined,
  NodeIndexOutlined,
  ClockCircleOutlined,
  FullscreenOutlined,
  CloseOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Modal,
  Image,
  Progress,
  Skeleton,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";

import { apiClient, toWsBaseUrl } from "@/api/client";
import { cancelRun, getRunResults } from "@/api/runs";
import { BootProgress } from "@/components/BootProgress";
import {
  EventsTimeline,
  type TimelineEvent,
} from "@/components/EventsTimeline";
import { forgetView, viewKey } from "@/api/localDemo";
import { LiveMirror } from "@/components/LiveMirror";
import {
  RunMetric,
  RunClock,
  RunStatusPill,
  useRunCopy,
} from "@/components/runs/RunDesign";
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
import "@/components/runs/report-details.css";
import { notify } from "@/utils/notify";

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
  const tr = useRunCopy();
  const [stopping, setStopping] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const [screensOpen, setScreensOpen] = useState(false);
  const [waitingFor, setWaitingFor] = useState<string>();

  const { token: themeToken } = theme.useToken();
  const [snapshot, setSnapshot] = useState<SnapshotEvent | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [connState, setConnState] = useState<
    "connecting" | "open" | "closed" | "error"
  >("connecting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const retryConnection = useRef<(()=>void)|null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const localDemo =
    Boolean(runId && viewKey(runId)) ||
    Boolean(
      snapshot &&
      snapshot.run.id === runId &&
      snapshot.run.app_file_path?.startsWith("local:"),
    );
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
      watchSocket(ws);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) {
          setConnState("open");
          setErrorMsg(null);
        }
      };

      ws.onmessage = (msgEvent) => {
        if(unmounted || wsRef.current!==ws)return;
        try {
          const parsed = JSON.parse(msgEvent.data);
          if (parsed.type === "snapshot") {
            if(parsed.run?.id!==runId)return;
            setEvents([]);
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
        if (e.code === 1008) {
          retryConnection.current=null;
          setErrorMsg(e.reason||tr("Доступ к трансляции закрыт.","You cannot access this stream."));
          return;
        }
        if (!terminalRef.current) {
          socketEvent("ws_retry");
          reconnectTimer = setTimeout(connectWs, 1500);
        }
      };
    };

    retryConnection.current=()=>{
      if(wsRef.current && wsRef.current.readyState<WebSocket.CLOSING)return;
      if(reconnectTimer)clearTimeout(reconnectTimer);
      connectWs();
    };
    connectWs();

    return () => {
      retryConnection.current=null;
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
    return (lastTerminalOrStatus?.new_status ??
      snapshot.run.status) as RunStatus;
  }, [snapshot, events]);

  const refreshLocalStatus = useRef<(() => Promise<void>) | null>(null);
  const onStreamClosed = useCallback(() => { void refreshLocalStatus.current?.(); }, []);

  // Local runs don't use the WebSocket. Its initial state change must not
  // trigger a second request for the same results.
  const syncConnection = localDemo ? "closed" : connState;
  useEffect(() => {
    if (!runId || !token) return;
    if (TERMINAL_STATUSES.has(currentStatus)) {
      terminalRef.current = true;
      return;
    }
    const intervalMs = localDemo ? 20_000 : syncConnection === "open" ? 5000 : 3000;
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
        if (TERMINAL_STATUSES.has(res.run.status) || syncConnection !== "open") {
          // A refreshed snapshot already contains earlier status and step events.
          setEvents([]);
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
    if (localDemo) refreshLocalStatus.current = sync;
    const initial = localDemo && !snapshot ? setTimeout(sync, 0) : undefined;
    const timer = setInterval(sync, intervalMs);
    return () => {
      disposed = true;
      refreshLocalStatus.current = null;
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [runId, token, syncConnection, currentStatus, localDemo]);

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
  const queued =
    currentStatus === "pending" || String(currentStatus) === "queued";
  const showLiveMirror =
    Boolean(snapshot) &&
    !isTerminal &&
    !terminalRef.current &&
    (queued || ACTIVE_MIRROR_STATUSES.has(String(currentStatus)));

  useEffect(()=>{if(isTerminal)setExpanded(false)},[isTerminal]);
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
  const compactMode = (
    compactDictLabel(fullModeLabel) || fullModeLabel
  ).replace(/\bAI-only\b/gi, "AI Only");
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

  const step = latestStats?.step ?? latestStats?.steps_completed ?? edgesCount;
  const stepVal = typeof step === "number" ? step : edgesCount;
  const budget =
    typeof latestStats?.max_steps === "number"
      ? latestStats.max_steps
      : snapshot?.run.max_steps;
  const exceedsBudget = Boolean(budget && stepVal > budget);
  const percent =
    currentStatus === "completed"
      ? 100
      : Math.max(
          0,
          Math.min(
            isTerminal ? 100 : 99,
            Math.round(budget ? (stepVal / budget) * 100 : 0),
          ),
        );
  const clock = (
    <RunClock
      start={snapshot?.run.started_at}
      end={snapshot?.run.finished_at}
      active={!isTerminal}
    />
  );
  const running = LIVE_RUNNING_STATUSES.has(currentStatus);
  const connection = !isTerminal && (
    <RunStatusPill
      status={
        localDemo
          ? "local"
          : connState === "open"
            ? "connected"
            : connState === "connecting"
              ? "connecting"
              : "failed"
      }
    >
      {localDemo
        ? t("newRunModal.localProgress")
        : connState === "open"
          ? tr("Подключено", "Connected")
          : connState === "connecting"
            ? t("runProgress.wsReconnecting")
            : t("runProgress.wsLost")}
    </RunStatusPill>
  );
  useEffect(() => {
    if (currentStatus === "completed" && waitingFor && waitingFor === runId)
      navigate("/runs/" + runId + "/results", { replace: true });
  }, [waitingFor, runId, currentStatus, navigate]);
  useEffect(() => {
    if (!expanded) return;
    const container=document.querySelector<HTMLElement>(".mk-live-view.expanded");
    const original=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const controls=()=>Array.from(container?.querySelectorAll<HTMLElement>("button:not([disabled]),a[href]")??[]);
    controls()[0]?.focus();
    const leave = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
      if(e.key==="Tab"){
        const items=controls();
        const start=items[0],end=items[items.length-1];
        if(e.shiftKey&&document.activeElement===start){e.preventDefault();end?.focus()}
        if(!e.shiftKey&&document.activeElement===end){e.preventDefault();start?.focus()}
      }
    };
    window.addEventListener("keydown", leave);
    return () => {document.body.style.overflow=original;window.removeEventListener("keydown", leave)};
  }, [expanded]);
  const actions = (
    <>
      {canCancel && (
        <Button
          className="mk-stop"
          icon={<StopOutlined />}
          onClick={() => setStopping(runId)}
          loading={cancelMutation.isPending}
        >
          {tr("Остановить", "Stop")}
        </Button>
      )}
      {currentStatus === "failed" &&
        (user?.is_superuser || perms.includes("runs.create")) && (
          <Button
            icon={<ReloadOutlined />}
            onClick={() => navigate("/runs?new=1")}
          >
            {tr("Повторить", "Retry")}
          </Button>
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
  );
  const bar = (
    <Progress
      className="mk-step-bar"
      aria-label={tr("Прогресс исследования", "Exploration progress")}
      percent={percent}
      showInfo={false}
      strokeColor={
        currentStatus === "completed"
          ? "var(--mk-green)"
          : currentStatus === "cancelled"
            ? "var(--mk-muted)"
            : "var(--mk-red)"
      }
      railColor="var(--mk-soft)"
    />
  );
  return (
    <section className="run-page mk-progress">
      <header className="mk-heading">
        <div className="mk-wide">
          <h1>{pageTitle}</h1>
          {snapshot && (
            <p
              title={[
                runTiming.summary,
                runTiming.tooltip,
                appDisplay.technicalId,
                modeTooltip,
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              {deviceAndOs}　 ·　 {appDisplay.title} · {compactMode}
              {(snapshot.run.parallel_workers ?? 1) > 1 &&
                " · " +
                  t("runProgress.parallelBadge", {
                    count: snapshot.run.parallel_workers,
                  })}
            </p>
          )}
        </div>
        <div className="mk-compact">
          <h1>{tr("Исследование", "Exploration")}</h1>
          <p>
            {pageTitle}　/　{appDisplay.title}
          </p>
        </div>
        <div className="mk-wide">
          <div className="mk-heading-actions">
            <RunStatusPill status={running ? "connected" : currentStatus}>
              {running ? tr("Идёт исследование", "In progress") : statusLabel}
            </RunStatusPill>
            {actions}
          </div>
        </div>
      </header>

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

          <div className="mk-wide">
            <div className="mk-metrics">
              <RunMetric name={tr("Шаг", "Step")} icon={<AimOutlined />}>
                {stepVal}
                {budget && !exceedsBudget ? " / " + budget : ""}
              </RunMetric>
              <button
                className="mk-click-metric"
                onClick={() => setScreensOpen(true)}
              >
                <RunMetric
                  name={tr("Экраны", "Screens")}
                  icon={<MobileOutlined />}
                >
                  {allScreens.length}
                </RunMetric>
              </button>
              <RunMetric
                name={tr("Переходы", "Transitions")}
                icon={<NodeIndexOutlined />}
              >
                {edgesCount}
              </RunMetric>
              <RunMetric
                name={tr("Время", "Duration")}
                icon={<ClockCircleOutlined />}
              >
                {clock}
              </RunMetric>
            </div>
            {exceedsBudget ? <p>{t("runProgress.scenarioAndExplore")}</p> : bar}
          </div>
          <div className="mk-compact mk-mobile-info">
            <h2>
              {running ? tr("Исследование идёт", "In progress") : statusLabel}
            </h2>
            <p>
              {tr("Шаг", "Step")} {stepVal}{" "}
              {budget ? tr(" · лимит ", " · budget ") + budget : ""} · {clock}
            </p>
            {bar}
            {connection}
          </div>
          <div
            className={
              "mk-workarea" +
              (showLiveMirror || (isTerminal && finalShotUrl)
                ? ""
                : " mk-no-preview")
            }
          >
            {(showLiveMirror || (isTerminal && finalShotUrl)) && (
              <div className={"mk-live-view" + (expanded ? " expanded" : "")} role={expanded?"dialog":undefined} aria-modal={expanded||undefined} aria-labelledby={expanded?"mk-live-title":undefined}>
                <header>
                  <h2 id="mk-live-title">
                    {expanded?tr("Экран устройства","Device screen")+"　/　"+pageTitle:showLiveMirror
                      ? tr("Экран приложения", "App screen")
                      : t("runProgress.finalScreen")}
                  </h2>
                  {expanded&&connection}
                  <Button
                    type="text"
                    icon={expanded?<CloseOutlined/>:<FullscreenOutlined />}
                    aria-pressed={expanded}
                    onClick={() => setExpanded(!expanded)}
                    aria-label={
                      expanded
                        ? tr("Свернуть", "Collapse")
                        : tr("Развернуть", "Expand")
                    }
                  />
                </header>
                {showLiveMirror && queued ? (
                  <div className="mk-queue">
                    <ClockCircleOutlined />
                    {tr(
                      "Подбираем свободное устройство.",
                      "Finding an available device.",
                    )}
                  </div>
                ) : showLiveMirror && localDemo && !viewKey(runId) ? (
                  <div className="mk-queue mk-stream-remote" role="status">
                    <MobileOutlined/>
                    <strong>{tr("Просмотр недоступен","Preview unavailable")}</strong>
                    {tr("Откройте вкладку, в которой запустили исследование на Mac.","Open the tab where you started this run on your Mac.")}
                    <Button onClick={()=>navigate("/runs")}>{tr("Все запуски","All runs")}</Button>
                  </div>
                ) : showLiveMirror && !localDemo && (connState==="closed" || connState==="error") ? (
                  <div className="mk-queue mk-stream-lost" role="status">
                    <MobileOutlined/>
                    {errorMsg||tr("Связь с Mac прервана. Восстанавливаем соединение…","Connection to the Mac lost. Reconnecting…")}
                    {retryConnection.current && <Button onClick={()=>retryConnection.current?.()}>{tr("Повторить","Retry")}</Button>}
                  </div>
                ) : showLiveMirror && ["starting","booting","installing"].includes(currentStatus) ? (
                  <div className="mk-queue mk-stream-boot" role="status"><ClockCircleOutlined/>{tr("Подготовка устройства","Preparing device")}</div>
                ) : showLiveMirror ? (
                  <LiveMirror runId={runId} local={localDemo} onStreamClosed={onStreamClosed} />
                ) : (
                  <Image
                    src={finalShotUrl ?? undefined}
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
                )}
              </div>
            )}
            <div className="mk-events">
              <header className="mk-wide">
                <h2>{tr("События", "Events")}</h2>
                {connection}
              </header>
              <div className="mk-events-list">
                <EventsTimeline
                  events={timelineEvents}
                  language={lang}
                  autoScroll={!isTerminal}
                  emptyText={t("runProgress.noEvents")}
                  screenNames={screenNamesMap}
                />
              </div>
            </div>
            <div className="mk-compact mk-progress-actions">
              {!isTerminal && !errorMsg && (
                <Button
                  block
                  type="primary"
                  icon={<ArrowRightOutlined />}
                  aria-pressed={!!waitingFor}
                  onClick={() => setWaitingFor(waitingFor ? undefined : runId)}
                >
                  {waitingFor
                    ? tr("Не переходить к отчёту", "Stay on this screen")
                    : tr("Дождаться завершения", "Wait for completion")}
                </Button>
              )}
              {actions}
              <Button type="link" onClick={() => setScreensOpen(true)}>
                {tr("Экраны", "Screens")} · {allScreens.length}
              </Button>
            </div>
          </div>
          <Modal
            title={tr("Остановить запуск?", "Stop this run?")}
            centered
            className="mk-run-modal mk-stop-modal"
            width={536}
            open={canCancel && Boolean(stopping) && stopping === runId}
            okText={tr("Остановить", "Stop")}
            cancelText={t("common.cancel")}
            confirmLoading={cancelMutation.isPending}
            onCancel={() => setStopping(undefined)}
            onOk={() => {
              if (canCancel && !cancelMutation.isPending)
                cancelMutation.mutate(undefined, {
                  onSettled: () => setStopping(undefined),
                });
            }}
          >
            {tr(
              "Агент остановит исследование. Собранные шаги и снимки сохранятся.",
              "The agent will stop the exploration. Recorded steps and screenshots will be kept.",
            )}
            {localDemo &&
              tr(
                " Попытка демо уже учтена.",
                " This run already counts towards your demo limit.",
              )}
          </Modal>
          <Modal
            title={tr("Экраны", "Screens") + " · " + allScreens.length}
            className="mk-run-modal"
            centered
            open={screensOpen}
            onCancel={() => setScreensOpen(false)}
            footer={null}
            styles={{ body: { maxHeight: "65dvh", overflowY: "auto" } }}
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
          </Modal>
        </>
      )}
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate("/runs")}
      >
        {tr("Все запуски", "All runs")}
      </Button>
    </section>
  );
}
