/**
 * Scenario visual graph editor powered by React Flow + theme-aware custom
 * node shapes (`nodes.tsx`), system/workspace dictionaries
 * (`useScenarioDictionaries.ts`), and Dagre auto-layout.
 */

import { ApartmentOutlined, DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import {
  addEdge,
  Background,
  ConnectionMode,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useStore,
  useStoreApi,
  type Edge,
  type Node,
  type NodeChange,
  type OnConnect,
  type OnConnectEnd,
  type OnConnectStart,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Alert,
  AutoComplete,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  ConfigProvider,
  Select,
  Space,
  Switch,
  Typography,
  theme,
} from "antd";
import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import dagre from "dagre";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { VarAutocompleteInput } from "@/components/VarAutocompleteInput";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import i18n from "@/i18n";
import type { ScenarioShapeRead } from "@/types";

import { SCENARIO_NODE_TYPES } from "./nodes";
import {
  newNodeId,
  type GraphEdge,
  type GraphNode,
  type GraphNodeType,
  type GraphPosition,
  type ScenarioGraphV2,
} from "./types";
import { useScenarioDictionaries, type DictItem } from "./useScenarioDictionaries";

interface Props {
  modes?: React.ReactNode;
  documents?: React.ReactNode;
  consumeStepRequest?: () => boolean;
  readOnly?: boolean;
  value: ScenarioGraphV2;
  onChange: (next: ScenarioGraphV2) => void;
  variables?: { key: string; value?: string }[];
  allScenarios?: { id: string; title: string }[];
  currentScenarioId?: string;
  workspaceId?: string | null;
  height?: number;
}

const DEFAULT_CATEGORY: GraphNodeType = "action";

const CATEGORY_KEYS: GraphNodeType[] = [
  "start",
  "end",
  "action",
  "goal",
  "decision",
  "wait",
  "screen_check",
  "sub_scenario",
  "loop_back",
  "group",
];

const FIT_VIEW_OPTIONS = { padding: 0.22, maxZoom: 1.0 } as const;

const X_GAP = 360;
const Y_GAP = 210;
const LAYOUT_CARD_W = 280;
const LAYOUT_CARD_H = 150;

function hasNodeOverlap(ns: GraphNode[] | undefined): boolean {
  const items = (ns ?? []).filter((n) => n.type !== "group");
  if (items.length <= 1) return false;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]?.position;
      const b = items[j]?.position;
      if (!a || !b) continue;
      // Only auto-layout unpositioned / stacked legacy nodes (e.g. both at 0,0);
      // preserve user-saved layouts where compact Start/End pills sit near Goal cards.
      if (Math.abs(a.x - b.x) < 12 && Math.abs(a.y - b.y) < 12) {
        return true;
      }
    }
  }
  return false;
}

/** Lay out scenario nodes cleanly with guaranteed >= 340px horizontal and >= 200px vertical spacing. */
function autoLayoutNodes(graph: ScenarioGraphV2): ScenarioGraphV2 {
  const rawNodes = graph.nodes ?? [];
  const execNodes = rawNodes.filter((n) => n.type !== "group");
  if (execNodes.length <= 1) return graph;

  const xs = execNodes.map((n) => n.position?.x ?? 0);
  const ys = execNodes.map((n) => n.position?.y ?? 0);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const rankdir: "LR" | "TB" = spanX > spanY ? "LR" : "TB";

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir,
    nodesep: rankdir === "LR" ? Y_GAP - LAYOUT_CARD_H : X_GAP - LAYOUT_CARD_W,
    ranksep: rankdir === "LR" ? X_GAP - LAYOUT_CARD_W : Y_GAP - LAYOUT_CARD_H,
    marginx: 40,
    marginy: 40,
  });

  for (const n of execNodes) {
    g.setNode(n.id, { width: LAYOUT_CARD_W, height: LAYOUT_CARD_H });
  }
  for (const e of graph.edges ?? []) {
    if (
      e.source !== e.target &&
      !e.data?.loop &&
      g.hasNode(e.source) &&
      g.hasNode(e.target)
    ) {
      g.setEdge(e.source, e.target);
    }
  }

  dagre.layout(g);

  const nextNodes = rawNodes.map((n) => {
    if (n.type === "group") return n;
    const pos = g.node(n.id);
    if (!pos) return n;
    return {
      ...n,
      position: {
        x: Math.round(pos.x),
        y: Math.round(pos.y - LAYOUT_CARD_H / 2),
      },
    };
  });

  return {
    ...graph,
    nodes: nextNodes,
  };
}

export function GraphEditor(props: Props) {
  return (
    <ReactFlowProvider>
      <GraphEditorInner {...props} />
    </ReactFlowProvider>
  );
}

