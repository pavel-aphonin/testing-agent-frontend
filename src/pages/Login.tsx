import { measure, track, useView } from "@/observability/product";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CloseOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  InfoCircleOutlined,
  LoadingOutlined,
  LockOutlined,
  MailOutlined,
} from "@ant-design/icons";
import { isAxiosError } from "axios";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { fetchMe, login } from "@/api/auth";
import { useSwitchLanguage } from "@/hooks/useSwitchLanguage";
import type { ReactNode } from "react";
import { MarkovLogo } from "@/components/MarkovLogo";
import { DEFAULT_BRANDING, useBranding } from "@/hooks/useBranding";
import { useAuthStore } from "@/store/auth";
import { resolveLandingHref, withPreferences } from "@/utils/domainRouting";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { useThemeStore } from "@/store/theme";
import { Access } from "./landing/Access";
import { Stars } from "./landing/Stars";
import { content } from "./landing/content";
import { Copyright } from "./landing/Copyright";
import { useKeyboardViewport } from "./landing/useKeyboardViewport";
import "./landing/landing.css";
import "./login.css";
import "./workspace-status.css";

interface LocationState {
  from?: { pathname: string; search?: string; hash?: string };
}

const notices = {
  invalid: ["Проверьте адрес электронной почты.", "Check your email address."],
  password: ["Введите пароль.", "Enter your password."],
  denied: [
    "Неверная почта или пароль. Попробуйте ещё раз.",
    "Incorrect email or password. Try again.",
  ],
  unverified: [
    "Учётная запись не подтверждена.",
    "Your account hasn’t been verified.",
  ],
  offline: [
    "Нет связи с сервером. Повторите вход позже.",
    "Can’t reach the server. Try signing in later.",
  ],
  limited: [
    "Слишком много попыток. Повторите вход позже.",
    "Too many attempts. Try signing in later.",
  ],
  expired: [
    "Сессия завершена. Войдите ещё раз.",
    "Your session has expired. Sign in again.",
  ],
  failed: [
    "Не удалось войти. Попробуйте ещё раз.",
    "Couldn’t sign in. Try again.",
  ],
} as const;
type Notice = keyof typeof notices;

function loginError(error: unknown): Notice {
  if (!isAxiosError(error)) return "failed";
  const status = error.response?.status;
  if (!status || status >= 500) return "offline";
  if (status === 429) return "limited";
  const detail = error.response?.data?.detail;
  const code = typeof detail === "string" ? detail : detail?.message;
  if (code === "LOGIN_USER_NOT_VERIFIED") return "unverified";
  if (code === "LOGIN_BAD_CREDENTIALS" || status === 401 || status === 403)
    return "denied";
  return "failed";
}

