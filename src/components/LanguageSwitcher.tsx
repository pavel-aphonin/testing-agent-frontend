import { CheckOutlined, GlobalOutlined } from "@ant-design/icons";
import { Dropdown, theme as antdTheme } from "antd";
import { useState } from "react";
import { useSwitchLanguage } from "@/hooks/useSwitchLanguage";
export { useSwitchLanguage };

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { token } = antdTheme.useToken();
  const { isEn, currentLang, setLanguage } = useSwitchLanguage();
  const [open, setOpen] = useState(false);
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomLeft"
      open={open}
      onOpenChange={setOpen}
      autoFocus
      classNames={{ root: "mk-switch-menu mk-language-options" }}
      menu={{
        selectable: true,
        selectedKeys: [currentLang],
        items: (["ru", "en"] as const).map((lang) => ({
          key: lang,
          icon: lang === currentLang ? <CheckOutlined /> : <GlobalOutlined />,
          label: <span lang={lang}>{lang === "en" ? "English" : "Русский"}</span>,
          onClick: () => {
            setOpen(false);
            if (lang !== currentLang) void setLanguage(lang);
          },
        })),
      }}
    >
      <button
        type="button"
        className="ta-shell-btn mk-language-toggle"
        aria-label={isEn ? "Interface language, English" : "Язык интерфейса, русский"}
        aria-expanded={open}
        aria-haspopup="menu"
        style={{ gap: compact ? 4 : 6, paddingInline: compact ? 8 : 10 }}
      >
        <GlobalOutlined />
        <span>
          <span style={{ color: !isEn ? token.colorPrimary : undefined }}>RU</span>
          <span aria-hidden="true"> / </span>
          <span style={{ color: isEn ? token.colorPrimary : undefined }}>EN</span>
        </span>
      </button>
    </Dropdown>
  );
}
