import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Col,
  ColorPicker,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Typography,
  theme,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import {
  addWidget,
  createWidgetTemplate,
  listDatasources,
  listWidgetPackages,
  updateWidget,
} from "@/api/dashboards";
import { useWorkspaceStore } from "@/store/workspace";
import type { DashboardWidgetRead, WidgetType } from "@/types";
import { useRunCopy } from "@/components/runs/RunDesign";
import { notify } from "@/utils/notify";

/**
 * Settings drawer for a single widget. Lets the user change:
 *   - title
 *   - widget type (with a warning if the new type would need fewer
 *     data series than the current source returns)
 *   - data source
 *   - a few chart_options (colors, show legend, labels, smoothing)
 *
 * Kept deliberately non-exhaustive: Apex has ~40 config knobs per
 * chart type and a "full editor" is never what the end user wants.
 * Power users can edit chart_options JSON directly via the "Ещё"
 * section.
 */

interface Props {
  dashId: string;
  widget: DashboardWidgetRead | null;
  onClose: () => void;
}

// Widgets grouped by "how many dataseries do you need from the source".
// When switching between groups we warn about a data-shape mismatch
// (the backend source still returns the same shape, but the chart
// will represent it differently — sometimes meaningfully, sometimes
// nonsensically).
const SINGLE_SERIES: WidgetType[] = [
  "pie", "donut", "radialBar", "polarArea", "funnel", "treemap",
  "stat", "progress", "sparkline",
];
const TABULAR: WidgetType[] = ["table"];
// Custom packages handle their own shape — treat as "any", no warning
// on source switches.

// Widget types where the annotation editor (PER-11) doesn't make
// sense — they don't render an Apex axis to overlay lines onto.
const ANNO_HIDDEN_TYPES = new Set<string>([
  "stat", "progress", "table", "custom",
  // Pie-family also has no axes; skip there too.
  "pie", "donut", "polarArea", "radialBar", "funnel",
]);

/** Apex annotations.{xaxis,yaxis} → flat row list for the Form.List
 *  editor. Numeric values become numbers; strings (dates, categories)
 *  pass through. */
function extractAnnotations(
  apex: { xaxis?: any[]; yaxis?: any[] } | undefined,
): { axis: "y" | "x"; value: string; label: string; color: string }[] {
  if (!apex) return [];
  const out: { axis: "y" | "x"; value: string; label: string; color: string }[] = [];
  for (const a of apex.yaxis ?? []) {
    const rawCol = a?.borderColor ?? "#cf1322";
    out.push({
      axis: "y",
      value: String(a?.y ?? ""),
      label: String(a?.label?.text ?? ""),
      color: String(rawCol).toLowerCase() === "#ff4d4f" ? "#cf1322" : rawCol,
    });
  }
  for (const a of apex.xaxis ?? []) {
    out.push({
      axis: "x",
      value: String(a?.x ?? ""),
      label: String(a?.label?.text ?? ""),
      color: a?.borderColor ?? "#1d39c4",
    });
  }
  return out;
}

/** Flat row list → Apex annotations.{xaxis,yaxis} shape. Returns
 *  ``undefined`` when there's nothing to write so the caller can
 *  ``delete`` the field instead of leaving an empty container. */
function getAnnoTextColor(bgHex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(bgHex.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1]!, 16);
  const srgb = [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * srgb[0]! + 0.7152 * srgb[1]! + 0.0722 * srgb[2]!;
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0556 ? "#ffffff" : "#111113";
}

function packAnnotations(
  rows: { axis: "y" | "x"; value: string; label: string; color: string }[],
): { xaxis?: any[]; yaxis?: any[] } | undefined {
  const yaxis: any[] = [];
  const xaxis: any[] = [];
  for (const r of rows) {
    const value = (r?.value ?? "").trim();
    if (!value) continue;
    const label = (r?.label ?? "").trim();
    const rawColor = r?.color || (r.axis === "y" ? "#cf1322" : "#1d39c4");
    const color =
      rawColor.trim().toLowerCase() === "#ff4d4f" ? "#cf1322" : rawColor;
    const fgColor = getAnnoTextColor(color);
    const numeric = Number(value);
    const yval = !Number.isNaN(numeric) && /^-?\d/.test(value) ? numeric : value;
    if (r.axis === "y") {
      yaxis.push({
        y: yval,
        borderColor: color,
        strokeDashArray: 4,
        label: label
          ? {
              text: label,
              borderColor: color,
              style: { color: fgColor, background: color, fontSize: "11px" },
            }
          : undefined,
      });
    } else {
      xaxis.push({
        x: yval,
        borderColor: color,
        strokeDashArray: 4,
        label: label
          ? {
              text: label,
              borderColor: color,
              orientation: "horizontal",
              style: { color: fgColor, background: color, fontSize: "11px" },
            }
          : undefined,
      });
    }
  }
  if (!yaxis.length && !xaxis.length) return undefined;
  const out: { xaxis?: any[]; yaxis?: any[] } = {};
  if (yaxis.length) out.yaxis = yaxis;
  if (xaxis.length) out.xaxis = xaxis;
  return out;
}

