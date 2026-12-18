/**
 * Human-friendly formatters for mobile device models, OS runtimes,
 * application names, and run timing so regular users never see raw
 * SDK/CoreSimulator/AVD identifiers, Java package names, or timestamp noise.
 */

const ANDROID_API_TO_VERSION: Record<number, string> = {
  37: "17",
  36: "16",
  35: "15",
  34: "14",
  33: "13",
  32: "12L",
  31: "12",
  30: "11",
  29: "10",
  28: "9",
  27: "8.1",
  26: "8.0",
};

const BRAND_WORDS: Record<string, string> = {
  iphone: "iPhone",
  ipad: "iPad",
  ipod: "iPod",
  ios: "iOS",
  ipados: "iPadOS",
  tvos: "tvOS",
  watchos: "watchOS",
  visionos: "visionOS",
  macos: "macOS",
  pixel: "Pixel",
  galaxy: "Galaxy",
  nexus: "Nexus",
  oneplus: "OnePlus",
  xiaomi: "Xiaomi",
  redmi: "Redmi",
  poco: "POCO",
  huawei: "Huawei",
  honor: "Honor",
  xl: "XL",
  se: "SE",
  fe: "FE",
  xr: "XR",
  xs: "XS",
  hd: "HD",
  tv: "TV",
  "5g": "5G",
  "4g": "4G",
  pro: "Pro",
  max: "Max",
  ultra: "Ultra",
  plus: "Plus",
  mini: "Mini",
  fold: "Fold",
  flip: "Flip",
  air: "Air",
};

const GENERIC_AVD_PROFILES: Record<string, { ru: string; en: string }> = {
  small_phone: { ru: "Компактный смартфон", en: "Compact Phone" },
  medium_phone: { ru: "Смартфон Android", en: "Android Phone" },
  medium_tablet: { ru: "Планшет Android", en: "Android Tablet" },
  pixel_tablet: { ru: "Pixel Tablet", en: "Pixel Tablet" },
  pixel_fold: { ru: "Pixel Fold", en: "Pixel Fold" },
  automotive_1024p_landscape: { ru: "Экран автомобиля", en: "Automotive Display" },
};

const KNOWN_APPS: Record<string, { ru: string; en: string }> = {
  "com.android.settings": { ru: "Настройки Android", en: "Android Settings" },
  "com.apple.preferences": { ru: "Настройки iOS", en: "iOS Settings" },
  "com.android.chrome": { ru: "Google Chrome", en: "Google Chrome" },
  "com.apple.mobilesafari": { ru: "Safari", en: "Safari" },
  "com.android.vending": { ru: "Google Play", en: "Google Play" },
  "com.google.android.youtube": { ru: "YouTube", en: "YouTube" },
  "com.google.android.gm": { ru: "Gmail", en: "Gmail" },
  "com.kotlinconf.iosapp": { ru: "KotlinConf", en: "KotlinConf" },
  "org.jetbrains.kotlinconf": { ru: "KotlinConf", en: "KotlinConf" },
  "com.aweassist.app": { ru: "AWeassist", en: "AWeassist" },
};

const PACKAGE_NOISE_SEGMENTS = new Set([
  "com",
  "org",
  "net",
  "io",
  "ru",
  "dev",
  "me",
  "co",
  "uk",
  "de",
  "app",
  "apps",
  "ios",
  "iosapp",
  "android",
  "androidapp",
  "mobile",
  "client",
  "prod",
  "release",
  "debug",
  "stage",
  "staging",
  "test",
  "qa",
]);

function titleCaseDeviceTokens(tokens: string[]): string {
  return tokens
    .filter(Boolean)
    .map((tok) => {
      const lower = tok.toLowerCase();
      if (BRAND_WORDS[lower]) return BRAND_WORDS[lower];
      // e.g. "9a", "10a", "s25"
      if (/^\d+[a-z]$/.test(lower)) return lower;
      if (/^[a-z]\d+$/.test(lower)) return lower.toUpperCase();
      return tok.charAt(0).toUpperCase() + tok.slice(1);
    })
    .join(" ");
}

/**
 * Converts raw OS/runtime strings (`com.apple.CoreSimulator.SimRuntime.iOS-27-2`,
 * `system-images;android-36;google_apis_playstore;arm64-v8a`, `Android 16 (API 36)`)
 * into plain user-facing names (`iOS 27.2`, `Android 16`).
 */
