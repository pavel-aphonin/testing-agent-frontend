import {
  DeleteOutlined,
  DownloadOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Dropdown,
  Popconfirm,
  Space,
  Tag,
  theme as antdTheme,
  Tooltip,
  Typography,
} from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { getWidgetData } from "@/api/dashboards";
import { WidgetHelp } from "@/components/dashboard/WidgetHelp";
import { WidgetRenderer } from "@/components/dashboard/WidgetRenderer";
import type { DashboardWidgetRead, WidgetDataResponse } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface Props {
  widget: DashboardWidgetRead;
  canEdit: boolean;
  deleting?: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void> | void;
}

const APEX_EXPORT_BLACKLIST = new Set<string>([
  "stat",
  "progress",
  "table",
  "custom",
]);

export function WidgetShell({ widget, canEdit, deleting = false, onEdit, onDelete }: Props) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const tagColorProps = useTagColorProps();
  const [helpOpen, setHelpOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const nav = useNavigate();

  const opts = (widget.chart_options ?? {}) as {
    _refresh_seconds?: number;
    _drilldown_url?: string;
  };
  const refreshInterval =
    opts._refresh_seconds && opts._refresh_seconds >= 10
      ? opts._refresh_seconds * 1000
      : undefined;
  const drilldownUrl = opts._drilldown_url?.trim() || undefined;

  const dataQ = useQuery({
    queryKey: ["widget-data", widget.id, widget.datasource_code, widget.datasource_params],
    queryFn: () => getWidgetData(widget.id),
    staleTime: 60_000,
    refetchInterval: refreshInterval,
    refetchIntervalInBackground: false,
  });

  const onDrilldown = () => {
    if (!drilldownUrl) return;
    const d = dataQ.data;
    let url = drilldownUrl;
    const cat = d?.categories?.[0] ?? "";
    const series = d?.series?.[0]?.name ?? "";
    const val = d?.series?.[0]?.data?.[0];
    url = url
      .replace(/\{category\}/g, encodeURIComponent(String(cat)))
      .replace(/\{series\}/g, encodeURIComponent(String(series)))
      .replace(/\{value\}/g, encodeURIComponent(String(val ?? "")));
    if (/^https?:\/\//.test(url)) {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      nav(url);
    }
  };

  const exportMenu = useMemo(() => {
    const safeName = (widget.title || "widget").replace(/[^\w\-Ѐ-ӿ]+/g, "_");
    const catHeader = t("dashboard.shell.csvCategoryCol");
    const handleData = (fmt: "csv" | "json") => () => {
      const d = dataQ.data;
      if (!d) return;
      try {
        const blob = fmt === "csv" ? toCsvBlob(d, catHeader) : toJsonBlob(d);
        downloadBlob(blob, `${safeName}.${fmt}`);
      } catch (err: any) {
        notify.error(err?.message ?? t("dashboard.shell.exportFailed"));
      }
    };

    const isApex = !APEX_EXPORT_BLACKLIST.has(widget.widget_type);

    const handleImage = (fmt: "png" | "svg") => async () => {
      try {
        const Apex = (window as any).ApexCharts;
        if (!Apex || !Apex.exec) {
          notify.error(t("dashboard.shell.apexUnavailable"));
          return;
        }
        if (fmt === "png") {
          const result = await Apex.exec(widget.id, "dataURI");
          const dataURI: string | undefined = result?.imgURI;
          if (!dataURI) {
            notify.error(t("dashboard.shell.emptyExport"));
            return;
          }
          const blob = dataURIToBlob(dataURI);
          downloadBlob(blob, `${safeName}.png`);
        } else {
          const svg: string = await Apex.exec(widget.id, "exportToSVG");
          if (!svg) {
            notify.error(t("dashboard.shell.emptyExport"));
            return;
          }
          downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${safeName}.svg`);
        }
      } catch (err: any) {
        notify.error(err?.message ?? t("dashboard.shell.exportImageFailed"));
      }
    };

    const items: { key: string; label: string; onClick: () => void }[] = [];
    if (isApex) {
      items.push({
        key: "png",
        label: t("dashboard.shell.downloadPng"),
        onClick: handleImage("png"),
      });
      items.push({
        key: "svg",
        label: t("dashboard.shell.downloadSvg"),
        onClick: handleImage("svg"),
      });
    }
    items.push({
      key: "csv",
      label: t("dashboard.shell.downloadCsv"),
      onClick: handleData("csv"),
    });
    items.push({
      key: "json",
      label: t("dashboard.shell.downloadJson"),
      onClick: handleData("json"),
    });
    return items;
  }, [dataQ.data, t, widget.id, widget.title, widget.widget_type]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: 10,
        overflow: "hidden",
      }}
    >
      {/* Title bar — drag handle for the grid (no data-no-drag here). */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 10px",
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          cursor: canEdit ? "grab" : "default",
          flexShrink: 0,
          userSelect: "none",
        }}
      >
        <Typography.Text
          strong
          ellipsis={{ tooltip: widget.title }}
          style={{ flex: 1, fontSize: 13 }}
        >
          {widget.title}
        </Typography.Text>
        {refreshInterval && (
          <Tooltip
            title={t("dashboard.shell.autoTooltip", {
              seconds: opts._refresh_seconds,
            })}
          >
            <Tag {...tagColorProps("processing", { fontSize: 10, margin: 0 })}>
              {t("dashboard.shell.autoBadge")}
            </Tag>
          </Tooltip>
        )}
        <Space size={2} data-no-drag="1">
          <Tooltip title={t("dashboard.shell.refreshNow")}>
            <Button
              type="text"
              size="small"
              icon={<ReloadOutlined spin={dataQ.isFetching} />}
              aria-label={`${t("dashboard.shell.refreshNow")}: ${widget.title}`}
              onClick={() => dataQ.refetch()}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          <Dropdown
            menu={{ items: exportMenu }}
            trigger={["click"]}
            open={exportOpen}
            onOpenChange={setExportOpen}
          >
            <Tooltip
              title={t("dashboard.shell.exportMenu")}
              open={exportOpen ? false : undefined}
            >
              <Button
                type="text"
                size="small"
                icon={<DownloadOutlined />}
                aria-label={`${t("dashboard.shell.exportMenu")}: ${widget.title}`}
                style={{ minWidth: 28, minHeight: 28 }}
              />
            </Tooltip>
          </Dropdown>
          <Tooltip title={t("dashboard.shell.helpBtn")}>
            <Button
              type="text"
              size="small"
              icon={<InfoCircleOutlined />}
              aria-label={`${t("dashboard.shell.helpBtn")}: ${widget.title}`}
              onClick={() => setHelpOpen(true)}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          {canEdit && (
            <>
              <Tooltip title={t("dashboard.shell.settingsBtn")}>
                <Button
                  type="text"
                  size="small"
                  icon={<SettingOutlined />}
                  aria-label={`${t("dashboard.shell.settingsBtn")}: ${widget.title}`}
                  onClick={onEdit}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
              <Popconfirm
                title={t("dashboard.shell.deleteConfirm")}
                open={deleteConfirmOpen}
                onOpenChange={setDeleteConfirmOpen}
                onConfirm={() => onDelete()}
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
                okButtonProps={{ danger: true }}
              >
                <Tooltip
                  title={t("dashboard.shell.deleteBtn")}
                  open={deleteConfirmOpen ? false : undefined}
                >
                  <Button
                    type="text"
                    size="small"
                    danger
                    loading={deleting}
                    icon={<DeleteOutlined />}
                    aria-label={`${t("dashboard.shell.deleteBtn")}: ${widget.title}`}
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                </Tooltip>
              </Popconfirm>
            </>
          )}
        </Space>
      </div>

      {/* Widget body — keyboard accessible when drilldown link is configured */}
      <div
        data-no-drag="1"
        role={drilldownUrl ? "link" : undefined}
        tabIndex={drilldownUrl ? 0 : undefined}
        aria-label={
          drilldownUrl
            ? t("dashboard.shell.drilldownAria", { title: widget.title })
            : undefined
        }
        onClick={drilldownUrl ? onDrilldown : undefined}
        onKeyDown={
          drilldownUrl
            ? (e) => {
                if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                  e.preventDefault();
                  onDrilldown();
                }
              }
            : undefined
        }
        style={{
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          padding: widget.widget_type === "table" ? 0 : 8,
          overflow: widget.widget_type === "table" ? "auto" : "hidden",
          cursor: drilldownUrl ? "pointer" : "default",
        }}
        title={drilldownUrl ? t("dashboard.shell.drilldownHint") : undefined}
      >
        <WidgetRenderer
          widget={widget}
          data={dataQ.data}
          loading={dataQ.isLoading}
        />
      </div>

      <WidgetHelp widget={widget} open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

/* ═══ Export helpers ═══ */

function escapeCsv(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsvBlob(d: WidgetDataResponse, categoryHeader: string): Blob {
  const lines: string[] = [];

  if (d.is_tabular) {
    const cols = d.columns ?? [];
    lines.push(cols.map((c) => escapeCsv(c.name)).join(","));
    for (const row of d.rows ?? []) {
      lines.push(row.map(escapeCsv).join(","));
    }
  } else {
    const cats = d.categories ?? [];
    const series = d.series ?? [];
    lines.push([escapeCsv(categoryHeader), ...series.map((s) => escapeCsv(s.name))].join(","));
    const maxLen = Math.max(cats.length, ...series.map((s) => s.data.length));
    for (let i = 0; i < maxLen; i++) {
      const cat = cats[i] ?? "";
      const row = [escapeCsv(cat), ...series.map((s) => escapeCsv(s.data[i]))];
      lines.push(row.join(","));
    }
  }

  return new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
}

function toJsonBlob(d: WidgetDataResponse): Blob {
  const clean: Partial<WidgetDataResponse> = { ...d };
  delete clean.error;
  return new Blob([JSON.stringify(clean, null, 2)], { type: "application/json" });
}

function dataURIToBlob(uri: string): Blob {
  const [header, body = ""] = uri.split(",");
  const mime = /:([^;]+);/.exec(header)?.[1] ?? "application/octet-stream";
  const isBase64 = /;base64/i.test(header);
  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mime });
  }
  const bin = atob(body);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
