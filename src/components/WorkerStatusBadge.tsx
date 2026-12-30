import { LaptopOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Badge, Tooltip, theme } from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import {
  isRunnerOnline,
  listRunners,
  type RunnerProfileMode,
} from "@/api/runners";
import { getWorkerStatus } from "@/api/worker";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";

const COLORS = {
  connected: "#52c41a",
  stale: "#faad14",
  unknown: "#bfbfbf",
} as const;

export function WorkerStatusBadge({ quiet = false, compact = false, showNodeName = false, nodeNameOnly = false }: { quiet?: boolean; compact?: boolean; showNodeName?: boolean; nodeNameOnly?: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  const workspace = useWorkspaceStore((s) => s.current);

  const { data: workerData } = useQuery({
    queryKey: ["worker-status"],
    queryFn: getWorkerStatus,
    enabled: isAuthed,
    refetchInterval: quiet ? false : 5000,
    staleTime: 0,
  });

  const { data: runnersData } = useQuery({
    queryKey: ["runners", workspace?.id ?? "all"],
    queryFn: () => listRunners(workspace?.id),
    enabled: isAuthed,
    refetchInterval: quiet ? false : 10_000,
    staleTime: 5000,
  });

  const onlineNodes = useMemo(
    () => (runnersData ?? []).filter((n) => isRunnerOnline(n)),
    [runnersData],
  );

  const tierLabel = (mode: RunnerProfileMode): string => {
    if (mode === "full_ai") return t("runners.tiers.fullAiBadge");
    if (mode === "compact_ai") return t("runners.tiers.compactAiBadge");
    return t("runners.tiers.coreOnlyShort");
  };

  const workerState = workerData?.status ?? "unknown";
  const hasMacOnline = onlineNodes.length > 0;
  const isAnyOnline = hasMacOnline || workerState === "connected";

  let dotColor: string = COLORS[workerState];
  let isProcessing = false;
  let labelText: string;
  let tooltipText: string;

  if (hasMacOnline) {
    dotColor = COLORS.connected;
    isProcessing = true;
    const primary = onlineNodes[0];
    labelText =
      onlineNodes.length === 1
        ? primary.name
        : t("workerStatus.macNodesOnlineCount", { count: onlineNodes.length });
    const summaryList = onlineNodes
      .slice(0, 3)
      .map((n) => `${n.name} (${tierLabel(n.profile_mode)})`)
      .join(", ");
    tooltipText = t("workerStatus.macNodesOnlineHint", {
      nodes: summaryList,
    });
  } else if (workerState === "connected") {
    dotColor = COLORS.connected;
    isProcessing = true;
    labelText = t("workerStatus.labels.connected");
    tooltipText = t("workerStatus.hints.connected");
  } else if (workerState === "stale") {
    dotColor = COLORS.stale;
    labelText = t("workerStatus.labels.stale");
    tooltipText = t("workerStatus.hints.stale");
  } else {
    dotColor = COLORS.unknown;
    labelText = t("workerStatus.connectMacCta");
    tooltipText = t("workerStatus.connectMacHint");
  }

  const en = i18n.language.startsWith("en");
  const onlineLabel = en ? "Online" : "В сети";
  const offlineLabel = en ? "Offline" : "Не в сети";
  const single = onlineNodes.length === 1;
  const namedBadge = compact && showNodeName;
  const showOnline = single && (!compact || showNodeName) && !nodeNameOnly;
  const visibleLabel = single && (!compact || showNodeName)
    ? labelText
    : compact ? (isProcessing ? onlineLabel : offlineLabel) : labelText;

  return (
    <Tooltip title={tooltipText} placement="bottom">
      <button
        type="button"
        onClick={() => navigate("/profile/computers")}
        aria-label={`${labelText} — ${tooltipText}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontFamily: "inherit",
          fontSize: 14,
          fontWeight: 500,
          minWidth: compact ? undefined : "clamp(128px, 15vw, 216px)",
          width: namedBadge ? (nodeNameOnly ? "min(105px, 29vw)" : 205) : undefined,
          justifyContent: namedBadge ? "flex-start" : "center",
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          flexShrink: 0,
          maxWidth: compact && !showNodeName ? 120 : 216,
          padding: compact ? "4px 8px" : isAnyOnline ? "3px 8px" : "4px 10px",
          minHeight: compact ? 44 : 40,
          borderRadius: namedBadge ? 14 : 24,
          border: `1px solid ${
            isAnyOnline ? "transparent" : token.colorBorderSecondary
          }`,
          background: "var(--mk-soft)",
          color: isAnyOnline ? token.colorTextSecondary : token.colorText,
          cursor: "pointer",
          transition: "border-color 0.15s, color 0.15s, background 0.15s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = token.colorPrimary;
          e.currentTarget.style.color = token.colorPrimary;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = isAnyOnline
            ? "transparent"
            : token.colorBorderSecondary;
          e.currentTarget.style.color = isAnyOnline
            ? token.colorTextSecondary
            : token.colorText;
        }}
      >
        {isProcessing || compact ? <LaptopOutlined style={{fontSize:16,color:isProcessing ? token.colorSuccessText : token.colorTextSecondary}}/> : <Badge color={dotColor} />}
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            fontSize: "inherit",
            whiteSpace: "nowrap",
          }}
        >
          {visibleLabel}
        </span>
        {showOnline && <span style={{flexShrink:0}}>· {onlineLabel}</span>}
      </button>
    </Tooltip>
  );
}
