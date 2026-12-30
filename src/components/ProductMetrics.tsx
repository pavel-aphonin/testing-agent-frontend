import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Segmented, Space, Table, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { apiClient } from "@/api/client";

type Counter = {
  source: "web" | "api";
  event: string;
  outcome: "observed" | "ok" | "denied" | "limited" | "rejected" | "error";
  latency: string;
  total: number;
};
type Summary = { enabled: boolean; since_utc: string; counts: Counter[] };

const names: Record<string, [string, string]> = {
  landing_viewed: ["Просмотр сайта", "Landing page viewed"],
  login_clicked: ["Переход ко входу", "Sign-in link clicked"],
  access_opened: ["Открытие заявки на доступ", "Access form opened"],
  agent_download_clicked: ["Нажатие «Скачать агент»", "Agent download clicked"],
  boot_slow: ["Загрузка дольше 8 с", "Startup over 8s"],
  boot_failed: ["Ошибка загрузки", "Startup failed"],
  boot_retry: ["Повтор загрузки", "Startup retried"],
  login_viewed: ["Просмотр формы входа", "Sign-in form viewed"],
  login_submitted: ["Отправка формы", "Sign-in submitted"],
  login_succeeded: ["Успешный вход", "Signed in"],
  login_failed: ["Ошибка входа", "Sign-in failed"],
  login_offline: ["Вход без связи с сервером", "Sign-in connection lost"],
  dashboard_viewed: ["Просмотр дашборда", "Dashboard viewed"],
  run_form_opened: ["Открытие формы запуска", "Run form opened"],
  local_build_selected: ["Выбор локальной сборки", "Local build selected"],
  run_submitted: ["Отправка формы запуска", "Run submitted"],
  demo_limit_reached: ["Достигнут лимит демо", "Demo limit reached"],
  agent_wake_failed: ["Ошибка подключения к агенту", "Agent wake failed"],
  results_viewed: ["Просмотр результатов", "Results viewed"],
  export_clicked: ["Открытие экспорта", "Export opened"],
  login: ["Авторизация", "Authentication"],
  branding_fetched: ["Загрузка оформления", "Branding request"],
  access_request: ["Запрос доступа", "Access request"],
  feedback: ["Обращение в поддержку", "Support request"],
  pairing_key_created: ["Создание ключа привязки", "Create pairing key"],
  runner_removed: ["Отключение компьютера", "Disconnect computer"],
  run_created: ["Создание запуска", "Create run"],
  run_running: ["Запуск начат", "Run started"],
  run_completed: ["Запуск завершён", "Run completed"],
  run_failed: ["Запуск завершён с ошибкой", "Run failed"],
  run_cancel_requested: ["Запрос отмены", "Cancel request"],
  run_cancelled: ["Запуск отменён", "Run cancelled"],
  results_fetched: ["Запрос результатов", "Results request"],
  byok_role_assigned: ["Назначение модели", "Assign model"],
  byok_key_linked: ["Привязка личного ключа", "Link API key"],
  byok_key_removed: ["Отвязка личного ключа", "Unlink API key"],
  byok_policy_changed: ["Изменение правил доступа", "Change API key policy"],
};

export default function ProductMetrics() {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const [days, setDays] = useState(7);
  const summary = useQuery({
    queryKey: ["product-metrics", days],
    queryFn: async ({ signal }) => (await apiClient.get<Summary>("/api/telemetry/summary", {
      params: { days }, signal,
    })).data,
    gcTime: 0, retry: false,
  });
  const rows = (source: Counter["source"]) => {
    const counters = summary.data?.counts.filter(row => row.source === source) ?? [];
    return Object.entries(names).flatMap(([key, labels]) => {
      const matching = counters.filter(row => row.event === key);
      if (!matching.length) return [];
      const sum = (filter: (row: Counter) => boolean) =>
        matching.reduce((n, row) => n + (filter(row) ? row.total : 0), 0);
      const request = matching.some(row => row.latency !== "none");
      return [{
        key, name: labels[en ? 1 : 0], total: sum(() => true),
        ok: request ? sum(row => row.outcome === "ok") : "—",
        rejected: request ? sum(row => ["denied", "limited", "rejected"].includes(row.outcome)) : "—",
        errors: request ? sum(row => row.outcome === "error") : "—",
        slow: request ? sum(row => ["lt_8000", "lt_15000", "gte_15000"].includes(row.latency)) : "—",
      }];
    });
  };
  const common = [
    {title: en ? "Event" : "Событие", dataIndex: "name"},
    {title: en ? "Total" : "Всего", dataIndex: "total", align: "right" as const, width: 86},
  ];
  const server = [...common, ...[
    ["ok", "Успешно", "Success"], ["rejected", "Отклонено", "Rejected"],
    ["errors", "Ошибки", "Errors"], ["slow", "От 3 с", "≥ 3s"],
  ].map(([dataIndex, ru, eng]) => ({dataIndex, title: en ? eng : ru, align: "right" as const, width: 112}))];
  return <Space direction="vertical" size="middle" style={{display:"flex", minWidth:0}}>
    <Space wrap>
      <Segmented value={days} onChange={setDays} options={[
        {value:1, label:en ? "Today" : "Сегодня"}, {value:7, label:en ? "7 days" : "7 дней"},
        {value:30, label:en ? "30 days" : "30 дней"},
      ]}/>
      <Button loading={summary.isFetching} icon={<ReloadOutlined />} onClick={() => void summary.refetch()}>
        {en ? "Refresh" : "Обновить"}
      </Button>
    </Space>
    {summary.isError ? <Alert type="error" showIcon title={en ? "Could not load metrics" : "Не удалось загрузить показатели"}/> :
      <>
        {summary.data && !summary.data.enabled && <Alert type="info" showIcon title={en ? "Collection is disabled" : "Сбор событий отключён"}/>}
        <Typography.Text type="secondary">
          {en ? "Event totals by UTC day. Repeat actions count each time. Browsers may block reporting."
            : "События за календарные дни по UTC. Повторные действия учитываются каждый раз. Браузер может блокировать отправку."}
        </Typography.Text>
        <Card title={en ? "Interface" : "Интерфейс"}>
          <Table size="small" loading={summary.isPending} pagination={false} columns={common} dataSource={rows("web")}/>
        </Card>
        <Card title={en ? "Server" : "Сервер"}>
          <Table size="small" loading={summary.isPending} pagination={false} columns={server} dataSource={rows("api")} scroll={{x:780}}/>
          <Typography.Text type="secondary">
            {en ? "Response statistics apply to requests only. Slow requests also count in their outcome column."
              : "Статистика ответов приведена только для запросов. Медленные запросы также учтены в столбцах с результатом."}
          </Typography.Text>
        </Card>
      </>}
  </Space>;
}