function GraphEditorInner({
  modes,
  documents,
  consumeStepRequest,
  readOnly = false,
  value,
  onChange,
  variables,
  allScenarios,
  currentScenarioId,
  workspaceId,
  height = 580,
}: Props) {
  const { t } = useTranslation();
  const flowStore = useStoreApi();
  const linkPending = useStore((state) => Boolean(state.connectionClickStartHandle));
  const clearPendingLink = useCallback(() => {
    flowStore.setState({ connectionClickStartHandle: null });
  }, [flowStore]);
  useEffect(() => {
    if (!linkPending) return;
    if (readOnly) {
      clearPendingLink();
      return;
    }
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearPendingLink();
    };
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [linkPending, readOnly, clearPendingLink]);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const connectingNodeId = useRef<string | null>(null);
  const normalizedScenarioKeyRef = useRef<string | null>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const resolvedTheme = useResolvedTheme();
  const { token } = theme.useToken();
  const isDark = resolvedTheme === "dark";

  const {
    actions: actionVerbOptions,
    elements: elementOptions,
    shapes,
    shapesByCode,
    shapesByCategory,
  } = useScenarioDictionaries(workspaceId);

  const categoryOptions = useMemo(
    () =>
      CATEGORY_KEYS.map((k) => ({
        value: k,
        label: t(`scenarios.graph.categories.${k}`),
      })),
    [t],
  );

  const edgeColor = isDark ? "#bfbfbf" : "#8c8c8c";

  const defaultEdgeOptions = useMemo(
    () => ({
      style: { stroke: edgeColor, strokeWidth: 2 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: edgeColor,
        width: 18,
        height: 18,
      },
    }),
    [edgeColor],
  );

  const initial = useMemo(
    () => {
      const normalized = hasNodeOverlap(value.nodes)
        ? autoLayoutNodes(value)
        : value;
      if (normalized.nodes.length > 0) {
        normalizedScenarioKeyRef.current = currentScenarioId ?? "__loaded__";
      }
      return {
        normalized,
        rf: v2ToRf(normalized, shapesByCode, shapesByCategory, t),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [nodes, setNodes, rawOnNodesChange] = useNodesState<Node>(initial.rf.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.rf.edges);

  const onNodesChange = useCallback(
    (changes: NodeChange<Node>[]) => {
      const draggedIds = new Set<string>();
      for (const c of changes) {
        if (c.type === "position" && c.dragging) {
          draggedIds.add(c.id);
        }
      }
      if (draggedIds.size > 0) {
        setNodes((nds) =>
          nds.map((n) => {
            if (!draggedIds.has(n.id)) return n;
            const d = (n.data ?? {}) as Record<string, unknown>;
            if (!("_rawPosition" in d)) return n;
            const rest = { ...d };
            delete rest._rawPosition;
            return { ...n, data: rest };
          }),
        );
      }
      rawOnNodesChange(changes);
    },
    [rawOnNodesChange, setNodes],
  );

  const lastEmittedJsonRef = useRef<string>(
    JSON.stringify(rfToV2(initial.rf.nodes, initial.rf.edges, initial.normalized.version)),
  );

  useEffect(() => {
    const incomingJson = JSON.stringify(value);
    if (incomingJson === lastEmittedJsonRef.current) return;

    const scenarioKey = currentScenarioId ?? "__loaded__";
    const isInitialLoadForScenario =
      (value.nodes?.length ?? 0) > 0 &&
      normalizedScenarioKeyRef.current !== scenarioKey;

    let targetGraph = value;
    if (isInitialLoadForScenario) {
      normalizedScenarioKeyRef.current = scenarioKey;
      if (hasNodeOverlap(value.nodes)) {
        targetGraph = autoLayoutNodes(value);
      }
    }

    const next = v2ToRf(targetGraph, shapesByCode, shapesByCategory, t);
    lastEmittedJsonRef.current = JSON.stringify(
      rfToV2(next.nodes, next.edges, targetGraph.version),
    );
    setNodes(next.nodes);
    setEdges(next.edges);

    if (isInitialLoadForScenario) {
      requestAnimationFrame(() => {
        fitView(FIT_VIEW_OPTIONS);
      });
    }
  }, [
    value,
    currentScenarioId,
    shapesByCode,
    shapesByCategory,
    setNodes,
    setEdges,
    fitView,
  ]);

  // Apply loaded shape colours/icons to existing nodes once `/api/scenario-shapes` resolves
  useEffect(() => {
    if (shapes.length === 0) return;
    setNodes((nds) =>
      nds.map((n) => {
        const d = (n.data ?? {}) as Record<string, unknown>;
        const cat = (d._category as GraphNodeType) ?? "action";
        const shapeCode = d._shapeCode as string | undefined;
        const shape =
          (shapeCode ? shapesByCode.get(shapeCode) : undefined) ??
          shapesByCategory.get(cat);
        if (!shape) return n;
        if (d._shapeColor === shape.color && d._shapeIcon === (shape.icon ?? undefined)) {
          return n;
        }
        return {
          ...n,
          data: {
            ...d,
            _shapeColor: shape.color,
            _shapeIcon: shape.icon ?? undefined,
          },
        };
      }),
    );
  }, [shapes, shapesByCode, shapesByCategory, setNodes]);

  const isFirstEmitRef = useRef(true);
  useEffect(() => {
    if (isFirstEmitRef.current) {
      isFirstEmitRef.current = false;
      return;
    }
    const next = rfToV2(nodes, edges, value.version);
    const json = JSON.stringify(next);
    if (json === lastEmittedJsonRef.current) return;
    lastEmittedJsonRef.current = json;
    if (!readOnly) onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges]);

  const styledEdges = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        style: {
          stroke: Boolean((e.data as { loop?: boolean } | undefined)?.loop)
            ? "#faad14"
            : edgeColor,
          strokeWidth: 2,
          ...(Boolean((e.data as { loop?: boolean } | undefined)?.loop)
            ? { strokeDasharray: "6 4" }
            : {}),
        },
        labelStyle: {
          fill: isDark ? "#f0f0f0" : "#262626",
          fontWeight: 500,
          fontSize: 12,
        },
        labelBgStyle: {
          fill: isDark ? "#262626" : "#ffffff",
          fillOpacity: 0.92,
        },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: Boolean((e.data as { loop?: boolean } | undefined)?.loop)
            ? "#faad14"
            : edgeColor,
          width: 18,
          height: 18,
        },
      })),
    [edges, edgeColor, isDark],
  );

  const [confirmStep, setConfirmStep] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  useEffect(() => { setConfirmStep(false); }, [currentScenarioId, readOnly, selectedNodeId]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const addNodeAfterRightmost = useCallback(() => {
    const id = newNodeId("n");
    const defaultShape = shapesByCategory.get(DEFAULT_CATEGORY);
    setNodes((nds) => {
      const nonEnd = nds.filter((n) => n.type !== "end" && n.type !== "group");
      const refNodes =
        nonEnd.length > 0 ? nonEnd : nds.filter((n) => n.type !== "group");

      let pos = { x: 240, y: 120 };
      if (refNodes.length > 0) {
        const maxX = Math.max(...refNodes.map((n) => n.position?.x ?? 0));
        const avgY = Math.round(
          refNodes.reduce((sum, n) => sum + (n.position?.y ?? 0), 0) /
            refNodes.length,
        );
        pos = { x: maxX + 340, y: avgY };
      }

      let guard = 0;
      while (
        guard < 12 &&
        nds.some(
          (existing) =>
            existing.type !== "group" &&
            Math.abs((existing.position?.x ?? 0) - pos.x) < 270 &&
            Math.abs((existing.position?.y ?? 0) - pos.y) < 150,
        )
      ) {
        pos = { x: pos.x, y: pos.y + 200 };
        guard++;
      }

      const newNode: Node = {
        id,
        position: pos,
        type: DEFAULT_CATEGORY,
        data: {
          label: t("scenarios.graph.newStep", { defaultValue: "Новый шаг" }),
          action: defaultShape?.action_code || "tap",
          _category: DEFAULT_CATEGORY,
          _shapeColor: defaultShape?.color,
          _shapeIcon: defaultShape?.icon ?? undefined,
        },
      };
      return nds.concat(newNode);
    });
    setSelectedNodeId(id);
    requestAnimationFrame(() => {
      fitView({ ...FIT_VIEW_OPTIONS, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220 });
    });
  }, [setNodes, shapesByCategory, fitView, t]);

  useEffect(() => {
    if (consumeStepRequest?.() && !readOnly) addNodeAfterRightmost();
  }, [consumeStepRequest, readOnly, addNodeAfterRightmost]);

  const handleAutoLayout = useCallback(() => {
    if (nodes.length === 0) return;
    const currentV2 = rfToV2(nodes, edges, value.version, true);
    const laidOut = autoLayoutNodes(currentV2);
    const nextRf = v2ToRf(laidOut, shapesByCode, shapesByCategory, t);
    setNodes(nextRf.nodes);
    setEdges(nextRf.edges);
    requestAnimationFrame(() => {
      fitView({ ...FIT_VIEW_OPTIONS, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240 });
    });
  }, [nodes, edges, value.version, shapesByCode, shapesByCategory, setNodes, setEdges, fitView, t]);

  const onConnect: OnConnect = useCallback(
    (params) => {
      connectingNodeId.current = null;
      setEdges((eds) => addEdge(params, eds));
    },
    [setEdges],
  );

  const onConnectStart: OnConnectStart = useCallback((_event, { nodeId }) => {
    connectingNodeId.current = nodeId;
  }, []);

  const onConnectEnd: OnConnectEnd = useCallback(
    (event, connectionState) => {
      if (connectionState.isValid) return;
      const id = newNodeId("n");
      const { clientX, clientY } =
        "changedTouches" in event ? event.changedTouches[0] : event;
      const position = screenToFlowPosition({ x: clientX, y: clientY });
      const defaultShape = shapesByCategory.get(DEFAULT_CATEGORY);
      const newNode: Node = {
        id,
        position,
        type: DEFAULT_CATEGORY,
        data: {
          label: t("scenarios.graph.newStep", { defaultValue: "Новый шаг" }),
          action: defaultShape?.action_code || "tap",
          _category: DEFAULT_CATEGORY,
          _shapeColor: defaultShape?.color,
          _shapeIcon: defaultShape?.icon ?? undefined,
        },
      };
      setNodes((nds) => nds.concat(newNode));
      if (connectingNodeId.current) {
        setEdges((eds) =>
          eds.concat({
            id: `e_${connectingNodeId.current}_${id}_${Math.random().toString(36).slice(2, 6)}`,
            source: connectingNodeId.current!,
            target: id,
            sourceHandle: "b",
            targetHandle: "t",
          }),
        );
      }
      setSelectedNodeId(id);
    },
    [screenToFlowPosition, setNodes, setEdges, shapesByCategory, t],
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;

  const updateSelectedNodeData = (patch: Record<string, unknown>) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== selectedNodeId) return n;
        const nextData: Record<string, unknown> = { ...n.data, ...patch };
        let nextType = n.type;
        if ("_category" in patch) {
          const cat = String(patch._category) as GraphNodeType;
          nextType = cat in SCENARIO_NODE_TYPES ? cat : "action";
          const matchedShape =
            (typeof nextData._shapeCode === "string"
              ? shapesByCode.get(nextData._shapeCode)
              : undefined) ?? shapesByCategory.get(cat);
          nextData._shapeColor = matchedShape?.color;
          nextData._shapeIcon = matchedShape?.icon ?? undefined;
        }
        return { ...n, type: nextType, data: nextData };
      }),
    );
  };

  const deleteSelectedNode = () => {
    if (!selectedNodeId) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
    setEdges((eds) =>
      eds.filter(
        (e) => e.source !== selectedNodeId && e.target !== selectedNodeId,
      ),
    );
    setSelectedNodeId(null);
  };

  const updateSelectedEdgeData = (patch: Record<string, unknown>) => {
    if (!selectedEdgeId) return;
    setEdges((eds) =>
      eds.map((e) =>
        e.id === selectedEdgeId
          ? {
              ...e,
              label: typeof patch.label === "string" ? patch.label : e.label,
              data: { ...(e.data ?? {}), ...patch },
            }
          : e,
      ),
    );
  };

  const deleteSelectedEdge = () => {
    if (!selectedEdgeId) return;
    setEdges((eds) => eds.filter((e) => e.id !== selectedEdgeId));
    setSelectedEdgeId(null);
  };

  return (
    <>
      <div className="mk-scenario-modes">
        {modes}
        <Space wrap>
          {documents}
          {!readOnly && <>
            <Button
              icon={<ApartmentOutlined />}
              title={t("scenarios.graph.autoLayout")}
              aria-label={t("scenarios.graph.autoLayout")}
              onClick={handleAutoLayout}
              disabled={nodes.length === 0}
            />
            <Button icon={<PlusOutlined />} onClick={addNodeAfterRightmost}>
              {t("scenarios.graph.addNode")}
            </Button>
          </>}
        </Space>
      </div>

      <div
        className="mk-graph-canvas"
        ref={wrapperRef}
        style={{
          width: "100%",
          height,
          position: "relative",
          borderRadius: 10,
          border: `1px solid ${token.colorBorderSecondary}`,
          overflow: "hidden",
        }}
      >
        {!readOnly && nodes.length === 0 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 5,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                pointerEvents: "auto",
                padding: 24,
                borderRadius: 12,
                border: `1px dashed ${token.colorBorder}`,
                background: token.colorBgContainer,
                textAlign: "center",
              }}
            >
              <div style={{ marginBottom: 12 }}>{t("scenarios.graph.emptyCanvas")}</div>
              <Button type="primary" icon={<PlusOutlined />} onClick={addNodeAfterRightmost}>
                {t("scenarios.graph.addFirstNode")}
              </Button>
            </div>
          </div>
        )}
        <ReactFlow
          nodes={nodes}
          edges={styledEdges}
          defaultEdgeOptions={defaultEdgeOptions}
          colorMode={resolvedTheme}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          deleteKeyCode={null}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          edgesReconnectable={!readOnly}
          onConnect={readOnly ? undefined : onConnect}
          onConnectStart={readOnly ? undefined : onConnectStart}
          onConnectEnd={readOnly ? undefined : onConnectEnd}
          onPaneClick={clearPendingLink}
          onNodeClick={(event, node) => {
            // A handle click starts or completes an edge and bubbles to the node.
            if ((event.target as Element).closest(".react-flow__handle")) return;
            clearPendingLink();
            setSelectedNodeId(node.id);
            setSelectedEdgeId(null);
          }}
          onEdgeClick={(_, edge) => {
            clearPendingLink();
            setSelectedEdgeId(edge.id);
            setSelectedNodeId(null);
          }}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          proOptions={{ hideAttribution: true }}
          nodeOrigin={[0.5, 0]}
          nodeTypes={SCENARIO_NODE_TYPES}
          connectionMode={ConnectionMode.Loose}
        >
          <Background />
          <Controls showInteractive={!readOnly} />
          {nodes.length > 0 && !linkPending && (
            <MiniMap
              pannable
              zoomable
              position="bottom-right"
              nodeStrokeWidth={3}
              nodeBorderRadius={5}
              style={{
                width: 150,
                height: 100,
                margin: 10,
                backgroundColor: isDark ? "#181c24" : "#eef2f8",
                border: `1px solid ${isDark ? "#363d4d" : "#b8c4d4"}`,
                borderRadius: 8,
                boxShadow: isDark
                  ? "0 2px 8px rgba(0, 0, 0, 0.45)"
                  : "0 2px 8px rgba(15, 23, 42, 0.12)",
                ["--xy-minimap-background-color" as string]: isDark
                  ? "#181c24"
                  : "#eef2f8",
              }}
              maskColor={
                isDark ? "rgba(0, 0, 0, 0.55)" : "rgba(15, 23, 42, 0.16)"
              }
              maskStrokeColor={
                isDark ? "rgba(255, 255, 255, 0.28)" : "rgba(15, 23, 42, 0.28)"
              }
              maskStrokeWidth={1}
              nodeColor={(n) => {
                const cat =
                  (n.data as { _category?: string } | undefined)?._category ??
                  n.type;
                if (cat === "start") return isDark ? "#73d13d" : "#237804";
                if (cat === "end") return isDark ? "#ff7875" : "#cf1322";
                if (cat === "goal") return token.colorPrimary;
                if (cat === "decision") return isDark ? "#ffc53d" : "#d48806";
                return isDark ? "#4096ff" : "#1677ff";
              }}
              nodeStrokeColor={(n) => {
                const cat =
                  (n.data as { _category?: string } | undefined)?._category ??
                  n.type;
                if (cat === "start") return isDark ? "#d9f7be" : "#135200";
                if (cat === "end") return isDark ? "#ffccc7" : "#820014";
                if (cat === "goal") return token.colorPrimaryActive;
                if (cat === "decision") return isDark ? "#fff1b8" : "#613400";
                return isDark ? "#bae0ff" : "#002c8c";
              }}
            />
          )}
        </ReactFlow>
        {!readOnly && linkPending && (
          <Alert
            className="mk-graph-link"
            type="info"
            showIcon
            role="status"
            title={t("scenarios.graph.chooseTarget")}
            action={<Button size="small" onClick={clearPendingLink}>{t("common.cancel")}</Button>}
          />
        )}
      </div>
      {!readOnly && <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {t("scenarios.graph.dragHint")}
      </Typography.Text>}

      <Modal
        title={t("scenarios.graph.deleteNodeConfirm")}
        className="mk-record-modal mk-removal"
        centered
        width="min(528px, calc(100vw - 32px))"
        open={confirmStep && !readOnly && !!selectedNode}
        onCancel={() => setConfirmStep(false)}
        onOk={() => {
          setConfirmStep(false);
          if (!readOnly && selectedNode) deleteSelectedNode();
        }}
        okText={t("common.delete")}
        cancelText={t("common.cancel")}
        okButtonProps={{ danger: true }}
      >
        <p>{t("scenarios.graph.deleteNodeDetail")}</p>
      </Modal>
      <Drawer
        open={selectedNode !== null && !confirmStep}
        onClose={() => setSelectedNodeId(null)}
        title={selectedNode ? t("scenarios.graph.nodeDrawerTitle") : ""}
        size="min(530px, 100vw)"
        styles={{
          wrapper: { maxWidth: "100vw" },
          body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
        }}
        destroyOnHidden
        footer={
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            {!readOnly && (
              <Button danger icon={<DeleteOutlined />} onClick={() => setConfirmStep(true)}>
                {t("scenarios.graph.deleteNode")}
              </Button>
            )}
            <Button type="default" onClick={() => setSelectedNodeId(null)}>
              {t("common.close")}
            </Button>
          </div>
        }
      >
        {selectedNode && (
          <ConfigProvider componentDisabled={readOnly}><NodeForm
            node={selectedNode}
            variables={variables}
            allScenarios={allScenarios}
            currentScenarioId={currentScenarioId}
            actionVerbOptions={actionVerbOptions}
            elementOptions={elementOptions}
            shapes={shapes}
            categoryOptions={categoryOptions}
            onChange={readOnly ? () => undefined : updateSelectedNodeData}
          /></ConfigProvider>
        )}
      </Drawer>

      <Drawer
        open={selectedEdge !== null}
        onClose={() => setSelectedEdgeId(null)}
        title={t("scenarios.graph.edgeDrawerTitle")}
        size="min(420px, 100vw)"
        styles={{
          wrapper: { maxWidth: "100vw" },
          body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
        }}
        destroyOnHidden
        footer={
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            {!readOnly && <ConfirmRemoval
              title={t("scenarios.graph.deleteEdgeConfirm")}
              onConfirm={async () => deleteSelectedEdge()}
              okText={t("common.delete")}
              cancelText={t("common.cancel")}
            >
              <Button danger icon={<DeleteOutlined />}>
                {t("scenarios.graph.deleteEdge")}
              </Button>
            </ConfirmRemoval>}
            <Button type="default" onClick={() => setSelectedEdgeId(null)}>
              {t("common.close")}
            </Button>
          </div>
        }
      >
        {selectedEdge && (
          <ConfigProvider componentDisabled={readOnly}><EdgeForm
            edge={selectedEdge}
            onChange={readOnly ? () => undefined : updateSelectedEdgeData}
          /></ConfigProvider>
        )}
      </Drawer>
    </>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Drawer: node form

