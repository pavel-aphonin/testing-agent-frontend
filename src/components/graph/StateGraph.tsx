import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Radio,
  Select,
  Skeleton,
  Space,
  Tooltip,
  Typography,
} from "antd";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { listRunDefects } from "@/api/defects";
import { getRunDiff, listRuns } from "@/api/runs";
import { getMySettings } from "@/api/settings";
import { ScreenDetailDrawer } from "@/components/ScreenDetailDrawer";
import type {
  GraphLibrary,
  GraphOverlayMode,
  NodeOverlayStyle,
  RunEdgeSummary,
  RunScreenSummary,
} from "@/types";

import { clusterScreens } from "./clusterScreens";
import { NodeContextMenu, type NodeContextMenuItem } from "./NodeContextMenu";
import {
  defectsOverlay,
  diffOverlay,
  specOverlay,
  visitsOverlay,
} from "./overlay";

const LazyGraphReactFlow = lazy(() => import("./GraphReactFlow"));
const LazyGraphCytoscape = lazy(() => import("./GraphCytoscape"));
const LazyGraphVisNetwork = lazy(() => import("./GraphVisNetwork"));

interface Props {
  screens: RunScreenSummary[];
  edges: RunEdgeSummary[];
  height?: number;
  runId?: string;
  /** Override the user's saved preference (used by Settings preview). */
  libraryOverride?: GraphLibrary;
  /** PER-42: extra entries appended to the right-click context menu. */
  contextMenuItems?: NodeContextMenuItem[];
  /** PER-42: when true (default), clicking a node opens ScreenDetailDrawer. */
  openDrawerOnClick?: boolean;
  /** Optional external screen inspector handler (e.g. RunResults URL-synced `?screen=` drawer). */
  onInspectScreen?: (screenHash: string) => void;
  /** PER-39: workspace ID — needed to populate baseline picker for "diff" overlay. */
  workspaceId?: string | null;
  /** Opens StartFromScreenModal for the given screen hash. */
  onStartFromScreen?: (screenHash: string) => void;
}

const CLUSTER_THRESHOLD = 100;

function sanitizeSpecTerm(text: string): string {
  return text
    .replace(/\bСпека\b/g, "Спецификация")
    .replace(/\bспека\b/g, "спецификация")
    .replace(/\bСпеки\b/g, "Спецификации")
    .replace(/\bспеки\b/g, "спецификации")
    .replace(/\bСпеке\b/g, "Спецификации")
    .replace(/\bспеке\b/g, "спецификации")
    .replace(/\bСпеку\b/g, "Спецификацию")
    .replace(/\bспеку\b/g, "спецификацию")
    .replace(/\bСпекой\b/g, "Спецификацией")
    .replace(/\bспекой\b/g, "спецификацией");
}

const OVERLAY_MODES: GraphOverlayMode[] = [
  "default",
  "defects",
  "spec",
  "visits",
  "diff",
];

