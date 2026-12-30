import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Empty, Input, Segmented, Skeleton, Space, Table, Tabs, Typography } from "antd";
import { useThemeStore } from "@/store/theme";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiClient } from "@/api/client";

type Counter = {
  day: string;
  source: "web" | "api";
  event: string;
  outcome: "observed" | "ok" | "denied" | "limited" | "rejected" | "error";
  latency: string;
  total: number;
};
type Timing = {
  metric: string; source: "api" | "web"; total: number; statuses: Record<string,number>;
  p50: number; p75: number; p95: number; p99: number; max: number;
};
type Summary = {
  enabled: boolean; since_utc: string; counts: Counter[]; performance: Timing[];
  audience?: {dau:number;wau:number;mau:number;cohorts:{n:number;eligible:number;returned:number}[]};
  traffic: { day: string; requests: number; errors: number }[];
};

const Chart = lazy(() => import("react-apexcharts"));
const sections: Record<string,[string,string]> = {
  runs:["Запуски","Runs"],progress:["Ход запуска","Run progress"],results:["Результаты","Results"],
  dashboard:["Дашборд","Dashboard"],templates:["Шаблоны","Templates"],packages:["Пакеты","Packages"],
  settings:["Настройки","Settings"],profile:["Профиль","Profile"],byok:["Политики ключей","API key policies"],
  help:["Справка","Help"],releases:["Что нового","Releases"],prompts:["Промпты","Prompts"],
  scenarios:["Сценарии","Scenarios"],knowledge:["База знаний","Knowledge base"],feedback:["Обращения","Feedback"],
  test_data:["Тестовые данные","Test data"], users:["Пользователи","Users"],models:["Модели","Models"],
  assignments:["Назначения","Assignments"],devices:["Устройства","Devices"],dictionaries:["Справочники","Dictionaries"],
  runners:["Компьютеры","Computers"],members:["Участники","Members"],store:["Магазин","Store"],
  apps:["Приложения","Apps"],admin_apps:["Модерация","Moderation"],other:["Другие разделы","Other sections"],
};