export function humanizeOsVersion(raw: string | null | undefined): string {
  if (!raw) return "";
  const s = raw.trim();
  if (!s || s === "__PENDING__") return "";

  // 1. Android SDK system-image URI: `system-images;android-36;google_apis_playstore;arm64-v8a`
  const sysImgMatch = /(?:^|;)android-(\d+|[A-Za-z]+)(?:;|$)/i.exec(s);
  if (sysImgMatch) {
    const verToken = sysImgMatch[1];
    const apiNum = Number(verToken);
    if (Number.isFinite(apiNum) && ANDROID_API_TO_VERSION[apiNum]) {
      return `Android ${ANDROID_API_TO_VERSION[apiNum]}`;
    }
    if (Number.isFinite(apiNum)) {
      return `Android (${apiNum})`;
    }
    return `Android ${verToken}`;
  }

  // 2. Strip technical `(API 36)` or `API 36` suffixes: `"Android 16 (API 36)"` -> `"Android 16"`
  if (/^android\s+/i.test(s)) {
    const apiOnly = /^android\s+api\s*(\d+)$/i.exec(s);
    if (apiOnly) {
      const apiNum = Number(apiOnly[1]);
      return ANDROID_API_TO_VERSION[apiNum]
        ? `Android ${ANDROID_API_TO_VERSION[apiNum]}`
        : `Android ${apiNum}`;
    }
    return s.replace(/\s*\(\s*API\s*\d+[^)]*\)/gi, "").trim();
  }

  // 3. Apple CoreSimulator runtime: `com.apple.CoreSimulator.SimRuntime.iOS-27-2` or `iOS-27-2`
  const rtMatch =
    /^(?:com\.apple\.CoreSimulator\.SimRuntime\.)?([A-Za-z]+OS)-(\d+(?:-\d+)*)$/.exec(s);
  if (rtMatch) {
    return `${rtMatch[1]} ${rtMatch[2].replace(/-/g, ".")}`;
  }
  if (s.startsWith("com.apple.CoreSimulator.SimRuntime.")) {
    const rest = s.slice("com.apple.CoreSimulator.SimRuntime.".length);
    const dash = rest.indexOf("-");
    return dash > 0
      ? `${rest.slice(0, dash)} ${rest.slice(dash + 1).replace(/-/g, ".")}`
      : rest.replace(/-/g, ".");
  }

  return s;
}

/**
 * Converts raw simulator/AVD device model identifiers (`pixel_10_pro`,
 * `com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro-Max`, `emulator-5554`)
 * into clean product names (`Pixel 10 Pro`, `iPhone 17 Pro Max`).
 */
export function humanizeDeviceName(
  raw: string | null | undefined,
  isEn = false,
): string {
  if (!raw) return "";
  const s = raw.trim();
  if (!s || s === "__PENDING__") return "";

  // Ephemeral simulator UDID or temporary TA-* AVD name
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    return "";
  }
  if (/^(?:emulator-\d+|TA-[0-9a-f]+)$/i.test(s)) {
    return isEn ? "Android Emulator" : "Эмулятор Android";
  }

  if (s.startsWith("com.apple.CoreSimulator.SimDeviceType.")) {
    const rest = s.slice("com.apple.CoreSimulator.SimDeviceType.".length);
    return titleCaseDeviceTokens(rest.split(/[-_]+/));
  }

  const lower = s.toLowerCase();
  if (GENERIC_AVD_PROFILES[lower]) {
    return isEn ? GENERIC_AVD_PROFILES[lower].en : GENERIC_AVD_PROFILES[lower].ru;
  }

  // Snake_case or kebab-case identifier (e.g. `pixel_10_pro`, `iPhone-17-Pro`)
  if (/^[a-z0-9]+(?:[_-][a-z0-9]+)+$/i.test(s) && !s.includes(" ")) {
    return titleCaseDeviceTokens(s.split(/[_-]+/));
  }

  return s;
}

/**
 * Universal drop-in replacement for legacy `humanizeSimMeta` handling both
 * device model names and OS/runtime identifiers across iOS and Android.
 */
export function humanizeSimMeta(
  raw: string | null | undefined,
  isEn = false,
): string {
  if (!raw) return "";
  const s = raw.trim();
  if (!s || s === "__PENDING__") return "";

  if (
    s.includes("system-images;") ||
    s.includes("SimRuntime") ||
    /^(?:[A-Za-z]+OS)-\d/.test(s) ||
    /^android\b/i.test(s)
  ) {
    return humanizeOsVersion(s);
  }
  return humanizeDeviceName(s, isEn);
}

/**
 * Builds a clean, non-redundant human device + OS string such as
 * `"Pixel 10 Pro · Android 16"` or `"iPhone 17 Pro · iOS 27.2"`.
 */
export function formatHumanDeviceAndOs(opts: {
  deviceType?: string | null;
  osVersion?: string | null;
  deviceId?: string | null;
  platformLabel?: string | null;
  isEn?: boolean;
}): string {
  const isEn = Boolean(opts.isEn);
  const dev =
    humanizeDeviceName(opts.deviceType, isEn) ||
    humanizeDeviceName(opts.deviceId, isEn);
  const os = humanizeOsVersion(opts.osVersion);
  const parts = [dev, os].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return opts.platformLabel || "—";
}

/**
 * Resolves a friendly human application name from explicit app name, uploaded
 * `.app`/`.ipa`/`.apk` filename, or package/bundle identifier (`com.android.settings`
 * -> `"Настройки Android"`), keeping the raw bundle ID for an optional tooltip.
 */
