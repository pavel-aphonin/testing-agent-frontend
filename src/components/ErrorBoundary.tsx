import { ExclamationCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Result, Typography } from "antd";
import React from "react";

import { captureException } from "@/observability/sentry";

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Top-level error boundary.
 *
 * Catches any uncaught render error in the wrapped subtree and shows a
 * friendly "Что-то пошло не так" page instead of the white screen of
 * death. The reload button hard-refreshes; the back link uses
 * window.history (we deliberately avoid useNavigate here because that
 * hook isn't safe to use in error boundary fallback).
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // PER-183: ship to Sentry when configured. ``captureException``
    // no-ops when ``initSentry`` decided the DSN was empty, so this
    // is safe to call unconditionally.
    captureException(error, {
      tags: { source: "react-error-boundary" },
      contexts: { react: { componentStack: info.componentStack } },
    });
    // Keep the console log too — devs still want a stack trace right
    // in the inspector without alt-tabbing to Sentry, and dev builds
    // typically don't have a DSN configured.
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    const detail = this.state.error?.message ?? "Неизвестная ошибка";
    return (
      <div style={{ padding: 32 }}>
        <Result
          status="500"
          icon={<ExclamationCircleOutlined style={{ color: "#EE3424" }} />}
          title="Что-то пошло не так..."
          subTitle="Произошла непредвиденная ошибка. Попробуйте обновить страницу."
          extra={[
            <Button
              key="reload"
              type="primary"
              icon={<ReloadOutlined />}
              onClick={() => window.location.reload()}
            >
              Обновить страницу
            </Button>,
            <Button
              key="back"
              onClick={() => window.history.back()}
            >
              Назад
            </Button>,
          ]}
        >
          <details style={{ marginTop: 16, opacity: 0.65 }}>
            <summary style={{ cursor: "pointer" }}>Подробности ошибки</summary>
            <Typography.Paragraph
              code
              copyable
              style={{ marginTop: 8, fontSize: 12 }}
            >
              {detail}
            </Typography.Paragraph>
          </details>
        </Result>
      </div>
    );
  }
}