const names: Record<string, [string, string]> = {
  ws_connected:["Соединение открыто","Socket opened"],ws_closed:["Соединение закрыто","Socket closed"],
  ws_error:["Ошибка WebSocket","WebSocket error"],ws_retry:["Переподключение","Reconnect"],
  client_error:["Ошибка браузера","Browser error"],
  client_rejection:["Необработанная ошибка промиса","Unhandled promise rejection"],
  api_network_error:["Ошибка связи с API","API network error"],
  api_server_error:["Ответ API 5xx","API 5xx response"],
  api_timeout:["Тайм-аут API","API timeout"],
  workspace_created:["Создание пространства","Create workspace"],
  invitation_created:["Приглашение участника","Invite member"],
  invitation_accepted:["Принятие приглашения","Accept invitation"],
  invitation_declined:["Отклонение приглашения","Decline invitation"],
  scenario_created:["Создание сценария","Create scenario"],
  device_created:["Добавление устройства","Add device"],
  assistant_request:["Запрос к ИИ-помощнику","Assistant request"],
  document_uploaded:["Загрузка документа","Upload document"],
  article_created:["Создание статьи","Create article"],
  article_updated:["Редактирование статьи","Edit article"],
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
  const [filter, setFilter] = useState("");
  const dark = useThemeStore(s => s.resolved === "dark");
  const tr = (ru: string, eng: string) => en ? eng : ru;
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
  const data = summary.data;
  const counts = data?.counts ?? [];
  const measurements = data?.performance ?? [];
  const traffic = data?.traffic ?? [];
  const dates = data ? Array.from({length: days}, (_, i) =>
    new Date(Date.parse(data.since_utc) + i * 86400000).toISOString().slice(0,10)) : [];
  const total = (event: string, outcome?: string, day?: string) => counts.reduce((n,c) =>
    c.event === event && (!outcome || c.outcome === outcome) && (!day || c.day === day) ? n+c.total : n, 0);
  const views = Object.entries(sections).map(([key, labels]) => ({
    key, name: labels[en ? 1 : 0], total: total("view_"+key),
  })).filter(r=>r.total).sort((a,b)=>b.total-a.total);
  const api = measurements.filter(m=>m.source==="api").sort((a,b)=>b.max-a.max);
  const browser = measurements.filter(m=>m.source==="web");
  const labels: Record<string,string> = {
    long_task:tr("Долгая задача браузера","Browser long task"),
    ws_connect_ms:tr("Подключение WebSocket","WebSocket handshake"),
    ws_duration_ms:tr("Длительность WebSocket","WebSocket lifetime"),
    ready: tr("Исчезновение заставки","Splash removed"),
    FCP: tr("FCP · первый контент","FCP · first content"),
    LCP: tr("LCP · основной контент","LCP · largest content"),
    TTFB: tr("TTFB · первый байт","TTFB · first byte"),
    INP: tr("INP · отклик интерфейса","INP · interaction latency"),
    CLS: tr("CLS · сдвиги вёрстки","CLS · layout shifts"),
    login_ms: tr("Вход с загрузкой профиля","Sign-in with profile"),
    run_submit_ms: tr("Создание запуска","Run creation"),
    api_ms: tr("Запросы из интерфейса","Client requests"),
  };
  const fmt = (value: number) => value.toLocaleString(en?"en-US":"ru-RU");
  const kpis = (items: [string, number | undefined][]) =>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,155px),1fr))",gap:12}}>
      {items.map(([label,value])=><Card key={label} size="small">
        <Typography.Text type="secondary">{label}</Typography.Text>
        <div style={{fontSize:26,fontVariantNumeric:"tabular-nums",fontWeight:650}}>{value == null ? "—" : fmt(value)}</div>
      </Card>)}
    </div>;
  const trend = (title: string, series: {name:string;data:number[]}[]) =>
    <Card title={title} size="small">
      {series.some(s=>s.data.some(Boolean)) ?
        <Suspense fallback={<Skeleton active/>}>
          <Chart type="bar" height={248} series={series} options={{
            chart:{toolbar:{show:false},background:"transparent",fontFamily:"inherit",
              animations:{enabled:!window.matchMedia("(prefers-reduced-motion: reduce)").matches,speed:420}},
            theme:{mode:dark?"dark":"light"}, colors:dark?["#a6bfff","#7edbae","#ff9985"]:["#3e61ba","#198556","#c33e28"],
            plotOptions:{bar:{columnWidth:days===1?"24%":"68%",borderRadius:3}},
            grid:{borderColor:dark?"#38383e":"#e5e6eb"},dataLabels:{enabled:false},
            xaxis:{categories:dates.map(d=>d.slice(5).replace("-", "/")),tickAmount:Math.min(7, days),labels:{hideOverlappingLabels:true}},
            yaxis:{decimalsInFloat:0,min:0},tooltip:{shared:true,intersect:false},
            legend:{position:"top",horizontalAlign:"left"},
          }}/>
        </Suspense> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr("Нет событий за период","No events in this period")}/>}
    </Card>;
  const timingTable = (serverSide:boolean) => {
    const list = serverSide ? api.filter(m=>m.metric.toLowerCase().includes(filter.toLowerCase())) : browser;
    const cols = [
      {title:serverSide?tr("Метод и маршрут","Method and route"):tr("Показатель","Metric"),dataIndex:"metric",width:serverSide?350:238,
        render:(key:string)=><span style={{overflowWrap:"anywhere"}}>{labels[key]??key}</span>},
      ...(["total","p50","p75","p95","p99","max"] as const).map(key=>({
        title:key==="total"?tr("Замеры","Samples"):key==="max"?tr("Макс.","Max"):"≈ "+key,
        dataIndex:key,align:"right" as const,width:105,
        sorter:(a:Timing,b:Timing)=>a[key]-b[key],
        render:(value:number,row:Timing)=>key!=="total"&&row.metric==="CLS"?(value/1000).toFixed(3):fmt(value),
      })),
      ...(serverSide?[{title:tr("Коды HTTP × число ответов","HTTP codes × responses"),dataIndex:"statuses",width:205,
        render:(codes:Record<string,number>)=>Object.entries(codes).map(([code,n])=>code+" × "+fmt(n)).join(" · ")}]:[]),
    ];
    return <Card size="small">
      {serverSide && <Input allowClear aria-label={tr("Поиск маршрута","Find route")} placeholder={tr("Поиск по методу или маршруту","Filter by method or route")} value={filter}
        onChange={e=>setFilter(e.target.value)} style={{marginBottom:12,maxWidth:390}}/>}
      <Table size="small" rowKey="metric" columns={cols} dataSource={list} pagination={{pageSize:15,hideOnSinglePage:true,showSizeChanger:false}}
        scroll={{x:serverSide?1185:868}}/>
      <Typography.Text type="secondary">
        {serverSide ? tr("Время до заголовков ответа на сервере, мс. Перцентили приблизительные. По умолчанию самые долгие ответы сверху.",
          "Server time to response headers in ms. Percentiles are approximate. Slowest responses first.")
        : tr("Время в миллисекундах. CLS — безразмерный индекс. Перцентили приблизительные. Набор измерений зависит от браузера и действий на странице.",
          "Times in milliseconds. CLS is unitless. Percentiles are approximate. Available metrics depend on browser support and interactions.")}
      </Typography.Text>
    </Card>;
  };
  const stack = {display:"grid",gap:16,gridTemplateColumns:"minmax(0, 1fr)"};
  const audience = data?.audience;
  const journey = <div style={stack}>
    {kpis([[tr("Входы","Sign-ins"),total("login_succeeded")],[tr("Создано запусков","Runs created"),total("run_created","ok")],
      [tr("Завершено","Completed"),total("run_completed")],[tr("С ошибкой","Failed"),total("run_failed")]])}
    {audience && <Card size="small" title={tr("Активные аккаунты и возвраты","Active accounts and retention")}>
      <div style={stack}>
        {kpis([[tr("Сегодня · DAU","Today · DAU"),audience.dau],[tr("7 дней · WAU","7 days · WAU"),audience.wau],[tr("30 дней · MAU","30 days · MAU"),audience.mau]])}
        <Space wrap size="large">{audience.cohorts.map(({n,returned,eligible})=>
          <span key={n}><strong>D{n}</strong>　{eligible ? Math.round(100*returned/eligible)+"% ("+returned+"/"+eligible+")" : tr("Недостаточно данных","Insufficient data")}</span>)}</Space>
        <Typography.Text type="secondary">{tr(
          "Учитываем активность авторизованных аккаунтов. D1, D7 и D30 показывают долю вернувшихся в соответствующий день после первой активности за 90 дней. Только полные дни UTC. Эти показатели не зависят от фильтра периода.",
          "Signed-in accounts. D1, D7 and D30 measure returns on that exact day after first activity within the last 90 days. Only full UTC days count. These windows are independent of the period filter.")}</Typography.Text>
      </div>
    </Card>}
    {trend(tr("Запуски по дням","Daily runs"),["run_created","run_completed","run_failed"].map((event,i)=>({
      name:[tr("Созданы","Created"),tr("Завершены","Completed"),tr("С ошибкой","Failed")][i],
      data:dates.map(d=>total(event,"ok",d))})))}
    <Card title={tr("Действия в интерфейсе","Interface actions")} size="small">
      <Table size="small" pagination={false} columns={common} dataSource={rows("web")}/>
    </Card>
    <Card title={tr("Действия на сервере","Server actions")} size="small">
      <Table size="small" pagination={false} columns={server} dataSource={rows("api")} scroll={{x:780}}/>
      <Typography.Text type="secondary">{tr("Медленные запросы также учтены в столбцах с результатом.",
        "Slow requests also count in their outcome column.")}</Typography.Text>
    </Card>
  </div>;
  const web = <div style={stack}>
    {kpis(["TTFB","LCP","INP","ready"].map(m=>[(m==="ready"?tr("Заставка","Splash"):m)+tr(" · p75, мс"," · p75, ms"),browser.find(r=>r.metric===m)?.p75]))}
    {trend(tr("Входы по дням","Daily sign-ins"),["login_viewed","login_succeeded","login_failed"].map(event=>({
      name:names[event][en?1:0],data:dates.map(d=>total(event,undefined,d))})))}
    {timingTable(false)}
    <Card size="small" title={tr("Просмотры разделов","Section views")}>
      <Table size="small" pagination={false} columns={common} dataSource={views}/>
    </Card>
  </div>;
  const backend = <div style={stack}>
    {kpis([[tr("Запросы","Requests"),traffic.reduce((n,r)=>n+r.requests,0)],
      ["HTTP 4xx",api.reduce((n,r)=>n+Object.entries(r.statuses).reduce((a,[k,v])=>a+(k.startsWith("4")?v:0),0),0)],
      ["HTTP 5xx",traffic.reduce((n,r)=>n+r.errors,0)],[tr("Максимум, мс","Peak, ms"),api[0]?.max]])}
    {trend(tr("Трафик API","API traffic"),[{name:tr("Запросы","Requests"),data:dates.map(d=>traffic.find(r=>r.day===d)?.requests??0)},
      {name:"HTTP 5xx",data:dates.map(d=>traffic.find(r=>r.day===d)?.errors??0)}])}
    {timingTable(true)}
  </div>;
  return <div style={stack}>
    <Space wrap>
      <Segmented value={days} onChange={setDays} options={[
        {value:1,label:tr("Сегодня","Today")},{value:7,label:tr("7 дней","7 days")},{value:30,label:tr("30 дней","30 days")},
      ]}/>
      <Button loading={summary.isFetching} icon={<ReloadOutlined />} onClick={()=>void summary.refetch()}>{tr("Обновить","Refresh")}</Button>
    </Space>
    {summary.isError ? <Alert type="error" showIcon title={tr("Не удалось загрузить показатели","Could not load metrics")}/> :
      !data ? <Skeleton active/> : <>
        {!data.enabled && <Alert type="info" showIcon title={tr("Сбор событий отключён","Collection is disabled")}/>}
        <Typography.Text type="secondary">{tr("Дни по UTC. Повторные действия учитываются каждый раз. Браузер может блокировать отправку.",
          "UTC days. Repeat actions count each time. Browsers may block reporting.")}</Typography.Text>
        <Tabs destroyOnHidden items={[
          {key:"product",label:tr("Продукт","Product"),children:journey},
          {key:"web",label:tr("Интерфейс","Web"),children:web},
          {key:"api",label:"API",children:backend},
        ]}/>
      </>}
  </div>;
}
