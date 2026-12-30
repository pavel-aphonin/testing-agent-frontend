import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { RunStatus } from "@/types";
import "./runs.css";

export function useRunCopy() {
  const { i18n } = useTranslation();
  const en = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  return (ru: string, english: string) => (en ? english : ru);
}

export function RunStatusPill({
  status,
  children,
}: {
  status: RunStatus | string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const tr = useRunCopy();
  const color =
    status === "completed" || status === "connected"
      ? "good"
      : status === "failed" || status === "cancelled"
        ? "bad"
        : status === "pending" || status === "queued" || status === "connecting"
          ? "waiting"
          : "active";
  return (
    <span className={"mk-pill mk-" + color}>
      {children ??
        (status === "running"
          ? tr("Запущен", "Running")
          : t("runStatus." + status, { defaultValue: status }))}
    </span>
  );
}

export function clockDuration(start?: string | null, end?: string | null) {
  if (!start || !end) return "—";
  const sec = Math.floor((Date.parse(end) - Date.parse(start)) / 1000);
  if (!Number.isFinite(sec) || sec < 0) return "—";
  const pair = (n: number) => String(n).padStart(2, "0");
  return (
    (sec >= 3600 ? Math.floor(sec / 3600) + ":" : "") +
    pair(Math.floor(sec / 60) % 60) +
    ":" +
    pair(sec % 60)
  );
}
export function RunClock({
  compact = false,
  start,
  end,
  active,
}: {
  start?: string | null;
  end?: string | null;
  active: boolean;
  compact?: boolean;
}) {
  const [now, tick] = useState(() => new Date().toISOString());
  useEffect(() => {
    if (!active || !start || end) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) tick(new Date().toISOString());
    }, 1000);
    return () => clearInterval(timer);
  }, [active, start, end]);
  const duration = clockDuration(start, end || (active ? now : null));
  return <>{compact ? duration.replace(/^0(?=\d:)/, "") : duration}</>;
}

export function RunMetric({
  name,
  icon,
  children,
}: {
  name: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mk-metric">
      <div>
        {name}
        {icon}
      </div>
      <strong>{children}</strong>
    </div>
  );
}
