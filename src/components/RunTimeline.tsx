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
import { useState } from "react";

import type { RunEdgeSummary } from "@/types";

/**
 * Compact per-step timeline (PER-139). One row per step with the
 * minimum info needed to scan — number, action, element, status,
 * one tiny preview. Clicking a row opens a Drawer with full
 * before/after screenshots, the LLM reasoning, and the RAG verdict
 * detail. Long runs (80+ steps) used to flood the page with
 * full-size screenshots; this version stays small and pushes the
 * heavy view into an on-demand panel.
 */
interface Props {
  runId: string;
  edges: RunEdgeSummary[];
}

interface Row {
  key: number;
  edge: RunEdgeSummary;
}

export function RunTimeline({ runId, edges }: Props) {
  const [openEdge, setOpenEdge] = useState<RunEdgeSummary | null>(null);
  if (!edges.length) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Нет шагов
      </Typography.Text>
    );
  }
  const sorted: Row[] = [...edges]
    .sort((a, b) => a.step_idx - b.step_idx)
    .map((e) => ({ key: e.id, edge: e }));

  const columns: ColumnsType<Row> = [
    {
      title: "#",
      key: "step",
      width: 56,
      render: (_, { edge }) => (
        <Typography.Text strong>{edge.step_idx}</Typography.Text>
      ),
    },
    {
      title: "",
      key: "status",
      width: 36,
      render: (_, { edge }) =>
        edge.success ? (
          <CheckCircleFilled style={{ color: "#52c41a", fontSize: 16 }} />
        ) : (
          <CloseCircleFilled style={{ color: "#ff4d4f", fontSize: 16 }} />
        ),
    },
    {
      title: "Действие",
      key: "action",
      render: (_, { edge }) => {
        const detail = (edge.action_details_json ?? {}) as Record<string, unknown>;
        const element = (detail.element as string | undefined) ?? "";
        const value = (detail.value as string | undefined) ?? "";
        return (
          <Space size={4} wrap>
            <Typography.Text>{humanizeAction(edge.action_type, element, value)}</Typography.Text>
            {value && (
              <Typography.Text code style={{ fontSize: 11 }}>
                {value.length > 30 ? `${value.slice(0, 30)}…` : value}
              </Typography.Text>
            )}
          </Space>
        );
      },
    },
    {
      title: "Спека",
      key: "rag",
      width: 90,
      render: (_, { edge }) =>
        edge.rag_verdict_json ? (
          <RagVerdictBadge verdict={edge.rag_verdict_json} />
        ) : null,
    },
    {
      title: "После",
      key: "preview",
      width: 60,
      render: (_, { edge }) => (
        <PreviewThumb runId={runId} edgeId={edge.id} hasAfter={!!edge.screenshot_after_path} />
      ),
    },
  ];

  return (
    <>
      <Table<Row>
        rowKey="key"
        columns={columns}
        dataSource={sorted}
        pagination={false}
        size="small"
        onRow={(r) => ({
          onClick: () => setOpenEdge(r.edge),
          style: { cursor: "pointer" },
        })}
      />

      <EdgeDrawer
        runId={runId}
        edge={openEdge}
        onClose={() => setOpenEdge(null)}
      />
    </>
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
  const { token } = theme.useToken();
  if (!hasAfter) {
    return (
      <div
        style={{
          width: 44,
          height: 80,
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
    // Preview disabled here — full inspection happens in the Drawer.
    // We just want a quick visual marker.
    <Image
      preview={false}
      src={`/api/runs/${runId}/edges/${edgeId}/screenshot?side=after`}
      alt={`step preview`}
      width={44}
      height={80}
      style={{ objectFit: "cover", borderRadius: 3 }}
      fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg=="
    />
  );
}

function EdgeDrawer({
  runId,
  edge,
  onClose,
}: {
  runId: string;
  edge: RunEdgeSummary | null;
  onClose: () => void;
}) {
  if (!edge) return null;
  const detail = (edge.action_details_json ?? {}) as Record<string, unknown>;
  const element = (detail.element as string | undefined) ?? "";
  const value = (detail.value as string | undefined) ?? "";
  const before = edge.screenshot_before_path
    ? `/api/runs/${runId}/edges/${edge.id}/screenshot?side=before`
    : null;
  const after = edge.screenshot_after_path
    ? `/api/runs/${runId}/edges/${edge.id}/screenshot?side=after`
    : null;

  return (
    <Drawer
      title={
        <Space>
          <Typography.Text strong>Шаг #{edge.step_idx}</Typography.Text>
          <Tag color={edge.success ? "green" : "red"}>
            {edge.success ? "ok" : "fail"}
          </Tag>
          {edge.rag_verdict_json && (
            <RagVerdictBadge verdict={edge.rag_verdict_json} />
          )}
        </Space>
      }
      placement="right"
      width={720}
      open={!!edge}
      onClose={onClose}
      extra={<Button onClick={onClose}>Закрыть</Button>}
    >
      <Typography.Paragraph>
        <Typography.Text strong>
          {humanizeAction(edge.action_type, element, value)}
        </Typography.Text>
        {value && (
          <>
            <br />
            <Typography.Text type="secondary">
              значение: <Typography.Text code>{value}</Typography.Text>
            </Typography.Text>
          </>
        )}
      </Typography.Paragraph>

      {edge.llm_reasoning && (
        <Typography.Paragraph
          type="secondary"
          style={{ fontStyle: "italic", whiteSpace: "pre-wrap" }}
        >
          «{edge.llm_reasoning}»
        </Typography.Paragraph>
      )}

      <Space size="middle" align="start" wrap>
        <ScreenshotBlock src={before} label="до" />
        <ScreenshotBlock src={after} label="после" />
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
  const { token } = theme.useToken();
  return (
    <div style={{ textAlign: "center" }}>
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
          style={{ objectFit: "contain", borderRadius: 6 }}
          preview
          fallback="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg=="
        />
      ) : (
        <div
          style={{
            width: 300,
            height: 500,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: `1px dashed ${token.colorBorder}`,
            borderRadius: 6,
            color: token.colorTextTertiary,
            fontSize: 12,
          }}
        >
          нет снимка
        </div>
      )}
    </div>
  );
}

function humanizeAction(
  actionType: string,
  element: string,
  value: string,
): string {
  const normalized = actionType.toLowerCase();
  if (normalized.includes("input") || normalized.includes("type") || normalized === "enter_text") {
    return element ? `Ввод в «${element}»` : "Ввод текста";
  }
  if (normalized.includes("swipe")) return "Свайп";
  if (normalized.includes("scroll")) return "Скролл";
  if (normalized === "back") return "Назад";
  if (normalized === "wait") return "Ждать";
  if (normalized === "long_press") return element ? `Долгое нажатие «${element}»` : "Долгое нажатие";
  if (normalized === "assert") return element ? `Проверить «${element}»` : "Проверка";
  if (normalized === "tap_at") return "Тап по координатам";
  if (normalized.includes("tap")) {
    return element ? `Тап по «${element}»` : "Тап";
  }
  return value
    ? `${actionType} → «${element || value}»`
    : element
    ? `${actionType} → «${element}»`
    : actionType;
}

/**
 * Tiny ✓/⚠/✗ pill summarising the RAG verdict for one step (PER-36).
 *
 * Threshold mapping:
 *   score ≥ 0.7  → ✓ green   "соответствует спеке"
 *   score 0.4-0.7 → ⚠ yellow  "частичное соответствие"
 *   score < 0.4  → ✗ red     "расхождение со спекой"
 *
 * Hover reveals the matched snippet + document title so a reviewer
 * can decide whether the verdict is right.
 */
function RagVerdictBadge({
  verdict,
}: {
  verdict: NonNullable<RunEdgeSummary["rag_verdict_json"]>;
}) {
  const score = verdict.score ?? 0;
  let color: "success" | "warning" | "error" = "error";
  let glyph = "✗";
  let label = "расхождение";
  if (score >= 0.7) {
    color = "success";
    glyph = "✓";
    label = "совпадает";
  } else if (score >= 0.4) {
    color = "warning";
    glyph = "⚠";
    label = "частично";
  }
  const title = (
    <div style={{ maxWidth: 320, fontSize: 12 }}>
      <div>
        <strong>Спека:</strong> {label} ({(score * 100).toFixed(0)}%)
      </div>
      {verdict.document_title && (
        <div style={{ opacity: 0.85 }}>
          Документ: <em>{verdict.document_title}</em>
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
          «{verdict.snippet}»
        </div>
      )}
    </div>
  );
  return (
    <Tooltip title={title}>
      <Tag color={color} style={{ margin: 0, fontSize: 11 }}>
        {glyph} спека
      </Tag>
    </Tooltip>
  );
}
