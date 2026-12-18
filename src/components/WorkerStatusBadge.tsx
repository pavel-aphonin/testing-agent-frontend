import { useQuery } from "@tanstack/react-query";
import { Badge, Tooltip, Typography } from "antd";
import { useTranslation } from "react-i18next";

import { getWorkerStatus } from "@/api/worker";
import { useAuthStore } from "@/store/auth";

const COLORS = {
  connected: "#52c41a",
  stale: "#faad14",
  unknown: "#bfbfbf",
} as const;

const COPY = {
  ru: {
    labels: {
      connected: "Подключено",
      stale: "Связь потеряна",
      unknown: "Не подключено",
    },
    hints: {
      connected: "Агент-исполнитель активен — можно запускать исследования.",
      stale:
        "Агент-исполнитель не отправлял сигнал дольше 15 секунд. Возможно, выполняется тяжёлый шаг.",
      unknown:
        "Агент-исполнитель не подключён. Проверьте запуск службы исполнителя.",
    },
  },
  en: {
    labels: {
      connected: "Connected",
      stale: "Stale signal",
      unknown: "Disconnected",
    },
    hints: {
      connected: "Explorer worker is active and ready to execute runs.",
      stale:
        "Explorer worker has not sent a heartbeat for over 15 seconds. A heavy step may be in progress.",
      unknown:
        "Explorer worker is not connected. Verify that the worker service is running.",
    },
  },
} as const;

export function WorkerStatusBadge() {
  const { t, i18n } = useTranslation();
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const { data } = useQuery({
    queryKey: ["worker-status"],
    queryFn: getWorkerStatus,
    enabled: isAuthed,
    refetchInterval: 5000,
    staleTime: 0,
  });

  const state = data?.status ?? "unknown";
  const color = COLORS[state];
  const dict = isEn ? COPY.en : COPY.ru;
  const label = t(`workerStatus.labels.${state}`, {
    defaultValue: dict.labels[state],
  });
  const hint = t(`workerStatus.hints.${state}`, {
    defaultValue: dict.hints[state],
  });

  return (
    <Tooltip title={hint} placement="bottom">
      <Typography.Text
        type="secondary"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 12,
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        <Badge
          color={color}
          status={state === "connected" ? "processing" : "default"}
        />
        {label}
      </Typography.Text>
    </Tooltip>
  );
}
