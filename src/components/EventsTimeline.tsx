import {
  SearchOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import { Button, Tag, Typography, theme } from "antd";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";

import { useActionLabel, useSystemDict } from "@/hooks/useSystemDictionaries";
import type { RunStatus } from "@/types";
import { useTagColorProps } from "@/utils/tagColor";

/**
 * Shared event shape — matches what RunProgress builds from snapshot
 * (historical events) merged with WebSocket frames (live events).
 */
export interface TimelineEvent {
  type:
    | "status_change"
    | "screen_discovered"
    | "edge_discovered"
    | "log"
    | "error"
    | string;
  step_idx?: number | null;
  timestamp?: string | null;
  // status_change
  new_status?: RunStatus;
  // screen_discovered
  screen_id_hash?: string;
  screen_name?: string;
  is_new?: boolean;
  // edge_discovered
  source_screen_hash?: string;
  target_screen_hash?: string;
  action_type?: string;
  action_details?: {
    element?: string | null;
    value?: string | null;
    target_label?: string | null;
    target_test_id?: string | null;
    input_text?: string | null;
    [key: string]: unknown;
  } | null;
  // log / error / scenario.*
  message?: string;
  action?: string;
  element_label?: string | null;
  reason?: string | null;
}

const STATUS_COLOR: Record<string, string> = {
  pending: "default",
  queued: "default",
  starting: "processing",
  booting: "processing",
  installing: "processing",
  running: "default",
  completed: "success",
  failed: "error",
  cancelled: "warning",
};

const DEFAULT_MAX_RENDERED = 250;
const RAW_SHA_RE = /\b[a-f0-9]{24,64}\b/gi;

interface Props {
  events: TimelineEvent[];
  language: string;
  /** Set true while WebSocket is still streaming so we auto-scroll on new events. */
  autoScroll?: boolean;
  /** Empty-state text. */
  emptyText: string;
  /** Optional lookup from screen_id_hash → human screen name. */
  screenNames?: Map<string, string>;
}

function normalizeActionDetail(
  actionType?: string | null,
  details?: Record<string, unknown> | null,
): unknown {
  if (!details) return undefined;
  const code = (actionType ?? "").trim().toLowerCase();
  const el =
    (typeof details.label === "string" && details.label.trim()) ||
    (typeof details.element_label === "string" &&
      details.element_label.trim()) ||
    (typeof details.element === "string" && details.element.trim()) ||
    (typeof details.target_label === "string" && details.target_label.trim()) ||
    (typeof details.target_test_id === "string" &&
      details.target_test_id.trim()) ||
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

function humanizeLogHashes(
  text: string,
  screenNames?: Map<string, string>,
  isEn = false,
): string {
  return text.replace(RAW_SHA_RE, (hash) => {
    const known =
      screenNames?.get(hash) ?? screenNames?.get(hash.toLowerCase());
    if (!known) return hash.slice(0, 8);
    return isEn ? `"${known}"` : `«${known}»`;
  });
}

function renderTextWithoutMagnifierEmoji(text: string): React.ReactNode {
  if (!text.includes("🔍")) return text;
  const parts = text.split("🔍");
  return parts.map((part, idx) => (
    <span key={idx}>
      {idx > 0 && <SearchOutlined style={{ marginRight: 4 }} />}
      {part}
    </span>
  ));
}

function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function EventsTimeline({
  events,
  language,
  autoScroll = true,
  emptyText,
  screenNames,
}: Props) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const statusesDict = useSystemDict("run-statuses");
  const { formatAction } = useActionLabel();
  const tagColorProps = useTagColorProps();
  const isEn = language.toLowerCase().startsWith("en");

  const [showAll, setShowAll] = useState(false);

  const renderableEvents = useMemo(() => {
    const RENDERED_TYPES = new Set([
      "status_change",
      "screen_discovered",
      "edge_discovered",
      "log",
      "error",
      "scenario.step_failed",
    ]);
    return events.filter((e) => {
      if (!RENDERED_TYPES.has(e.type)) return false;
      if (e.type === "screen_discovered" && e.is_new === false) return false;
      if (e.type === "log" && !e.message) return false;
      return true;
    });
  }, [events]);

  const visibleEvents = useMemo(() => {
    if (showAll || renderableEvents.length <= DEFAULT_MAX_RENDERED) {
      return renderableEvents;
    }
    return renderableEvents.slice(
      renderableEvents.length - DEFAULT_MAX_RENDERED,
    );
  }, [renderableEvents, showAll]);

  const newestFirst = useMemo(
    () => visibleEvents.slice().reverse(),
    [visibleEvents],
  );
  const virtuosoRef = useRef<VirtuosoHandle | null>(null);
  const atTopRef = useRef(true);
  useEffect(() => {
    if (autoScroll && atTopRef.current && newestFirst.length > 0) {
      virtuosoRef.current?.scrollToIndex({
        index: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    }
  }, [newestFirst, autoScroll]);

  if (renderableEvents.length === 0) {
    return (
      <Typography.Paragraph
        type="secondary"
        style={{ padding: 24, textAlign: "center", margin: 0 }}
      >
        {emptyText}
      </Typography.Paragraph>
    );
  }

  const isCapped = !showAll && renderableEvents.length > DEFAULT_MAX_RENDERED;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {isCapped && (
        <div
          style={{
            padding: "6px 10px",
            borderBottom: `1px solid ${token.colorSplit}`,
            textAlign: "center",
          }}
        >
          <Button size="small" type="link" onClick={() => setShowAll(true)}>
            {t("events.showAll", { count: renderableEvents.length })}
          </Button>
        </div>
      )}
      <Virtuoso
        ref={virtuosoRef}
        data={newestFirst}
        atTopStateChange={(atTop) => {
          atTopRef.current = atTop;
        }}
        itemContent={(index, e) => (
          <EventRow
            event={e}
            active={autoScroll && index === 0}
            language={language}
            isEn={isEn}
            t={t}
            errorColor={token.colorError}
            statusesByCode={statusesDict.byCode}
            tagColorProps={tagColorProps}
            formatAction={formatAction}
            screenNames={screenNames}
          />
        )}
        style={{ flex: 1, minHeight: 0 }}
      />
    </div>
  );
}

function EventRow({
  event,
  language,
  isEn,
  t,
  active,
  errorColor,
  statusesByCode,
  tagColorProps,
  formatAction,
  screenNames,
}: {
  event: TimelineEvent;
  language: string;
  isEn: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
  active: boolean;
  errorColor: string;
  statusesByCode: Map<string, { name: string; color?: string | null }>;
  tagColorProps: ReturnType<typeof useTagColorProps>;
  formatAction: (actionType?: string | null, actionDetail?: unknown) => string;
  screenNames?: Map<string, string>;
}) {
  const time = fmtTime(event.timestamp, language);
  const failed =
    event.type === "error" ||
    event.type === "scenario.step_failed" ||
    event.new_status === "failed" ||
    event.new_status === "cancelled";
  return (
    <div className="mk-event">
      {failed ? (
        <WarningOutlined className="mk-event-bad" />
      ) : active ? (
        <ClockCircleOutlined />
      ) : (
        <CheckCircleOutlined className="mk-event-ok" />
      )}
      <div>
        {event.step_idx != null && (
          <div className="mk-compact">
            {t("events.stepLabel", { idx: event.step_idx })}
          </div>
        )}
        <EventLine
          event={event}
          isEn={isEn}
          t={t}
          errorColor={errorColor}
          statusesByCode={statusesByCode}
          tagColorProps={tagColorProps}
          formatAction={formatAction}
          screenNames={screenNames}
        />
      </div>
      <time
        className="mk-wide"
        title={
          event.step_idx != null
            ? t("events.stepLabel", { idx: event.step_idx })
            : undefined
        }
      >
        {time}
      </time>
    </div>
  );
}

function fmtTime(iso: string | null | undefined, lang: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (lang.startsWith("ru")) {
    return d.toLocaleTimeString("ru-RU", { hour12: false });
  }
  return d.toLocaleTimeString("en-US", { hour12: false });
}

function EventLine({
  event,
  isEn,
  t,
  errorColor,
  statusesByCode,
  tagColorProps,
  formatAction,
  screenNames,
}: {
  event: TimelineEvent;
  isEn: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
  errorColor: string;
  statusesByCode: Map<string, { name: string; color?: string | null }>;
  tagColorProps: ReturnType<typeof useTagColorProps>;
  formatAction: (actionType?: string | null, actionDetail?: unknown) => string;
  screenNames?: Map<string, string>;
}) {
  switch (event.type) {
    case "status_change": {
      const statusKey = String(event.new_status ?? "");
      // Historical start event: NEVER render a live "Выполняется / Running" status badge
      // that looks frozen after completion or cancellation — render "Запуск начат / Run started".
      if (statusKey === "running") {
        return (
          <span>
            <Tag {...tagColorProps("geekblue", { margin: 0 })}>
              {t("events.runStarted")}
            </Tag>
          </span>
        );
      }
      const dictRef = statusesByCode.get(statusKey);
      const label =
        dictRef?.name ??
        t(`events.status.${statusKey}`, {
          defaultValue: t(`runStatus.${statusKey}`, {
            defaultValue: statusKey,
          }),
        });
      return (
        <span>
          <Tag
            {...tagColorProps(
              dictRef?.color ?? STATUS_COLOR[statusKey] ?? "default",
              { margin: 0 },
            )}
          >
            {label}
          </Tag>
        </span>
      );
    }
    case "screen_discovered": {
      if (event.is_new === false) return null;
      const displayName =
        (event.screen_id_hash && screenNames?.get(event.screen_id_hash)) ||
        event.screen_name ||
        (event.screen_id_hash
          ? event.screen_id_hash.slice(0, 8)
          : t("events.screenFallback"));
      const rawText = t("events.screenDiscovered", {
        name: displayName,
      }).replace(/^🔍\s*/, "");
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <SearchOutlined style={{ flexShrink: 0 }} />
          <span>{rawText}</span>
        </span>
      );
    }
    case "edge_discovered": {
      const details = (event.action_details ?? null) as Record<
        string,
        unknown
      > | null;
      const formatted = formatAction(
        event.action_type,
        normalizeActionDetail(event.action_type, details),
      );
      const code = (event.action_type ?? "").trim().toLowerCase();
      const el =
        details &&
        ((typeof details.element === "string" && details.element.trim()) ||
          (typeof details.target_label === "string" &&
            details.target_label.trim()) ||
          "");
      const val =
        details &&
        ((typeof details.value === "string" && details.value.trim()) ||
          (typeof details.input_text === "string" &&
            details.input_text.trim()) ||
          "");
      const withField =
        (code === "input" || code === "type") && val && el && el !== val
          ? t("events.inField", { action: formatted, field: el })
          : formatted;

      const moved =
        Boolean(event.source_screen_hash) &&
        Boolean(event.target_screen_hash) &&
        event.source_screen_hash !== event.target_screen_hash;
      const targetName =
        moved && event.target_screen_hash
          ? (screenNames?.get(event.target_screen_hash) ??
            event.target_screen_hash.slice(0, 8))
          : null;

      return (
        <span>
          {withField}
          {targetName && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {isEn ? ` → "${targetName}"` : ` → «${targetName}»`}
            </Typography.Text>
          )}
        </span>
      );
    }
    case "log":
      return (
        <span>
          {event.message
            ? renderTextWithoutMagnifierEmoji(
                humanizeLogHashes(event.message, screenNames, isEn),
              )
            : ""}
        </span>
      );
    case "error":
    case "scenario.step_failed":
      return (
        <span style={{ color: errorColor }}>
          ⚠{" "}
          {renderTextWithoutMagnifierEmoji(
            humanizeLogHashes(
              event.message ?? event.reason ?? t("events.errorFallback"),
              screenNames,
              isEn,
            ),
          )}
        </span>
      );
    default:
      return null;
  }
}
