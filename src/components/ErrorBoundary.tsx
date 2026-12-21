import { ExclamationCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Result, Typography, theme } from "antd";
import type { TFunction } from "i18next";
import React from "react";
import { useTranslation } from "react-i18next";
import { useInRouterContext, useLocation } from "react-router-dom";

import { isStaleChunkError, tryReloadOnceOnStaleChunk } from "@/utils/chunks";
import { captureException } from "@/observability/sentry";

interface InnerProps {
  children: React.ReactNode;
  pathnameKey: string;
  primaryColor: string;
  t: TFunction;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundaryInner extends React.Component<InnerProps, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidMount() {
    if (typeof window !== "undefined") {
      window.addEventListener("popstate", this.handlePopState);
    }
  }

  componentWillUnmount() {
    if (typeof window !== "undefined") {
      window.removeEventListener("popstate", this.handlePopState);
    }
  }

  componentDidUpdate(prevProps: InnerProps) {
    if (this.state.hasError && prevProps.pathnameKey !== this.props.pathnameKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handlePopState = () => {
    if (this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  };

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (tryReloadOnceOnStaleChunk(error)) {
      return;
    }
    captureException(error, {
      tags: { source: "react-error-boundary" },
      contexts: { react: { componentStack: info.componentStack } },
    });
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const { t, primaryColor } = this.props;

    if (isStaleChunkError(this.state.error)) {
      return (
        <div style={{ padding: 32 }}>
          <Result
            status="info"
            title={t("errorBoundary.staleTitle", {
              defaultValue: "Доступна обновлённая сборка интерфейса",
            })}
            subTitle={t("errorBoundary.staleSubtitle", {
              defaultValue: "Выпущена новая версия интерфейса — обновите страницу.",
            })}
            extra={[
              <Button
                key="reload"
                type="primary"
                icon={<ReloadOutlined />}
                onClick={() => window.location.reload()}
              >
                {t("errorBoundary.reloadPage", { defaultValue: "Обновить страницу" })}
              </Button>,
            ]}
          />
        </div>
      );
    }

    const detail =
      this.state.error?.message ||
      t("errorBoundary.unknownError", { defaultValue: "Неизвестная ошибка" });

    return (
      <div style={{ padding: 32 }}>
        <Result
          status="500"
          icon={
            <ExclamationCircleOutlined
              style={{ color: primaryColor || "var(--ta-color-primary, #D42416)" }}
            />
          }
          title={t("errorBoundary.crashTitle", {
            defaultValue: "Что-то пошло не так...",
          })}
          subTitle={t("errorBoundary.crashSubtitle", {
            defaultValue:
              "Произошла непредвиденная ошибка. Попробуйте обновить страницу или перейти в другой раздел.",
          })}
          extra={[
            <Button
              key="reload"
              type="primary"
              icon={<ReloadOutlined />}
              onClick={() => window.location.reload()}
            >
              {t("errorBoundary.reloadPage", { defaultValue: "Обновить страницу" })}
            </Button>,
            <Button key="back" onClick={() => window.history.back()}>
              {t("errorBoundary.back", { defaultValue: "Назад" })}
            </Button>,
          ]}
        >
          <details style={{ marginTop: 16, opacity: 0.75 }}>
            <summary style={{ cursor: "pointer" }}>
              {t("errorBoundary.details", { defaultValue: "Подробности ошибки" })}
            </summary>
            <Typography.Paragraph code copyable style={{ marginTop: 8, fontSize: 12 }}>
              {detail}
            </Typography.Paragraph>
          </details>
        </Result>
      </div>
    );
  }
}

function RouterLocationBridge({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { t } = useTranslation();
  const { token } = theme.useToken();
  return (
    <ErrorBoundaryInner
      pathnameKey={location.pathname}
      primaryColor={token.colorPrimary}
      t={t}
    >
      {children}
    </ErrorBoundaryInner>
  );
}

export function ErrorBoundary({ children }: { children: React.ReactNode }) {
  const inRouter = useInRouterContext();
  const { t } = useTranslation();
  const { token } = theme.useToken();

  if (inRouter) {
    return <RouterLocationBridge>{children}</RouterLocationBridge>;
  }

  const pathnameKey =
    typeof window !== "undefined" ? window.location.pathname : "/";
  return (
    <ErrorBoundaryInner
      pathnameKey={pathnameKey}
      primaryColor={token.colorPrimary}
      t={t}
    >
      {children}
    </ErrorBoundaryInner>
  );
}
