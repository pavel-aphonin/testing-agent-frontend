import { useEffect, useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Image, Spin, theme } from "antd";
import { useTranslation } from "react-i18next";

import { apiClient } from "@/api/client";
import type { NodeOverlayStyle } from "@/types";

import { getAccessibleBadgeTextColor } from "./overlay";

/** Data payload carried by each screen node. */
export interface ScreenNodeData {
  label: string;
  visitCount: number;
  screenIdHash: string;
  hasScreenshot: boolean;
  runId?: string;
  /** PER-39: optional visual override from the active data overlay
   *  (defects / spec / visits / diff). When undefined the node
   *  renders with the built-in neutral palette. */
  overlay?: NodeOverlayStyle;
  [key: string]: unknown;
}

/** Shared cache keyed by `${runId}:${screenIdHash}` so cross-run screenshots never collide. */
const MAX_CACHE_ENTRIES = 400;
const screenshotCache = new Map<string, string>();

function setCachedScreenshot(key: string, blobUrl: string): void {
  if (screenshotCache.size >= MAX_CACHE_ENTRIES && !screenshotCache.has(key)) {
    const oldestKey = screenshotCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = screenshotCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      screenshotCache.delete(oldestKey);
    }
  }
  screenshotCache.set(key, blobUrl);
}

export function ScreenNode({ data }: NodeProps) {
  const { label, visitCount, screenIdHash, hasScreenshot, runId, overlay } =
    data as unknown as ScreenNodeData;
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const cacheKey = runId ? `${runId}:${screenIdHash}` : "";

  const [src, setSrc] = useState<string | null>(
    cacheKey ? screenshotCache.get(cacheKey) ?? null : null,
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasScreenshot || !runId || !cacheKey) {
      setSrc(null);
      return;
    }
    if (screenshotCache.has(cacheKey)) {
      setSrc(screenshotCache.get(cacheKey)!);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);

    apiClient
      .get(`/api/runs/${runId}/screens/${screenIdHash}/screenshot`, {
        responseType: "blob",
        signal: controller.signal,
      })
      .then((res) => {
        if (cancelled) return;
        const url = URL.createObjectURL(res.data as Blob);
        setCachedScreenshot(cacheKey, url);
        setSrc(url);
      })
      .catch(() => {
        /* screenshot unavailable or aborted — keep placeholder */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [hasScreenshot, runId, screenIdHash, cacheKey]);

  return (
    <div
      style={{
        position: "relative",
        width: 200,
        height: 260,
        background: overlay?.bgColor ?? token.colorBgContainer,
        border: `${overlay?.borderColor ? 2 : 1}px solid ${overlay?.borderColor ?? token.colorBorder}`,
        borderRadius: 8,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: 8,
        overflow: "hidden",
        transition: "background 200ms, border-color 200ms",
      }}
    >
      <Handle type="target" position={Position.Left} />

      {/* PER-39: corner badge — defect count, "+" / "−" diff
          markers etc. Rendered absolutely so it overlays the
          thumbnail without nudging the layout. */}
      {overlay?.badgeText && (
        <div
          style={{
            position: "absolute",
            top: 4,
            right: 4,
            minWidth: 18,
            height: 18,
            padding: "0 5px",
            borderRadius: 9,
            background: overlay.badgeColor ?? "#cf1322",
            color: getAccessibleBadgeTextColor(overlay.badgeColor ?? "#cf1322"),
            fontSize: 10,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            lineHeight: 1,
            zIndex: 1,
          }}
        >
          {overlay.badgeText}
        </div>
      )}

      {/* Thumbnail area */}
      <div
        style={{
          width: 120,
          height: 200,
          borderRadius: 6,
          overflow: "hidden",
          background: token.colorFillQuaternary,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {loading ? (
          <Spin size="small" />
        ) : src ? (
          <Image
            src={src}
            alt={label}
            width={120}
            height={200}
            style={{ objectFit: "cover", cursor: "pointer" }}
            preview={false}
          />
        ) : (
          <span style={{ color: token.colorTextSecondary, fontSize: 11 }}>
            {t("runResults.noScreenshot", { defaultValue: "Нет снимка" })}
          </span>
        )}
      </div>

      {/* Label + badge */}
      <div
        style={{
          marginTop: 6,
          width: "100%",
          textAlign: "center",
          lineHeight: 1.2,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </div>
        <div
          style={{
            fontSize: 10,
            color: token.colorTextSecondary,
            marginTop: 1,
          }}
        >
          ×{visitCount}
        </div>
      </div>

      <Handle type="source" position={Position.Right} />
    </div>
  );
}
