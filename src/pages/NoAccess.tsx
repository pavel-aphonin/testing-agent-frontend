import { LockOutlined } from "@ant-design/icons";
import { Button, Result, Space, theme } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

/** Shown when the user navigates to a page they don't have permission for. */
export function NoAccess() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const { token } = theme.useToken();
  return (
    <Result
      status="403"
      icon={<LockOutlined style={{ color: token.colorPrimary }} />}
      title={t("noAccess.title")}
      subTitle={t("noAccess.subTitle")}
      extra={
        <Space wrap>
          <Button type="primary" onClick={() => nav("/dashboard")}>
            {t("noAccess.toDashboard")}
          </Button>
          <Button onClick={() => nav("/runs")}>{t("noAccess.toRuns")}</Button>
        </Space>
      }
    />
  );
}
