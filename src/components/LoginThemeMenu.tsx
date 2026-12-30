import { ConfigProvider, theme } from "antd";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { composeTokens, useBranding } from "@/hooks/useBranding";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";

export default function LoginThemeMenu() {
  const palette = useResolvedTheme();
  const tokens = composeTokens(palette, useBranding().systemTokens, null);
  return <ConfigProvider theme={{
    algorithm: palette === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: tokens.antd, components:{ Menu:{itemHeight:36,itemMarginBlock:2} },
  }}>
    <ThemeSwitcher compact initiallyOpen />
  </ConfigProvider>;
}
