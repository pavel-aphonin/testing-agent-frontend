import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import enBase from "./locales/en.json";
import ruBase from "./locales/ru.json";
import { round2BTranslations } from "./tracks/round2_b";
import { round2CTranslations } from "./tracks/round2_c";
import { round2DTranslations } from "./tracks/round2_d";
import { track1Translations } from "./tracks/track1";
import { track2Translations } from "./tracks/track2";
import { track3Translations } from "./tracks/track3";
import { track4Translations } from "./tracks/track4";
import { v016RunnersTranslations } from "./tracks/v016_runners";

type DictObj = Record<string, unknown>;

function deepMerge(target: DictObj, ...sources: DictObj[]): DictObj {
  const out: DictObj = { ...target };
  for (const src of sources) {
    if (!src || typeof src !== "object") continue;
    for (const [k, v] of Object.entries(src)) {
      const existing = out[k];
      if (
        v &&
        typeof v === "object" &&
        !Array.isArray(v) &&
        existing &&
        typeof existing === "object" &&
        !Array.isArray(existing)
      ) {
        out[k] = deepMerge(existing as DictObj, v as DictObj);
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

const ru = deepMerge(
  ruBase as DictObj,
  track1Translations.ru as DictObj,
  track2Translations.ru as DictObj,
  track3Translations.ru as DictObj,
  track4Translations.ru as DictObj,
  round2BTranslations.ru as DictObj,
  round2CTranslations.ru as DictObj,
  round2DTranslations.ru as DictObj,
  v016RunnersTranslations.ru as DictObj,
);

const en = deepMerge(
  enBase as DictObj,
  track1Translations.en as DictObj,
  track2Translations.en as DictObj,
  track3Translations.en as DictObj,
  track4Translations.en as DictObj,
  round2BTranslations.en as DictObj,
  round2CTranslations.en as DictObj,
  round2DTranslations.en as DictObj,
  v016RunnersTranslations.en as DictObj,
);

function resolveInitialLang(): "en" | "ru" {
  try {
    const saved = localStorage.getItem("ta-language");
    if (localStorage.getItem("ta-language-explicit") && (saved === "en" || saved === "ru")) {
      return saved;
    }
    if (!localStorage.getItem("ta-language-explicit")) {
      localStorage.setItem("ta-language", "ru");
    }
  } catch {
    /* ignore storage errors */
  }
  return "ru";
}

const initialLang = resolveInitialLang();

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      ru: { translation: ru },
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
    try {
      if (lng) {
        localStorage.setItem("ta-language", norm);
        localStorage.setItem("ta-language-explicit", "1");
      }
    } catch {
      /* ignore storage errors */
    }
  };
  syncHtmlLang();
  i18n.on("languageChanged", syncHtmlLang);
}

export default i18n;
