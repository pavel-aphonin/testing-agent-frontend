import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Input, Space, Table, Typography, Skeleton } from "antd";
import {
  InboxOutlined,
  PlayCircleOutlined,
  LinkOutlined,
} from "@ant-design/icons";
import { useState } from "react";
import { getPromoCounts } from "@/api/help";

type Counts = {
  source: string;
  language: string;
  a: number;
  b: number;
  qr: number;
};
const day = 86_400_000;
const dateUTC = (daysAgo: number) =>
  new Date(Date.now() - daysAgo * day).toISOString().slice(0, 10);

export function PromoRequests({ en }: { en: boolean }) {
  const [details, setDetails] = useState(false);
  const [start, setStart] = useState(() => dateUTC(29));
  const [end, setEnd] = useState(() => dateUTC(0));
  const span = (Date.parse(end) - Date.parse(start)) / day;
  const valid = span >= 0 && span < 366;
  const query = useQuery({
    queryKey: ["promo-requests", start, end],
    queryFn: () => getPromoCounts(start, end),
    enabled: valid,
    refetchOnMount: "always",
  });

  const groups = new Map<string, Counts>();
  for (const item of query.data ?? []) {
    const [language, channel] = item.content.split("-");
    if (channel !== "a" && channel !== "b" && channel !== "qr") continue;
    const key = item.source + "/" + language;
    const row = groups.get(key) ?? {
      source: item.source,
      language,
      a: 0,
      b: 0,
      qr: 0,
    };
    row[channel] += item.requests;
    groups.set(key, row);
  }

  const summary = (["a", "b", "qr"] as const).map((key) => ({
    key,
    label:
      key === "qr"
        ? en
          ? "Shared QR code"
          : "Общий QR-код"
        : (en ? "Video " : "Ролик ") + key.toUpperCase(),
    last: Math.max(
      0,
      ...(query.data ?? [])
        .filter((item) => item.content.endsWith("-" + key) && item.last_request)
        .map((item) => Date.parse(item.last_request!)),
    ),
    amount: Array.from(groups.values()).reduce((n, item) => n + item[key], 0),
  }));
  const total = summary.reduce((n, row) => n + row.amount, 0);
  const locale = en ? "en-US" : "ru-RU";
  function lastLabel(timestamp: number) {
    if (!timestamp) return "—";
    const time = new Date(timestamp);
    const date = time.toISOString().slice(0, 10);
    if (date === dateUTC(0)) return en ? "Today" : "Сегодня";
    if (date === dateUTC(1)) return en ? "Yesterday" : "Вчера";
    return time.toLocaleDateString(locale, { timeZone: "UTC" });
  }
  return (
    <section className="mk-promo">
      {!valid ? (
        <Alert
          type="warning"
          title={
            en ? "Select 1 to 366 days." : "Выберите период от 1 до 366 дней."
          }
        />
      ) : query.isLoading ? (
        <Skeleton active />
      ) : query.isError || !total ? (
        <div
          className="mk-promo-empty"
          role={query.isError ? "alert" : "status"}
        >
          <InboxOutlined />
          <strong>
            {query.isError
              ? en
                ? "Could not load requests"
                : "Ошибка загрузки"
              : en
                ? "No requests yet"
                : "Заявок ещё нет"}
          </strong>
          <span>
            {en
              ? "You can request the data again."
              : "Данные можно запросить ещё раз."}
          </span>
          <Button
            type="primary"
            loading={query.isFetching}
            onClick={() => query.refetch()}
          >
            {en ? "Refresh" : "Обновить"}
          </Button>
        </div>
      ) : (
        <>
          <div className="mk-promo-counts">
            {summary.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => setDetails(!details)}
                aria-expanded={details}
                aria-controls="mk-sources"
              >
                {row.key === "qr" ? <LinkOutlined /> : <PlayCircleOutlined />}
                {row.label}
                <strong>{row.amount.toLocaleString(locale)}</strong>
              </button>
            ))}
          </div>
          <Table
            pagination={false}
            scroll={{ x: 430 }}
            dataSource={summary}
            rowKey="key"
            columns={[
              { title: en ? "Source" : "Источник", dataIndex: "label" },
              { title: en ? "Requests" : "Заявки", dataIndex: "amount" },
              {
                title: en ? "Share" : "Доля",
                render: (_, row) =>
                  (row.amount / total).toLocaleString(locale, {
                    style: "percent",
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }),
              },
              {
                title: en ? "Latest" : "Последняя",
                dataIndex: "last",
                render: lastLabel,
              },
            ]}
          />
          {details && (
            <Alert
              showIcon
              type="info"
              title={
                en
                  ? "The shared QR code is counted separately and excluded from video comparisons."
                  : "Общий QR-код учитывается отдельно и не влияет на сравнение роликов."
              }
            />
          )}
        </>
      )}
      <details
        id="mk-sources"
        open={details}
        onToggle={(e) => setDetails(e.currentTarget.open)}
      >
        <summary>
          {en ? "Dates and traffic sources" : "Период и источники переходов"}
        </summary>
        <Typography.Paragraph>
          {en
            ? "New access requests from tagged video links, including closed tickets. Dates are inclusive in UTC. Repeat submissions from the same email within 24 hours keep the first request."
            : "Новые заявки по ссылкам из роликов, включая уже закрытые. Даты включительно по UTC. Для одного адреса за 24 часа учитывается первая заявка."}
        </Typography.Paragraph>
        <Space wrap align="end" style={{ marginBottom: 18 }}>
          <label>
            {en ? "From" : "С"}
            <Input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            {en ? "Through" : "По"}
            <Input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
          <Button
            onClick={() => query.refetch()}
            disabled={!valid}
            loading={query.isFetching}
          >
            {en ? "Refresh" : "Обновить"}
          </Button>
        </Space>
        {valid && !query.isError && (
          <Table<Counts>
            size="small"
            pagination={false}
            scroll={{ x: 440 }}
            loading={query.isLoading}
            dataSource={[...groups.values()]}
            rowKey={(row) => row.source + "/" + row.language}
            locale={{
              emptyText: en
                ? "No tagged requests yet"
                : "Заявок с метками пока нет",
            }}
            columns={[
              {
                title: en ? "Platform" : "Площадка",
                dataIndex: "source",
                render: (source: string) =>
                  source === "qr"
                    ? "QR"
                    : source === "unknown"
                      ? en
                        ? "Unspecified"
                        : "Не указана"
                      : source,
              },
              {
                title: en ? "Video" : "Ролик",
                dataIndex: "language",
                render: (l: string) => l.toUpperCase(),
              },
              ...(["a", "b", "qr"] as const).map((channel) => ({
                title: channel.toUpperCase(),
                dataIndex: channel,
                align: "right" as const,
                render: (count: number, row: Counts) =>
                  (channel === "qr") === (row.source === "qr") ? count : null,
              })),
            ]}
          />
        )}
      </details>
    </section>
  );
}
