/**
 * Custom React Flow node components for the scenario graph editor.
 * Every node pulls colours from AntD theme tokens (`theme.useToken().token`)
 * and `useTagColorProps()` so Dark and Light modes both render with crisp
 * contrast and zero unstyled white fallback boxes.
 */

import {
  AimOutlined,
  ArrowLeftOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  LinkOutlined,
  PlayCircleOutlined,
  PoweroffOutlined,
  QuestionCircleOutlined,
} from "@ant-design/icons";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Tag, Typography, theme } from "antd";
import type React from "react";
import { useTranslation } from "react-i18next";

import { useActionLabel } from "@/hooks/useSystemDictionaries";
import { resolveDynamicIcon } from "@/utils/dynamicIcons";
import { useTagColorProps } from "@/utils/tagColor";

import type {
  ActionNodeData,
  ActionVerb,
  DecisionNodeData,
  GoalNodeData,
  LoopBackNodeData,
  ScreenCheckNodeData,
  SubScenarioNodeData,
  WaitNodeData,
} from "./types";

const ACTION_GLYPH: Record<string, string> = {
  tap: "👆",
  double_tap: "👆",
  long_press: "👇",
  input: "⌨️",
  type: "⌨️",
  swipe: "👉",
  scroll: "↕️",
  wait: "⏳",
  assert: "✅",
  back: "↩",
};

/**
 * Four-sided handles compatible with both programmatic edges (`b` → `t`)
 * and interactive `ConnectionMode.Loose` dragging from any side.
 */
function NodeHandles({
  mode = "both",
}: {
  mode?: "both" | "source-only" | "target-only";
}) {
  if (mode === "source-only") {
    return (
      <>
        <Handle id="t" type="source" position={Position.Top} />
        <Handle id="r" type="source" position={Position.Right} />
        <Handle id="b" type="source" position={Position.Bottom} />
        <Handle id="l" type="source" position={Position.Left} />
      </>
    );
  }
  if (mode === "target-only") {
    return (
      <>
        <Handle id="t" type="target" position={Position.Top} />
        <Handle id="r" type="target" position={Position.Right} />
        <Handle id="b" type="target" position={Position.Bottom} />
        <Handle id="l" type="target" position={Position.Left} />
      </>
    );
  }
  return (
    <>
      <Handle id="t" type="target" position={Position.Top} />
      <Handle id="l" type="target" position={Position.Left} />
      <Handle id="b" type="source" position={Position.Bottom} />
      <Handle id="r" type="source" position={Position.Right} />
    </>
  );
}

const TERMINAL_SIZE = 84;

function normalizeStartBg(raw?: string): string {
  const clean = (raw ?? "").trim().toLowerCase();
  if (!clean || clean === "#52c41a" || clean === "green" || clean === "#73d13d") {
    return "#237804"; // 5.48:1 WCAG AA contrast with #ffffff
  }
  return raw!;
}

function normalizeEndBg(raw?: string): string {
  const clean = (raw ?? "").trim().toLowerCase();
  if (!clean || clean === "#ff4d4f" || clean === "red" || clean === "#ff7875") {
    return "#cf1322"; // 5.65:1 WCAG AA contrast with #ffffff
  }
  return raw!;
}

export function StartNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as { label?: string; _shapeColor?: string; _shapeIcon?: string };
  const bg = normalizeStartBg(d._shapeColor);
  const defaultStart = t("scenarios.graph.categories.start");
  const rawLabel = (d.label ?? "").trim();
  const isBuiltinStart =
    !rawLabel ||
    rawLabel === "Начало" ||
    rawLabel === "Старт" ||
    rawLabel === "Start";
  const label = isBuiltinStart ? defaultStart : rawLabel;

  return (
    <div
      style={{
        width: TERMINAL_SIZE,
        height: TERMINAL_SIZE,
        borderRadius: "50%",
        background: bg,
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        padding: "0 6px",
        overflow: "hidden",
        boxShadow: selected
          ? `0 0 0 3px ${token.colorPrimary}, inset 0 0 0 3px rgba(255,255,255,0.28)`
          : "inset 0 0 0 3px rgba(255,255,255,0.25)",
      }}
    >
      {d._shapeIcon ? getIconNode(d._shapeIcon) : <PlayCircleOutlined style={{ fontSize: 20 }} />}
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: 0.2,
          textAlign: "center",
          lineHeight: 1.15,
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
        }}
      >
        {label}
      </span>
      <NodeHandles mode="source-only" />
    </div>
  );
}

