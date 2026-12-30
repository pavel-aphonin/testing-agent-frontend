import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  MinusOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Empty,
  Progress,
  Skeleton,
  Table,
  theme as antdTheme,
  Typography,
} from "antd";
import type { ApexOptions } from "apexcharts";
import { Suspense, lazy, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { getWidgetPackageSource } from "@/api/dashboards";
import { useThemeStore } from "@/store/theme";
import type { DashboardWidgetRead, WidgetDataResponse, WidgetType } from "@/types";

// PERF-06: Lazy-load react-apexcharts (~520 kB) so non-chart views & initial dashboard shell render fast!
const ReactApexChart = lazy(() => import("react-apexcharts"));

interface Props {
  widget: DashboardWidgetRead;
  data: WidgetDataResponse | undefined;
  loading: boolean;
}

export function WidgetRenderer({ widget, data, loading }: Props) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();

  if (loading) {
    return (
      <div style={{ padding: 12, width: "100%" }}>
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    );
  }

  if (data?.error) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <Typography.Text type="secondary">
            {t("dashboard.renderer.dataError", { error: data.error })}
          </Typography.Text>
        }
        style={{ margin: "auto" }}
      />
    );
  }

  if (
    !data ||
    (!data.is_tabular && (!data.series || data.series.every((s) => s.data.length === 0)))
  ) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <Typography.Text type="secondary">
            {widget.datasource_code
              ? t("dashboard.renderer.noData")
              : t("dashboard.renderer.noDatasource")}
          </Typography.Text>
        }
        style={{ margin: "auto" }}
      />
    );
  }

  if (widget.widget_type === "table" || data.is_tabular) {
    return <TableWidget widget={widget} data={data} />;
  }

  if (widget.widget_type === "stat") {
    return <StatWidget widget={widget} data={data} token={token} />;
  }

  if (widget.widget_type === "progress") {
    return <ProgressWidget widget={widget} data={data} token={token} />;
  }

  if (widget.widget_type === "custom") {
    return <CustomWidget widget={widget} data={data} />;
  }

  return <ApexWidget widget={widget} data={data} token={token} />;
}

