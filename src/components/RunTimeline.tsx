import { CheckCircleFilled, CloseCircleFilled } from "@ant-design/icons";
import {
  Button,
  Drawer,
  Image,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiClient } from "@/api/client";
import { EmptyState } from "@/components/EmptyState";
import { useActionLabel } from "@/hooks/useSystemDictionaries";
import type { RunEdgeSummary } from "@/types";
import { useTagColorProps } from "@/utils/tagColor";

const MAX_EDGE_SHOT_CACHE = 400;
const edgeShotCache = new Map<string, string>();

function setCachedEdgeShot(key: string, blobUrl: string): void {
  if (edgeShotCache.size >= MAX_EDGE_SHOT_CACHE && !edgeShotCache.has(key)) {
    const oldestKey = edgeShotCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = edgeShotCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      edgeShotCache.delete(oldestKey);
    }
  }
  edgeShotCache.set(key, blobUrl);
}

function useAuthedBlobUrl(path: string | null): string | null {
  const [blobUrl, setBlobUrl] = useState<string | null>(
    path ? edgeShotCache.get(path) ?? null : null,
  );
  useEffect(() => {
    if (!path) {
      setBlobUrl(null);
      return;
    }
    if (edgeShotCache.has(path)) {
      setBlobUrl(edgeShotCache.get(path)!);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    apiClient
      .get(path, { responseType: "blob", signal: controller.signal })
      .then((res) => {
        if (cancelled) return;
        const url = URL.createObjectURL(res.data as Blob);
        setCachedEdgeShot(path, url);
        setBlobUrl(url);
      })
      .catch(() => {
        if (!cancelled) setBlobUrl(null);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [path]);
  return blobUrl;
}

interface Props {
  runId: string;
  edges: RunEdgeSummary[];
}

interface Row {
  key: number;
  displayStep: number;
  edge: RunEdgeSummary;
}

function normalizeEdgeActionDetail(edge: RunEdgeSummary): unknown {
  const details = edge.action_details_json;
  if (!details) return undefined;
  const code = (edge.action_type ?? "").trim().toLowerCase();
  const el =
    (typeof details.label === "string" && details.label.trim()) ||
    (typeof details.element_label === "string" && details.element_label.trim()) ||
    (typeof details.element === "string" && details.element.trim()) ||
    (typeof details.target_label === "string" && details.target_label.trim()) ||
    (typeof details.target_test_id === "string" && details.target_test_id.trim()) ||
    (typeof details.target === "string" && details.target.trim()) ||
    "";
  const val =
    (typeof details.value === "string" && details.value.trim()) ||
    (typeof details.input_text === "string" && details.input_text.trim()) ||
    (typeof details.text === "string" && details.text.trim()) ||
    "";
  if ((code === "input" || code === "type") && val) {
    return { ...details, label: val };
  }
  return { ...details, label: el || val };
}

function formatEdgeActionDescription(
  edge: RunEdgeSummary,
  formatAction: (actionType?: string | null, actionDetail?: unknown) => string,
  t: (k: string, opts?: Record<string, unknown>) => string,
): string {
  const base = formatAction(edge.action_type, normalizeEdgeActionDetail(edge));
  const details = edge.action_details_json;
  if (!details) return base;
  const code = (edge.action_type ?? "").trim().toLowerCase();
  const el =
    (typeof details.element === "string" && details.element.trim()) ||
    (typeof details.target_label === "string" && details.target_label.trim()) ||
    "";
  const val =
    (typeof details.value === "string" && details.value.trim()) ||
    (typeof details.input_text === "string" && details.input_text.trim()) ||
    "";
  if ((code === "input" || code === "type") && val && el && el !== val) {
    return t("events.inField", { action: base, field: el });
  }
  return base;
}

export function RunTimeline({ runId, edges }: Props) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const { formatAction } = useActionLabel();
  const [openItem, setOpenItem] = useState<{
    edge: RunEdgeSummary;
    displayStep: number;
  } | null>(null);

  if (!edges.length) {
    return <EmptyState compact title={t("runTimeline.emptyEdges")} />;
  }

  const sorted: Row[] = [...edges]
    .sort((a, b) => a.step_idx - b.step_idx || a.id - b.id)
    .map((e, idx) => ({ key: e.id, displayStep: idx + 1, edge: e }));
  const hasAnyRag = sorted.some((r) => Boolean(r.edge.rag_verdict_json));

  const columns: ColumnsType<Row> = [
    {
      title: "#",
      key: "step",
      width: 58,
      render: (_, { displayStep, edge }) => {
        const hasDiff = edge.step_idx !== displayStep;
        return (
          <Tooltip
            title={
              hasDiff
                ? t("runTimeline.stepTooltipDiff", {
                    step: displayStep,
                    agentIdx: edge.step_idx,
                  })
                : t("runTimeline.stepTooltip", { step: displayStep })
            }
          >
            <Typography.Text strong>{displayStep}</Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      title: "",
      key: "status",
      width: 36,
      render: (_, { edge }) =>
        edge.success ? (
          <CheckCircleFilled style={{ color: token.colorSuccess, fontSize: 16 }} />
        ) : (
          <CloseCircleFilled style={{ color: token.colorError, fontSize: 16 }} />
        ),
    },
    {
      title: t("runTimeline.actionCol"),
      key: "action",
      minWidth: 220,
      render: (_, { edge }) => (
        <Typography.Text>
          {formatEdgeActionDescription(edge, formatAction, t)}
        </Typography.Text>
      ),
    },
    ...(hasAnyRag
      ? [
          {
            title: t("runTimeline.specCol"),
            key: "rag",
            width: 118,
            render: (_: unknown, { edge }: Row) =>
              edge.rag_verdict_json ? (
                <RagVerdictBadge verdict={edge.rag_verdict_json} />
              ) : null,
          },
        ]
      : []),
    {
      title: t("runTimeline.afterCol"),
      key: "preview",
      width: 72,
      align: "center",
      render: (_, { edge }) => (
        <PreviewThumb
          runId={runId}
          edgeId={edge.id}
          hasAfter={!!edge.screenshot_after_path}
        />
      ),
    },
  ];

  return (
    <div style={{ paddingBottom: 4 }}>
      <Table<Row>
        rowKey="key"
        columns={columns}
        dataSource={sorted}
        pagination={false}
        size="small"
        scroll={{ x: "max-content", y: 440 }}
        onRow={(r) => ({
          tabIndex: 0,
          "aria-label": t("runTimeline.openStepAria", { step: r.displayStep }),
          onClick: () =>
            setOpenItem({ edge: r.edge, displayStep: r.displayStep }),
          onKeyDown: (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpenItem({ edge: r.edge, displayStep: r.displayStep });
            }
          },
          style: { cursor: "pointer" },
        })}
      />

      <EdgeDrawer
        runId={runId}
        edge={openItem?.edge ?? null}
        displayStep={openItem?.displayStep ?? null}
        formatAction={formatAction}
        onClose={() => setOpenItem(null)}
      />
    </div>
  );
}

function PreviewThumb({
  runId,
  edgeId,
  hasAfter,
}: {
  runId: string;
  edgeId: number;
  hasAfter: boolean;
}) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const blobUrl = useAuthedBlobUrl(
    hasAfter ? `/api/runs/${runId}/edges/${edgeId}/screenshot?side=after` : null,
  );
  if (!hasAfter || !blobUrl) {
    return (
      <div
        style={{
          width: 44,
          height: 80,
          margin: "2px auto",
          border: `1px dashed ${token.colorBorder}`,
          borderRadius: 3,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: token.colorTextTertiary,
          fontSize: 9,
        }}
      >
        —
      </div>
    );
  }
  return (
    <div
      style={{
        width: 44,
        height: 80,
        margin: "2px auto",
        overflow: "hidden",
        borderRadius: 3,
      }}
    >
      <Image
        preview={false}
        src={blobUrl}
        alt={t("runTimeline.shotAlt")}
        width={44}
        height={80}
        style={{ objectFit: "cover", borderRadius: 3, display: "block" }}
      />
    </div>
  );
}

function EdgeDrawer({
  runId,
  edge,
  displayStep,
  formatAction,
  onClose,
}: {
  runId: string;
  edge: RunEdgeSummary | null;
  displayStep: number | null;
  formatAction: (actionType?: string | null, actionDetail?: unknown) => string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const tagColorProps = useTagColorProps();
  const beforePath =
    edge && edge.screenshot_before_path
      ? `/api/runs/${runId}/edges/${edge.id}/screenshot?side=before`
      : null;
  const afterPath =
    edge && edge.screenshot_after_path
      ? `/api/runs/${runId}/edges/${edge.id}/screenshot?side=after`
      : null;
  const before = useAuthedBlobUrl(beforePath);
  const after = useAuthedBlobUrl(afterPath);
  if (!edge) return null;
  const shownStep = displayStep ?? edge.step_idx;
  const detail = (edge.action_details_json ?? {}) as Record<string, unknown>;
  const value =
    (typeof detail.value === "string" && detail.value) ||
    (typeof detail.input_text === "string" && detail.input_text) ||
    "";

  return (
    <Drawer
      title={
        <Space wrap>
          <Typography.Text strong>
            {t("runTimeline.stepHeader", { step: shownStep })}
          </Typography.Text>
          {shownStep !== edge.step_idx && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t("runTimeline.agentIdxNote", { idx: edge.step_idx })}
            </Typography.Text>
          )}
          <Tag
            {...tagColorProps(edge.success ? "green" : "default", {
              margin: 0,
            })}
          >
            {edge.success
              ? t("runTimeline.tagOk")
              : t("runTimeline.tagNoTransition")}
          </Tag>
          {edge.rag_verdict_json && (
            <RagVerdictBadge verdict={edge.rag_verdict_json} />
          )}
        </Space>
      }
      placement="right"
      size="min(780px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
      }}
      open={!!edge}
      onClose={onClose}
      extra={<Button onClick={onClose}>{t("common.close")}</Button>}
    >
      <Typography.Paragraph>
        <Typography.Text strong>
          {formatEdgeActionDescription(edge, formatAction, t)}
        </Typography.Text>
        {value && (
          <>
            <br />
            <Typography.Text type="secondary">
              {t("runTimeline.valueLabel")}{" "}
              <Typography.Text code>{value}</Typography.Text>
            </Typography.Text>
          </>
        )}
      </Typography.Paragraph>

      {edge.llm_reasoning && (
        <Typography.Paragraph
          type="secondary"
          style={{ fontStyle: "italic", whiteSpace: "pre-wrap" }}
        >
          {isEn ? `"${edge.llm_reasoning}"` : `«${edge.llm_reasoning}»`}
        </Typography.Paragraph>
      )}

      <Space size="middle" align="start" wrap>
        <ScreenshotBlock src={before} label={t("runTimeline.beforeAction")} />
        <ScreenshotBlock src={after} label={t("runTimeline.afterAction")} />
      </Space>
    </Drawer>
  );
}

