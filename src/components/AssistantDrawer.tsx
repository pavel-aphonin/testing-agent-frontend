import { PlusOutlined, SendOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import { Button, Drawer, Input, Space, Spin, Tag, Tooltip, Typography, theme } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import type { TFunction } from "i18next";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { useLocation } from "react-router-dom";

import {
  chatWithAssistant,
  type AssistantContext,
  type AssistantMessage,
} from "@/api/assistant";
import { useWorkspaceStore } from "@/store/workspace";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface Props {
  open: boolean;
  onClose: () => void;
}

interface ChatMessageItem extends AssistantMessage {
  id: string;
}

interface StoredAssistantChat {
  history: ChatMessageItem[];
  draft: string;
}

function makeMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadStoredChat(storageKey: string): StoredAssistantChat {
  if (typeof window === "undefined") {
    return { history: [], draft: "" };
  }
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return { history: [], draft: "" };
    const parsed = JSON.parse(raw) as { history?: unknown; draft?: unknown } | null;
    const rawHistory: unknown[] = Array.isArray(parsed?.history) ? parsed.history : [];
    const history: ChatMessageItem[] = rawHistory
      .filter(
        (m): m is AssistantMessage & { id?: string } =>
          Boolean(m) &&
          typeof m === "object" &&
          ((m as { role?: unknown }).role === "user" ||
            (m as { role?: unknown }).role === "assistant") &&
          typeof (m as { content?: unknown }).content === "string",
      )
      .map((m) => ({
        id: typeof m.id === "string" && m.id ? m.id : makeMessageId(),
        role: m.role,
        content: m.content,
      }));
    const draft = typeof parsed?.draft === "string" ? parsed.draft : "";
    return { history, draft };
  } catch {
    return { history: [], draft: "" };
  }
}