function buildThemedCustomSrcDoc(
  htmlSource: string,
  resolvedTheme: "dark" | "light",
): string {
  const defaultColor = resolvedTheme === "dark" ? "#eaeaea" : "#222";
  const baseHead = `<meta name="color-scheme" content="${resolvedTheme}"><style>body { color: ${defaultColor}; background: transparent; }</style><script>document.documentElement.setAttribute("data-theme", "${resolvedTheme}");</script>`;
  const bootstrap = `
<script>
  window.__widget = null;
  window.addEventListener("message", (ev) => {
    if (ev.data && ev.data.type === "widget-data") {
      var nextTheme = ev.data.theme || (ev.data.payload && ev.data.payload.theme);
      if (nextTheme) {
        document.documentElement.setAttribute("data-theme", nextTheme);
        if (document.body) document.body.setAttribute("data-theme", nextTheme);
        var csMeta = document.querySelector('meta[name="color-scheme"]');
        if (csMeta) csMeta.setAttribute("content", nextTheme);
      }
      window.__widget = ev.data.payload;
      if (typeof window.render === "function") {
        try { window.render(ev.data.payload); } catch (e) { console.error(e); }
      }
    }
  });
  window.addEventListener("load", () => {
    window.parent.postMessage({ type: "widget-ready" }, "*");
  });
</script>`;

  let out = htmlSource;
  if (/<html\b/i.test(out) && !/<html\b[^>]*\bdata-theme=/i.test(out)) {
    out = out.replace(/<html\b/i, `<html data-theme="${resolvedTheme}"`);
  }
  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (match) => `${match}${baseHead}`);
  } else if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${baseHead}</head>`);
  } else {
    out = `${baseHead}${out}`;
  }

  if (/<\/body>/i.test(out)) {
    return out.replace(/<\/body>/i, `${bootstrap}</body>`);
  }
  return `${out}${bootstrap}`;
}

function CustomWidget({
  widget,
  data,
}: {
  widget: DashboardWidgetRead;
  data: WidgetDataResponse;
}) {
  const { t } = useTranslation();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const resolvedTheme = useThemeStore((s) => s.resolved);
  const packageId = (widget.chart_options as any)?.package_id as string | undefined;

  const pkgQ = useQuery({
    queryKey: ["widget-package-source", packageId],
    queryFn: () => getWidgetPackageSource(packageId!),
    enabled: !!packageId,
    staleTime: 10 * 60_000,
  });

  const srcDoc = useMemo(() => {
    if (!pkgQ.data) return undefined;
    return buildThemedCustomSrcDoc(pkgQ.data.html_source, resolvedTheme);
  }, [pkgQ.data, resolvedTheme]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !data) return;

    const allowedSources = (
      pkgQ.data?.manifest as { allowed_sources?: string[] } | undefined
    )?.allowed_sources;
    const sourceAllowed =
      !allowedSources ||
      allowedSources.length === 0 ||
      allowedSources.includes("*") ||
      (widget.datasource_code != null && allowedSources.includes(widget.datasource_code));
    if (!sourceAllowed) return;

    const post = () => {
      iframe.contentWindow?.postMessage(
        {
          type: "widget-data",
          theme: resolvedTheme,
          payload: { widget, data, theme: resolvedTheme },
        },
        "*",
      );
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data && ev.data.type === "widget-ready") post();
    };
    window.addEventListener("message", onMessage);
    post();
    return () => window.removeEventListener("message", onMessage);
  }, [widget, data, pkgQ.data, resolvedTheme]);

  if (!packageId) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t("dashboard.renderer.packageNotSelected")}
        style={{ margin: "auto" }}
      />
    );
  }
  if (pkgQ.isLoading) {
    return (
      <div style={{ padding: 12, width: "100%" }}>
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    );
  }
  if (pkgQ.isError || !pkgQ.data) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t("dashboard.renderer.packageNotFound")}
        style={{ margin: "auto" }}
      />
    );
  }
  const allowedSources = (
    pkgQ.data.manifest as { allowed_sources?: string[] } | undefined
  )?.allowed_sources;
  const isAllowed =
    !allowedSources ||
    allowedSources.length === 0 ||
    allowedSources.includes("*") ||
    (widget.datasource_code != null && allowedSources.includes(widget.datasource_code));
  if (!isAllowed) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <Typography.Text type="secondary">
            {t("dashboard.renderer.packageSourceDisallowed", {
              code: pkgQ.data.code,
              source: widget.datasource_code ?? "—",
              allowed: (allowedSources ?? []).join(", ") || "—",
            })}
          </Typography.Text>
        }
        style={{ margin: "auto" }}
      />
    );
  }
  return (
    <iframe
      ref={iframeRef}
      title={widget.title}
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      style={{ width: "100%", height: "100%", border: "none", background: "transparent" }}
    />
  );
}

function StatWidget({
  widget,
  data,
  token,
}: {
  widget: DashboardWidgetRead;
  data: WidgetDataResponse;
  token: ReturnType<typeof antdTheme.useToken>["token"];
}) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en")
    ? "en-US"
    : "ru-RU";
  const s = data.series?.[0];
  const vals = s?.data ?? [];
  const opts = (widget.chart_options ?? {}) as {
    label?: string;
    unit?: string;
    precision?: number;
    compareBaseline?: "first" | "previous";
    goodDirection?: "up" | "down";
  };
  if (vals.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t("dashboard.renderer.noValue")}
        style={{ margin: "auto" }}
      />
    );
  }
  const current = vals[vals.length - 1];
  const baseline =
    opts.compareBaseline === "first"
      ? vals[0]
      : vals.length > 1
        ? vals[vals.length - 2]
        : undefined;
  const delta = baseline !== undefined ? current - baseline : undefined;
  const pct =
    delta !== undefined && baseline !== undefined && baseline !== 0
      ? (delta / Math.abs(baseline)) * 100
      : undefined;

  const precision = opts.precision ?? 0;
  const formatted = current.toLocaleString(locale, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });

  const goodDir = opts.goodDirection ?? "up";
  let trendColor: string = token.colorTextSecondary as string;
  if (delta !== undefined && delta !== 0) {
    const positiveGood = (delta > 0) === (goodDir === "up");
    trendColor = positiveGood ? token.colorSuccess : token.colorError;
  }
  const TrendIcon =
    delta === undefined || delta === 0
      ? MinusOutlined
      : delta > 0
        ? ArrowUpOutlined
        : ArrowDownOutlined;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        gap: 6,
        textAlign: "center",
      }}
    >
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {opts.label ?? s?.name ?? widget.title}
      </Typography.Text>
      <div
        style={{
          fontSize: "clamp(28px, 5vw, 48px)",
          fontWeight: 600,
          letterSpacing: "-0.5px",
          color: token.colorText,
          lineHeight: 1.1,
        }}
      >
        {formatted}
        {opts.unit && (
          <span
            style={{
              fontSize: "0.5em",
              color: token.colorTextSecondary,
              marginLeft: 6,
            }}
          >
            {opts.unit}
          </span>
        )}
      </div>
      {delta !== undefined && (
        <div
          style={{
            fontSize: 13,
            color: trendColor,
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <TrendIcon />
          <span>
            {delta > 0 ? "+" : ""}
            {delta.toLocaleString(locale, {
              minimumFractionDigits: precision,
              maximumFractionDigits: precision,
            })}
            {pct !== undefined && (
              <span style={{ opacity: 0.8, marginLeft: 4 }}>
                ({pct > 0 ? "+" : ""}
                {pct.toFixed(1)}%)
              </span>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

function ProgressWidget({
  widget,
  data,
  token,
}: {
  widget: DashboardWidgetRead;
  data: WidgetDataResponse;
  token: ReturnType<typeof antdTheme.useToken>["token"];
}) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en")
    ? "en-US"
    : "ru-RU";
  const s = data.series?.[0];
  const vals = s?.data ?? [];
  const opts = (widget.chart_options ?? {}) as {
    target?: number;
    style?: "line" | "circle" | "dashboard";
    label?: string;
    unit?: string;
    precision?: number;
    strokeColor?: string;
  };
  const current = vals[vals.length - 1] ?? 0;
  const target = opts.target ?? 100;
  const pct = target > 0 ? Math.max(0, Math.min(100, (current / target) * 100)) : 0;
  const precision = opts.precision ?? 0;

  const stroke = opts.strokeColor ?? token.colorPrimary;
  const style = opts.style ?? "circle";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        gap: 8,
      }}
    >
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {opts.label ?? s?.name ?? widget.title}
      </Typography.Text>
      {style === "line" ? (
        <div style={{ width: "90%", maxWidth: 360 }}>
          <Progress
            percent={pct}
            strokeColor={stroke}
            format={() =>
              `${current.toLocaleString(locale, {
                minimumFractionDigits: precision,
                maximumFractionDigits: precision,
              })}${opts.unit ? ` ${opts.unit}` : ""} / ${target.toLocaleString(locale)}`
            }
          />
        </div>
      ) : (
        <Progress
          type={style}
          percent={Math.round(pct * 10) / 10}
          strokeColor={stroke}
          format={() => (
            <span style={{ fontSize: 18, color: token.colorText }}>
              {current.toLocaleString(locale, {
                minimumFractionDigits: precision,
                maximumFractionDigits: precision,
              })}
              {opts.unit && (
                <span
                  style={{
                    fontSize: 12,
                    color: token.colorTextSecondary,
                    marginLeft: 2,
                  }}
                >
                  {opts.unit}
                </span>
              )}
            </span>
          )}
          size={140}
        />
      )}
      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
        {t("dashboard.renderer.percentOfTarget", { pct: pct.toFixed(1) })}{" "}
        <span style={{ opacity: 0.6 }}>
          ({target.toLocaleString(locale)}
          {opts.unit ? ` ${opts.unit}` : ""})
        </span>
      </Typography.Text>
    </div>
  );
}

function TableWidget({ data }: { widget: DashboardWidgetRead; data: WidgetDataResponse }) {
  const { i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en")
    ? "en-US"
    : "ru-RU";
  const cols = data.columns ?? [];
  const rows = data.rows ?? [];
  const columns = cols.map((c) => ({
    title: c.name,
    dataIndex: c.code,
    key: c.code,
    render: (v: unknown) => {
      if (v == null) return <Typography.Text type="secondary">—</Typography.Text>;
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
        return new Date(v).toLocaleString(locale);
      }
      if (typeof v === "number") return v.toLocaleString(locale);
      return String(v);
    },
  }));
  const dataSource = rows.map((row, idx) => {
    const obj: Record<string, unknown> = { key: idx };
    cols.forEach((c, i) => {
      obj[c.code] = row[i];
    });
    return obj;
  });
  return (
    <Table
      size="small"
      columns={columns}
      dataSource={dataSource}
      pagination={false}
      scroll={{ x: "max-content", y: "100%" }}
      style={{ height: "100%" }}
    />
  );
}

function ApexWidget({
  widget,
  data,
  token,
}: {
  widget: DashboardWidgetRead;
  data: WidgetDataResponse;
  token: ReturnType<typeof antdTheme.useToken>["token"];
}) {
  const mode = useThemeStore((s) => s.resolved);

  const reducedMotion = usePrefersReducedMotion();
  const { options, series, chartType } = buildApex(widget, data, token, mode);
  if (reducedMotion) {
    options.chart = { ...options.chart, animations: { enabled: false } };
  }

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <Suspense
        fallback={
          <div style={{ padding: 12, width: "100%" }}>
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
        }
      >
        <ReactApexChart
          key={`${widget.id}-${widget.widget_type}`}
          options={options}
          series={series as any}
          type={chartType}
          height="100%"
          width="100%"
        />
      </Suspense>
    </div>
  );
}

type ApexChartType =
  | "line"
  | "bar"
  | "area"
  | "pie"
  | "donut"
  | "radialBar"
  | "scatter"
  | "bubble"
  | "heatmap"
  | "treemap"
  | "radar"
  | "polarArea"
  | "boxPlot"
  | "candlestick"
  | "rangeBar"
  | "rangeArea";

function buildApex(
  widget: DashboardWidgetRead,
  data: WidgetDataResponse,
  token: ReturnType<typeof antdTheme.useToken>["token"],
  mode: "light" | "dark",
): { options: ApexOptions; series: ApexOptions["series"]; chartType: ApexChartType } {
  const categories = data.categories ?? [];
  const series = data.series ?? [];

  // Keep the total stagger bounded even for long date ranges.
  const pointCount = Math.max(1, categories.length, ...series.map((s) => s.data.length));
  const primary = token.colorPrimary;
  const palette = [
    primary,
    "#1677ff",
    "#52c41a",
    "#faad14",
    "#722ed1",
    "#13c2c2",
    "#eb2f96",
    "#8c8c8c",
  ];

  const common: ApexOptions = {
    chart: {
      id: widget.id,
      background: "transparent",
      toolbar: { show: false },
      animations: {
        enabled: true,
        speed: 600,
        animateGradually: {
          enabled: true,
          delay: Math.min(35, Math.floor(140 / pointCount)),
        },
        dynamicAnimation: { enabled: true, speed: 350 },
      },
      fontFamily: "inherit",
    },
    theme: { mode, palette: "palette1" },
    colors: palette,
    grid: { borderColor: token.colorBorderSecondary as string },
    tooltip: { theme: mode },
    legend: {
      labels: { colors: token.colorTextSecondary as string },
    },
    dataLabels: { enabled: false },
  };

  const wt = widget.widget_type as WidgetType;

  if (wt === "pie" || wt === "donut" || wt === "polarArea") {
    const flat = series[0]?.data ?? [];
    const options: ApexOptions = {
      ...common,
      labels: categories,
      legend: {
        position: "bottom",
        labels: { colors: token.colorTextSecondary as string },
      },
    };
    const overlay = (widget.chart_options ?? {}) as ApexOptions;
    return {
      options: mergeOptions(options, overlay),
      series: flat as any,
      chartType: wt === "polarArea" ? "polarArea" : (wt as "pie" | "donut"),
    };
  }

  if (wt === "radialBar") {
    const flat = series[0]?.data ?? [];
    const max = Math.max(100, ...flat);
    const normalized = flat.map((v) => Math.round((v / max) * 100));
    const options: ApexOptions = {
      ...common,
      labels: categories,
      legend: {
        show: true,
        position: "bottom",
        labels: { colors: token.colorTextSecondary as string },
      },
      plotOptions: {
        radialBar: {
          dataLabels: {
            name: { show: true, color: token.colorText as string },
            value: {
              show: true,
              color: token.colorText as string,
              formatter: (val) => `${val}%`,
            },
          },
        },
      },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: normalized as any,
      chartType: "radialBar",
    };
  }

  if (wt === "bar" || wt === "barHorizontal") {
    const horizontal = wt === "barHorizontal";
    const overlayOpts = (widget.chart_options ?? {}) as ApexOptions;
    const stacked = (overlayOpts.chart as any)?.stacked === true;
    const options: ApexOptions = {
      ...common,
      chart: { ...common.chart, stacked },
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: {
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      plotOptions: { bar: { borderRadius: stacked ? 0 : 4, horizontal } },
    };
    return {
      options: mergeOptions(options, overlayOpts),
      series: series as any,
      chartType: "bar",
    };
  }

  if (wt === "rangeArea") {
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      stroke: { curve: "straight", width: [0, 2] },
      fill: { opacity: [0.3, 1] },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "rangeArea",
    };
  }

  if (wt === "mixed") {
    const merged = series.map((s, i) => ({
      name: s.name,
      type: i === 0 ? "column" : "line",
      data: s.data,
    }));
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: { labels: { style: { colors: token.colorTextSecondary as string } } },
      stroke: { width: [0, 3] },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: merged as any,
      chartType: "line",
    };
  }

  if (wt === "funnel") {
    const options: ApexOptions = {
      ...common,
      plotOptions: {
        bar: {
          horizontal: true,
          barHeight: "80%",
          isFunnel: true,
        },
      },
      dataLabels: {
        enabled: true,
        formatter: (val, opt: any) =>
          `${categories[opt.dataPointIndex] ?? ""}: ${val}`,
        style: { colors: ["#fff"], fontWeight: 500 },
      },
      xaxis: { categories },
      legend: { show: false },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "bar",
    };
  }

  if (wt === "bubble") {
    const flat = series[0]?.data ?? [];
    const max = Math.max(1, ...flat);
    const projected = flat.map((y, i) => ({
      x: categories[i] ?? i,
      y,
      z: Math.max(6, Math.round((y / max) * 40)),
    }));
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: { labels: { style: { colors: token.colorTextSecondary as string } } },
      fill: { opacity: 0.7 },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: [{ name: series[0]?.name ?? "—", data: projected }] as any,
      chartType: "bubble",
    };
  }

  if (wt === "line" || wt === "area") {
    const options: ApexOptions = {
      ...common,
      stroke: { curve: "smooth", width: wt === "line" ? 3 : 2 },
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: {
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      fill:
        wt === "area"
          ? {
              type: "gradient",
              gradient: { shadeIntensity: 1, opacityFrom: 0.5, opacityTo: 0.1 },
            }
          : { type: "solid" },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: wt as "line" | "area",
    };
  }

  if (wt === "sparkline") {
    const options: ApexOptions = {
      ...common,
      chart: {
        ...common.chart,
        sparkline: { enabled: true },
      },
      stroke: { curve: "smooth", width: 2 },
      tooltip: { theme: mode, fixed: { enabled: false } },
      fill: {
        type: "gradient",
        gradient: { shadeIntensity: 0.6, opacityFrom: 0.4, opacityTo: 0.05 },
      },
      legend: { show: false },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "area",
    };
  }

  if (wt === "scatter") {
    const projected = series.map((s) => ({
      name: s.name,
      data: (s.data ?? []).map((y, i) => ({ x: categories[i] ?? i, y })),
    }));
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: { labels: { style: { colors: token.colorTextSecondary as string } } },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: projected as any,
      chartType: "scatter",
    };
  }

  if (wt === "heatmap") {
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      dataLabels: { enabled: false },
      plotOptions: {
        heatmap: {
          shadeIntensity: 0.5,
          colorScale: {
            ranges: [
              {
                from: 0,
                to: 0,
                name: "0",
                color: token.colorFillSecondary as string,
              },
            ],
          },
        },
      },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "heatmap",
    };
  }

  if (wt === "treemap") {
    const flat = (series[0]?.data ?? []).map((y, i) => ({
      x: categories[i] ?? String(i),
      y,
    }));
    const options: ApexOptions = {
      ...common,
      legend: { show: false },
      dataLabels: { enabled: true, style: { colors: ["#fff"] } },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: [{ data: flat }] as any,
      chartType: "treemap",
    };
  }

  if (wt === "radar") {
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: {
          style: { colors: Array(categories.length).fill(token.colorTextSecondary) },
        },
      },
      stroke: { width: 2 },
      fill: { opacity: 0.3 },
      markers: { size: 3 },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "radar",
    };
  }

  if (wt === "boxplot") {
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: { labels: { style: { colors: token.colorTextSecondary as string } } },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "boxPlot",
    };
  }

  if (wt === "candlestick") {
    const options: ApexOptions = {
      ...common,
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: { labels: { style: { colors: token.colorTextSecondary as string } } },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "candlestick",
    };
  }

  if (wt === "rangeBar") {
    const options: ApexOptions = {
      ...common,
      plotOptions: {
        bar: { horizontal: true, borderRadius: 4, barHeight: "70%" },
      },
      xaxis: {
        categories,
        labels: { style: { colors: token.colorTextSecondary as string } },
      },
      yaxis: { labels: { style: { colors: token.colorTextSecondary as string } } },
    };
    return {
      options: mergeOptions(options, (widget.chart_options ?? {}) as ApexOptions),
      series: series as any,
      chartType: "rangeBar",
    };
  }

  return {
    options: {
      ...common,
      xaxis: { categories },
    },
    series: series as any,
    chartType: "line",
  };
}

function mergeOptions(base: ApexOptions, overlay: ApexOptions): ApexOptions {
  const merged: ApexOptions = { ...base };
  for (const k of Object.keys(overlay) as (keyof ApexOptions)[]) {
    const baseV = (base as any)[k];
    const overlayV = (overlay as any)[k];
    if (
      baseV &&
      overlayV &&
      typeof baseV === "object" &&
      !Array.isArray(baseV) &&
      typeof overlayV === "object" &&
      !Array.isArray(overlayV)
    ) {
      (merged as any)[k] = { ...baseV, ...overlayV };
    } else {
      (merged as any)[k] = overlayV;
    }
  }
  return merged;
}