export function EndNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as { label?: string; _shapeColor?: string; _shapeIcon?: string };
  const bg = normalizeEndBg(d._shapeColor);
  const defaultEnd = t("scenarios.graph.categories.end");
  const rawLabel = (d.label ?? "").trim();
  const isBuiltinEnd =
    !rawLabel ||
    rawLabel === "Конец" ||
    rawLabel === "Финиш" ||
    rawLabel === "End" ||
    rawLabel === "Finish";
  const label = isBuiltinEnd ? defaultEnd : rawLabel;

  return (
    <div
      style={{
        width: TERMINAL_SIZE,
        height: TERMINAL_SIZE,
        borderRadius: "50%",
        background: bg,
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        padding: "0 6px",
        overflow: "hidden",
        boxShadow: selected
          ? `0 0 0 3px ${token.colorPrimary}, inset 0 0 0 4px rgba(255,255,255,0.32)`
          : "inset 0 0 0 4px rgba(255,255,255,0.3)",
      }}
    >
      {d._shapeIcon ? getIconNode(d._shapeIcon) : <PoweroffOutlined style={{ fontSize: 20 }} />}
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: 0.2,
          textAlign: "center",
          lineHeight: 1.15,
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
        }}
      >
        {label}
      </span>
      <NodeHandles mode="target-only" />
    </div>
  );
}

export function ActionNode({ data, selected }: NodeProps) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const { getActionName } = useActionLabel();
  const d = (data ?? {}) as ActionNodeData & {
    label?: string;
    _shapeColor?: string;
    _shapeIcon?: string;
  };
  const action = (d.action ?? "tap") as ActionVerb;
  const glyph = ACTION_GLYPH[action] ?? "⚡";
  const accent = d._shapeColor || "#1677ff";
  const rawLbl = (d.label ?? "").trim();
  const localizedLbl =
    rawLbl === "Новый шаг" || rawLbl === "New step"
      ? t("scenarios.graph.newStep", { defaultValue: isEn ? "New step" : "Новый шаг" })
      : rawLbl !== "Действие" && rawLbl !== "Action"
        ? rawLbl
        : "";
  const displayTitle = (d.element_label ?? "").trim() || localizedLbl;

  return (
    <div
      style={{
        minWidth: 210,
        maxWidth: 290,
        background: token.colorBgContainer,
        border: `${selected ? 2 : 1.5}px solid ${selected ? token.colorPrimary : accent}`,
        borderRadius: 10,
        padding: "10px 14px",
        boxShadow: token.boxShadowTertiary,
        display: "flex",
        flexDirection: "column",
        gap: 5,
      }}
    >
      <NodeHandles />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 15, color: accent }}>
          {d._shapeIcon ? getIconNode(d._shapeIcon) : glyph}
        </span>
        <Tag {...tagColorProps(accent, { margin: 0, fontSize: 11, fontWeight: 500 })}>
          {getActionName(action)}
        </Tag>
      </div>
      <Typography.Text strong style={{ fontSize: 13, lineHeight: 1.35, wordBreak: "break-word" }}>
        {displayTitle || <em style={{ opacity: 0.6 }}>{t("scenarios.graph.nodes.noElement")}</em>}
      </Typography.Text>
      {d.value && (
        <Typography.Text type="secondary" style={{ fontSize: 11, wordBreak: "break-word" }}>
          {(() => {
            const shortVal = d.value.length > 42 ? `${d.value.slice(0, 42)}…` : d.value;
            return isEn ? `"${shortVal}"` : `«${shortVal}»`;
          })()}
        </Typography.Text>
      )}
      {(d.screen_description || d.screen_name) && (
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          {t("scenarios.graph.nodes.screenPrefix")} {d.screen_description || d.screen_name}
        </Typography.Text>
      )}
    </div>
  );
}

