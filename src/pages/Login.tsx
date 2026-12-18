import { LockOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Form, Input, Space, Typography, theme } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { fetchMe, login } from "@/api/auth";
import { ThemeSwitcher } from "@/components/AppLayout";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MarkovLogo } from "@/components/MarkovLogo";
import { DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useAuthStore } from "@/store/auth";

interface LoginForm {
  email: string;
  password: string;
}

interface LocationState {
  from?: { pathname: string };
}

export function Login() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const branding = useBranding();
  const { token } = theme.useToken();

  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const isDefaultBrand =
    !branding.productName ||
    branding.productName === DEFAULT_BRANDING.productName ||
    branding.productName === "Марков" ||
    branding.productName === "Markov";
  const displayProductName = isDefaultBrand
    ? isEn
      ? t("auth.loginTitle", { defaultValue: "Markov" })
      : "Марков"
    : branding.productName;

  const onFinish = async (values: LoginForm) => {
    setError(null);
    setSubmitting(true);
    try {
      const tokenResp = await login(values.email, values.password);
      // Stash the token first so the next request picks it up via the interceptor.
      useAuthStore.setState({ token: tokenResp.access_token });
      const me = await fetchMe();
      setSession(tokenResp.access_token, me);
      const from = (location.state as LocationState | null)?.from?.pathname;
      navigate(from ?? "/dashboard", { replace: true });
    } catch (err: unknown) {
      const rawDetail =
        (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const codeOrText =
        typeof rawDetail === "string"
          ? rawDetail
          : rawDetail &&
            typeof rawDetail === "object" &&
            "message" in (rawDetail as Record<string, unknown>)
          ? String((rawDetail as { message: unknown }).message)
          : "";

      const humanByCode: Record<string, string> = {
        LOGIN_BAD_CREDENTIALS: t("auth.badCredentials", {
          defaultValue: isEn
            ? "Invalid email or password. Check keyboard layout and Caps Lock."
            : "Неверный email или пароль. Проверьте раскладку и Caps Lock.",
        }),
        LOGIN_USER_NOT_VERIFIED: t("auth.userNotVerified", {
          defaultValue: isEn
            ? "User account is not verified."
            : "Учётная запись не подтверждена.",
        }),
        REGISTER_USER_ALREADY_EXISTS: t("auth.userAlreadyExists", {
          defaultValue: isEn
            ? "A user with this email already exists."
            : "Пользователь с таким email уже существует.",
        }),
        UPDATE_USER_INVALID_PASSWORD: t("auth.invalidPassword", {
          defaultValue: isEn ? "Invalid password." : "Пароль не подходит.",
        }),
      };

      const friendly =
        humanByCode[codeOrText] ||
        (/^[A-Z_]+$/.test(codeOrText) ? t("auth.loginError") : codeOrText) ||
        t("auth.loginError");
      setError(friendly);
      useAuthStore.getState().logout();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "56px 16px 24px",
        boxSizing: "border-box",
        background: "transparent",
      }}
    >
      <div
        style={{
          position: "fixed",
          top: 14,
          right: 16,
          zIndex: 10,
        }}
      >
        <Space size={8} align="center">
          <LanguageSwitcher />
          <ThemeSwitcher />
        </Space>
      </div>

      <Card
        style={{
          width: 416,
          maxWidth: "calc(100vw - 32px)",
          borderTop: `3px solid ${token.colorPrimary}`,
          overflow: "hidden",
          boxShadow: token.boxShadowSecondary,
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <MarkovLogo
            size={64}
            durationSec={6}
            logoUrl={branding.logoUrl}
            logoBackUrl={branding.logoBackUrl}
          />
        </div>
        <Typography.Title level={3} style={{ textAlign: "center", marginBottom: 4 }}>
          {t("auth.loginHeading", {
            productName: displayProductName,
            defaultValue: isEn
              ? `Sign in to ${displayProductName}`
              : `Вход в «${displayProductName}»`,
          })}
        </Typography.Title>
        <Typography.Paragraph
          style={{
            textAlign: "center",
            marginBottom: 24,
            color: token.colorTextSecondary,
          }}
        >
          {t("auth.loginSubtitle")}
        </Typography.Paragraph>

        {error && (
          <Alert
            type="error"
            title={error}
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Form<LoginForm>
          name="login"
          layout="vertical"
          size="large"
          onFinish={onFinish}
          autoComplete="on"
        >
          <Form.Item
            name="email"
            label={t("login.emailLabel", {
              defaultValue: isEn ? "Email" : "Электронная почта",
            })}
            rules={[
              { required: true, message: t("auth.emailRequired") },
              { type: "email", message: t("auth.emailRequired") },
            ]}
          >
            <Input
              autoFocus
              aria-label={t("auth.emailAria", {
                defaultValue: isEn ? "Email address" : "Адрес электронной почты",
              })}
              prefix={<MailOutlined />}
              placeholder={t("auth.emailPlaceholder")}
              autoComplete="username"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label={t("login.passwordLabel", {
              defaultValue: isEn ? "Password" : "Пароль",
            })}
            rules={[{ required: true, message: t("auth.passwordRequired") }]}
          >
            <Input.Password
              aria-label={t("auth.passwordAria", {
                defaultValue: isEn ? "Password" : "Пароль",
              })}
              prefix={<LockOutlined />}
              placeholder={t("auth.passwordPlaceholder")}
              autoComplete="current-password"
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={submitting}
            >
              {t("auth.loginButton")}
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </main>
  );
}