export function Login({ themeControl, expiredControls }: { themeControl: ReactNode; expiredControls?: ReactNode }) {
  const { t } = useTranslation();
  const page = useRef<HTMLElement>(null);
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const request = useRef<HTMLButtonElement>(null);
  const submittingRef = useRef(false);
  useKeyboardViewport(page);
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const [notice, setNotice] = useState<Notice | null>(() =>
    new URLSearchParams(location.search).get("expired") === "1"
      ? "expired"
      : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [visible, show] = useState(false);
  const access = location.hash === "#access";
  useView("login_viewed", !access);
  useView("access_opened", access);
  const branding = useBranding();
  const { currentLang, isEn, toggleLanguage } = useSwitchLanguage();
  const mode = useThemeStore((s) => s.mode);
  const palette = useResolvedTheme();
  const home = withPreferences(resolveLandingHref().href, currentLang, mode);
  const copy = content[currentLang];
  const isDefaultBrand =
    !branding.productName ||
    branding.productName === DEFAULT_BRANDING.productName ||
    branding.productName === "Марков" ||
    branding.productName === "Markov";
  const displayProductName = isDefaultBrand
    ? isEn
      ? "Markov"
      : "Марков"
    : branding.productName;
  function closeRequest() {
    if (location.state?.openedFromLogin) navigate(-1);
    else
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: location.state },
      );
  }
  const invitation = useRef<HTMLDialogElement>(null);
  const restoreRequestFocus = useRef(false);
  useLayoutEffect(() => {
    const dialog = invitation.current;
    if (!access) {
      if (restoreRequestFocus.current) request.current?.focus();
      restoreRequestFocus.current = false;
      return;
    }
    if (!dialog) return;
    restoreRequestFocus.current = true;
    // Never reveal a previously visible password behind a deep-linked dialog.
    show(false);
    dialog.showModal();
    return () => dialog.close();
  }, [access]);

  async function onFinish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || !email.current || !password.current) return;
    const address = email.current.value.trim();
    if (
      !email.current.validity.valid ||
      !address.split("@")[1]?.includes(".")
    ) {
      setNotice("invalid");
      email.current.focus();
      return;
    }
    if (!password.current.value) {
      setNotice("password");
      password.current.focus();
      return;
    }
    const submittedAt = performance.now();
    track("login_submitted");
    submittingRef.current = true;
    setNotice(null);
    setSubmitting(true);
    show(false);
    // Bound both requests together, including a stalled WebView connection.
    const controller = new AbortController();
    const deadline = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const tokenResp = await login(address, password.current.value, controller.signal);
      // fetchMe uses the shared client's Authorization interceptor.
      useAuthStore.setState({ token: tokenResp.access_token });
      const me = await fetchMe(controller.signal);
      setSession(tokenResp.access_token, me);
      track("login_succeeded");
      const from = (location.state as LocationState | null)?.from;
      navigate(
        from?.pathname?.startsWith("/") &&
          !from.pathname.startsWith("//") &&
          from.pathname !== "/login"
          ? { pathname: from.pathname, search: from.search, hash: from.hash }
          : "/dashboard",
        { replace: true },
      );
    } catch (error) {
      const reason = controller.signal.aborted ? "offline" : loginError(error);
      track(reason === "offline" ? "login_offline" : "login_failed");
      setNotice(reason);
      useAuthStore.getState().logout();
    } finally {
      measure("login_ms", performance.now() - submittedAt);
      window.clearTimeout(deadline);
      submittingRef.current = false;
      setSubmitting(false);
    }
  }
  if (notice === "expired") {
    // The previous account and its workspace must never be mounted on this route.
    return (
      <main className="mk-expired" lang={currentLang}>
        <div className="mk-expired-brand"><MarkovLogo size={26} />{displayProductName}</div>
        <header>{expiredControls}</header>
        <section className="mk-workspace-status" role="status">
          <span className="mk-access-icon"><LockOutlined /></span>
          <h1>{isEn ? "Session ended" : "Сессия завершена"}</h1>
          <p>{isEn ? "Sign in again to continue." : "Повторите вход для продолжения работы."}</p>
          <button className="mk-sign-in-again" type="button" onClick={() => {
            setNotice(null);
            navigate("/login", { replace: true });
          }}>
            {isEn ? "Sign in" : "Войти"}
          </button>
        </section>
      </main>
    );
  }
  return (
    <main
      ref={page}
      className={"landing login-page " + palette}
      lang={currentLang}
    >
      <div className="login-sky" aria-hidden="true" />
      {palette === "dark" && <Stars />}
      <header className="lp-width">
        <a href={home} className="login-back">
          <ArrowLeftOutlined />
          {isEn ? "Overview" : "О платформе"}
        </a>
        <div className="ta-login-toolbar">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={isEn ? "Русский" : "English"}
          >
            {isEn ? "RU" : "EN"}
          </button>
          {themeControl}
        </div>
      </header>
      {access && (
        <dialog
          ref={invitation}
          className="login-request lp-panel"
          aria-labelledby="lp-title"
          onCancel={(event) => {
            event.preventDefault();
            closeRequest();
          }}
        >
          <button
            type="button"
            className="lp-close"
            aria-label={isEn ? "Close" : "Закрыть"}
            onClick={closeRequest}
          >
            <CloseOutlined />
          </button>
          <Access
            copy={{
              ...copy,
              form: {
                ...copy.form,
                intro: isEn
                  ? "Enter your work email to request an invitation to " +
                    displayProductName +
                    "."
                  : "Оставьте рабочую почту для приглашения в «" +
                    displayProductName +
                    "».",
              },
            }}
            en={isEn}
            theme={palette}
            close={closeRequest}
          />
        </dialog>
      )}
      <section
        className="login-panel"
        aria-labelledby="login-heading"
      >
        <MarkovLogo
          size={52}
          durationSec={6}
          logoUrl={branding.logoUrl}
          logoBackUrl={branding.logoBackUrl}
        />
        <h1 id="login-heading">
          {t("auth.loginHeading", { productName: displayProductName })}
        </h1>
        {notice && (
          <div
            role="alert"
            id="login-notice"
            className={
              "login-notice error"
            }
          >
            <InfoCircleOutlined />
            {notices[notice][isEn ? 1 : 0]}
          </div>
        )}
        <form
          method="post"
          name="login"
          className="ta-login-form"
          noValidate
          onSubmit={onFinish}
          autoComplete="on"
          aria-busy={submitting}
          onInput={() => setNotice(null)}
        >
          <label htmlFor="login_email">
            {isEn ? "Email" : "Электронная почта"}
          </label>
          <div className="login-field">
            <MailOutlined />
            <input
              id="login_email"
              ref={email}
              name="email"
              inputMode="email"
              type="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              autoComplete="username"
              placeholder={isEn ? "you@company.com" : "you@company.ru"}
              required
              readOnly={submitting}
              aria-invalid={notice === "invalid"}
              aria-describedby={
                notice === "invalid" ? "login-notice" : undefined
              }
            />
          </div>
          <label htmlFor="login_password">{isEn ? "Password" : "Пароль"}</label>
          <div className="login-field">
            <LockOutlined />
            <input
              id="login_password"
              ref={password}
              name="password"
              type={visible ? "text" : "password"}
              enterKeyHint="go"
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="current-password"
              placeholder={isEn ? "Enter password" : "Введите пароль"}
              required
              readOnly={submitting}
              aria-invalid={notice === "password"}
              aria-describedby={
                notice === "password" ? "login-notice" : undefined
              }
            />
            <button
              type="button"
              className="login-eye"
              disabled={submitting}
              aria-controls="login_password"
              aria-label={
                visible
                  ? isEn
                    ? "Hide password"
                    : "Скрыть пароль"
                  : isEn
                    ? "Show password"
                    : "Показать пароль"
              }
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => show((v) => !v)}
            >
              {visible ? <EyeOutlined /> : <EyeInvisibleOutlined />}
            </button>
          </div>
          <button
            className="pill primary"
            type="submit"
            disabled={submitting}
            aria-live="polite"
          >
            {submitting ? (
              <>
                <LoadingOutlined />
                {isEn ? "Signing in…" : "Входим…"}
              </>
            ) : notice === "invalid" ? (
              isEn ? (
                "Correct email"
              ) : (
                "Исправить адрес"
              )
            ) : (
              t("auth.loginButton")
            )}
          </button>
        </form>
        <div className="login-access">
          <p>
            {isEn
              ? "Registration is by invitation only."
              : "Регистрация только по приглашению."}
          </p>
          <button
            ref={request}
            type="button"
            disabled={submitting}
            onClick={() => {
              show(false);
              navigate(
                {
                  pathname: location.pathname,
                  search: location.search,
                  hash: "#access",
                },
                { state: { ...location.state, openedFromLogin: true } },
              );
            }}
          >
            {copy.request}
            <ArrowRightOutlined />
          </button>
        </div>
      </section>
      <Copyright en={isEn} />
    </main>
  );
}
