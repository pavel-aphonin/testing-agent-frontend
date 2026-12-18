import { EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  getBezierPath,
  type Edge,
  type EdgeProps,
  type Node,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Button, Tooltip, theme as antdTheme } from "antd";
import dagre from "dagre";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { useActionLabel } from "@/hooks/useSystemDictionaries";
import type {
  NodeOverlayStyle,
  RunEdgeSummary,
  RunScreenSummary,
} from "@/types";

import { ScreenNode, type ScreenNodeData } from "./ScreenNode";
import {
  buildDisambiguatedScreenNames,
  formatGraphEdgeLabel,
  normalizeGraphActionDetail,
} from "./graphTextUtils";
import { resolveOverlayHex } from "./overlay";

// Re-export pure text utilities for backward compatibility with sibling graph widgets (e.g. PathFinder)
export {
  buildDisambiguatedScreenNames,
  formatGraphEdgeLabel,
  normalizeGraphActionDetail,
};

interface Props {
  screens: RunScreenSummary[];
  edges: RunEdgeSummary[];
  height?: number;
  runId?: string;
  onNodeClick?: (screenHash: string) => void;
  onNodeContextMenu?: (screenHash: string, anchor: { x: number; y: number }) => void;
  overlayByHash?: Map<string, NodeOverlayStyle>;
}

const NODE_W = 216;
const NODE_H = 276;

interface CurvedEdgeData {
  curveOffset: number;
  labelT?: number;
  canonicalFlip: boolean;
  isDark: boolean;
  isSuccess: boolean;
  labelText?: string;
  pillBg?: string;
  pillBorder?: string;
  pillFg?: string;
  [key: string]: unknown;
}

function CurvedGraphEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
}: EdgeProps) {
  const { token } = antdTheme.useToken();
  const edgeData = (data ?? {}) as unknown as CurvedEdgeData;
  const curveOffset = edgeData.curveOffset ?? 0;
  const isDark = Boolean(edgeData.isDark);
  const isSuccess = edgeData.isSuccess !== false;
  const labelText = edgeData.labelText;

  let edgePath = "";
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  if (Math.abs(curveOffset) < 1) {
    const [path, lx, ly] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
    edgePath = path;
    labelX = lx;
    labelY = ly;
  } else {
    const ax = edgeData.canonicalFlip ? targetX : sourceX;
    const ay = edgeData.canonicalFlip ? targetY : sourceY;
    const bx = edgeData.canonicalFlip ? sourceX : targetX;
    const by = edgeData.canonicalFlip ? sourceY : targetY;
    const cdx = bx - ax;
    const cdy = by - ay;
    const len = Math.hypot(cdx, cdy) || 1;
    const nx = -cdy / len;
    const ny = cdx / len;

    const mx = (sourceX + targetX) / 2;
    const my = (sourceY + targetY) / 2;
    const cx = mx + nx * curveOffset;
    const cy = my + ny * curveOffset;

    edgePath = `M ${sourceX},${sourceY} Q ${cx},${cy} ${targetX},${targetY}`;
    const tVal = edgeData.labelT ?? 0.5;
    const u = 1 - tVal;
    labelX = u * u * sourceX + 2 * u * tVal * cx + tVal * tVal * targetX;
    labelY = u * u * sourceY + 2 * u * tVal * cy + tVal * tVal * targetY;
  }

  const pillBg = edgeData.pillBg ?? token.colorBgElevated;
  const pillBorder =
    edgeData.pillBorder ??
    (isSuccess ? token.colorPrimaryBorder : token.colorErrorBorder);
  const pillFg = edgeData.pillFg ?? token.colorText;

  return (
    <>
      <BaseEdge id={id} path={edgePath} style={style} markerEnd={markerEnd} />
      {labelText && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: pillBg,
              border: `1px solid ${pillBorder}`,
              color: pillFg,
              fontSize: 11,
              fontWeight: 500,
              lineHeight: "15px",
              padding: "2px 7px",
              borderRadius: 10,
              maxWidth: 190,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              boxShadow: isDark
                ? "0 1px 4px rgba(0, 0, 0, 0.45)"
                : "0 1px 3px rgba(0, 0, 0, 0.1)",
              pointerEvents: "none",
            }}
          >
            {labelText}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

/** Lay out nodes left-to-right with dagre. */
function layout(
  rfNodes: Node[],
  rfEdges: Edge[],
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", nodesep: 95, ranksep: 155 });

  rfNodes.forEach((n) => g.setNode(n.id, { width: NODE_W, height: NODE_H }));
  rfEdges.forEach((e) => {
    if (e.source !== e.target) {
      g.setEdge(e.source, e.target, {}, e.id);
    }
  });

  dagre.layout(g);

  const positioned: Node[] = rfNodes.map((n) => {
    const pos = g.node(n.id);
    const x = pos?.x ?? 0;
    const y = pos?.y ?? 0;
    return {
      ...n,
      position: { x: x - NODE_W / 2, y: y - NODE_H / 2 },
    };
  });

  return { nodes: positioned, edges: rfEdges };
}

// eslint-disable-next-line react-refresh/only-export-components
const NODE_TYPES = { screenNode: ScreenNode };
// eslint-disable-next-line react-refresh/only-export-components
const EDGE_TYPES = { curvedEdge: CurvedGraphEdge };

export function GraphReactFlow({
  screens,
  edges,
  height = 560,
  runId,
  onNodeClick,
  onNodeContextMenu,
  overlayByHash,
}: Props) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const resolvedTheme = useResolvedTheme();
  const isDark = resolvedTheme === "dark";
  const { formatAction } = useActionLabel();
  const [showMiniMap, setShowMiniMap] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rfInstanceRef = useRef<ReactFlowInstance | null>(null);
  const hadNonZeroSizeRef = useRef(false);

  const scheduleFitView = useCallback(() => {
    requestAnimationFrame(() => {
      rfInstanceRef.current?.fitView({ padding: 0.24, minZoom: 0.05 });
    });
  }, []);

  const hashByNodeId = useMemo(() => {
    const m = new Map<string, string>();
    screens.forEach((s, i) => m.set(`s${i}`, s.screen_id_hash));
    return m;
  }, [screens]);

  const { nodes, edges: rfEdges } = useMemo(() => {
    const idFor = new Map<string, string>();
    screens.forEach((s, i) => idFor.set(s.screen_id_hash, `s${i}`));
    const displayNames = buildDisambiguatedScreenNames(screens, {
      untitledFallback: t("runProgress.untitledScreen"),
    });

    const baseNodes: Node[] = screens.map((s, i) => {
      const overlay = overlayByHash?.get(s.screen_id_hash);
      const data: ScreenNodeData = {
        label:
          displayNames.get(s.screen_id_hash) ??
          (s.name || s.screen_id_hash.slice(0, 8)),
        visitCount: s.visit_count,
        screenIdHash: s.screen_id_hash,
        hasScreenshot: !!s.screenshot_path,
        runId,
        overlay,
      };
      return {
        id: `s${i}`,
        type: "screenNode",
        data,
        position: { x: 0, y: 0 },
        width: 200,
        height: 260,
        initialWidth: 200,
        initialHeight: 260,
      };
    });

    interface PendingEdge {
      id: string;
      source: string;
      target: string;
      edgeLabel: string;
      success: boolean;
      isSelfLoop: boolean;
      pairKey: string;
    }

    const seen = new Set<string>();
    const pending: PendingEdge[] = [];
    edges.forEach((e, i) => {
      const a = idFor.get(e.source_screen_hash);
      const b = idFor.get(e.target_screen_hash);
      if (!a || !b) return;
      const edgeLabel = formatGraphEdgeLabel(e, formatAction);
      const key = `${a}-${b}-${e.action_type}-${edgeLabel}-${e.success}`;
      if (seen.has(key)) return;
      seen.add(key);
      const isSelfLoop = a === b;
      const pairKey = a < b ? `${a}::${b}` : `${b}::${a}`;
      pending.push({
        id: `e${i}`,
        source: a,
        target: b,
        edgeLabel,
        success: e.success,
        isSelfLoop,
        pairKey,
      });
    });

    const pairGroups = new Map<string, PendingEdge[]>();
    for (const pe of pending) {
      if (pe.isSelfLoop) continue;
      const arr = pairGroups.get(pe.pairKey) ?? [];
      arr.push(pe);
      pairGroups.set(pe.pairKey, arr);
    }

    const laneOffsetByEdgeId = new Map<string, number>();
    const labelTByEdgeId = new Map<string, number>();
    const STAGGER_T = [0.35, 0.5, 0.65] as const;
    for (const group of pairGroups.values()) {
      if (group.length <= 1) {
        laneOffsetByEdgeId.set(group[0]!.id, 0);
        labelTByEdgeId.set(group[0]!.id, 0.5);
        continue;
      }
      const sortedGroup = [...group].sort((x, y) =>
        `${x.source}-${x.target}-${x.id}`.localeCompare(
          `${y.source}-${y.target}-${y.id}`,
        ),
      );
      const total = sortedGroup.length;
      sortedGroup.forEach((pe, idx) => {
        const laneIndex = idx - (total - 1) / 2;
        laneOffsetByEdgeId.set(pe.id, laneIndex * 82);
        const canonT =
          total === 2
            ? idx === 0
              ? 0.35
              : 0.65
            : STAGGER_T[idx % STAGGER_T.length]!;
        const flip = pe.source > pe.target;
        labelTByEdgeId.set(pe.id, flip ? 1 - canonT : canonT);
      });
    }

    const successStroke = token.colorPrimary;
    const failStroke = token.colorError;

    const baseEdges: Edge[] = pending.map((pe) => {
      const stroke = pe.success ? successStroke : failStroke;
      if (pe.isSelfLoop) {
        return {
          id: pe.id,
          source: pe.source,
          target: pe.target,
          style: {
            stroke,
            strokeWidth: 1.5,
            opacity: 0.45,
          },
        };
      }
      const curveOffset = laneOffsetByEdgeId.get(pe.id) ?? 0;
      const edgeData: CurvedEdgeData = {
        curveOffset,
        labelT: labelTByEdgeId.get(pe.id) ?? 0.5,
        canonicalFlip: pe.source > pe.target,
        isDark,
        isSuccess: pe.success,
        labelText: pe.edgeLabel,
        pillBg: token.colorBgElevated,
        pillBorder: pe.success
          ? token.colorPrimaryBorder
          : token.colorErrorBorder,
        pillFg: token.colorText,
      };
      return {
        id: pe.id,
        source: pe.source,
        target: pe.target,
        type: "curvedEdge",
        animated: pe.success,
        data: edgeData,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 15,
          height: 15,
        },
        style: {
          stroke,
          strokeWidth: pe.success ? 2 : 1.8,
          opacity: 0.94,
        },
      };
    });

    return layout(baseNodes, baseEdges);
  }, [screens, edges, runId, overlayByHash, formatAction, isDark, token, t]);

  useEffect(() => {
    if (nodes.length === 0) return;
    scheduleFitView();
  }, [nodes.length, rfEdges.length, scheduleFitView]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height: h } = entry.contentRect;
        if (width > 0 && h > 0) {
          if (!hadNonZeroSizeRef.current) {
            hadNonZeroSizeRef.current = true;
            scheduleFitView();
          }
        } else {
          hadNonZeroSizeRef.current = false;
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [scheduleFitView]);

  if (screens.length === 0) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: token.colorTextTertiary,
          fontSize: 13,
        }}
      >
        {t("graph.noData")}
      </div>
    );
  }

  const miniMapLabel = showMiniMap
    ? t("graph.hideMiniMap")
    : t("graph.showMiniMap");

  return (
    <div
      ref={containerRef}
      style={{
        height,
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: 4,
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        colorMode={resolvedTheme}
        minZoom={0.05}
        maxZoom={2.2}
        fitView
        fitViewOptions={{ padding: 0.24, minZoom: 0.05 }}
        onInit={(instance) => {
          rfInstanceRef.current = instance;
          instance.fitView({ padding: 0.24, minZoom: 0.05 });
          scheduleFitView();
        }}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => {
          const hash = hashByNodeId.get(node.id);
          if (hash) onNodeClick?.(hash);
        }}
        onNodeContextMenu={(event, node) => {
          (event as unknown as { preventDefault: () => void }).preventDefault();
          const e = event as unknown as { clientX: number; clientY: number };
          const hash = hashByNodeId.get(node.id);
          if (hash) onNodeContextMenu?.(hash, { x: e.clientX, y: e.clientY });
        }}
      >
        <Background />
        <Controls showInteractive={false} />
        {showMiniMap && (
          <MiniMap
            pannable
            zoomable
            nodeStrokeWidth={3}
            nodeBorderRadius={6}
            style={{
              width: 136,
              height: 88,
              right: 10,
              bottom: 10,
              margin: 0,
              backgroundColor: token.colorBgElevated,
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: 8,
              boxShadow: token.boxShadowSecondary,
              ["--xy-minimap-background-color" as string]: token.colorBgElevated,
            }}
            maskColor={isDark ? "rgba(0, 0, 0, 0.56)" : "rgba(15, 23, 42, 0.16)"}
            maskStrokeColor={
              isDark ? "rgba(255, 255, 255, 0.26)" : "rgba(15, 23, 42, 0.26)"
            }
            maskStrokeWidth={1}
            nodeColor={(node) => {
              const ov = (node.data as ScreenNodeData | undefined)?.overlay;
              if (ov?.borderColor) {
                return resolveOverlayHex(ov.borderColor, token.colorError);
              }
              if (node.id === "s0") return token.colorSuccess;
              return token.colorPrimary;
            }}
            nodeStrokeColor={() => token.colorBorder}
          />
        )}
        <Panel
          position="bottom-right"
          style={{
            margin: 0,
            right: 12,
            bottom: showMiniMap ? 102 : 10,
            zIndex: 6,
          }}
        >
          <Tooltip title={miniMapLabel}>
            <Button
              size="small"
              icon={showMiniMap ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              aria-label={miniMapLabel}
              onClick={() => setShowMiniMap((v) => !v)}
              style={{
                fontSize: 11,
                height: 24,
                paddingInline: 8,
                opacity: 0.92,
              }}
            >
              {t("graph.miniMap")}
            </Button>
          </Tooltip>
        </Panel>
      </ReactFlow>
    </div>
  );
}

export default GraphReactFlow;
