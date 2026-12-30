import { DesktopOutlined } from "@ant-design/icons";
import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { MoonGlyph, SunGlyph } from "./ThemeGlyph";
import { useThemeStore } from "@/store/theme";

// A blocked optional menu must never unmount the form or clear typed credentials.
function OfflineTheme() {
  const { t } = useTranslation();
  const { mode, setMode } = useThemeStore();
  return <select aria-label={t("shell.theme.switchAria", {current:t("shell.theme." + mode + "Full")})}
    value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
    {(["light", "dark", "system"] as const).map(key =>
      <option key={key} value={key}>{t("shell.theme." + key + "Full")}</option>)}
  </select>;
}

const Menu = lazy(() => import("./LoginThemeMenu").catch(() => ({ default: OfflineTheme })));

// Render the same trigger without loading Ant Design until the menu is requested.
export function LoginTheme() {
  const mode = useThemeStore(s => s.mode);
  const dark = useThemeStore(s => s.resolved === "dark");
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  const title = t("shell.theme." + mode + "Full");
  const trigger = <button type="button" className="ta-shell-btn" title={title}
    aria-label={t("shell.theme.switchAria", {current:title})}
    aria-haspopup="menu" aria-busy={open} onClick={() => setOpen(true)}
    style={{color:dark?"rgba(255,255,255,.65)":"rgba(0,0,0,.65)",display:"inline-flex",alignItems:"center",justifyContent:"center",padding:6,minWidth:32,lineHeight:1.4}}>
    <span style={{display:"inline-flex",alignItems:"center"}}>
      {mode === "system" ? <DesktopOutlined /> : mode === "dark" ? <MoonGlyph /> : <SunGlyph />}
    </span>
  </button>;
  return open ? <Suspense fallback={trigger}><Menu /></Suspense> : trigger;
}
