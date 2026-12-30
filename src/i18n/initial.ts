import { rememberLanguage, resolveInitialLang } from "./preference";
import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import { track1Translations } from "./tracks/track1";
import { round2CTranslations } from "./tracks/round2_c";

// Only mounting the signed-in app should require the rest of the dictionaries.
function publicText(lang: "en" | "ru") {
  return { auth: round2CTranslations[lang].auth, shell: track1Translations[lang].shell };
}
const initialLang = resolveInitialLang();

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: publicText("en") },
      ru: { translation: publicText("ru") },
    },
    lng: initialLang,
    fallbackLng: "ru",
    supportedLngs: ["en", "ru"],
    load: "languageOnly",
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage"],
      caches: ["localStorage"],
      lookupLocalStorage: "ta-language",
    },
  });

if (typeof document !== "undefined") {
  const syncHtmlLang = (lng?: string) => {
    const clean = (lng || i18n.resolvedLanguage || i18n.language || "ru").split("-")[0];
    const norm = clean === "en" ? "en" : "ru";
    document.documentElement.lang = norm;
    if (lng) rememberLanguage(norm);
  };
  syncHtmlLang();
  i18n.on("languageChanged", syncHtmlLang);
}

export default i18n;