export function DecisionNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as DecisionNodeData & { _shapeColor?: string };
  const borderCol = selected ? token.colorPrimary : d._shapeColor || token.colorWarning;
  const rawLabel = (d.label ?? "").trim();
  const label =
    !rawLabel || rawLabel === "Условие" || rawLabel === "Condition" || rawLabel === "Decision"
      ? t("scenarios.graph.categories.decision")
      : rawLabel;

  return (
    <div
      style={{
        position: "relative",
        width: 168,
        height: 104,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <NodeHandles />
      <div
        style={{
          width: 100,
          height: 100,
          background: token.colorWarningBg,
          border: `2px solid ${borderCol}`,
          borderRadius: 8,
          transform: "rotate(45deg)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: token.boxShadowTertiary,
        }}
      >
        <div
          style={{
            transform: "rotate(-45deg)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
            textAlign: "center",
            maxWidth: 112,
            padding: "0 4px",
          }}
        >
          <QuestionCircleOutlined style={{ fontSize: 17, color: token.colorWarning }} />
          <Typography.Text
            strong
            style={{
              fontSize: 11,
              lineHeight: 1.15,
              wordBreak: "break-word",
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
            }}
          >
            {label}
          </Typography.Text>
        </div>
      </div>
    </div>
  );
}

export function WaitNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as WaitNodeData & { _shapeColor?: string };
  const accent = d._shapeColor || token.colorInfo;

  return (
    <div
      style={{
        minWidth: 150,
        height: 46,
        borderRadius: 23,
        background: token.colorInfoBg,
        border: `${selected ? 2 : 1.5}px solid ${selected ? token.colorPrimary : accent}`,
        padding: "0 18px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        boxShadow: token.boxShadowTertiary,
      }}
    >
      <NodeHandles />
      <ClockCircleOutlined style={{ color: accent }} />
      <Typography.Text strong style={{ fontSize: 13 }}>
        {t("scenarios.graph.nodes.pauseMs", { ms: d.ms ?? 1000 })}
      </Typography.Text>
    </div>
  );
}

export function ScreenCheckNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as ScreenCheckNodeData & { label?: string; _shapeColor?: string };
  const accent = d._shapeColor || "#722ed1";
  const text =
    (d.screen_description ?? "").trim() ||
    (d.label && d.label !== "Проверка экрана" && d.label !== "Screen check" ? d.label : "");

  return (
    <div
      style={{
        position: "relative",
        minWidth: 210,
        maxWidth: 280,
        background: token.colorBgContainer,
        border: `${selected ? 2 : 1.5}px solid ${selected ? token.colorPrimary : accent}`,
        borderRadius: 10,
        padding: "10px 14px",
        display: "flex",
        flexDirection: "column",
        gap: 4,
        boxShadow: token.boxShadowTertiary,
      }}
    >
      <NodeHandles />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <EyeOutlined style={{ color: accent }} />
        <Typography.Text strong style={{ fontSize: 12 }}>
          {t("scenarios.graph.categories.screen_check")}
        </Typography.Text>
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: 1.35, wordBreak: "break-word" }}>
        {text || <em>{t("scenarios.graph.nodes.noDescription")}</em>}
      </Typography.Text>
    </div>
  );
}

export function LoopBackNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as LoopBackNodeData & { _shapeColor?: string };
  const accent = d._shapeColor || token.colorWarning;

  return (
    <div
      style={{
        minWidth: 150,
        height: 48,
        borderRadius: 8,
        background: token.colorWarningBg,
        border: `2px dashed ${selected ? token.colorPrimary : accent}`,
        padding: "0 16px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      }}
    >
      <NodeHandles />
      <ArrowLeftOutlined style={{ color: accent }} />
      <Typography.Text strong style={{ fontSize: 12 }}>
        {t("scenarios.graph.nodes.repeatTimes", { count: d.max_iterations ?? 10 })}
      </Typography.Text>
    </div>
  );
}

export function SubScenarioNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as SubScenarioNodeData & { _shapeColor?: string };
  const accent = d._shapeColor || token.colorInfo;

  return (
    <div
      style={{
        minWidth: 210,
        maxWidth: 270,
        background: token.colorInfoBg,
        border: `2px solid ${selected ? token.colorPrimary : accent}`,
        borderRadius: 12,
        padding: "10px 14px",
        display: "flex",
        flexDirection: "column",
        gap: 4,
        boxShadow: token.boxShadowTertiary,
      }}
    >
      <NodeHandles />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <LinkOutlined style={{ color: accent }} />
        <Typography.Text strong style={{ fontSize: 12 }}>
          {t("scenarios.graph.categories.sub_scenario")}
        </Typography.Text>
      </div>
      <Typography.Text style={{ fontSize: 13, wordBreak: "break-word" }}>
        {d.linked_scenario_title || <em style={{ opacity: 0.6 }}>{t("scenarios.graph.nodes.notSelected")}</em>}
      </Typography.Text>
    </div>
  );
}

