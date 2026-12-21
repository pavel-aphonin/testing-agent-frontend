import { useTranslation } from "react-i18next";
import { BrandMark, type LogoProps } from "./BrandMark";

export function MarkovLogo(props: LogoProps) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").toLowerCase().startsWith("en");
  return <BrandMark {...props} isEn={isEn}
    logoAlt={t("shell.logoAlt", { defaultValue: "Логотип" })}
    brandMarkLabel={t("shell.brandMarkAria", { defaultValue: "Марков" })}
  />;
}
