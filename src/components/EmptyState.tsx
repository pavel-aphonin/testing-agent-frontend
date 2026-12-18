import { Empty, Space, Typography, theme as antdTheme } from "antd";
import type React from "react";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  compact = false,
}: EmptyStateProps) {
  const { token } = antdTheme.useToken();
  return (
    <div
      style={{
        padding: compact ? "24px 16px" : "40px 24px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
      }}
    >
      {icon ? (
        <div
          style={{
            fontSize: compact ? 28 : 36,
            color: token.colorTextTertiary,
            lineHeight: 1,
            marginBottom: 4,
          }}
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={false} style={{ margin: 0 }} />
      )}
      <Typography.Text strong style={{ fontSize: compact ? 14 : 15 }}>
        {title}
      </Typography.Text>
      {description && (
        <Typography.Text
          type="secondary"
          style={{ maxWidth: 460, fontSize: 13, lineHeight: 1.5 }}
        >
          {description}
        </Typography.Text>
      )}
      {(primaryAction || secondaryAction) && (
        <Space wrap size={8} style={{ marginTop: 8 }}>
          {primaryAction}
          {secondaryAction}
        </Space>
      )}
    </div>
  );
}
