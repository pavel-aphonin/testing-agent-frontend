import {
  Button,
  ColorPicker,
  ConfigProvider,
  InputNumber,
  Modal,
  Select,
  Space,
  theme as antdTheme,
  Tooltip,
  Typography,
} from "antd";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { DEFAULTS, SIDEBAR_DEFAULTS } from "@/hooks/useBranding";
import type { ThemeModeTokens, ThemeTokens } from "@/types";

export interface PaletteLabels {
  intro?: React.ReactNode;
  saveLabel?: string;
  resetAllLabel?: string | null;
}

interface Props {
  value: ThemeTokens | null;
  baseTokens?: ThemeTokens | null;
  saving: boolean;
  onSave: (tokens: ThemeTokens | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
  labels?: PaletteLabels;
  allowFontSize?: boolean;
}

const ACCENT_KEYS: (keyof ThemeModeTokens)[] = [
  "colorPrimary",
  "colorLink",
  "colorLinkHover",
];

const SURFACE_KEYS: (keyof ThemeModeTokens)[] = [
  "colorBgContainer",
  "colorBgLayout",
  "colorBgElevated",
  "colorBgSpotlight",
];

const SIDEBAR_KEYS: (keyof ThemeModeTokens)[] = [
  "sidebarBg",
  "sidebarItemHoverBg",
  "sidebarItemSelectedBg",
];

const DEFAULT_FONT_VALUE = "default";

function normColor(val: string | null | undefined): string {
  return (val ?? "").trim().toLowerCase();
}

export function ThemeTokensEditor({
  value,
  baseTokens = null,
  saving,
  onSave,
  onDirtyChange,
  labels,
  allowFontSize = false,
}: Props) {
  const { t, i18n } = useTranslation();
  const [resetOpen, setResetOpen] = useState(false);
  const en = i18n.language.startsWith("en");
  const { token } = antdTheme.useToken();
  const [draft, setDraft] = useState<ThemeTokens>(() =>
    cloneWithDefaults(value, baseTokens),
  );

  useEffect(() => {
    setDraft(cloneWithDefaults(value, baseTokens));
  }, [value, baseTokens]);

  const setModeValue = (
    mode: "light" | "dark",
    key: keyof ThemeModeTokens,
    v: string,
  ) => {
    setDraft((d) => ({ ...d, [mode]: { ...(d[mode] ?? {}), [key]: v } }));
  };

  const resetAll = () => setDraft(cloneWithDefaults(null, baseTokens));
  const discardChanges = () => setDraft(cloneWithDefaults(value, baseTokens));

  const changed = useMemo(() => {
    const baseline = cloneWithDefaults(value, baseTokens);
    return (
      JSON.stringify(normalizeTokensForCompare(draft)) !==
      JSON.stringify(normalizeTokensForCompare(baseline))
    );
  }, [draft, value, baseTokens]);

  useEffect(() => {
    onDirtyChange?.(changed);
  }, [changed, onDirtyChange]);

  const fontOptions = useMemo(
    () => [
      { value: DEFAULT_FONT_VALUE, label: t("themeTokens.fonts.default") },
      {
        value:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        label: t("themeTokens.fonts.system"),
      },
      {
        value: "'Inter', -apple-system, sans-serif",
        label: t("themeTokens.fonts.inter"),
      },
      {
        value: "'SF Pro Display', -apple-system, sans-serif",
        label: t("themeTokens.fonts.sfPro"),
      },
      {
        value: "Georgia, 'Times New Roman', serif",
        label: t("themeTokens.fonts.serif"),
      },
      {
        value: "'JetBrains Mono', 'Courier New', monospace",
        label: t("themeTokens.fonts.mono"),
      },
    ],
    [t],
  );

  const currentFontValue = draft.fontFamily || DEFAULT_FONT_VALUE;
  const currentFontLabel =
    fontOptions.find((o) => o.value === currentFontValue)?.label ??
    currentFontValue;

  const group = (
    mode: "light" | "dark",
    modeLabel: string,
    heading: string,
    keys: (keyof ThemeModeTokens)[],
  ) => {
    const effectiveBase = getEffectiveModeDefaults(mode, baseTokens);
    return (
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: token.colorTextSecondary,
            textTransform: "uppercase",
            letterSpacing: 0.3,
            marginBottom: 8,
          }}
        >
          {heading}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
            gap: 16,
          }}
        >
          {keys.map((rowKey) => {
            const modeTokens = draft[mode] ?? {};
            const v: string = ((modeTokens[rowKey] as
              string | null | undefined) ||
              effectiveBase[rowKey] ||
              "#000000") as string;
            const rowTitle = t(`themeTokens.rows.${rowKey}.title`);
            const rowDesc = t(`themeTokens.rows.${rowKey}.desc`);
            const pickerAriaLabel = `${modeLabel} — ${rowTitle}`;
            return (
              <div
                key={rowKey}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minWidth: 0,
                }}
              >
                <div>
                  <div
                    style={{ fontSize: 12, fontWeight: 500, marginBottom: 2 }}
                  >
                    {rowTitle}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      margin: 0,
                      color: token.colorTextSecondary,
                    }}
                  >
                    {rowDesc}
                  </div>
                </div>
                <div style={{ marginTop: "auto", paddingTop: 6 }}>
                  <ColorPicker
                    value={v}
                    onChange={(c) =>
                      setModeValue(mode, rowKey, c.toHexString())
                    }
                    format="hex"
                    showText
                    disabledAlpha
                    aria-label={pickerAriaLabel}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const saveBtnLabel = labels?.saveLabel ?? t("themeTokens.savePalette");
  const resetBtnLabel =
    labels?.resetAllLabel === null
      ? null
      : (labels?.resetAllLabel ?? t("themeTokens.resetPalette"));

  const defaultBorderRadius =
    typeof baseTokens?.borderRadius === "number" ? baseTokens.borderRadius : 6;
  const defaultFontSize =
    typeof baseTokens?.fontSize === "number" ? baseTokens.fontSize : 14;

  return (
    <>
      <style>{`
        .ta-theme-font-select.ant-select:not(.ant-select-open),
        .ta-theme-font-select.ant-select:not(.ant-select-open) .ant-select-selector {
          border-color: ${token.colorBorder} !important;
          box-shadow: none !important;
        }
        .ta-theme-font-select.ant-select:not(.ant-select-open):hover,
        .ta-theme-font-select.ant-select:not(.ant-select-open):hover .ant-select-selector {
          border-color: ${token.colorTextSecondary} !important;
        }
      `}</style>

      {labels?.intro && (
        <div style={{ marginBottom: 16, color: token.colorTextSecondary }}>
          {labels.intro}
        </div>
      )}

      {(["light", "dark"] as const).map((mode) => {
        const modeLabel =
          mode === "light"
            ? t("themeTokens.lightTheme")
            : t("themeTokens.darkTheme");
        return (
          <div
            key={mode}
            style={{
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: token.borderRadiusLG,
              padding: "16px 18px",
              marginBottom: 16,
            }}
          >
            <Typography.Text
              strong
              style={{ fontSize: 14, display: "block", marginBottom: 12 }}
            >
              {modeLabel}
            </Typography.Text>
            {group(mode, modeLabel, t("themeTokens.groupAccents"), ACCENT_KEYS)}
            {group(
              mode,
              modeLabel,
              t("themeTokens.groupSurfaces"),
              SURFACE_KEYS,
            )}
            {group(
              mode,
              modeLabel,
              t("themeTokens.groupSidebar"),
              SIDEBAR_KEYS,
            )}
          </div>
        );
      })}

      <div
        style={{
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          padding: "16px 18px",
          marginBottom: 16,
        }}
      >
        <Typography.Text strong style={{ fontSize: 14 }}>
          {t("themeTokens.generalParams")}
        </Typography.Text>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: 16,
            marginTop: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minWidth: 0,
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 2 }}>
                {t("themeTokens.borderRadiusTitle")}
              </div>
              <div
                style={{
                  fontSize: 11,
                  margin: 0,
                  color: token.colorTextSecondary,
                }}
              >
                {t("themeTokens.borderRadiusDesc")}
              </div>
            </div>
            <div style={{ marginTop: "auto", paddingTop: 6 }}>
              <Space.Compact style={{ width: "100%", maxWidth: 160 }}>
                <InputNumber
                  min={0}
                  max={20}
                  aria-label={t("themeTokens.borderRadiusTitle")}
                  value={draft.borderRadius ?? defaultBorderRadius}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      borderRadius: v ?? defaultBorderRadius,
                    }))
                  }
                  style={{ width: "100%" }}
                />
                <Space.Addon>px</Space.Addon>
              </Space.Compact>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minWidth: 0,
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 2 }}>
                {t("themeTokens.fontTitle")}
              </div>
              <div
                style={{
                  fontSize: 11,
                  margin: 0,
                  color: token.colorTextSecondary,
                }}
              >
                {t("themeTokens.fontDesc")}
              </div>
            </div>
            <div style={{ marginTop: "auto", paddingTop: 6 }}>
              <ConfigProvider
                theme={{
                  components: {
                    Select: {
                      hoverBorderColor: token.colorTextSecondary,
                      activeBorderColor: token.colorTextSecondary,
                      activeOutlineColor: "rgba(128, 128, 128, 0.16)",
                    },
                  },
                }}
              >
                <Tooltip title={currentFontLabel}>
                  <div style={{ width: "100%" }}>
                    <Select
                      className="ta-theme-font-select"
                      aria-label={t("themeTokens.fontTitle")}
                      popupMatchSelectWidth={false}
                      options={fontOptions}
                      value={currentFontValue}
                      onChange={(v) =>
                        setDraft((d) => ({
                          ...d,
                          fontFamily: !v || v === DEFAULT_FONT_VALUE ? null : v,
                        }))
                      }
                      style={{ width: "100%", minWidth: 240 }}
                    />
                  </div>
                </Tooltip>
              </ConfigProvider>
            </div>
          </div>

          {allowFontSize && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                minWidth: 0,
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 2 }}>
                  {t("themeTokens.fontSizeTitle")}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    margin: 0,
                    color: token.colorTextSecondary,
                  }}
                >
                  {t("themeTokens.fontSizeDesc")}
                </div>
              </div>
              <div style={{ marginTop: "auto", paddingTop: 6 }}>
                <Space.Compact style={{ width: "100%", maxWidth: 160 }}>
                  <InputNumber
                    min={12}
                    max={18}
                    aria-label={t("themeTokens.fontSizeTitle")}
                    value={draft.fontSize ?? defaultFontSize}
                    onChange={(v) =>
                      setDraft((d) => ({
                        ...d,
                        fontSize: v ?? defaultFontSize,
                      }))
                    }
                    style={{ width: "100%" }}
                  />
                  <Space.Addon>px</Space.Addon>
                </Space.Compact>
              </div>
            </div>
          )}
        </div>
      </div>

      <Space wrap>
        <Button
          type="primary"
          disabled={!changed}
          loading={saving}
          onClick={() => onSave(cleanForWire(draft, baseTokens))}
        >
          {saveBtnLabel}
        </Button>
        {resetBtnLabel !== null && (
          <>
            <Button onClick={() => setResetOpen(true)} disabled={saving}>
              {resetBtnLabel}
            </Button>
            <Modal
              centered
              open={resetOpen}
              title={
                en
                  ? "Restore default appearance?"
                  : "Вернуть системное оформление?"
              }
              okText={en ? "Reset" : "Сбросить"}
              cancelText={t("common.cancel")}
              onCancel={() => setResetOpen(false)}
              onOk={() => {
                resetAll();
                setResetOpen(false);
              }}
            >
              {en
                ? "Your custom palette will be cleared when you save."
                : "Индивидуальная палитра будет удалена после сохранения."}
            </Modal>
          </>
        )}
      </Space>

      {changed && (
        <div
          role="region"
          aria-label={t("themeTokens.unsavedChanges")}
          style={{
            position: "sticky",
            bottom: 12,
            zIndex: 20,
            marginTop: 16,
            padding: "12px 16px",
            borderRadius: token.borderRadiusLG,
            background: token.colorBgElevated,
            border: `1px solid ${token.colorBorder}`,
            boxShadow: token.boxShadowSecondary,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <Typography.Text strong style={{ fontSize: 13 }}>
            {t("themeTokens.unsavedChanges")}
          </Typography.Text>
          <Space size={8} wrap>
            <Button onClick={discardChanges} disabled={saving}>
              {t("themeTokens.discardChanges")}
            </Button>
            <Button
              type="primary"
              loading={saving}
              onClick={() => onSave(cleanForWire(draft, baseTokens))}
            >
              {saveBtnLabel}
            </Button>
          </Space>
        </div>
      )}
    </>
  );
}

