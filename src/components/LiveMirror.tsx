import { Spin, theme } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiClient } from "@/api/client";

import { LocalStreamClosed, localFrame, viewKey } from "@/api/localDemo";

interface Props {
  local?: boolean;
  onStreamClosed?: () => void;
  runId: string;
  /** Polling interval in ms when the upstream is up. 200ms ≈ 5 fps. */
  intervalMs?: number;
  /** Polling interval in ms when the upstream is down. */
  retryIntervalMs?: number;
}

/**
 * Live mirror of the iOS simulator window during a real-iOS exploration run.
 * Uses authenticated snapshot polling with `AbortController` cleanup and
 * object URL eviction so frames stream at ~5 fps without leaking memory.
 */
export function LiveMirror({
  runId,
  local = false,
  onStreamClosed,
  intervalMs = 200,
  retryIntervalMs = 1500,
}: Props) {
  const { token } = theme.useToken();
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    let streamMissing = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let activeController: AbortController | null = null;

    setSrc(null);
    if (local && !viewKey(runId)) return;

    const tick = async () => {
      if (!alive) return;
      if (document.hidden) {
        timer = setTimeout(tick, retryIntervalMs);
        return;
      }
      let nextDelay = intervalMs;
      const controller = new AbortController();
      activeController = controller;

      try {
        const response = local ? await localFrame(runId, controller.signal) : await apiClient.get(
          `/api/runs/${runId}/mirror/snapshot`,
          { responseType: "blob", signal: controller.signal },
        );
        if (!alive || controller.signal.aborted) return;
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }
        const url = URL.createObjectURL(response.data as Blob);
        objectUrlRef.current = url;
        streamMissing = false;
        setSrc(url);
      } catch (error) {
        // The Mac drops the stream when it releases a run. Confirm the
        // status once per outage, and keep retrying if it is still active.
        if (alive && !streamMissing && local && error instanceof LocalStreamClosed) {
          streamMissing = true;
          onStreamClosed?.();
        }
        nextDelay = retryIntervalMs;
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        if (alive) {
          timer = setTimeout(tick, nextDelay);
        }
      }
    };

    void tick();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      activeController?.abort();
      activeController = null;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [runId, intervalMs, retryIntervalMs, local, onStreamClosed]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: token.colorBgContainer,
        borderRadius: 4,
        padding: 8,
        minHeight: 480,
      }}
    >
      {local && !viewKey(runId) ? t("newRunModal.localWaiting") : src ? (
        <img
          src={src}
          alt={t("liveMirror.alt")}
          style={{
            maxHeight: 700,
            maxWidth: "100%",
          }}
        />
      ) : (
        <div
          style={{
            color: token.colorTextSecondary,
            fontSize: 13,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Spin />
          <div>{t("runProgress.wsConnecting")}</div>
          <div style={{ fontSize: 11, color: token.colorTextSecondary }}>
            {t("liveMirror.waiting")}
          </div>
        </div>
      )}
    </div>
  );
}