function saveStoredChat(storageKey: string, state: StoredAssistantChat): void {
  if (typeof window === "undefined") return;
  try {
    if (state.history.length === 0 && !state.draft) {
      window.sessionStorage.removeItem(storageKey);
    } else {
      window.sessionStorage.setItem(storageKey, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function BrandMark({
  initial,
  size = 28,
  bg,
}: {
  initial: string;
  size?: number;
  bg: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        background: bg,
        color: "#ffffff",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: size <= 24 ? 11.5 : 13.5,
        lineHeight: 1,
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {initial}
    </span>
  );
}

/**
 * Right-side drawer with the AI helper («ИИ-помощник» / "AI Assistant").
 * Persists conversation & draft per workspace in `sessionStorage` and renders
 * assistant Markdown answers cleanly without horizontal clipping at any viewport.
 */
export function AssistantDrawer({ open, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const { token } = theme.useToken();
  const tagProps = useTagColorProps();
  const location = useLocation();
  const workspaceId = useWorkspaceStore((s) => s.current?.id);
  const storageKey = `ta-assistant-chat:${workspaceId ?? "global"}`;

  const [history, setHistory] = useState<ChatMessageItem[]>(
    () => loadStoredChat(storageKey).history,
  );
  const [draft, setDraft] = useState<string>(() => loadStoredChat(storageKey).draft);
  const loadedKeyRef = useRef<string>(storageKey);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<TextAreaRef>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Hydrate per-workspace conversation when active workspace changes.
  useEffect(() => {
    if (loadedKeyRef.current === storageKey) return;
    abortRef.current?.abort();
    abortRef.current = null;
    loadedKeyRef.current = storageKey;
    const next = loadStoredChat(storageKey);
    setHistory(next.history);
    setDraft(next.draft);
  }, [storageKey]);

  // Persist history & draft per workspace across drawer close/reopen.
  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return;
    saveStoredChat(storageKey, { history, draft });
  }, [storageKey, history, draft]);

  // Focus textarea when opened; abort in-flight request only on unmount.
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Detect context from current URL (supports both clean & legacy /admin/* paths).
  const ctx: AssistantContext = useMemo(() => {
    const route = location.pathname;
    const result: AssistantContext = { route };
    const runMatch = route.match(/\/runs\/([0-9a-f-]{36})/i);
    if (runMatch) result.run_id = runMatch[1];
    const scenarioMatch = route.match(/\/(?:admin\/)?scenarios\/([0-9a-f-]{36})/i);
    if (scenarioMatch) result.scenario_id = scenarioMatch[1];
    return result;
  }, [location.pathname]);

  const suggestions = useMemo(() => contextualSuggestions(ctx, t), [ctx, t]);

  const send = useMutation({
    mutationFn: async (vars: {
      messages: ChatMessageItem[];
      userMsgId: string;
      userText: string;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const payload: AssistantMessage[] = vars.messages.map(({ role, content }) => ({
        role,
        content,
      }));

      const abortPromise = new Promise<never>((_, reject) => {
        if (controller.signal.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        controller.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });

      const resp = await Promise.race([chatWithAssistant(payload, ctx), abortPromise]);
      if (controller.signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return resp;
    },
    onSuccess: (resp) => {
      setHistory((prev) => [
        ...prev,
        { id: makeMessageId(), role: "assistant", content: resp.answer },
      ]);
    },
    onError: (err: unknown, vars) => {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        (err as { name?: string })?.name === "CanceledError" ||
        (err as { code?: string })?.code === "ERR_CANCELED"
      ) {
        return;
      }
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("assistant.unavailableDetail", { defaultValue: "Не удалось получить ответ" });
      notify.error(
        t("assistant.unavailableTitle", { defaultValue: "ИИ-помощник недоступен" }),
        detail,
      );
      setHistory((prev) => prev.filter((m) => m.id !== vars.userMsgId));
      setDraft((prev) => prev || vars.userText);
    },
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, send.isPending]);

  const dispatchMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text || send.isPending) return;
      const userMsg: ChatMessageItem = {
        id: makeMessageId(),
        role: "user",
        content: text,
      };
      const nextMessages = [...history, userMsg];
      setHistory(nextMessages);
      send.mutate({
        messages: nextMessages,
        userMsgId: userMsg.id,
        userText: text,
      });
    },
    [history, send],
  );

  const handleSend = () => {
    const text = draft.trim();
    if (!text || send.isPending) return;
    setDraft("");
    dispatchMessage(text);
  };

  const handleSuggestion = (q: string) => {
    if (send.isPending) return;
    dispatchMessage(q);
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    send.reset();
    setHistory([]);
    setDraft("");
    saveStoredChat(storageKey, { history: [], draft: "" });
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  };

  const contextLabel = describeContext(ctx, t);
  const botInitial = isEn
    ? "M"
    : t("assistant.botInitial", { defaultValue: "М" });
  const meInitial = t("assistant.meInitial", {
    defaultValue: isEn ? "Me" : "Я",
  });
  const canReset = history.length > 0 || Boolean(draft.trim()) || send.isPending;

  return (
    <Drawer
      title={
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
            flexWrap: "wrap",
          }}
        >
          <BrandMark initial={botInitial} size={28} bg={token.colorPrimary} />
          <span style={{ fontWeight: 600, minWidth: 0 }}>
            {t("assistant.title", { defaultValue: "ИИ-помощник" })}
          </span>
          {contextLabel && (
            <Tag {...tagProps("blue", { margin: 0, fontSize: 11 })}>
              {contextLabel}
            </Tag>
          )}
        </div>
      }
      extra={
        <Tooltip
          title={t("assistant.newChatAria", {
            defaultValue: "Начать новый диалог с ИИ-помощником",
          })}
        >
          <Button
            size="small"
            icon={<PlusOutlined />}
            onClick={handleNewChat}
            disabled={!canReset}
            aria-label={t("assistant.newChatAria", {
              defaultValue: "Начать новый диалог с ИИ-помощником",
            })}
          >
            {t("assistant.newChat", { defaultValue: "Новый диалог" })}
          </Button>
        </Tooltip>
      }
      placement="right"
      size="min(420px, 100vw)"
      open={open}
      onClose={onClose}
      keyboard={true}
      closable={{
        "aria-label": t("assistant.closeAria", {
          defaultValue: "Закрыть ИИ-помощник",
        }),
      }}
      afterOpenChange={(isOpen) => {
        if (isOpen) {
          inputRef.current?.focus();
        }
      }}
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: {
          padding: 0,
          display: "flex",
          flexDirection: "column",
          overflowX: "hidden",
        },
        footer: {
          padding: "10px 14px",
        },
      }}
      footer={
        <div style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
          <Space.Compact style={{ width: "100%" }}>
            <Input.TextArea
              ref={inputRef}
              autoFocus
              aria-label={t("assistant.inputAria", {
                defaultValue: "Сообщение для ИИ-помощника",
              })}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  onClose();
                }
              }}
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t("assistant.inputPlaceholder", {
                defaultValue: "Задайте вопрос ИИ-помощнику…",
              })}
              autoSize={{ minRows: 1, maxRows: 4 }}
              disabled={send.isPending}
            />
            <Button
              type="primary"
              icon={<SendOutlined />}
              aria-label={t("assistant.sendAria", { defaultValue: "Отправить сообщение" })}
              onClick={handleSend}
              loading={send.isPending}
              disabled={!draft.trim()}
            />
          </Space.Compact>
          <Typography.Text
            type="secondary"
            style={{
              display: "block",
              marginTop: 6,
              fontSize: 11,
              lineHeight: 1.35,
              whiteSpace: "normal",
              wordBreak: "break-word",
              overflowWrap: "anywhere",
            }}
          >
            {t("assistant.footerHint", {
              defaultValue: "Enter — отправить · Shift+Enter — новая строка · Esc — закрыть",
            })}
          </Typography.Text>
        </div>
      }
    >
      <style>{`
        .ta-assistant-md > *:first-child { margin-top: 0 !important; }
        .ta-assistant-md > *:last-child { margin-bottom: 0 !important; }
        .ta-assistant-md p { margin: 0 0 8px 0; }
        .ta-assistant-md ul, .ta-assistant-md ol { margin: 4px 0 8px 0; padding-left: 18px; }
        .ta-assistant-md li { margin-bottom: 3px; }
        .ta-assistant-md h1, .ta-assistant-md h2, .ta-assistant-md h3, .ta-assistant-md h4 {
          font-size: 13.5px;
          font-weight: 600;
          margin: 8px 0 4px 0;
          line-height: 1.35;
        }
        .ta-assistant-md pre {
          margin: 6px 0;
          padding: 8px 10px;
          border-radius: 6px;
          overflow-x: auto;
          font-size: 12px;
          line-height: 1.45;
          background: ${token.colorFillTertiary};
          border: 1px solid ${token.colorBorderSecondary};
        }
        .ta-assistant-md pre code {
          background: transparent !important;
          padding: 0 !important;
          border: none !important;
          font-size: 12px;
        }
        .ta-assistant-md :not(pre) > code {
          background: ${token.colorFillSecondary};
          padding: 1px 5px;
          border-radius: 4px;
          font-size: 12px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          word-break: break-word;
        }
      `}</style>
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          padding: 16,
          background: token.colorFillQuaternary,
          boxSizing: "border-box",
        }}
      >
        {history.length === 0 ? (
          <div style={{ maxWidth: "100%", minWidth: 0 }}>
            <Typography.Paragraph
              type="secondary"
              style={{
                marginBottom: 12,
                fontSize: 13,
                whiteSpace: "normal",
                wordBreak: "break-word",
              }}
            >
              {contextLabel
                ? t("assistant.contextIntro", {
                    context: contextLabel,
                    defaultValue: `Контекст открытой страницы: ${contextLabel}. Чем помочь?`,
                  })
                : t("assistant.defaultIntro", {
                    defaultValue: "Опишите, с чем нужна помощь. Быстрые подсказки:",
                  })}
            </Typography.Paragraph>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
              {suggestions.map((q) => (
                <Button
                  key={q}
                  size="small"
                  onClick={() => handleSuggestion(q)}
                  style={{
                    whiteSpace: "normal",
                    height: "auto",
                    minHeight: 32,
                    padding: "7px 10px",
                    textAlign: "left",
                    lineHeight: 1.4,
                    width: "100%",
                    maxWidth: "100%",
                    wordBreak: "break-word",
                    justifyContent: "flex-start",
                    boxSizing: "border-box",
                  }}
                >
                  <span
                    style={{
                      whiteSpace: "normal",
                      textAlign: "left",
                      display: "block",
                      width: "100%",
                      wordBreak: "break-word",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {q}
                  </span>
                </Button>
              ))}
            </div>
            <Typography.Paragraph
              type="secondary"
              style={{
                marginTop: 16,
                marginBottom: 0,
                fontSize: 11.5,
                lineHeight: 1.45,
                whiteSpace: "normal",
                wordBreak: "break-word",
                overflowWrap: "anywhere",
              }}
            >
              {t("assistant.helpHint", {
                defaultValue:
                  "Если вам нужно описание системы и инструкции — откройте раздел «Справка» в боковом меню.",
              })}
            </Typography.Paragraph>
          </div>
        ) : (
          history.map((msg) => (
            <Message
              key={msg.id}
              message={msg}
              botInitial={botInitial}
              meInitial={meInitial}
            />
          ))
        )}
        {send.isPending && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
            <BrandMark initial={botInitial} size={24} bg={token.colorPrimary} />
            <Spin size="small" />
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {t("assistant.thinking", { defaultValue: "Думаю…" })}
            </Typography.Text>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function Message({
  message,
  botInitial,
  meInitial,
}: {
  message: ChatMessageItem;
  botInitial: string;
  meInitial: string;
}) {
  const isUser = message.role === "user";
  const { token } = theme.useToken();

  const markdownComponents: Record<string, React.ComponentType<any>> = useMemo(
    () => ({
      a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: token.colorLink, wordBreak: "break-all" }}
        >
          {children}
        </a>
      ),
    }),
    [token.colorLink],
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: isUser ? "row-reverse" : "row",
        alignItems: "flex-start",
        gap: 8,
        marginBottom: 12,
        maxWidth: "100%",
      }}
    >
      {isUser ? (
        <span
          aria-hidden="true"
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            background: token.colorFillSecondary,
            color: token.colorText,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 600,
            fontSize: 11,
            flexShrink: 0,
            userSelect: "none",
          }}
        >
          {meInitial}
        </span>
      ) : (
        <BrandMark initial={botInitial} size={24} bg={token.colorPrimary} />
      )}
      <div
        className={isUser ? undefined : "ta-assistant-md"}
        style={{
          background: isUser ? token.colorPrimaryBg : token.colorBgContainer,
          border: isUser
            ? `1px solid ${token.colorPrimaryBorder}`
            : `1px solid ${token.colorBorderSecondary}`,
          borderRadius: 8,
          padding: "8px 12px",
          maxWidth: "85%",
          minWidth: 0,
          boxSizing: "border-box",
          whiteSpace: isUser ? "pre-wrap" : "normal",
          wordBreak: "break-word",
          overflowWrap: "anywhere",
          fontSize: 13,
          lineHeight: 1.5,
          color: token.colorText,
        }}
      >
        {isUser ? (
          message.content
        ) : (
          <ReactMarkdown components={markdownComponents}>{message.content}</ReactMarkdown>
        )}
      </div>
    </div>
  );
}

function describeContext(ctx: AssistantContext, t: TFunction): string | null {
  if (ctx.run_id) return t("assistant.contexts.run", { defaultValue: "запуск" });
  if (ctx.scenario_id) return t("assistant.contexts.scenario", { defaultValue: "сценарий" });
  if (ctx.route?.startsWith("/scenarios") || ctx.route?.startsWith("/admin/scenarios")) {
    return t("assistant.contexts.scenarios", { defaultValue: "сценарии" });
  }
  if (ctx.route?.startsWith("/knowledge") || ctx.route?.startsWith("/admin/knowledge")) {
    return t("assistant.contexts.knowledge", { defaultValue: "база знаний" });
  }
  if (ctx.route?.startsWith("/test-data")) {
    return t("assistant.contexts.testData", { defaultValue: "тестовые данные" });
  }
  if (ctx.route?.startsWith("/runs")) {
    return t("assistant.contexts.runsList", { defaultValue: "список запусков" });
  }
  if (ctx.route?.startsWith("/dashboard")) {
    return t("assistant.contexts.dashboard", { defaultValue: "дашборд" });
  }
  return null;
}

function contextualSuggestions(ctx: AssistantContext, t: TFunction): string[] {
  if (ctx.run_id) {
    return [
      t("assistant.suggestions.run1", {
        defaultValue: "Кратко резюмируй результаты этого запуска",
      }),
      t("assistant.suggestions.run2", {
        defaultValue: "Какие дефекты самые критичные? Расставь приоритет",
      }),
      t("assistant.suggestions.run3", {
        defaultValue: "Какие из найденных дефектов могут быть ложными срабатываниями?",
      }),
      t("assistant.suggestions.run4", {
        defaultValue: "Что стоит протестировать дополнительно?",
      }),
      t("assistant.suggestions.run5", {
        defaultValue: "Сформируй описание для задачи по самому критичному дефекту",
      }),
    ];
  }
  if (
    ctx.scenario_id ||
    ctx.route?.startsWith("/scenarios") ||
    ctx.route?.startsWith("/admin/scenarios")
  ) {
    return [
      t("assistant.suggestions.scenario1", {
        defaultValue: "Проверь сценарий на ошибки и пропуски",
      }),
      t("assistant.suggestions.scenario2", {
        defaultValue: "Какие тестовые данные нужны для этого сценария?",
      }),
      t("assistant.suggestions.scenario3", {
        defaultValue: "Предложи негативные шаги для проверки валидации",
      }),
    ];
  }
  if (ctx.route?.startsWith("/knowledge") || ctx.route?.startsWith("/admin/knowledge")) {
    return [
      t("assistant.suggestions.knowledge1", {
        defaultValue:
          "Подскажи, какие документы стоит загрузить для лучшего качества поиска по базе знаний",
      }),
      t("assistant.suggestions.knowledge2", {
        defaultValue: "Какой документ устарел и его стоит обновить?",
      }),
    ];
  }
  if (ctx.route?.startsWith("/runs")) {
    return [
      t("assistant.suggestions.runs1", {
        defaultValue: "Сравни последние запуски — где больше всего дефектов?",
      }),
      t("assistant.suggestions.runs2", {
        defaultValue: "Какой запуск был наиболее результативным?",
      }),
      t("assistant.suggestions.runs3", {
        defaultValue: "Что стоит запустить следующим?",
      }),
    ];
  }
  return [
    t("assistant.suggestions.default1", {
      defaultValue: "С чего начать тестирование нового приложения?",
    }),
    t("assistant.suggestions.default2", {
      defaultValue: "Какие шаги предпринять, если агент находит мало дефектов?",
    }),
    t("assistant.suggestions.default3", {
      defaultValue: "Как лучше использовать сценарии и тестовые данные?",
    }),
  ];
}
