import { DesktopOutlined, SettingOutlined } from "@ant-design/icons";
import { Dropdown, theme as antdTheme } from "antd";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { useThemeStore, type ThemeMode } from "@/store/theme";

/**
 * Accessible keyboard-focusable theme switcher for the top bar and Login page with bilingual RU/EN labels.
 */
export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const signedIn = useAuthStore(s => !!s.token);
  const en = (i18n.resolvedLanguage || i18n.language).startsWith("en");
  const mode = useThemeStore((s) => s.mode);
  const resolved = useThemeStore((s) => s.resolved);
  const setMode = useThemeStore((s) => s.setMode);
  const { token } = antdTheme.useToken();

  const glyphFor = (m: ThemeMode | "light" | "dark") => {
    if (m === "light") return <SunGlyph />;
    if (m === "dark") return <MoonGlyph />;
    return <DesktopOutlined />;
  };

  const triggerGlyph = mode === "system" ? glyphFor("system") : glyphFor(resolved);
  const triggerLabel =
    mode === "system"
      ? t("shell.theme.systemShort", { defaultValue: "Системная" })
      : mode === "dark"
      ? t("shell.theme.darkShort", { defaultValue: "Тёмная" })
      : t("shell.theme.lightShort", { defaultValue: "Светлая" });
  const tooltipTitle =
    mode === "system"
      ? t("shell.theme.systemFull", { defaultValue: "Системная тема" })
      : mode === "dark"
      ? t("shell.theme.darkFull", { defaultValue: "Тёмная тема" })
      : t("shell.theme.lightFull", { defaultValue: "Светлая тема" });

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      menu={{
        selectedKeys: [mode],
        onClick: ({ key }) => {
          if (key === "appearance") {
            navigate("/profile/look", { state: { from: location.pathname + location.search } });
          } else if (key === "system" || key === "light" || key === "dark") {
            setMode(key);
          }
        },
        items: [
          {
            key: "light",
            icon: (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {glyphFor("light")}
              </span>
            ),
            label: t("shell.theme.lightFull", { defaultValue: "Светлая тема" }),
          },
          {
            key: "dark",
            icon: (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {glyphFor("dark")}
              </span>
            ),
            label: t("shell.theme.darkFull", { defaultValue: "Тёмная тема" }),
          },
          {
            key: "system",
            icon: (
              <span style={{ display: "inline-flex", alignItems: "center" }}>
                {glyphFor("system")}
              </span>
            ),
            label: t("shell.theme.systemFull", { defaultValue: "Системная тема" }),
          },
          ...(signedIn && location.pathname !== "/profile/look" && location.pathname !== "/login"
            ? [{ key: "appearance", icon: <SettingOutlined />, label: en ? "Appearance" : "Внешний вид" }]
            : []),
        ],
      }}
    >
      <button
        type="button"
        className="ta-shell-btn"
        title={tooltipTitle}
        aria-label={t("shell.theme.switchAria", {
          current: tooltipTitle,
          defaultValue: `Тема оформления: ${tooltipTitle}`,
        })}
        style={{
          color: token.colorTextSecondary,
          fontSize: 13,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 6 : 8,
          padding: compact ? "6px 6px" : "6px 8px",
          minHeight: 32,
          minWidth: 32,
          borderRadius: token.borderRadius,
          lineHeight: 1.4,
          whiteSpace: "nowrap",
          flexShrink: 0,
          transition: "color 0.15s",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = token.colorPrimary)}
        onMouseLeave={(e) => (e.currentTarget.style.color = token.colorTextSecondary)}
      >
        <span style={{ display: "inline-flex", alignItems: "center", fontSize: 14 }}>
          {triggerGlyph}
        </span>
        {!compact && <span>{triggerLabel}</span>}
      </button>
    </Dropdown>
  );
}

function SunGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="8" r="3.2" />
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <line x1="8" y1="1.5" x2="8" y2="3.2" />
        <line x1="8" y1="12.8" x2="8" y2="14.5" />
        <line x1="1.5" y1="8" x2="3.2" y2="8" />
        <line x1="12.8" y1="8" x2="14.5" y2="8" />
        <line x1="3.3" y1="3.3" x2="4.6" y2="4.6" />
        <line x1="11.4" y1="11.4" x2="12.7" y2="12.7" />
        <line x1="12.7" y1="3.3" x2="11.4" y2="4.6" />
        <line x1="4.6" y1="11.4" x2="3.3" y2="12.7" />
      </g>
    </svg>
  );
}

function MoonGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor" aria-hidden="true">
      <path d="M11 13.5a7.5 7.5 0 0 1-7.4-8.9 6 6 0 1 0 7.83 7.83c-.14.04-.29.07-.43.07z" />
    </svg>
  );
}
