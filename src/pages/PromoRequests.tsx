import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Drawer, Input, Space, Table, Typography } from "antd";
import { useState } from "react";
import { getPromoCounts } from "@/api/help";

type Counts = { source: string; language: string; a: number; b: number; qr: number };
const day = 86_400_000;
const dateUTC = (daysAgo: number) => new Date(Date.now() - daysAgo * day).toISOString().slice(0, 10);

export function PromoRequests({ en }: { en: boolean }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(() => dateUTC(29));
  const [end, setEnd] = useState(() => dateUTC(0));
  const span = (Date.parse(end) - Date.parse(start)) / day;
  const valid = span >= 0 && span < 366;
  const query = useQuery({
    queryKey: ["promo-requests", start, end],
    queryFn: () => getPromoCounts(start, end),
    enabled: open && valid,
    refetchOnMount: "always",
  });

  const groups = new Map<string, Counts>();
  for (const item of query.data ?? []) {
    const [language, channel] = item.content.split("-");
    if (channel !== "a" && channel !== "b" && channel !== "qr") continue;
    const key = item.source + "/" + language;
    const row = groups.get(key) ?? { source: item.source, language, a: 0, b: 0, qr: 0 };
    row[channel] += item.requests;
    groups.set(key, row);
  }
  const title = en ? "Promo requests" : "Заявки из роликов";
  return (
    <>
      <Button onClick={() => setOpen(true)}>{title}</Button>
      <Drawer title={title} open={open} onClose={() => setOpen(false)} size={690}>
        <Typography.Paragraph>
          {en
            ? "New access requests from tagged video links, including closed tickets. Dates are inclusive in UTC. Repeat submissions from the same email within 24 hours keep the first request."
            : "Новые заявки по ссылкам из роликов, включая уже закрытые. Даты включительно по UTC. Для одного адреса за 24 часа учитывается первая заявка."}
        </Typography.Paragraph>
        <Space wrap align="end" style={{ marginBottom: 18 }}>
          <label>{en ? "From" : "С"}
            <Input type="date" value={start} onChange={e => setStart(e.target.value)} />
          </label>
          <label>{en ? "Through" : "По"}
            <Input type="date" value={end} onChange={e => setEnd(e.target.value)} />
          </label>
          <Button onClick={() => query.refetch()} disabled={!valid} loading={query.isFetching}>
            {en ? "Refresh" : "Обновить"}
          </Button>
        </Space>
        {!valid ? (
          <Alert type="warning" title={en ? "Select 1 to 366 days." : "Выберите период от 1 до 366 дней."} />
        ) : query.isError ? (
          <Alert type="error" title={en ? "Could not load requests." : "Не удалось загрузить заявки."} />
        ) : (
          <Table<Counts>
            size="small" pagination={false} scroll={{ x: 440 }}
            loading={query.isLoading} dataSource={[...groups.values()]}
            rowKey={row => row.source + "/" + row.language}
            locale={{ emptyText: en ? "No tagged requests yet" : "Заявок с метками пока нет" }}
            columns={[
              { title: en ? "Platform" : "Площадка", dataIndex: "source",
                render: (source: string) => source === "qr" ? "QR" : source === "unknown"
                  ? (en ? "Unspecified" : "Не указана") : source },
              { title: en ? "Video" : "Ролик", dataIndex: "language", render: (l: string) => l.toUpperCase() },
              ...(["a", "b", "qr"] as const).map(channel => ({
                title: channel.toUpperCase(), dataIndex: channel, align: "right" as const,
                render: (count: number, row: Counts) =>
                  (channel === "qr") === (row.source === "qr") ? count : null,
              })),
            ]}
          />
        )}
        <Typography.Paragraph type="secondary" style={{ marginTop: 18 }}>
          {en
            ? "The language is the video language. Shared QR codes count separately. Untagged visits are excluded."
            : "Язык указан по ролику. Общий QR-код учитывается отдельно от A и B. Заявки без меток сюда не входят."}
        </Typography.Paragraph>
      </Drawer>
    </>
  );
}