export function humanizeAppDisplayName(opts: {
  bundleId?: string | null;
  appFilePath?: string | null;
  appName?: string | null;
  isEn?: boolean;
}): { title: string; technicalId: string | null } {
  const isEn = Boolean(opts.isEn);
  const rawBundle = (opts.bundleId ?? "").trim();

  if (opts.appName && opts.appName.trim()) {
    const clean = opts.appName.trim();
    return {
      title: clean,
      technicalId: rawBundle && rawBundle !== clean ? rawBundle : null,
    };
  }

  const lowerBundle = rawBundle.toLowerCase();
  if (lowerBundle && KNOWN_APPS[lowerBundle]) {
    return {
      title: isEn ? KNOWN_APPS[lowerBundle].en : KNOWN_APPS[lowerBundle].ru,
      technicalId: rawBundle,
    };
  }

  // Extract clean app stem from uploaded file path (e.g. `aweassist-17-0-latest/AWeassist.app` -> `AWeassist`)
  if (opts.appFilePath) {
    const fileName = opts.appFilePath.split("/").filter(Boolean).pop() ?? "";
    const stem = fileName.replace(/\.(?:app\.zip|app|ipa|apk|zip)$/i, "").trim();
    if (
      stem &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(stem) &&
      !/^(?:app|build|release|debug|universal)$/i.test(stem)
    ) {
      return {
        title: stem,
        technicalId: rawBundle && rawBundle !== stem ? rawBundle : null,
      };
    }
  }

  // Smart reverse-DNS humanization: `com.company.my_app_ios` -> `My App`
  if (rawBundle.includes(".")) {
    const segs = rawBundle
      .split(".")
      .map((x) => x.trim())
      .filter(Boolean);
    const meaningful = segs.filter((seg) => !PACKAGE_NOISE_SEGMENTS.has(seg.toLowerCase()));
    const chosen = meaningful[meaningful.length - 1] ?? segs[segs.length - 1];
    if (chosen) {
      const pretty = titleCaseDeviceTokens(chosen.split(/[_-]+/));
      return {
        title: pretty,
        technicalId: rawBundle,
      };
    }
  }

  return {
    title: rawBundle || "—",
    technicalId: null,
  };
}

/**
 * Formats a human-readable date & time without noisy seconds (`17 дек 2026 в 17:47`
 * in RU, `Dec 17, 2026 at 17:47` in EN).
 */
export function formatHumanDateTime(
  iso: string | null | undefined,
  isEn = false,
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";

  const time = d.toLocaleTimeString(isEn ? "en-US" : "ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  if (isEn) {
    const datePart = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return `${datePart} at ${time}`;
  }

  const datePart = d
    .toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/\s*г\.?$/i, "")
    .replace(/\.$/, "");
  return `${datePart} в ${time}`;
}

export function formatExactDateTimeTooltip(
  startedAt: string | null | undefined,
  finishedAt: string | null | undefined,
  isEn = false,
): string | undefined {
  const fmt = (iso: string | null | undefined) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString(isEn ? "en-US" : "ru-RU", { hour12: false });
  };
  const s = fmt(startedAt);
  const f = fmt(finishedAt);
  if (!s && !f) return undefined;
  const parts: string[] = [];
  if (s) parts.push(`${isEn ? "Started" : "Начало"}: ${s}`);
  if (f) parts.push(`${isEn ? "Finished" : "Завершение"}: ${f}`);
  return parts.join(" · ");
}

/**
 * Formats natural human run timing in a single compact phrase:
 * e.g. `"17 дек 2026 в 17:47 · 2 мин 33 сек"` / `"Dec 17, 2026 at 17:47 · 2 min 33 sec"`.
 */
export function formatHumanRunTiming(opts: {
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt?: string | null;
  isEn?: boolean;
}): { summary: string; tooltip?: string } {
  const isEn = Boolean(opts.isEn);
  const anchorIso = opts.startedAt || opts.createdAt || opts.finishedAt;
  const when = formatHumanDateTime(anchorIso, isEn);

  let durationPart = "";
  if (opts.startedAt && opts.finishedAt) {
    const ms = new Date(opts.finishedAt).getTime() - new Date(opts.startedAt).getTime();
    if (!Number.isNaN(ms) && ms >= 0) {
      const totalSec = Math.max(1, Math.round(ms / 1000));
      const min = Math.floor(totalSec / 60);
      const remSec = totalSec % 60;
      if (min < 1) {
        durationPart = isEn ? `${totalSec} sec` : `${totalSec} сек`;
      } else if (remSec === 0) {
        durationPart = isEn ? `${min} min` : `${min} мин`;
      } else {
        durationPart = isEn
          ? `${min} min ${remSec} sec`
          : `${min} мин ${remSec} сек`;
      }
    }
  }

  return {
    summary: durationPart ? `${when} · ${durationPart}` : when,
    tooltip: formatExactDateTimeTooltip(opts.startedAt, opts.finishedAt, isEn),
  };
}
