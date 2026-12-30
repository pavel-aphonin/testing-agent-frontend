import { CheckOutlined, GlobalOutlined } from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Dropdown, theme as antdTheme } from "antd";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { rememberLanguage } from "@/i18n/preference";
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
      rememberLanguage(next);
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
  const { token } = antdTheme.useToken();
  const { isEn, currentLang, setLanguage } = useSwitchLanguage();
  const [open, setOpen] = useState(false);
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomLeft"
      open={open}
      onOpenChange={setOpen}
      autoFocus
      classNames={{ root: "mk-switch-menu mk-language-options" }}
      menu={{
        selectable: true,
        selectedKeys: [currentLang],
        items: (["ru", "en"] as const).map((lang) => ({
          key: lang,
          icon: lang === currentLang ? <CheckOutlined /> : <GlobalOutlined />,
          label: <span lang={lang}>{lang === "en" ? "English" : "Русский"}</span>,
          onClick: () => {
            setOpen(false);
            if (lang !== currentLang) void setLanguage(lang);
          },
        })),
      }}
    >
      <button
        type="button"
        className="ta-shell-btn mk-language-toggle"
        aria-label={isEn ? "Interface language, English" : "Язык интерфейса, русский"}
        aria-expanded={open}
        aria-haspopup="menu"
        style={{ gap: compact ? 4 : 6, paddingInline: compact ? 8 : 10 }}
      >
        <GlobalOutlined />
        <span>
          <span style={{ color: !isEn ? token.colorPrimary : undefined }}>RU</span>
          <span aria-hidden="true"> / </span>
          <span style={{ color: isEn ? token.colorPrimary : undefined }}>EN</span>
        </span>
      </button>
    </Dropdown>
  );
}