function getEffectiveModeDefaults(
  m: "light" | "dark",
  baseTokens?: ThemeTokens | null,
): Record<keyof ThemeModeTokens, string> {
  const b = baseTokens?.[m];
  return {
    colorPrimary: b?.colorPrimary || DEFAULTS[m].colorPrimary,
    colorLink: b?.colorLink || DEFAULTS[m].colorLink,
    colorLinkHover: b?.colorLinkHover || DEFAULTS[m].colorLinkHover,
    colorBgContainer: b?.colorBgContainer || DEFAULTS[m].colorBgContainer,
    colorBgLayout: b?.colorBgLayout || DEFAULTS[m].colorBgLayout,
    colorBgElevated: b?.colorBgElevated || DEFAULTS[m].colorBgElevated,
    colorBgSpotlight: b?.colorBgSpotlight || DEFAULTS[m].colorBgSpotlight,
    sidebarBg: b?.sidebarBg || SIDEBAR_DEFAULTS.sidebarBg,
    sidebarItemHoverBg:
      b?.sidebarItemHoverBg || SIDEBAR_DEFAULTS.sidebarItemHoverBg,
    sidebarItemSelectedBg:
      b?.sidebarItemSelectedBg || SIDEBAR_DEFAULTS.sidebarItemSelectedBg,
  };
}

