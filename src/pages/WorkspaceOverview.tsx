import {
  MoreOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  EditOutlined,
  ExperimentOutlined,
  MobileOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  SettingOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Button, Dropdown, Skeleton, Tooltip } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { apiClient } from "@/api/client";
import { useAuthStore } from "@/store/auth";
import { canViewNavItem } from "@/constants/navigation";
import { humanizeAppDisplayName } from "@/utils/humanize";
import "./overview.css";

interface Day {
  day: string;
  total: number;
  completed: number;
}
interface Overview {
  series: Day[];
  screens: number;
  defects: number;
  apps: { bundle_id: string; total: number }[];
  recent: {
    id: string;
    title: string | null;
    bundle_id: string;
    platform: string;
    status: string;
    created_at: string;
  }[];
}
export function overviewOptions(userId: string | undefined, workspace: string, days: number) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return queryOptions({
    queryKey: ["workspace-overview", userId, workspace, days, tz],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Overview>(
          "/api/workspaces/" + workspace + "/overview",
          { params: { days, timezone: tz }, signal },
        )
      ).data,
    staleTime: 10_000,
    retry: 1,
  });
}

export function WorkspaceOverview({
  workspace,
  name,
  onCreate,
  onCustomize,
}: {
  workspace: string;
  name: string;
  onCreate: () => void;
  onCustomize: () => void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const tr = (ru: string, english: string) => (en ? english : ru);
  const [tools, setTools] = useState(false);
  const [days, range] = useState(7);
  const user = useAuthStore((s) => s.user);
  const query = useQuery({
    ...overviewOptions(user?.id, workspace, days),
    refetchInterval: 60_000,
  });
  const o = query.data;
  if (query.isError && !o)
    return (
      <section className="mk-board mk-center" role="alert">
        <h2>{tr("Не удалось загрузить обзор", "Could not load overview")}</h2>
        <Button onClick={() => query.refetch()}>
          {tr("Повторить", "Try again")}
        </Button>
      </section>
    );
  if (!o)
    return (
      <div className="mk-board">
        <Skeleton active paragraph={{ rows: 7 }} />
      </div>
    );
  const total = o.series.reduce((a, d) => a + d.total, 0),
    done = o.series.reduce((a, d) => a + d.completed, 0);
  const max = Math.max(
    3,
    Math.ceil(Math.max(...o.series.map((d) => d.total)) / 3) * 3,
  );
  const fmt = (day: string, week = false) =>
    new Date(day + "T12:00:00").toLocaleDateString(
      en ? "en-US" : "ru-RU",
      week ? { weekday: "short" } : { month: "short", day: "numeric" },
    );
  const stat = [
    { t: tr("Запуски", "Runs"), icon: <PlayCircleOutlined />, n: total },
    { t: tr("Завершены", "Completed"), icon: <CheckCircleOutlined />, n: done },
    {
      t: tr("Найдено экранов", "Screens found"),
      icon: <MobileOutlined />,
      n: o.screens,
    },
    {
      t: tr("Открытые дефекты", "Open defects"),
      icon: <WarningOutlined />,
      n: o.defects,
    },
  ];
  const statuses: Record<string, string> = {
    completed: tr("Завершён", "Completed"),
    running: tr("Запущен", "Running"),
    pending: tr("В очереди", "Queued"),
    failed: tr("Ошибка", "Failed"),
    cancelled: tr("Остановлен", "Stopped"),
  };
  const create = canViewNavItem(user, "runs.create") && (
    <Link className="mk-new-run" to="/runs?new=1">
      <PlusOutlined />
      {tr("Новый запуск", "New run")}
    </Link>
  );
  const appName = (bundleId: string) =>
    humanizeAppDisplayName({ bundleId, isEn: en }).title;
  const period = tr(days + " дней", days + " days");
  const filter = (
    <Dropdown
      trigger={["click"]}
      menu={{
        selectedKeys: [String(days)],
        onClick: (e) => range(Number(e.key)),
        items: [7, 14, 30, 90].map((d) => ({
          key: String(d),
          label: d + tr(" дней", " days"),
        })),
      }}
    >
      <Button icon={<CalendarOutlined />}>{period}</Button>
    </Dropdown>
  );
  return (
    <article className="mk-board mk-overview" data-tools={tools}>
      <header>
        <div>
          <h1>
            <span className="mk-wide-title">
              {tr("Обзор команды", "Team overview")}
            </span>
            <span className="mk-small-title">{tr("Дашборд", "Dashboard")}</span>
          </h1>
          <p className="mk-wide-title">
            {name}　/　{fmt(o.series[0].day)} –{" "}
            {fmt(o.series[o.series.length - 1].day)}
          </p>
          <p className="mk-small-title">
            {tr("За последние " + period, "Last " + period)}
          </p>
        </div>
        <Button
          className="mk-board-expand"
          type="text"
          icon={<MoreOutlined />}
          aria-expanded={tools}
          aria-label={tr("Период и настройки", "Date range and settings")}
          onClick={() => setTools(!tools)}
        />
        <div className="mk-board-tools">
          {filter}
          <Button type="primary" icon={<EditOutlined />} onClick={onCustomize}>
            {tr("Настроить", "Customize")}
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "create",
                  label: tr("Создать дашборд", "Create dashboard"),
                  onClick: onCreate,
                },
                {
                  key: "catalog",
                  label: (
                    <Link to="/widget-templates">
                      {tr("Шаблоны виджетов", "Widget templates")}
                    </Link>
                  ),
                },
                {
                  key: "packages",
                  label: (
                    <Link to="/widget-packages">
                      {tr("Пакеты виджетов", "Widget packages")}
                    </Link>
                  ),
                },
              ],
            }}
          >
            <Button
              aria-label={tr("Настройки дашборда", "Dashboard settings")}
              icon={<SettingOutlined />}
            />
          </Dropdown>
        </div>
      </header>
      {query.isError && (
        <p role="alert">
          {tr(
            "Показаны последние доступные данные.",
            "Showing the last available data.",
          )}{" "}
          <Button type="link" onClick={() => query.refetch()}>
            {tr("Обновить", "Refresh")}
          </Button>
        </p>
      )}
      <div className="mk-metrics">
        {stat.map((s) => (
          <div key={s.t}>
            <span>
              {s.t}
              {s.icon}
            </span>
            <strong>{s.n.toLocaleString(en ? "en" : "ru")}</strong>
          </div>
        ))}
      </div>
      <div className="mk-charts" key={`${workspace}-${days}`}>
        <section>
          <div className="mk-summary-count">
            <h2>{tr("Завершённые запуски", "Completed runs")}</h2>
            <strong>{done}</strong> {tr("из ", "of ")}
            {total}
          </div>
          <header>
            <h2>{tr("Запуски по дням", "Daily runs")}</h2>
            <span className="mk-pill completed">
              {tr("Завершены", "Completed")}
            </span>
            <span className="mk-pill pending">{tr("Прочие", "Other")}</span>
          </header>
          {total === 0 ? (
            <div className="mk-center">
              <ExperimentOutlined />
              {tr("За этот период запусков нет", "No runs in this period")}
            </div>
          ) : (
            <div
              className="mk-plot"
              role="group"
              aria-label={tr("Запуски по дням", "Daily runs")}
            >
              <div className="mk-axis">
                {[3, 2, 1, 0].map((i) => (
                  <span key={i}>{(max * i) / 3}</span>
                ))}
              </div>
              {o.series.map((d, i) => {
                const label =
                  fmt(d.day) +
                  ": " +
                  d.completed +
                  tr(" из ", " of ") +
                  d.total +
                  " " +
                  tr("завершено", "completed");
                return (
                  <Tooltip
                    key={d.day}
                    title={label}
                    trigger={["hover", "focus", "click"]}
                  >
                    <div
                      aria-label={label}
                      role="img"
                      tabIndex={0}
                      className="mk-bar"
                    >
                      <div
                        className="mk-bar-stack"
                        style={{ animationDelay: `${(140 * i) / days}ms` }}
                      >
                        <i
                          style={{
                            height: ((d.total - d.completed) / max) * 100 + "%",
                          }}
                        />
                        <i style={{ height: (d.completed / max) * 100 + "%" }} />
                      </div>
                      {i % Math.ceil(days / 7) === 0 && (
                        <span className="mk-wide-title">{fmt(d.day)}</span>
                      )}
                      {(days === 7 || i === 0 || i === Math.floor(days / 2) || i === days - 1) && (
                        <span className="mk-small-title">
                          {fmt(d.day, days === 7)}
                        </span>
                      )}
                    </div>
                  </Tooltip>
                );
              })}
            </div>
          )}
        </section>
        <section>
          <h2>{tr("Приложения", "Apps")}</h2>
          {o.apps.length ? (
            o.apps.map((a, i) => (
              <div className="mk-rank" key={a.bundle_id}>
                <span title={a.bundle_id}>{appName(a.bundle_id)}</span>
                <strong>{a.total}</strong>
                <div
                  className="mk-app-track"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={a.total}
                  aria-label={appName(a.bundle_id)}
                >
                  <div
                    style={{
                      width: (a.total / total) * 100 + "%",
                      animationDelay: `${Math.min(i * 45, 140)}ms`,
                    }}
                  />
                </div>
              </div>
            ))
          ) : (
            <div className="mk-center">
              {tr(
                "Появятся после первого запуска",
                "Available after your first run",
              )}
            </div>
          )}
        </section>
      </div>
      <section className="mk-recent">
        <header>
          <h2>{tr("Последние запуски", "Recent runs")}</h2>
          {create}
          <Link to="/runs">
            <span className="mk-wide-title">
              {tr("Все запуски", "All runs")}
            </span>
            <span className="mk-small-title">{tr("Все", "All")}</span>{" "}
            <ArrowRightOutlined />
          </Link>
        </header>
        {o.recent.length ? (
          <>
            <div className="mk-run-head">
              {[
                tr("Название", "Name"),
                tr("Приложение", "App"),
                tr("Состояние", "Status"),
                tr("Действия", "Actions"),
              ].map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            {o.recent.map((r) => {
              const progress = ["pending", "running"].includes(r.status);
              return (
                <Link
                  className="mk-recent-row"
                  key={r.id}
                  to={"/runs/" + r.id + (progress ? "/progress" : "/results")}
                >
                  <strong>
                    {r.title?.trim() && r.title !== r.bundle_id
                      ? r.title
                      : appName(r.bundle_id)}
                  </strong>
                  <span>
                    {r.bundle_id} · {r.platform === "ios" ? "iOS" : r.platform === "android" ? "Android" : r.platform}
                  </span>
                  <span className={"mk-pill " + r.status}>
                    {statuses[r.status] || r.status}
                  </span>
                  <span>
                    {progress
                      ? tr("Открыть", "Open")
                      : tr("Результаты", "Results")}{" "}
                    ›
                  </span>
                </Link>
              );
            })}
          </>
        ) : (
          <p>
            {tr(
              "Выберите другое время или запустите исследование.",
              "Choose a different period or start a run.",
            )}
          </p>
        )}
      </section>
      <div className="mk-compact-run">{create}</div>
    </article>
  );
}
