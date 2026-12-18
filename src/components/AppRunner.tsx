import { CloseOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { Alert, Modal, Skeleton } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { bundleFileUrl } from "@/api/apps";
import { apiClient, resolveApiBaseUrl } from "@/api/client";
import type { AppInstallationRead } from "@/types";

interface Props {
  installation: AppInstallationRead | null;
  slotPath: string | null;
  onClose: () => void;
  /** Extra context passed to the iframe (e.g. { run_id } on run pages). */
  contextData?: Record<string, unknown>;
}

/**
 * Loads the app's iframe in a full-screen modal, gets a short-lived
 * installation token, and hands it to the iframe via postMessage once
 * the iframe signals it's ready.
 */
export function AppRunner({ installation, slotPath, onClose, contextData }: Props) {
  const { t } = useTranslation();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const tokenM = useMutation({
    mutationFn: async (inst: AppInstallationRead) => {
      const res = await apiClient.post(
        `/api/workspaces/${inst.workspace_id}/apps/${inst.id}/token`,
      );
      return res.data as { token: string };
    },
  });

  // Reset stale token immediately and re-issue whenever the runner opens for a different installation
  useEffect(() => {
    setTokenError(null);
    tokenM.reset();
    if (installation && slotPath) {
      tokenM.mutate(installation, {
        onError: (e: unknown) => {
          const detail = (
            e as { response?: { data?: { detail?: string } } }
          )?.response?.data?.detail;
          setTokenError(
            detail ||
              t("appRunner.tokenError", {
                defaultValue: "Не удалось получить токен приложения",
              }),
          );
        },
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installation?.id, slotPath]);

  // Listen for the "markov.ready" handshake ONLY from our mounted iframe and reply with bootstrap
  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (!ev.data || ev.data.type !== "markov.ready") return;
      if (!iframeRef.current || !tokenM.data?.token) return;
      iframeRef.current.contentWindow?.postMessage(
        {
          type: "markov.bootstrap",
          token: tokenM.data.token,
          apiBase: resolveApiBaseUrl(),
          context: contextData ?? {},
        },
        "*",
      );
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [tokenM.data?.token, contextData]);

  if (!installation || !slotPath) return null;

  const version = installation.version?.version;
  const code = installation.package?.code;
  const iframeSrc = version && code ? bundleFileUrl(code, version, slotPath) : "";
  const appTitle =
    installation.package?.name ??
    t("appRunner.defaultTitle", { defaultValue: "Приложение" });
  const iframeTitle =
    installation.package?.name ??
    t("appRunner.iframeTitle", { defaultValue: "Встроенное приложение" });

  return (
    <Modal
      open
      onCancel={onClose}
      footer={null}
      width="min(80vw, calc(100vw - 32px))"
      style={{ top: 40 }}
      title={appTitle}
      closeIcon={<CloseOutlined />}
      styles={{ body: { padding: 0, height: "80vh" } }}
    >
      {tokenError && (
        <Alert type="error" title={tokenError} style={{ margin: 16 }} showIcon />
      )}
      {tokenM.isPending && (
        <div style={{ padding: 24 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      )}
      {tokenM.data?.token && !tokenError && (
        <iframe
          ref={iframeRef}
          src={iframeSrc}
          style={{ width: "100%", height: "100%", border: 0 }}
          sandbox="allow-scripts allow-forms allow-popups"
          title={iframeTitle}
        />
      )}
    </Modal>
  );
}
