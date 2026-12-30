import { message, notification } from "antd";
import type { NotificationInstance } from "antd/es/notification/interface";
import i18next from "i18next";

/**
 * Global notification helpers (Ant Design v6 compatible: uses `title` instead
 * of deprecated `message`, offsets floating toasts below the 56px top bar,
 * localizes default fallback titles via i18n, and safely normalizes structured
 * FastAPI error payloads so they never crash React).
 */

try {
  notification.config({ top: 68 });
  message.config({ top: 68 });
} catch {
  // Ignore config errors in headless / non-DOM test environments
}

let instance: NotificationInstance | null = null;

export function setNotificationInstance(api: NotificationInstance | null): void {
  instance = api;
}

function defaultTitle(
  key: "success" | "error" | "warning" | "info",
  ruFallback: string,
): string {
  if (i18next.isInitialized) {
    return i18next.t(`notify.${key}`, { defaultValue: ruFallback });
  }
  return ruFallback;
}

export function normalizeNotifyText(
  value: unknown,
  fallbackText = defaultTitle("error", "Ошибка"),
): string {
  if (value === null || value === undefined) return fallbackText;
  if (typeof value === "string") return value.trim() || fallbackText;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          if (typeof obj.msg === "string") {
            const loc = Array.isArray(obj.loc)
              ? obj.loc.filter((x) => x !== "body").join(".")
              : "";
            return loc ? `${loc}: ${obj.msg}` : obj.msg;
          }
          if (typeof obj.message === "string") return obj.message;
        }
        return "";
      })
      .filter(Boolean);
    return parts.length > 0 ? parts.join("; ") : fallbackText;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.message === "string" && obj.message.trim()) return obj.message;
    if (typeof obj.detail === "string" && obj.detail.trim()) return obj.detail;
    if (obj.detail && typeof obj.detail === "object") {
      return normalizeNotifyText(obj.detail, fallbackText);
    }
    try {
      return JSON.stringify(value);
    } catch {
      return fallbackText;
    }
  }
  return fallbackText;
}

function fallback(
  level: "success" | "error" | "warning" | "info",
  title: string,
  description?: string,
  duration?: number,
): void {
  notification[level]({
    title,
    description,
    placement: level === "success" ? "top" : "topRight",
    duration,
  });
}

export const notify = {
  success(title: unknown, description?: unknown): void {
    const t = normalizeNotifyText(title, defaultTitle("success", "Успешно"));
    const d =
      description !== undefined
        ? normalizeNotifyText(description, "") || undefined
        : undefined;
    if (instance) {
      instance.success({ title: t, description: d, placement: "top", duration: 3, className: "mk-success-notice" });
    } else {
      fallback("success", t, d);
    }
  },
  error(title: unknown, description?: unknown): void {
    const t = normalizeNotifyText(title, defaultTitle("error", "Ошибка"));
    const d =
      description !== undefined
        ? normalizeNotifyText(description, "") || undefined
        : undefined;
    if (instance) {
      instance.error({
        title: t,
        description: d,
        placement: "topRight",
        duration: 6,
      });
    } else {
      fallback("error", t, d, 6);
    }
  },
  warning(title: unknown, description?: unknown): void {
    const t = normalizeNotifyText(title, defaultTitle("warning", "Внимание"));
    const d =
      description !== undefined
        ? normalizeNotifyText(description, "") || undefined
        : undefined;
    if (instance) {
      instance.warning({
        title: t,
        description: d,
        placement: "topRight",
        duration: 5,
      });
    } else {
      fallback("warning", t, d, 5);
    }
  },
  info(title: unknown, description?: unknown): void {
    const t = normalizeNotifyText(title, defaultTitle("info", "Информация"));
    const d =
      description !== undefined
        ? normalizeNotifyText(description, "") || undefined
        : undefined;
    if (instance) {
      instance.info({ title: t, description: d, placement: "topRight" });
    } else {
      fallback("info", t, d);
    }
  },
};
