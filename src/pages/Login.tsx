import { ArrowLeftOutlined, LockOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Input, theme } from "antd";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { fetchMe, login } from "@/api/auth";
import { ThemeSwitcher } from "@/components/AppLayout";
import { useSwitchLanguage } from "@/components/LanguageSwitcher";
import { MarkovLogo } from "@/components/MarkovLogo";
import { DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useAuthStore } from "@/store/auth";
import { resolveLandingHref, withPreferences } from "@/utils/domainRouting";
import { useThemeStore } from "@/store/theme";
import { Orbit } from "./landing/Orbit";
import { Stars } from "./landing/Stars";
import { asset } from "./landing/art";
import { content } from "./landing/content";
import { Copyright } from "./landing/Copyright";
import { useKeyboardViewport } from "./landing/useKeyboardViewport";
import "./landing/landing.css";
import "./login.css";

interface LoginForm {
  email: string;
  password: string;
}

interface LocationState {
  from?: { pathname: string };
}

export function Login() {
  const { t } = useTranslation();
  const page = useRef<HTMLElement>(null);
  useKeyboardViewport(page);
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const branding = useBranding();
  const { token } = theme.useToken();

  const { currentLang, isEn, toggleLanguage } = useSwitchLanguage();
  const mode = useThemeStore(s => s.mode);
  const palette = useThemeStore(s => s.resolved);
  const home = withPreferences(resolveLandingHref().href, currentLang, mode);
  const copy = content[currentLang];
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
    if (submitting) return;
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
    <main ref={page} className={"landing login-page " + palette} lang={currentLang}>
      <div className="login-sky" aria-hidden="true">
        {(["Light", "Light1", "Light2"] as const).map(key =>
          <img key={key} src={asset(palette, key)} alt="" />)}
        <Orbit theme={palette} />
        <Orbit theme={palette} outer />
      </div>
      {palette === "dark" && <Stars />}
      <header className="lp-width">
        <a href={home} className="login-back">
          <ArrowLeftOutlined />{isEn ? "Overview" : "О платформе"}
        </a>
        <div className="ta-login-toolbar">
          <button onClick={toggleLanguage} aria-label={isEn ? "Русский" : "English"}>
            {isEn ? "RU" : "EN"}
          </button>
          <ThemeSwitcher compact />
        </div>
      </header>
      <section className="login-panel">
        <MarkovLogo size={52} durationSec={6} logoUrl={branding.logoUrl} logoBackUrl={branding.logoBackUrl} />
        <h1>
          {t("auth.loginHeading", { productName: displayProductName,
            defaultValue: isEn ? `Sign in to ${displayProductName}` : `Вход в «${displayProductName}»`,
          })}
        </h1>
        {error && (
          <Alert
            type="error"
            title={error}
            showIcon
            style={{ marginBottom: 18, borderRadius: 10 }}
          />
        )}

        <Form<LoginForm>
          name="login"
          className="ta-login-form"
          layout="vertical"
          size="large"
          requiredMark={false}
          onFinish={onFinish}
          noValidate
          scrollToFirstError={{ focus: true }}
          autoComplete="on"
        >
          <Form.Item
            name="email"
            style={{ marginBottom: 16 }}
            label={t("login.emailLabel", {
              defaultValue: isEn ? "Email" : "Электронная почта",
            })}
            rules={[
              { required: true, message: t("auth.emailRequired") },
              { type: "email", message: isEn ? "Enter a valid email address." : "Проверьте адрес почты." },
            ]}
          >
            <Input
              type="email"
              inputMode="email"
              autoCapitalize="none"
              aria-label={t("auth.emailAria", {
                defaultValue: isEn ? "Email address" : "Адрес электронной почты",
              })}
              prefix={<MailOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder={t("auth.emailPlaceholder")}
              autoComplete="username"
            />
          </Form.Item>

          <Form.Item
            name="password"
            style={{ marginBottom: 22 }}
            label={t("login.passwordLabel", {
              defaultValue: isEn ? "Password" : "Пароль",
            })}
            rules={[{ required: true, message: t("auth.passwordRequired") }]}
          >
            <Input.Password
              aria-label={t("auth.passwordAria", {
                defaultValue: isEn ? "Password" : "Пароль",
              })}
              prefix={<LockOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder={t("auth.passwordPlaceholder")}
              enterKeyHint="go"
              autoComplete="current-password"
            />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={submitting}
              className="pill primary"
            >
              {t("auth.loginButton")}
            </Button>
          </Form.Item>
        </Form>
        <div className="login-access">
          <p>{isEn ? "New accounts are by invitation only." : "Регистрация только по приглашению."}</p>
          <a href={home + "#access"}>{copy.request}<img alt="" width="17" src={asset(palette, "Arr2")} /></a>
        </div>
      </section>
      <Copyright en={isEn} />
    </main>
  );
}
