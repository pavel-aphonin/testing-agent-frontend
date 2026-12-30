import { tracedFetch } from "@/observability/http";
import { CloseOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { Alert, Modal, Skeleton } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { bundleFileUrl } from "@/api/apps";
import { apiClient, resolveApiBaseUrl } from "@/api/client";
import { useThemeStore } from "@/store/theme";
import type { AppInstallationRead } from "@/types";

interface Props {
  installation: AppInstallationRead | null;
  slotPath: string | null;
  inline?: boolean;
  onClose: () => void;
  /** Extra context passed to the iframe (e.g. { run_id } on run pages). */
  contextData?: Record<string, unknown>;
}

/**
 * Loads the app's iframe in a full-screen modal, gets a short-lived
 * installation token, and hands it to the iframe via postMessage once
 * the iframe signals it's ready.
 */
export function AppRunner({ installation, slotPath, onClose, contextData, inline = false }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language.startsWith("en") ? "en" : "ru";
  const theme = useThemeStore((state) => state.resolved);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const tokenM = useMutation({
    mutationFn: async (inst: AppInstallationRead) => {
      const res = await apiClient.post(
        `/api/workspaces/${inst.workspace_id}/apps/${inst.id}/token`,
      );
      return { token: String(res.data.token ?? ""), installationId: inst.id };
    },
  });

  // Reset stale token immediately and re-issue whenever the runner opens for a different installation
  useEffect(() => {
    setTokenError(null);
    tokenM.reset();
    if (!installation || !slotPath) return;
    // Only request an installation token if this panel survives the current
    // commit, including Strict Mode's setup/cleanup cycle.
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      tokenM.mutate(installation, {
        onError: (e: unknown) => {
          if (!active) return;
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
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installation?.id, slotPath]);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "markov.appearance", language, theme }, "*");
  }, [language, theme]);

  const activeToken = tokenM.data?.installationId === installation?.id ? tokenM.data?.token : undefined;

  // A sandboxed frame has an opaque origin. Only relay these two operations,
  // using its installation token, never the signed-in user's credentials.
  useEffect(() => {
    if (installation?.package?.code !== "genai-integration" || !activeToken) return;
    const id = installation.id;
    const controller = new AbortController();
    async function request(event: MessageEvent) {
      const frame = iframeRef.current?.contentWindow;
      if (!frame || event.source !== frame || event.data?.type !== "markov.genai") return;
      const port = event.ports[0];
      if (!port) return;
      const { operation, body } = event.data;
      try {
        if (operation !== "ping" && operation !== "chat") throw new Error();
        const chat = operation === "chat";
        const query = new URLSearchParams({ installation_id: id });
        const response = await tracedFetch(
          `${resolveApiBaseUrl()}/api/apps/builtins/genai/${operation}?${query}`,
          {
            method: chat ? "POST" : "GET",
            headers: {
              Authorization: `Bearer ${activeToken}`,
              ...(chat ? { "Content-Type": "application/json" } : {}),
            },
            body: chat ? JSON.stringify({ model: body?.model, messages: body?.messages }) : undefined,
            signal: controller.signal,
            credentials: "omit",
            redirect: "error",
          },
        );
        if (!response.ok) throw new Error();
        port.postMessage({ ok: true, data: await response.json() });
      } catch {
        port.postMessage({ ok: false });
      } finally {
        port.close();
      }
    }
    window.addEventListener("message", request);
    return () => {
      controller.abort();
      window.removeEventListener("message", request);
    };
  }, [activeToken, installation?.id, installation?.package?.code]);

  // Listen for the "markov.ready" handshake ONLY from our mounted iframe and reply with bootstrap
  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (!ev.data || ev.data.type !== "markov.ready") return;
      if (!iframeRef.current || !activeToken) return;
      iframeRef.current.contentWindow?.postMessage(
        {
          type: "markov.bootstrap",
          token: activeToken,
          apiBase: resolveApiBaseUrl(),
          language,
          theme,
          context: { ...contextData, installation_id: installation?.id, workspace_id: installation?.workspace_id },
        },
        "*",
      );
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [activeToken, contextData, installation?.id, installation?.workspace_id, language, theme]);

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

  const content = (
    <>
      {tokenError && (
        <Alert
          type="error"
          title={language === "en" ? "Service unavailable" : "Сервис недоступен"}
          description={tokenError}
          style={{ margin: 16 }}
          showIcon
        />
      )}
      {tokenM.isPending && (
        <div style={{ padding: 24 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      )}
      {activeToken && !tokenError && (
        <iframe
          ref={iframeRef}
          src={iframeSrc}
          style={{ width: "100%", height: "100%", border: 0 }}
          sandbox="allow-scripts allow-forms allow-popups"
          title={iframeTitle}
        />
      )}
    </>
  );

  if (inline) {
    return (
      <div style={{ height: tokenError ? "auto" : "clamp(390px, calc(100dvh - 424px), 620px)", overflow: "hidden", borderRadius: 14 }}>
        {content}
      </div>
    );
  }

  return (
    <Modal
      open
      onCancel={onClose}
      footer={null}
      width="min(1152px, calc(100vw - 32px))"
      style={{ top: 40 }}
      title={appTitle}
      closeIcon={<CloseOutlined />}
      styles={{ body: { padding: 0, height: "80vh" } }}
    >
      {content}
    </Modal>
  );
}