function cloneWithDefaults(
  v: ThemeTokens | null,
  baseTokens?: ThemeTokens | null,
): ThemeTokens {
  const mode = (m: "light" | "dark"): ThemeModeTokens => {
    const base = getEffectiveModeDefaults(m, baseTokens);
    const src = v?.[m];
    return {
      colorPrimary: src?.colorPrimary || base.colorPrimary,
      colorLink: src?.colorLink || base.colorLink,
      colorLinkHover: src?.colorLinkHover || base.colorLinkHover,
      colorBgContainer: src?.colorBgContainer || base.colorBgContainer,
      colorBgLayout: src?.colorBgLayout || base.colorBgLayout,
      colorBgElevated: src?.colorBgElevated || base.colorBgElevated,
      colorBgSpotlight: src?.colorBgSpotlight || base.colorBgSpotlight,
      sidebarBg: src?.sidebarBg || base.sidebarBg,
      sidebarItemHoverBg: src?.sidebarItemHoverBg || base.sidebarItemHoverBg,
      sidebarItemSelectedBg:
        src?.sidebarItemSelectedBg || base.sidebarItemSelectedBg,
    };
  };
  const fallbackRadius =
    typeof baseTokens?.borderRadius === "number" ? baseTokens.borderRadius : 6;
  const fallbackFont = baseTokens?.fontFamily ?? null;
  const fallbackSize =
    typeof baseTokens?.fontSize === "number" ? baseTokens.fontSize : 14;

  return {
    light: mode("light"),
    dark: mode("dark"),
    borderRadius:
      typeof v?.borderRadius === "number" ? v.borderRadius : fallbackRadius,
    fontFamily: v?.fontFamily !== undefined ? v.fontFamily : fallbackFont,
    fontSize: typeof v?.fontSize === "number" ? v.fontSize : fallbackSize,
  };
}