function NodeForm({
  node,
  variables = [],
  allScenarios,
  currentScenarioId,
  actionVerbOptions,
  elementOptions,
  shapes,
  categoryOptions,
  onChange,
}: {
  node: Node;
  variables?: { key: string; value?: string }[];
  allScenarios?: { id: string; title: string }[];
  currentScenarioId?: string;
  actionVerbOptions: DictItem[];
  elementOptions: DictItem[];
  shapes: ScenarioShapeRead[];
  categoryOptions: { value: GraphNodeType; label: string }[];
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const d = (node.data ?? {}) as Record<string, unknown>;
  const category = (d._category as GraphNodeType) ?? "action";

  const customShapes = useMemo(
    () => shapes.filter((s) => !s.is_builtin),
    [shapes],
  );

  const selectedCustomShape = useMemo(
    () =>
      typeof d._shapeCode === "string"
        ? shapes.find((s) => s.code === d._shapeCode) ?? null
        : null,
    [d._shapeCode, shapes],
  );

  const swipeOptions = useMemo(
    () => [
      { value: "up", label: t("scenarios.constructor.swipeDirections.up") },
      { value: "down", label: t("scenarios.constructor.swipeDirections.down") },
      { value: "left", label: t("scenarios.constructor.swipeDirections.left") },
      { value: "right", label: t("scenarios.constructor.swipeDirections.right") },
    ],
    [t],
  );

  const filteredElementOptions = useMemo(() => {
    const q = String((d.element_label as string) ?? "")
      .trim()
      .toLowerCase();
    if (!q) return elementOptions;
    return elementOptions.filter((opt) =>
      opt.label.toLowerCase().includes(q),
    );
  }, [d.element_label, elementOptions]);

  return (
    <Form layout="vertical">
      <Form.Item label={t("scenarios.graph.nodeType")}>
        <Select
          value={category}
          options={categoryOptions}
          onChange={(v) => onChange({ _category: v, _shapeCode: undefined })}
        />
      </Form.Item>

      {customShapes.length > 0 && (
        <Form.Item
          label={t("scenarios.graph.shapeTemplate")}
          extra={t("scenarios.graph.shapeTemplateExtra")}
        >
          <Select
            allowClear
            placeholder={t("scenarios.graph.standardShape")}
            value={(d._shapeCode as string) ?? undefined}
            options={customShapes.map((s) => ({
              value: s.code,
              label: `${s.name} (${categoryOptions.find((c) => c.value === s.category)?.label ?? s.category})`,
            }))}
            onChange={(code) => {
              if (!code) {
                onChange({ _shapeCode: undefined });
                return;
              }
              const sh = shapes.find((s) => s.code === code);
              if (!sh) return;
              onChange({
                _shapeCode: sh.code,
                _category: sh.category,
                _shapeColor: sh.color,
                _shapeIcon: sh.icon ?? undefined,
                ...(sh.action_code ? { action: sh.action_code } : {}),
                label:
                  d.label && d.label !== "Новый шаг" && d.label !== "New step"
                    ? d.label
                    : sh.name,
              });
            }}
          />
        </Form.Item>
      )}

      <Form.Item label={t("scenarios.graph.canvasLabel")}>
        <Input
          value={(d.label as string) ?? ""}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </Form.Item>

      {category === "action" && (
        <>
          <Form.Item label={t("scenarios.graph.actionLabel")}>
            <Select
              value={(d.action as string) ?? "tap"}
              options={actionVerbOptions}
              onChange={(v) => onChange({ action: v })}
            />
          </Form.Item>
          <Form.Item label={t("scenarios.graph.elementLabel")}>
            {elementOptions.length > 0 ? (
              <AutoComplete
                value={(d.element_label as string) ?? ""}
                options={filteredElementOptions}
                onChange={(v) => onChange({ element_label: v })}
              >
                <Input placeholder={t("scenarios.graph.elementPlaceholder")} />
              </AutoComplete>
            ) : (
              <Input
                value={(d.element_label as string) ?? ""}
                onChange={(e) => onChange({ element_label: e.target.value })}
                placeholder={t("scenarios.graph.elementPlaceholder")}
              />
            )}
          </Form.Item>
          <Form.Item label={t("scenarios.graph.valueLabel")}>
            {d.action === "swipe" ? (
              <Select
                allowClear
                placeholder={t("scenarios.graph.selectDirection")}
                value={(d.value as string) || undefined}
                onChange={(v) => onChange({ value: v ?? "" })}
                options={swipeOptions}
              />
            ) : (
              <VarAutocompleteInput
                variables={variables}
                value={(d.value as string) ?? ""}
                onChange={(v) => onChange({ value: v })}
                placeholder={t("scenarios.graph.valuePlaceholder")}
              />
            )}
          </Form.Item>
          <Form.Item
            label={t("scenarios.graph.expectedResultLabel")}
            tooltip={t("scenarios.graph.expectedResultTooltip")}
          >
            <Input.TextArea
              rows={2}
              value={(d.expected_result as string) ?? ""}
              onChange={(e) => onChange({ expected_result: e.target.value })}
            />
          </Form.Item>
          <Form.Item label={t("scenarios.graph.screenDescLabel")}>
            <Input.TextArea
              rows={2}
              value={(d.screen_description as string) ?? ""}
              onChange={(e) => onChange({ screen_description: e.target.value })}
            />
          </Form.Item>
        </>
      )}

      {category === "wait" && (
        <Form.Item label={t("scenarios.graph.durationMsLabel")}>
          <InputNumber
            min={100}
            max={60_000}
            value={(d.ms as number) ?? 1000}
            onChange={(v) => onChange({ ms: v ?? 1000 })}
            style={{ width: "100%" }}
          />
        </Form.Item>
      )}

      {category === "screen_check" && (
        <Form.Item label={t("scenarios.graph.screenDescLabel")}>
          <Input.TextArea
            rows={3}
            value={(d.screen_description as string) ?? ""}
            onChange={(e) => onChange({ screen_description: e.target.value })}
          />
        </Form.Item>
      )}

      {category === "goal" && (
        <>
          <Form.Item
            label={t("scenarios.graph.goalDescLabel")}
            tooltip={t("scenarios.graph.goalDescTooltip")}
          >
            <Input.TextArea
              rows={4}
              value={(d.description as string) ?? ""}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder={t("scenarios.graph.goalDescPlaceholder")}
            />
          </Form.Item>
          <Form.Item
            label={t("scenarios.graph.goalOutcomeLabel")}
            tooltip={t("scenarios.graph.goalOutcomeTooltip")}
          >
            <Input.TextArea
              rows={2}
              value={(d.expected_outcome as string) ?? ""}
              onChange={(e) => onChange({ expected_outcome: e.target.value })}
              placeholder={t("scenarios.graph.goalOutcomePlaceholder")}
            />
          </Form.Item>
          <Form.Item label={t("scenarios.graph.maxStepsLabel")}>
            <InputNumber
              min={1}
              max={50}
              value={(d.max_steps as number) ?? 15}
              onChange={(v) => onChange({ max_steps: v ?? 15 })}
              style={{ width: "100%" }}
            />
          </Form.Item>
        </>
      )}

      {category === "loop_back" && (
        <Form.Item label={t("scenarios.graph.maxIterationsLabel")}>
          <InputNumber
            min={1}
            max={1000}
            value={(d.max_iterations as number) ?? 10}
            onChange={(v) => onChange({ max_iterations: v ?? 10 })}
            style={{ width: "100%" }}
          />
        </Form.Item>
      )}

      {category === "sub_scenario" && (
        <Form.Item label={t("scenarios.graph.linkedScenarioLabel")}>
          <Select
            allowClear
            value={(d.linked_scenario_id as string) ?? null}
            options={(allScenarios ?? [])
              .filter((s) => s.id !== currentScenarioId)
              .map((s) => ({ value: s.id, label: s.title }))}
            showSearch={{ optionFilterProp: "label" }}
            onChange={(v) =>
              onChange({
                linked_scenario_id: v ?? undefined,
                linked_scenario_title:
                  (allScenarios ?? []).find((s) => s.id === v)?.title,
              })
            }
          />
        </Form.Item>
      )}

      {selectedCustomShape &&
        (selectedCustomShape.attributes ?? [])
          .filter(
            (attr) =>
              ![
                "action",
                "element_label",
                "value",
                "expected_result",
                "screen_description",
                "description",
                "expected_outcome",
                "max_steps",
                "ms",
                "max_iterations",
                "linked_scenario_id",
                "label",
              ].includes(attr.key),
          )
          .map((attr) => (
            <Form.Item key={attr.key} label={attr.label}>
              {attr.type === "number" ? (
                <InputNumber
                  style={{ width: "100%" }}
                  value={(d[attr.key] as number) ?? (attr.default as number) ?? undefined}
                  onChange={(v) => onChange({ [attr.key]: v ?? undefined })}
                />
              ) : attr.type === "boolean" ? (
                <Switch
                  checked={Boolean(d[attr.key] ?? attr.default)}
                  onChange={(checked) => onChange({ [attr.key]: checked })}
                />
              ) : attr.multiline ? (
                <Input.TextArea
                  rows={2}
                  value={(d[attr.key] as string) ?? (attr.default as string) ?? ""}
                  onChange={(e) => onChange({ [attr.key]: e.target.value })}
                />
              ) : (
                <VarAutocompleteInput
                  variables={variables}
                  value={(d[attr.key] as string) ?? (attr.default as string) ?? ""}
                  onChange={(v) => onChange({ [attr.key]: v })}
                />
              )}
            </Form.Item>
          ))}

      {variables.length > 0 && (
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {t("scenarios.graph.variablesPrefix")}{" "}
          {variables.slice(0, 6).map((v) => `{{${v.key}}}`).join(", ")}
          {variables.length > 6 ? ", …" : ""}
        </Typography.Text>
      )}
    </Form>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Drawer: edge form

function EdgeForm({
  edge,
  onChange,
}: {
  edge: Edge;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const d = (edge.data ?? {}) as Record<string, unknown>;

  return (
    <Form layout="vertical">
      <Form.Item
        label={t("scenarios.graph.conditionLabel")}
        extra={t("scenarios.graph.conditionExtra")}
      >
        <Input.TextArea
          rows={2}
          value={(d.condition as string) ?? ""}
          onChange={(e) => onChange({ condition: e.target.value })}
          placeholder='{{test_data.role}} == "admin"'
          style={{ fontFamily: "monospace" }}
        />
      </Form.Item>
      <Form.Item label={t("scenarios.graph.edgeLabel")}>
        <Input
          value={
            (typeof edge.label === "string" ? edge.label : (d.label as string)) ?? ""
          }
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </Form.Item>
      <Form.Item label={t("scenarios.graph.isLoopEdge")}>
        <Space wrap>
          <Switch
            checked={Boolean(d.loop)}
            onChange={(checked) => onChange({ loop: checked })}
          />
          {Boolean(d.loop) && (
            <Space.Compact>
              <InputNumber
                min={1}
                max={1000}
                placeholder={t("scenarios.graph.maxPlaceholder")}
                value={(d.max_iterations as number) ?? undefined}
                onChange={(v) => onChange({ max_iterations: v ?? undefined })}
                style={{ width: 110 }}
              />
              <Space.Addon>{t("scenarios.graph.iterationsAddon")}</Space.Addon>
            </Space.Compact>
          )}
        </Space>
      </Form.Item>
    </Form>
  );
}

// ──────────────────────────────────────────────────────────────────────
// v2 ↔ RF conversion

const FALLBACK_RU_LABELS: Record<GraphNodeType, string> = {
  start: "Начало",
  end: "Конец",
  action: "Действие",
  goal: "Цель",
  decision: "Условие",
  wait: "Пауза",
  screen_check: "Проверка экрана",
  sub_scenario: "Связанный сценарий",
  loop_back: "Возврат",
  group: "Группа",
};

function normalizeHandleId(h: string | undefined, fallback: string): string {
  if (!h) return fallback;
  if (h === "true") return "r";
  if (h === "false") return "l";
  if (h === "t" || h === "r" || h === "b" || h === "l") return h;
  return fallback;
}

const TERM_VISUAL_W = 110;
const TERM_VISUAL_H = 92;
const CARD_VISUAL_W = 300;
const CARD_VISUAL_H = 152;
const TERM_CLEARANCE = 26;

function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  pad = 12,
): boolean {
  // ReactFlow uses nodeOrigin=[0.5, 0] (x is horizontal center, y is top)
  const aLeft = ax - aw / 2 - pad;
  const aRight = ax + aw / 2 + pad;
  const aTop = ay - pad;
  const aBottom = ay + ah + pad;

  const bLeft = bx - bw / 2;
  const bRight = bx + bw / 2;
  const bTop = by;
  const bBottom = by + bh;

  return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
}

/**
 * Display-only clearance nudge for `start` / `end` nodes in `v2ToRf`:
 * if a terminal node's visual bounding box overlaps an adjacent card, nudge ONLY
 * its rendered RF position while preserving `_rawPosition` so `rfToV2` never
 * mutates `value` or triggers `onChange` / `isDirty` on load!
 */
function nudgeTerminalVisualOverlaps(
  rfNodes: Node[],
  rawEdges: GraphEdge[] | undefined,
): Node[] {
  const exec = rfNodes.filter((n) => n.type !== "group");
  if (exec.length <= 1) return rfNodes;

  const xs = exec.map((n) => n.position.x);
  const ys = exec.map((n) => n.position.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const mostlyHorizontal = spanX > spanY * 1.25;

  const cards = exec.filter((n) => n.type !== "start" && n.type !== "end");
  if (cards.length === 0) return rfNodes;

  return rfNodes.map((n) => {
    if (n.type !== "start" && n.type !== "end") return n;
    const orig = n.position;
    const overlapping = cards.filter((c) =>
      boxesOverlap(
        orig.x,
        orig.y,
        TERM_VISUAL_W,
        TERM_VISUAL_H,
        c.position.x,
        c.position.y,
        CARD_VISUAL_W,
        CARD_VISUAL_H,
      ),
    );
    if (overlapping.length === 0) return n;

    // Check connected neighbor direction if available
    const neighborIds = new Set<string>();
    for (const e of rawEdges ?? []) {
      if (n.type === "start" && e.source === n.id) neighborIds.add(e.target);
      if (n.type === "end" && e.target === n.id) neighborIds.add(e.source);
    }
    const neighbor =
      cards.find((c) => neighborIds.has(c.id)) ?? overlapping[0]!;
    const dx = neighbor.position.x - orig.x;
    const dy = neighbor.position.y - orig.y;
    const useHorizontal =
      mostlyHorizontal || (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40);

    let nextX = orig.x;
    let nextY = orig.y;

    if (useHorizontal) {
      if (n.type === "start") {
        const minLeft = Math.min(
          ...overlapping.map((c) => c.position.x - CARD_VISUAL_W / 2),
        );
        nextX = Math.round(minLeft - TERM_VISUAL_W / 2 - TERM_CLEARANCE);
      } else {
        const maxRight = Math.max(
          ...overlapping.map((c) => c.position.x + CARD_VISUAL_W / 2),
        );
        nextX = Math.round(maxRight + TERM_VISUAL_W / 2 + TERM_CLEARANCE);
      }
    } else {
      if (n.type === "start") {
        const minTop = Math.min(...overlapping.map((c) => c.position.y));
        nextY = Math.round(minTop - TERM_VISUAL_H - TERM_CLEARANCE);
      } else {
        const maxBottom = Math.max(
          ...overlapping.map((c) => c.position.y + CARD_VISUAL_H),
        );
        nextY = Math.round(maxBottom + TERM_CLEARANCE);
      }
    }

    if (nextX === orig.x && nextY === orig.y) return n;
    return {
      ...n,
      position: { x: nextX, y: nextY },
      data: {
        ...(n.data ?? {}),
        _rawPosition: { x: orig.x, y: orig.y },
      },
    };
  });
}

function v2ToRf(
  graph: ScenarioGraphV2,
  shapesByCode?: Map<string, ScenarioShapeRead>,
  shapesByCategory?: Map<string, ScenarioShapeRead>,
  t: TFunction = i18n.t.bind(i18n),
): { nodes: Node[]; edges: Edge[] } {
  const baseNodes: Node[] = (graph.nodes ?? []).map((n) => {
    const rawData = (n.data ?? {}) as Record<string, unknown>;
    const shapeCode = rawData._shapeCode as string | undefined;
    const shape =
      (shapeCode ? shapesByCode?.get(shapeCode) : undefined) ??
      shapesByCategory?.get(n.type);
    const nodeType: GraphNodeType =
      n.type in SCENARIO_NODE_TYPES ? n.type : "action";

    return {
      id: n.id,
      type: nodeType,
      position: n.position ?? { x: 0, y: 0 },
      data: {
        ...rawData,
        _category: n.type,
        _shapeColor: shape?.color,
        _shapeIcon: shape?.icon ?? undefined,
        label:
          (rawData.label as string | undefined) ??
          (rawData.element_label as string | undefined) ??
          (rawData.description as string | undefined) ??
          labelForCategory(n.type, t),
      },
    };
  });

  const nodes = nudgeTerminalVisualOverlaps(baseNodes, graph.edges);

  const posById = new Map(nodes.map((n) => [n.id, n.position]));

  const edges: Edge[] = (graph.edges ?? []).map((e) => {
    const d = e.data ?? {};
    const srcPos = posById.get(e.source);
    const tgtPos = posById.get(e.target);
    let defaultSrc = "b";
    let defaultTgt = "t";
    if (srcPos && tgtPos) {
      const dx = tgtPos.x - srcPos.x;
      const dy = tgtPos.y - srcPos.y;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 120) {
        defaultSrc = dx >= 0 ? "r" : "l";
        defaultTgt = dx >= 0 ? "l" : "r";
      }
    }
    const sourceHandle = normalizeHandleId(
      d._sourceHandle as string | undefined,
      defaultSrc,
    );
    const targetHandle = normalizeHandleId(
      d._targetHandle as string | undefined,
      defaultTgt,
    );
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle,
      targetHandle,
      label:
        (d.label as string | undefined) ||
        (d.condition ? String(d.condition) : undefined),
      data: d,
    };
  });

  return { nodes, edges };
}

function rfToV2(
  nodes: Node[],
  edges: Edge[],
  version: 2,
  useDisplayPositions = false,
): ScenarioGraphV2 {
  return {
    version,
    nodes: nodes.map<GraphNode>((n) => {
      const d = (n.data ?? {}) as Record<string, unknown>;
      const category = (d._category as GraphNodeType) ?? "action";
      const rawPos = !useDisplayPositions
        ? (d._rawPosition as GraphPosition | undefined)
        : undefined;
      const cleanData: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(d)) {
        if (
          k === "_category" ||
          k === "_shapeColor" ||
          k === "_shapeIcon" ||
          k === "_rawPosition"
        ) {
          continue;
        }
        cleanData[k] = v;
      }
      return {
        id: n.id,
        type: category,
        position: rawPos ?? n.position ?? { x: 0, y: 0 },
        data: cleanData,
      };
    }),
    edges: edges.map<GraphEdge>((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      data: {
        ...(e.data ?? {}),
        label:
          (e.data?.label as string | undefined) ??
          (typeof e.label === "string" ? e.label : undefined),
        _sourceHandle: e.sourceHandle ?? undefined,
        _targetHandle: e.targetHandle ?? undefined,
      },
    })),
  };
}

function labelForCategory(
  c: GraphNodeType,
  t: TFunction = i18n.t.bind(i18n),
): string {
  return t(`scenarios.graph.categories.${c}`, {
    defaultValue: FALLBACK_RU_LABELS[c] ?? c,
  });
}