export function StateGraph({
  screens,
  edges,
  height,
  runId,
  libraryOverride,
  contextMenuItems,
  openDrawerOnClick = true,
  onInspectScreen,
  workspaceId,
  onStartFromScreen,
}: Props) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en")
    ? "en-US"
    : "ru-RU";
  const isEn = locale === "en-US";

  const { data } = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
    enabled: libraryOverride === undefined,
    staleTime: 60_000,
  });

  const lib: GraphLibrary =
    libraryOverride ?? data?.graph_library ?? "react-flow";

  const [searchParams, setSearchParams] = useSearchParams();
  const overlayParam = searchParams.get("overlay") as GraphOverlayMode | null;
  const overlay: GraphOverlayMode =
    overlayParam && OVERLAY_MODES.includes(overlayParam)
      ? overlayParam
      : "default";

  const setOverlay = useCallback(
    (next: GraphOverlayMode) => {
      setSearchParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (next === "default") out.delete("overlay");
          else out.set("overlay", next);
          if (next !== "diff") out.delete("baseline");
          return out;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const baselineParam = searchParams.get("baseline");
  const setBaseline = useCallback(
    (next: string | null) => {
      setSearchParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (next) out.set("baseline", next);
          else out.delete("baseline");
          return out;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const [expandClusters, setExpandClusters] = useState(false);
  const cluster = useMemo(
    () =>
      clusterScreens(screens, edges, {
        threshold: CLUSTER_THRESHOLD,
        untitledFallback: t("runProgress.untitledScreen"),
      }),
    [screens, edges, t],
  );
  const useClustered = cluster.clustered && !expandClusters;
  const renderScreens = useClustered ? cluster.screens : screens;
  const renderEdges = useClustered ? cluster.edges : edges;

  const [drawerHash, setDrawerHash] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    hash: string;
    anchor: { x: number; y: number };
  } | null>(null);

  const handleNodeClick = useCallback(
    (hash: string) => {
      if (hash.startsWith("cluster:")) return;
      if (onInspectScreen) {
        onInspectScreen(hash);
        return;
      }
      if (openDrawerOnClick) setDrawerHash(hash);
    },
    [onInspectScreen, openDrawerOnClick],
  );

  const handleNodeContext = useCallback(
    (hash: string, anchor: { x: number; y: number }) => {
      if (hash.startsWith("cluster:")) return;
      setCtxMenu({ hash, anchor });
    },
    [],
  );

  const defectsQ = useQuery({
    queryKey: ["run-defects", runId],
    queryFn: () => listRunDefects(runId!),
    enabled: overlay === "defects" && !!runId,
    staleTime: 30_000,
  });

  const baselineRunsQ = useQuery({
    queryKey: ["runs-for-baseline", workspaceId],
    queryFn: () => listRuns(workspaceId),
    enabled: overlay === "diff" && !!runId,
    staleTime: 60_000,
  });

  const diffQ = useQuery({
    queryKey: ["run-diff-overlay", runId, baselineParam],
    queryFn: () => getRunDiff(runId!, baselineParam!),
    enabled: overlay === "diff" && !!runId && !!baselineParam,
    staleTime: 30_000,
  });

  const screenNamesMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of screens) {
      m.set(s.screen_id_hash, s.name || s.screen_id_hash.slice(0, 8));
    }
    return m;
  }, [screens]);

  const overlayByHash = useMemo<Map<string, NodeOverlayStyle>>(() => {
    if (overlay === "defects") return defectsOverlay(defectsQ.data ?? []);
    if (overlay === "spec") return specOverlay(edges);
    if (overlay === "visits") return visitsOverlay(screens);
    if (overlay === "diff") return diffOverlay(diffQ.data);
    return new Map();
  }, [overlay, defectsQ.data, diffQ.data, edges, screens]);

  const sharedProps = {
    screens: renderScreens,
    edges: renderEdges,
    height,
    onNodeClick: handleNodeClick,
    onNodeContextMenu: handleNodeContext,
    overlayByHash,
  };

  const renderer =
    lib === "cytoscape" ? (
      <LazyGraphCytoscape {...sharedProps} />
    ) : lib === "vis-network" ? (
      <LazyGraphVisNetwork {...sharedProps} />
    ) : (
      <LazyGraphReactFlow {...sharedProps} runId={runId} />
    );

  return (
    <Space orientation="vertical" size={8} style={{ width: "100%" }}>
      {runId && (
        <Space wrap style={{ padding: "10px 12px 4px" }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t("graph.overlay.label")}:
          </Typography.Text>
          <Radio.Group
            size="small"
            value={overlay}
            onChange={(e) => setOverlay(e.target.value as GraphOverlayMode)}
            optionType="button"
            buttonStyle="solid"
          >
            {OVERLAY_MODES.map((m) => {
              if (m === "diff" && !workspaceId) return null;
              const rawModeLabel = t(`graph.overlay.modes.${m}`);
              const modeLabel =
                m === "spec"
                  ? t("graph.specLabel")
                  : isEn
                    ? rawModeLabel
                    : sanitizeSpecTerm(rawModeLabel);
              const rawTip = t(`graph.overlay.tooltip.${m}`);
              const modeTooltip = isEn ? rawTip : sanitizeSpecTerm(rawTip);
              return (
                <Tooltip key={m} title={modeTooltip} placement="top">
                  <Radio.Button value={m}>{modeLabel}</Radio.Button>
                </Tooltip>
              );
            })}
          </Radio.Group>

          {overlay === "diff" && (
            <Select
              size="small"
              aria-label={t("graph.overlay.baselinePlaceholder")}
              placeholder={t("graph.overlay.baselinePlaceholder")}
              value={baselineParam ?? undefined}
              onChange={(v) => setBaseline(v ?? null)}
              allowClear
              style={{ minWidth: 240 }}
              showSearch={{ optionFilterProp: "label" }}
              loading={baselineRunsQ.isLoading}
              options={(baselineRunsQ.data?.items ?? [])
                .filter((r) => r.id !== runId)
                .map((r) => ({
                  value: r.id,
                  label: `${r.title || r.bundle_id} · ${new Date(r.created_at).toLocaleDateString(locale)}`,
                }))}
            />
          )}
        </Space>
      )}

      {cluster.clustered && (
        <Alert
          type="info"
          showIcon
          style={{ marginInline: 12 }}
          title={
            useClustered
              ? t("graph.clusterCollapsed", {
                  count: cluster.originalScreenCount,
                })
              : t("graph.clusterExpanded", {
                  count: cluster.originalScreenCount,
                })
          }
          action={
            <Button
              type="link"
              size="small"
              onClick={() => setExpandClusters((v) => !v)}
            >
              {useClustered
                ? t("graph.showAllAtOnce")
                : t("graph.regroupScreens")}
            </Button>
          }
        />
      )}

      <Suspense
        fallback={
          <Skeleton.Node
            active
            style={{ width: "100%", height: height ?? 520 }}
          />
        }
      >
        {renderer}
      </Suspense>

      {!onInspectScreen && (
        <ScreenDetailDrawer
          open={drawerHash !== null}
          runId={runId}
          screenHash={drawerHash}
          edges={edges}
          screenNames={screenNamesMap}
          onStartFromScreen={onStartFromScreen}
          onClose={() => setDrawerHash(null)}
        />
      )}
      {ctxMenu && (
        <NodeContextMenu
          anchor={ctxMenu.anchor}
          screenHash={ctxMenu.hash}
          items={contextMenuItems ?? []}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </Space>
  );
}
