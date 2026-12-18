import { GlobalOutlined } from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Tooltip, theme as antdTheme } from "antd";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { updateMySettings } from "@/api/settings";
import { useAuthStore } from "@/store/auth";

const LOCALIZED_QUERY_KEYS: readonly (readonly string[])[] = [
  ["help"],
  ["help-sections"],
  ["help-articles"],
  ["help-popular"],
  ["help-article"],
  ["release-notes"],
  ["release-note"],
  ["whats-new-list"],
  ["whats-new-unread"],
  ["dashboards"],
  ["dashboard"],
  ["widget-templates"],
  ["widget-packages"],
  ["reference"],
  ["ref"],
  ["roles"],
  ["perm-registry"],
  ["notification-types"],
  ["notifications"],
  ["system-prompts"],
  ["scenario-shapes"],
];

export function useSwitchLanguage() {
  const { i18n } = useTranslation();
  const qc = useQueryClient();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");

  const setLanguage = useCallback(
    async (next: "ru" | "en") => {
      try {
        localStorage.setItem("ta-language", next);
        localStorage.setItem("ta-language-explicit", "1");
      } catch {
        /* ignore storage quota errors */
      }
      if (typeof document !== "undefined") {
        document.documentElement.lang = next;
      }

      await i18n.changeLanguage(next);

      for (const key of LOCALIZED_QUERY_KEYS) {
        void qc.invalidateQueries({ queryKey: [...key] });
      }

      const canEditSettings = Boolean(
        token &&
          user &&
          (user.is_superuser ||
            (Array.isArray(user.permissions) &&
              user.permissions.includes("settings.edit"))),
      );

      if (canEditSettings) {
        updateMySettings({ language: next })
          .then(() => {
            void qc.invalidateQueries({ queryKey: ["my-settings"] });
          })
          .catch(() => {
            /* silent for roles without settings.edit */
          });
      }
    },
    [i18n, qc, token, user],
  );

  const toggleLanguage = useCallback(() => {
    const next: "ru" | "en" = isEn ? "ru" : "en";
    void setLanguage(next);
  }, [isEn, setLanguage]);

  return { isEn, currentLang: isEn ? ("en" as const) : ("ru" as const), setLanguage, toggleLanguage };
}

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const { isEn, toggleLanguage } = useSwitchLanguage();

  const tooltipTitle = isEn
    ? t("shell.language.switchToRu", {
        defaultValue: "Switch language to Russian (RU)",
      })
    : t("shell.language.switchToEn", {
        defaultValue: "Переключить язык на английский (EN)",
      });

  const ariaLabel = t("shell.language.currentAria", {
    defaultValue: isEn
      ? "Interface language: English. Click to switch to Russian"
      : "Язык интерфейса: Русский. Нажмите для переключения на English",
  });

  return (
    <Tooltip title={tooltipTitle} placement="bottom">
      <button
        type="button"
        className="ta-shell-btn"
        onClick={toggleLanguage}
        aria-label={ariaLabel}
        style={{
          color: token.colorTextSecondary,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.02em",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 4 : 6,
          padding: compact ? "4px 8px" : "4px 10px",
          minHeight: 32,
          minWidth: 36,
          borderRadius: 999,
          border: `1px solid ${token.colorBorderSecondary}`,
          background: token.colorFillQuaternary,
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          flexShrink: 0,
          cursor: "pointer",
          transition: "border-color 0.15s, color 0.15s, background 0.15s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = token.colorPrimary;
          e.currentTarget.style.color = token.colorPrimary;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = token.colorBorderSecondary;
          e.currentTarget.style.color = token.colorTextSecondary;
        }}
      >
        <GlobalOutlined style={{ fontSize: 13 }} />
        <span>
          <span
            style={{
              color: !isEn ? token.colorPrimary : token.colorTextTertiary,
              fontWeight: !isEn ? 700 : 500,
            }}
          >
            RU
          </span>
          <span style={{ color: token.colorTextQuaternary, margin: "0 3px" }}>/</span>
          <span
            style={{
              color: isEn ? token.colorPrimary : token.colorTextTertiary,
              fontWeight: isEn ? 700 : 500,
            }}
          >
            EN
          </span>
        </span>
      </button>
    </Tooltip>
  );
}