const WIDGET_TYPES: WidgetType[] = [
  "stat",
  "progress",
  "sparkline",
  "custom",
  "line",
  "area",
  "bar",
  "barHorizontal",
  "mixed",
  "rangeArea",
  "rangeBar",
  "funnel",
  "candlestick",
  "boxplot",
  "bubble",
  "scatter",
  "heatmap",
  "treemap",
  "pie",
  "donut",
  "radar",
  "polarArea",
  "radialBar",
  "table",
];

function seriesGroup(t: WidgetType): "single" | "multi" | "tabular" {
  if (SINGLE_SERIES.includes(t)) return "single";
  if (TABULAR.includes(t)) return "tabular";
  return "multi";
}

export function WidgetSettingsDrawer({ dashId, widget, onClose }: Props) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const [templateForm] = Form.useForm<{ name: string; description?: string; icon?: string }>();
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [pendingTypePatch, setPendingTypePatch] = useState<Partial<DashboardWidgetRead> | null>(null);
  const ws = useWorkspaceStore((s) => s.current);

  const validateJsonObject = useCallback(
    (_: unknown, val: unknown): Promise<void> => {
      const str = typeof val === "string" ? val.trim() : "";
      if (!str) return Promise.resolve();
      try {
        const parsed = JSON.parse(str);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return Promise.reject(new Error(t("dashboard.widgetSettings.jsonObjError")));
        }
        return Promise.resolve();
      } catch {
        return Promise.reject(new Error(t("dashboard.widgetSettings.jsonSyntaxError")));
      }
    },
    [t],
  );

  const widgetTypeOptions = useMemo(
    () =>
      WIDGET_TYPES.map((wt) => ({
        value: wt,
        label: t(`dashboard.widgetTypes.${wt}`),
      })),
    [t],
  );

  const saveTemplateM = useMutation({
    mutationFn: (v: {
      name: string; description?: string; icon?: string;
    }) => {
      if (!widget || !ws) throw new Error("missing ctx");
      return createWidgetTemplate(ws.id, {
        name: v.name.trim(),
        description: v.description?.trim() || undefined,
        icon: v.icon?.trim() || undefined,
        widget_type: widget.widget_type,
        datasource_code: widget.datasource_code,
        datasource_params: widget.datasource_params,
        chart_options: widget.chart_options,
        default_w: widget.grid_w,
        default_h: widget.grid_h,
      });
    },
    onSuccess: () => {
      notify.success(t("dashboard.widgetSettings.templateSavedToast"));
      qc.invalidateQueries({ queryKey: ["widget-templates"] });
      setTemplateModalOpen(false);
      templateForm.resetFields();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const askSaveTemplate = () => {
    templateForm.setFieldsValue({
      name: widget?.title ?? "",
      description: "",
      icon: "",
    });
    setTemplateModalOpen(true);
  };

  const dsQ = useQuery({
    queryKey: ["datasources"],
    queryFn: listDatasources,
    staleTime: 10 * 60_000,
  });

  // Custom-widget packages of the workspace, only active ones — used
  // by the package picker that appears when widget_type === "custom".
  const pkgQ = useQuery({
    queryKey: ["widget-packages", ws?.id ?? "none", "active-only"],
    queryFn: () => (ws ? listWidgetPackages(ws.id, true) : Promise.resolve([])),
    enabled: Boolean(ws),
    staleTime: 60_000,
  });

  // Bucket datasources by group key so the Select can render them as
  // ``<optgroup>``s. Same order as the groups list from the backend.
  const grouped = useMemo(() => {
    const out: { label: string; options: { value: string; label: React.ReactNode }[] }[] = [];
    const groups = dsQ.data?.groups ?? [];
    const items = dsQ.data?.items ?? [];
    const kindLabel = (k: string) =>
      t(`dashboard.widgetSettings.kinds.${k}`, { defaultValue: k });
    for (const g of groups) {
      const opts = items
        .filter((i) => (i.group ?? "") === g.code)
        .map((i) => ({
          value: i.code,
          label: (
            <div>
              <div>{i.name}</div>
              <Typography.Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                {kindLabel(i.kind)} · {i.code}
              </Typography.Text>
            </div>
          ),
        }));
      if (opts.length) out.push({ label: g.name, options: opts });
    }
    const ungrouped = items
      .filter((i) => !groups.find((g) => g.code === i.group))
      .map((i) => ({
        value: i.code,
        label: (
          <div>
            <div>{i.name}</div>
            <Typography.Text type="secondary" style={{ fontSize: 11, display: "block" }}>
              {kindLabel(i.kind)} · {i.code}
            </Typography.Text>
          </div>
        ),
      }));
    if (ungrouped.length) out.push({ label: t("dashboard.widgetSettings.groupOther"), options: ungrouped });
    return out;
  }, [dsQ.data, t]);

  // Live-watch widget_type so the KPI/Progress block can show/hide based
  // on the current selection (not just the saved widget). Without watch,
  // toggling type → save was the only way to reveal those fields.
  const watchedType = Form.useWatch("widget_type", form);

  // Annotations (PER-11) — extracted as a flat list of editable rows so
  // we can render them as a Form.List instead of asking the user to
  // hand-write Apex's nested annotations.yaxis schema. Mapped to/from
  // chart_options.annotations on submit.
  type AnnoRow = { axis: "y" | "x"; value: string; label: string; color: string };

  useEffect(() => {
    if (widget) {
      const opts = (widget.chart_options ?? {}) as any;
      form.setFieldsValue({
        title: widget.title,
        widget_type: widget.widget_type,
        datasource_code: widget.datasource_code,
        datasource_params: JSON.stringify(widget.datasource_params ?? {}, null, 2),
        chart_options: JSON.stringify(widget.chart_options ?? {}, null, 2),
        // Quick-options mirrored out of chart_options so the UI can
        // read them as form fields. Saved back on submit via mergeQuickOptions.
        quick_stacked: opts?.chart?.stacked === true,
        quick_smooth: opts?.stroke?.curve === "smooth",
        quick_no_legend: opts?.legend?.show === false,
        quick_refresh_seconds: opts?._refresh_seconds ?? 0,
        quick_drilldown_url: opts?._drilldown_url ?? "",
        // KPI/Progress options — top-level in chart_options (no underscore
        // prefix because the renderer reads them as native ``opts.X``).
        kpi_unit: opts?.unit ?? "",
        kpi_precision: opts?.precision ?? 0,
        kpi_good_direction: opts?.goodDirection ?? "up",
        kpi_compare_baseline: opts?.compareBaseline ?? "previous",
        progress_target: opts?.target ?? 100,
        progress_style: opts?.style ?? "circle",
        progress_stroke_color: opts?.strokeColor ?? "",
        // Custom widget package id — surfaced as a Select instead of
        // raw JSON so users don't have to copy UUIDs from the packages
        // page. Stored top-level in chart_options.package_id.
        custom_package_id: opts?.package_id ?? "",
        // Annotations: flatten the Apex shape into [{axis, value, label, color}]
        // for the Form.List editor; merged back on save by mergeQuickOptions.
        annotations: extractAnnotations(opts?.annotations),
      });
    } else {
      setTemplateModalOpen(false);
      setPendingTypePatch(null);
    }
  }, [widget, form]);

  // Merge quick-option toggles into the raw chart_options blob.
  // Underscore-prefixed keys (``_refresh_seconds``, ``_drilldown_url``)
  // are NOT part of Apex's schema — they're our own extensions; Apex
  // ignores them, our renderer/refresh logic reads them. KPI/Progress
  // keys (unit, precision, target, style, ...) are read by Stat/Progress
  // renderers from top-level chart_options, so we set them without
  // an underscore prefix to keep WidgetRenderer code unchanged.
  const mergeQuickOptions = (
    rawOpts: Record<string, unknown>,
    quick: {
      stacked?: boolean;
      smooth?: boolean;
      no_legend?: boolean;
      refresh_seconds?: number;
      drilldown_url?: string;
      widget_type?: string;
      kpi_unit?: string;
      kpi_precision?: number;
      kpi_good_direction?: "up" | "down";
      kpi_compare_baseline?: "first" | "previous";
      progress_target?: number;
      progress_style?: "line" | "circle" | "dashboard";
      progress_stroke_color?: string;
      custom_package_id?: string;
      annotations?: AnnoRow[];
    },
  ) => {
    const out: any = { ...rawOpts };
    if (quick.stacked !== undefined) {
      out.chart = { ...(out.chart ?? {}), stacked: quick.stacked };
    }
    if (quick.smooth !== undefined) {
      out.stroke = { ...(out.stroke ?? {}), curve: quick.smooth ? "smooth" : "straight" };
    }
    if (quick.no_legend !== undefined) {
      out.legend = { ...(out.legend ?? {}), show: !quick.no_legend };
    }
    if (quick.refresh_seconds && quick.refresh_seconds > 0) {
      out._refresh_seconds = quick.refresh_seconds;
    } else {
      delete out._refresh_seconds;
    }
    if (quick.drilldown_url && quick.drilldown_url.trim()) {
      out._drilldown_url = quick.drilldown_url.trim();
    } else {
      delete out._drilldown_url;
    }

    // KPI block — applies to ``stat`` and ``sparkline`` (label/unit are
    // also relevant for sparkline tooltip in the future).
    const isKpiType = quick.widget_type === "stat" || quick.widget_type === "sparkline";
    if (isKpiType) {
      if (quick.kpi_unit !== undefined) {
        if (quick.kpi_unit.trim()) out.unit = quick.kpi_unit.trim();
        else delete out.unit;
      }
      if (quick.kpi_precision !== undefined && quick.kpi_precision >= 0) {
        out.precision = quick.kpi_precision;
      }
      if (quick.widget_type === "stat") {
        if (quick.kpi_good_direction) out.goodDirection = quick.kpi_good_direction;
        if (quick.kpi_compare_baseline) out.compareBaseline = quick.kpi_compare_baseline;
      }
    }

    // Annotations (PER-11): pack the flat row list back into Apex's
    // nested annotations.{xaxis,yaxis} shape. Empty rows are dropped.
    // ``undefined`` annotations field means "user didn't open the
    // editor" — leave whatever's already in chart_options untouched.
    if (Array.isArray(quick.annotations)) {
      const packed = packAnnotations(quick.annotations);
      if (packed) out.annotations = packed;
      else delete out.annotations;
    }

    // Custom widget — package_id selection from the dropdown.
    if (quick.widget_type === "custom") {
      if (quick.custom_package_id && quick.custom_package_id.trim()) {
        out.package_id = quick.custom_package_id.trim();
      } else {
        delete out.package_id;
      }
    }

    // Progress block.
    if (quick.widget_type === "progress") {
      if (quick.kpi_unit !== undefined) {
        if (quick.kpi_unit.trim()) out.unit = quick.kpi_unit.trim();
        else delete out.unit;
      }
      if (quick.kpi_precision !== undefined && quick.kpi_precision >= 0) {
        out.precision = quick.kpi_precision;
      }
      if (quick.progress_target !== undefined && quick.progress_target > 0) {
        out.target = quick.progress_target;
      }
      if (quick.progress_style) out.style = quick.progress_style;
      if (quick.progress_stroke_color && quick.progress_stroke_color.trim()) {
        out.strokeColor = quick.progress_stroke_color.trim();
      } else {
        delete out.strokeColor;
      }
    }

    return out;
  };

  const tr=useRunCopy();
  const updateM = useMutation({
    mutationFn: (patch: Partial<DashboardWidgetRead>) =>
      widget!.id ? updateWidget(widget!.id, patch) : addWidget(dashId,{
        title:widget!.title, grid_x:widget!.grid_x,grid_y:widget!.grid_y,grid_w:widget!.grid_w,grid_h:widget!.grid_h,
        ...patch, widget_type:patch.widget_type ?? widget!.widget_type,
      }),
    onSuccess: () => {
      notify.success(widget!.id?t("dashboard.widgetSettings.savedToast"):tr("Виджет добавлен","Widget added"));
      qc.invalidateQueries({ queryKey: ["dashboard", dashId] });
      qc.invalidateQueries({ queryKey: ["widget-data", widget!.id] });
      onClose();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  if (!widget) return null;

  const commit = (patch: Partial<DashboardWidgetRead>) => {
    // Warn on cross-group switch (e.g. line → pie). Data won't break
    // the render (pie just shows the first series), but the user
    // should know.
    if (patch.widget_type && patch.widget_type !== widget.widget_type) {
      const fromG = seriesGroup(widget.widget_type);
      const toG = seriesGroup(patch.widget_type);
      if (fromG !== toG) {
        setPendingTypePatch(patch);
        return;
      }
    }
    updateM.mutate(patch);
  };

  const handleSave = () => {
    form.validateFields().then((v) => {
      const params: Record<string, unknown> = v.datasource_params?.trim()
        ? JSON.parse(v.datasource_params)
        : {};
      let opts: Record<string, unknown> = v.chart_options?.trim()
        ? JSON.parse(v.chart_options)
        : {};
      opts = mergeQuickOptions(opts, {
        stacked: v.quick_stacked,
        smooth: v.quick_smooth,
        no_legend: v.quick_no_legend,
        refresh_seconds: v.quick_refresh_seconds,
        drilldown_url: v.quick_drilldown_url,
        widget_type: v.widget_type,
        kpi_unit: v.kpi_unit,
        kpi_precision: v.kpi_precision,
        kpi_good_direction: v.kpi_good_direction,
        kpi_compare_baseline: v.kpi_compare_baseline,
        progress_target: v.progress_target,
        progress_style: v.progress_style,
        progress_stroke_color:
          typeof v.progress_stroke_color === "string"
            ? v.progress_stroke_color
            : v.progress_stroke_color?.toHexString?.() ?? "",
        custom_package_id: v.custom_package_id,
        annotations: (v.annotations ?? []).map((a: any) => ({
          axis: a?.axis ?? "y",
          value: String(a?.value ?? ""),
          label: String(a?.label ?? ""),
          color:
            typeof a?.color === "string"
              ? a.color
              : a?.color?.toHexString?.() ?? "",
        })),
      });
      commit({
        title: v.title,
        widget_type: v.widget_type,
        datasource_code: v.datasource_code,
        datasource_params: params,
        chart_options: opts,
      });
    });
  };

  const fromG = seriesGroup(widget.widget_type);
  const toG = pendingTypePatch?.widget_type
    ? seriesGroup(pendingTypePatch.widget_type)
    : fromG;

  return (
    <>
    <Drawer
      rootClassName="mk-widget-settings"
      open={!!widget}
      onClose={onClose}
      title={t("dashboard.widgetSettings.drawerTitle", { title: widget.title })}
      size="min(540px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
      }}
      destroyOnHidden
      footer={
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <Button onClick={askSaveTemplate}>
            {t("dashboard.widgetSettings.saveAsTemplate")}
          </Button>
          <Space>
            <Button onClick={onClose}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              onClick={handleSave}
              loading={updateM.isPending}
            >
              {t("common.save")}
            </Button>
          </Space>
        </div>
      }
    >
      <Form form={form} layout="vertical">
        <Form.Item
          name="title"
          label={t("dashboard.widgetSettings.titleLabel")}
          rules={[{ required: true, min: 1, max: 200 }]}
        >
          <Input placeholder={t("dashboard.widgetSettings.titlePlaceholder")} />
        </Form.Item>

        <Form.Item name="widget_type" label={t("dashboard.widgetSettings.typeLabel")}>
          <Select
            listHeight={280}
            showSearch={{ optionFilterProp: "label" }}
            options={widgetTypeOptions}
          />
        </Form.Item>

        <Form.Item
          name="datasource_code"
          label={t("dashboard.widgetSettings.datasourceLabel")}
          extra={t("dashboard.widgetSettings.datasourceExtra")}
        >
          <Select
            allowClear
            listHeight={280}
            loading={dsQ.isLoading}
            options={grouped}
            placeholder={t("dashboard.widgetSettings.datasourcePlaceholder")}
            showSearch={{
              filterOption: (input, option) => {
                const value = (option as { value?: string } | undefined)?.value;
                if (!value) return false;
                const q = input.toLowerCase();
                const code = String(value).toLowerCase();
                const meta = (dsQ.data?.items ?? []).find((i) => i.code === value);
                const name = (meta?.name ?? "").toLowerCase();
                return code.includes(q) || name.includes(q);
              },
            }}
          />
        </Form.Item>

        <Form.Item
          name="datasource_params"
          label={t("dashboard.widgetSettings.paramsLabel")}
          extra={t("dashboard.widgetSettings.paramsExtra")}
          rules={[{ validator: validateJsonObject }]}
        >
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 6 }}
            style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: 12 }}
          />
        </Form.Item>

        <Divider titlePlacement="left" style={{ marginTop: 8, fontSize: 13 }}>
          {t("dashboard.widgetSettings.quickDivider")}
        </Divider>

        <Space orientation="vertical" size={8} style={{ width: "100%", marginBottom: 12 }}>
          <Form.Item name="quick_stacked" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Checkbox>
              {t("dashboard.widgetSettings.stackedCheckbox")}
            </Checkbox>
          </Form.Item>
          <Form.Item name="quick_smooth" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Checkbox>
              {t("dashboard.widgetSettings.smoothCheckbox")}
            </Checkbox>
          </Form.Item>
          <Form.Item name="quick_no_legend" valuePropName="checked" style={{ marginBottom: 0 }}>
            <Checkbox>
              {t("dashboard.widgetSettings.hideLegendCheckbox")}
            </Checkbox>
          </Form.Item>

          <Form.Item
            name="quick_refresh_seconds"
            label={t("dashboard.widgetSettings.refreshSecondsLabel")}
            style={{ marginBottom: 0 }}
            extra={
              <span>
                {t("dashboard.widgetSettings.refreshSecondsExtra")}
              </span>
            }
          >
            <InputNumber min={0} max={3600} step={30} style={{ width: 160 }} />
          </Form.Item>

          <Form.Item
            name="quick_drilldown_url"
            label={t("dashboard.widgetSettings.drilldownLabel")}
            style={{ marginBottom: 0 }}
            extra={
              <span>
                {t("dashboard.widgetSettings.drilldownExtraPrefix")}{" "}
                <Typography.Text code>{"{category}"}</Typography.Text>,{" "}
                <Typography.Text code>{"{series}"}</Typography.Text>,{" "}
                <Typography.Text code>{"{value}"}</Typography.Text>.{" "}
                {t("dashboard.widgetSettings.drilldownExtraExample")}{" "}
                <Typography.Text code>/runs?status={"{category}"}</Typography.Text>
              </span>
            }
          >
            <Input placeholder="/runs" allowClear />
          </Form.Item>
        </Space>

        {!ANNO_HIDDEN_TYPES.has(watchedType ?? "") && (
          <>
            <Divider titlePlacement="left" style={{ marginTop: 4, fontSize: 13 }}>
              {t("dashboard.widgetSettings.annotationsDivider")}
            </Divider>
            <Form.List name="annotations">
              {(fields, { add, remove }) => (
                <Space orientation="vertical" size={8} style={{ width: "100%", marginBottom: 12 }}>
                  {fields.map((field) => (
                    <div
                      key={field.key}
                      style={{
                        padding: "8px 10px",
                        borderRadius: 6,
                        border: `1px solid ${token.colorBorderSecondary}`,
                        background: token.colorFillQuaternary,
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                      }}
                    >
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <Form.Item
                          {...field}
                          name={[field.name, "axis"]}
                          style={{ marginBottom: 0, width: 84, flexShrink: 0 }}
                        >
                          <Select
                            size="small"
                            options={[
                              { value: "y", label: t("dashboard.widgetSettings.axisY") },
                              { value: "x", label: t("dashboard.widgetSettings.axisX") },
                            ]}
                          />
                        </Form.Item>
                        <Form.Item
                          {...field}
                          name={[field.name, "value"]}
                          style={{ marginBottom: 0, flex: 1, minWidth: 0 }}
                        >
                          <Input
                            size="small"
                            placeholder={t("dashboard.widgetSettings.annoValuePlaceholder")}
                          />
                        </Form.Item>
                        <Form.Item
                          {...field}
                          name={[field.name, "color"]}
                          style={{ marginBottom: 0, flexShrink: 0 }}
                        >
                          <ColorPicker size="small" showText={false} format="hex" />
                        </Form.Item>
                        <Popconfirm
                          title={t("dashboard.widgetSettings.deleteAnnoConfirm")}
                          onConfirm={() => remove(field.name)}
                          okText={t("common.delete")}
                          cancelText={t("common.cancel")}
                          okButtonProps={{ danger: true }}
                        >
                          <Button
                            size="small"
                            type="text"
                            danger
                            aria-label={t("dashboard.widgetSettings.deleteAnnoAria")}
                            style={{ flexShrink: 0, minHeight: 28 }}
                          >
                            {t("common.delete")}
                          </Button>
                        </Popconfirm>
                      </div>
                      <Form.Item
                        {...field}
                        name={[field.name, "label"]}
                        style={{ marginBottom: 0 }}
                      >
                        <Input
                          size="small"
                          placeholder={t("dashboard.widgetSettings.annoLabelPlaceholder")}
                        />
                      </Form.Item>
                    </div>
                  ))}
                  <Space wrap>
                    <Button
                      size="small"
                      onClick={() => add({ axis: "y", value: "", label: "", color: "#cf1322" })}
                    >
                      {t("dashboard.widgetSettings.addHorizontalY")}
                    </Button>
                    <Button
                      size="small"
                      onClick={() => add({ axis: "x", value: "", label: "", color: "#1d39c4" })}
                    >
                      {t("dashboard.widgetSettings.addVerticalX")}
                    </Button>
                  </Space>
                </Space>
              )}
            </Form.List>
          </>
        )}

        {watchedType === "custom" && (
          <>
            <Divider titlePlacement="left" style={{ marginTop: 4, fontSize: 13 }}>
              {t("dashboard.widgetSettings.packageDivider")}
            </Divider>
            <Form.Item
              name="custom_package_id"
              label={t("dashboard.widgetSettings.packageLabel")}
              style={{ marginBottom: 12 }}
              extra={
                pkgQ.data && pkgQ.data.length === 0 ? (
                  <span>
                    {t("dashboard.widgetSettings.noActivePackages")}{" "}
                    <Link to="/widget-packages" onClick={onClose}>
                      {t("dashboard.widgetSettings.createPackageLink")}
                    </Link>
                  </span>
                ) : (
                  <span>
                    {t("dashboard.widgetSettings.packageExtra")}{" "}
                    <Link to="/widget-packages" onClick={onClose}>
                      {t("dashboard.widgetSettings.managePackagesLink", {
                        defaultValue: "Управление пакетами виджетов",
                      })}
                    </Link>
                  </span>
                )
              }
            >
              <Select
                allowClear
                loading={pkgQ.isLoading}
                placeholder={t("dashboard.widgetSettings.packagePlaceholder")}
                options={(pkgQ.data ?? []).map((p) => ({
                  value: p.id,
                  label: (
                    <span>
                      {p.icon && p.icon !== "🧩" ? `${p.icon} ` : ""}
                      {p.name}
                      <Typography.Text type="secondary" style={{ fontSize: 11, marginLeft: 6 }}>
                        v{p.version} · {p.code}
                      </Typography.Text>
                    </span>
                  ),
                }))}
                showSearch={{
                  filterOption: (input, option) => {
                    const value = (option as { value?: string } | undefined)?.value;
                    if (!value) return false;
                    const meta = (pkgQ.data ?? []).find((p) => p.id === value);
                    if (!meta) return false;
                    const q = input.toLowerCase();
                    return (
                      meta.name.toLowerCase().includes(q) ||
                      meta.code.toLowerCase().includes(q)
                    );
                  },
                }}
              />
            </Form.Item>
          </>
        )}

        {(watchedType === "stat" || watchedType === "progress" || watchedType === "sparkline") && (
          <>
            <Divider titlePlacement="left" style={{ marginTop: 4, fontSize: 13 }}>
              {watchedType === "progress"
                ? t("dashboard.widgetSettings.progressDivider")
                : t("dashboard.widgetSettings.kpiDivider")}
            </Divider>
            <Space orientation="vertical" size={8} style={{ width: "100%", marginBottom: 12 }}>
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item
                    name="kpi_unit"
                    label={t("dashboard.widgetSettings.unitLabel")}
                    style={{ marginBottom: 0 }}
                    extra={t("dashboard.widgetSettings.unitExtra")}
                  >
                    <Input maxLength={16} placeholder="—" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="kpi_precision"
                    label={t("dashboard.widgetSettings.precisionLabel")}
                    style={{ marginBottom: 0 }}
                  >
                    <InputNumber min={0} max={4} style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
              </Row>

              {watchedType === "stat" && (
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item
                      name="kpi_good_direction"
                      label={t("dashboard.widgetSettings.goodDirectionLabel")}
                      style={{ marginBottom: 0 }}
                      extra={t("dashboard.widgetSettings.goodDirectionExtra")}
                    >
                      <Select
                        options={[
                          { value: "up", label: t("dashboard.widgetSettings.goodUp") },
                          { value: "down", label: t("dashboard.widgetSettings.goodDown") },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      name="kpi_compare_baseline"
                      label={t("dashboard.widgetSettings.compareBaselineLabel")}
                      style={{ marginBottom: 0 }}
                    >
                      <Select
                        options={[
                          { value: "previous", label: t("dashboard.widgetSettings.comparePrev") },
                          { value: "first", label: t("dashboard.widgetSettings.compareFirst") },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              )}

              {watchedType === "progress" && (
                <>
                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item
                        name="progress_target"
                        label={t("dashboard.widgetSettings.targetLabel")}
                        style={{ marginBottom: 0 }}
                        extra={t("dashboard.widgetSettings.targetExtra")}
                      >
                        <InputNumber min={1} step={1} style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="progress_style"
                        label={t("dashboard.widgetSettings.styleLabel")}
                        style={{ marginBottom: 0 }}
                      >
                        <Select
                          options={[
                            { value: "circle", label: t("dashboard.widgetSettings.styleCircle") },
                            { value: "dashboard", label: t("dashboard.widgetSettings.styleDashboard") },
                            { value: "line", label: t("dashboard.widgetSettings.styleLine") },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item
                    name="progress_stroke_color"
                    label={t("dashboard.widgetSettings.strokeColorLabel")}
                    style={{ marginBottom: 0 }}
                    extra={t("dashboard.widgetSettings.strokeColorExtra")}
                  >
                    <ColorPicker showText format="hex" />
                  </Form.Item>
                </>
              )}
            </Space>
          </>
        )}

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={t("dashboard.widgetSettings.advancedAlertTitle")}
          description={
            <span>
              {t("dashboard.widgetSettings.advancedAlertDesc")}
              <br />
              {t("dashboard.widgetSettings.advancedAlertExample")}{" "}
              <Typography.Text code>{"{\"annotations\":{\"yaxis\":[{\"y\":100,\"label\":{\"text\":\"Target\"}}]}}"}</Typography.Text>.
            </span>
          }
        />

        <Form.Item
          name="chart_options"
          label={t("dashboard.widgetSettings.chartOptionsLabel")}
          extra={t("dashboard.widgetSettings.chartOptionsExtra")}
          rules={[{ validator: validateJsonObject }]}
        >
          <Input.TextArea
            autoSize={{ minRows: 3, maxRows: 10 }}
            style={{ fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: 12 }}
          />
        </Form.Item>
      </Form>
    </Drawer>

    <Modal
      open={templateModalOpen}
      title={t("dashboard.widgetSettings.saveAsTemplate")}
      okText={t("common.save")}
      cancelText={t("common.cancel")}
      confirmLoading={saveTemplateM.isPending}
      onCancel={() => setTemplateModalOpen(false)}
      onOk={() =>
        templateForm.validateFields().then((vals) => {
          if (!vals.name?.trim()) {
            notify.error(t("dashboard.widgetSettings.templateNameRequired"));
            return;
          }
          saveTemplateM.mutate(vals);
        })
      }
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
        {t("dashboard.widgetSettings.templateModalDesc")}
      </Typography.Paragraph>
      <Form form={templateForm} layout="vertical">
        <Form.Item
          label={t("dashboard.widgetSettings.titleLabel")}
          name="name"
          rules={[
            {
              required: true,
              whitespace: true,
              min: 1,
              max: 200,
              message: t("dashboard.widgetSettings.templateNameRequired"),
            },
          ]}
        >
          <Input placeholder={t("dashboard.widgetSettings.templateNamePlaceholder")} />
        </Form.Item>
        <Form.Item label={t("dashboard.createModal.iconLabel")} name="icon">
          <Input placeholder="KPI" maxLength={8} />
        </Form.Item>
        <Form.Item label={t("dashboard.createModal.descriptionLabel")} name="description">
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 4 }}
            placeholder={t("dashboard.widgetSettings.templateDescPlaceholder")}
          />
        </Form.Item>
      </Form>
    </Modal>

    <Modal
      open={pendingTypePatch !== null}
      title={t("dashboard.widgetSettings.typeSwitchModalTitle")}
      okText={t("dashboard.widgetSettings.typeSwitchOk")}
      cancelText={t("common.cancel")}
      confirmLoading={updateM.isPending}
      onCancel={() => setPendingTypePatch(null)}
      onOk={() => {
        if (pendingTypePatch) {
          const patch = pendingTypePatch;
          setPendingTypePatch(null);
          updateM.mutate(patch);
        }
      }}
      destroyOnHidden
    >
      {pendingTypePatch && (
        <Space orientation="vertical" size={8}>
          <Typography.Paragraph style={{ margin: 0 }}>
            {t("dashboard.widgetSettings.typeSwitchIntro", {
              from: t(`dashboard.widgetTypes.${widget.widget_type}`, {
                defaultValue: widget.widget_type,
              }),
              to: pendingTypePatch.widget_type
                ? t(`dashboard.widgetTypes.${pendingTypePatch.widget_type}`, {
                    defaultValue: pendingTypePatch.widget_type,
                  })
                : "",
            })}
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            {fromG === "multi" &&
              toG === "single" &&
              t("dashboard.widgetSettings.typeSwitchMultiToSingle")}
            {fromG === "single" &&
              toG === "multi" &&
              t("dashboard.widgetSettings.typeSwitchSingleToMulti")}
            {(fromG === "tabular" || toG === "tabular") &&
              t("dashboard.widgetSettings.typeSwitchTabular")}
          </Typography.Paragraph>
          <Typography.Paragraph style={{ margin: 0 }}>
            {t("dashboard.widgetSettings.typeSwitchConfirm")}
          </Typography.Paragraph>
        </Space>
      )}
    </Modal>
    </>
  );
}