export function GoalNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const d = (data ?? {}) as GoalNodeData & {
    label?: string;
    goal?: string;
    title?: string;
    _shapeColor?: string;
    _shapeIcon?: string;
  };
  const accent = d._shapeColor || token.colorPrimary;
  const rawTitle = ((d.title as string | undefined) ?? (d.label as string | undefined) ?? "").trim();
  const cleanTitle = rawTitle && rawTitle !== "Цель" && rawTitle !== "Goal" ? rawTitle : "";
  const desc = ((d.description ?? (d.goal as string | undefined)) ?? "").trim();
  const expected = (d.expected_outcome ?? "").trim();
  const maxSteps = typeof d.max_steps === "number" && d.max_steps > 0 ? d.max_steps : 15;

  const showSeparateTitle = Boolean(cleanTitle && desc && cleanTitle !== desc);
  const primaryText = showSeparateTitle ? cleanTitle : desc || cleanTitle;
  const clippedPrimary =
    primaryText.length > 140 ? `${primaryText.slice(0, 140)}…` : primaryText;
  const clippedDesc = desc.length > 140 ? `${desc.slice(0, 140)}…` : desc;

  return (
    <div
      style={{
        minWidth: 230,
        maxWidth: 320,
        background: token.colorBgContainer,
        border: `2px solid ${selected ? token.colorPrimary : accent}`,
        borderRadius: 12,
        padding: "11px 14px",
        boxShadow: token.boxShadowSecondary,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <NodeHandles />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ color: accent, fontSize: 15, display: "inline-flex" }}>
          {d._shapeIcon ? getIconNode(d._shapeIcon) : <AimOutlined />}
        </span>
        <Tag {...tagColorProps(accent, { margin: 0, fontSize: 11, fontWeight: 600 })}>
          {t("scenarios.graph.categories.goal")}
        </Tag>
        <Typography.Text type="secondary" style={{ fontSize: 11, marginLeft: "auto" }}>
          {t("scenarios.graph.nodes.upToSteps", { count: maxSteps })}
        </Typography.Text>
      </div>
      <Typography.Text strong style={{ fontSize: 13, lineHeight: 1.38, wordBreak: "break-word" }}>
        {clippedPrimary || <em style={{ opacity: 0.6 }}>{t("scenarios.graph.nodes.describeGoal")}</em>}
      </Typography.Text>
      {showSeparateTitle && (
        <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: 1.35, wordBreak: "break-word" }}>
          {clippedDesc}
        </Typography.Text>
      )}
      {expected && (
        <Typography.Text type="secondary" style={{ fontSize: 11, lineHeight: 1.3, wordBreak: "break-word" }}>
          ✓ {expected.length > 90 ? `${expected.slice(0, 90)}…` : expected}
        </Typography.Text>
      )}
    </div>
  );
}

export function GroupNode({ data, selected }: NodeProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const d = (data ?? {}) as { label?: string; width?: number; height?: number };
  const rawLabel = (d.label ?? "").trim();
  const label =
    !rawLabel || rawLabel === "Группа" || rawLabel === "Group"
      ? t("scenarios.graph.categories.group")
      : rawLabel;

  return (
    <div
      style={{
        width: d.width ?? 320,
        height: d.height ?? 200,
        background: token.colorFillQuaternary,
        border: `1.5px dashed ${selected ? token.colorPrimary : token.colorBorder}`,
        borderRadius: 12,
        padding: "8px 12px",
        position: "relative",
      }}
    >
      <NodeHandles />
      <Typography.Text
        type="secondary"
        strong
        style={{
          fontSize: 11,
          textTransform: "uppercase",
          letterSpacing: 0.5,
        }}
      >
        {label}
      </Typography.Text>
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const SCENARIO_NODE_TYPES = {
  start: StartNode,
  end: EndNode,
  action: ActionNode,
  decision: DecisionNode,
  wait: WaitNode,
  screen_check: ScreenCheckNode,
  loop_back: LoopBackNode,
  sub_scenario: SubScenarioNode,
  group: GroupNode,
  goal: GoalNode,
};

export function getIconNode(name: string | null | undefined): React.ReactNode {
  if (!name) return <QuestionCircleOutlined />;
  if (name.length <= 4 && !/^[A-Z]/.test(name)) {
    return <span style={{ fontSize: 15 }}>{name}</span>;
  }
  const Icon = resolveDynamicIcon(name, QuestionCircleOutlined);
  return <Icon />;
}
