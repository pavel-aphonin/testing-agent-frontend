import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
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