function ScreenshotBlock({
  src,
  label,
}: {
  src: string | null;
  label: string;
}) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  return (
    <div style={{ textAlign: "center", maxWidth: "100%" }}>
      <Typography.Text
        type="secondary"
        style={{ fontSize: 12, display: "block", marginBottom: 4 }}
      >
        {label}
      </Typography.Text>
      {src ? (
        <Image
          src={src}
          alt={label}
          width={300}
          style={{ maxWidth: "100%", height: "auto", objectFit: "contain", borderRadius: 6 }}
          preview
          fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg=="
        />
      ) : (
        <div
          style={{
            width: 280,
            maxWidth: "100%",
            height: 280,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: `1px dashed ${token.colorBorder}`,
            borderRadius: 6,
            color: token.colorTextSecondary,
            fontSize: 12,
          }}
        >
          {t("runTimeline.noScreenshot")}
        </div>
      )}
    </div>
  );
}

function RagVerdictBadge({
  verdict,
}: {
  verdict: NonNullable<RunEdgeSummary["rag_verdict_json"]>;
}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const tagColorProps = useTagColorProps();
  const score = verdict.score ?? 0;
  let color: "success" | "warning" | "error" = "error";
  let glyph = "✗";
  let label = t("runTimeline.ragMismatch");
  if (score >= 0.7) {
    color = "success";
    glyph = "✓";
    label = t("runTimeline.ragMatch");
  } else if (score >= 0.4) {
    color = "warning";
    glyph = "⚠";
    label = t("runTimeline.ragPartial");
  }
  const title = (
    <div style={{ maxWidth: 320, fontSize: 12 }}>
      <div>
        <strong>{t("runTimeline.ragSpecLabel")}</strong> {label} (
        {(score * 100).toFixed(0)}%)
      </div>
      {verdict.document_title && (
        <div style={{ opacity: 0.85 }}>
          {t("runTimeline.ragDocLabel")} <em>{verdict.document_title}</em>
        </div>
      )}
      {verdict.snippet && (
        <div
          style={{
            marginTop: 4,
            fontStyle: "italic",
            whiteSpace: "pre-wrap",
          }}
        >
          {isEn ? `"${verdict.snippet}"` : `«${verdict.snippet}»`}
        </div>
      )}
    </div>
  );
  return (
    <Tooltip title={title}>
      <Tag
        {...tagColorProps(color, {
          margin: 0,
          fontSize: 11,
          whiteSpace: "nowrap",
        })}
      >
        {glyph} {t("runTimeline.ragPillShort")}
      </Tag>
    </Tooltip>
  );
}
