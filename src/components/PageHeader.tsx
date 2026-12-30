import { ArrowLeftOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button, Space, Typography, theme } from "antd";
import type React from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  backTo?: string;
  backLabel?: string;
  onBack?: () => void;
  onRefresh?: () => void;
  refreshLoading?: boolean;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
  style?: React.CSSProperties;
}

export function PageHeader({
  title,
  subtitle,
  backTo,
  backLabel,
  onBack,
  onRefresh,
  refreshLoading,
  actions,
  badge,
  style,
}: PageHeaderProps) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (backTo) {
      navigate(backTo);
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 2) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="mk-page-header"
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 16,
        flexWrap: "wrap",
        marginBottom: 20,
        ...style,
      }}
    >
      <div style={{ minWidth: 0, flex: "1 1 280px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {(backTo || onBack) && (
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={handleBack}
              aria-label={backLabel || t("common.back", { defaultValue: "Назад" })}
            >
              {backLabel || t("common.back", { defaultValue: "Назад" })}
            </Button>
          )}
          <Typography.Title
            level={3}
            style={{
              margin: 0,
              lineHeight: 1.25,
              wordBreak: "normal",
            }}
          >
            {title}
          </Typography.Title>
          {badge}
        </div>
        {subtitle && (
          <div
            style={{
              color: token.colorTextSecondary,
              fontSize: 13.5,
              marginTop: 6,
              lineHeight: 1.5,
            }}
          >
            {subtitle}
          </div>
        )}
      </div>

      {(onRefresh || actions) && (
        <Space wrap size={8} style={{ alignItems: "center", minWidth: 0 }}>
          {onRefresh && (
            <Button
              icon={<ReloadOutlined />}
              onClick={onRefresh}
              loading={refreshLoading}
              aria-label={t("common.refresh", { defaultValue: "Обновить" })}
            >
              {t("common.refresh", { defaultValue: "Обновить" })}
            </Button>
          )}
          {actions}
        </Space>
      )}
    </div>
  );
}