function normalizeTokensForCompare(t: ThemeTokens): Record<string, unknown> {
  const normMode = (src?: ThemeModeTokens | null) => {
    const out: Record<string, string> = {};
    if (!src) return out;
    for (const k of Object.keys(src).sort() as (keyof ThemeModeTokens)[]) {
      out[k] = normColor(src[k]);
    }
    return out;
  };
  return {
    light: normMode(t.light),
    dark: normMode(t.dark),
    borderRadius: t.borderRadius ?? 6,
    fontFamily: (t.fontFamily ?? "").trim() || null,
    fontSize: t.fontSize ?? 14,
  };
}

function cleanForWire(
  t: ThemeTokens,
  baseTokens?: ThemeTokens | null,
): ThemeTokens | null {
  const stripMode = (mode: "light" | "dark"): ThemeModeTokens | undefined => {
    const src = t[mode] ?? {};
    const defaults = getEffectiveModeDefaults(mode, baseTokens);
    const out: ThemeModeTokens = {};
    for (const k of Object.keys(src) as (keyof ThemeModeTokens)[]) {
      const v = src[k];
      if (v && normColor(v) !== normColor(defaults[k])) {
        (out as Record<string, string>)[k] = v.trim();
      }
    }
    return Object.keys(out).length ? out : undefined;
  };
  const lightT = stripMode("light");
  const darkT = stripMode("dark");
  const baseRadius =
    typeof baseTokens?.borderRadius === "number" ? baseTokens.borderRadius : 6;
  const baseFont = (baseTokens?.fontFamily ?? "").trim() || null;
  const baseSize =
    typeof baseTokens?.fontSize === "number" ? baseTokens.fontSize : 14;

  const radius = t.borderRadius === baseRadius ? undefined : t.borderRadius;
  const currentFont = (t.fontFamily ?? "").trim() || null;
  const font =
    currentFont === baseFont ? undefined : (currentFont ?? undefined);
  const size = t.fontSize === baseSize ? undefined : t.fontSize;

  if (
    !lightT &&
    !darkT &&
    radius === undefined &&
    !font &&
    size === undefined
  ) {
    return null;
  }
  return {
    ...(lightT ? { light: lightT } : {}),
    ...(darkT ? { dark: darkT } : {}),
    ...(radius !== undefined ? { borderRadius: radius } : {}),
    ...(font ? { fontFamily: font } : {}),
    ...(size !== undefined ? { fontSize: size } : {}),
  };
}
