import { FilterOutlined, SearchOutlined } from "@ant-design/icons";
import { Button, Dropdown, Input } from "antd";
import { useTranslation } from "react-i18next";

type FiltersProps = {
  search: string;
  setSearch: (value: string) => void;
  status: string;
  setStatus: (status: string) => void;
  placeholder: string;
};

export function AdminTableControls({
  search, setSearch, status, setStatus, placeholder,
}: FiltersProps) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const items = [
    { key: "all", label: en ? "All statuses" : "Все статусы" },
    { key: "active", label: en ? "Active" : "Активные" },
    { key: "inactive", label: en ? "Inactive" : "Неактивные" },
  ];
  return (
    <>
      <Input
        className="admin-list-search"
        type="search"
        prefix={<SearchOutlined />}
        allowClear
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <Dropdown
        trigger={["click"]}
        menu={{
          items,
          selectedKeys: [status],
          selectable: true,
          onClick: ({ key }) => setStatus(key),
        }}
      >
        <Button icon={<FilterOutlined />} aria-haspopup="menu" aria-label={en ? "Filters" : "Фильтры"}>
          {status === "all"
            ? en ? "Filters" : "Фильтры"
            : items.find((item) => item.key === status)?.label}
        </Button>
      </Dropdown>
    </>
  );
}

export function AdminStatus({ active, model = false }: { active: boolean; model?: boolean }) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  return (
    <span className={active ? "admin-pill good" : "admin-pill"}>
      {active
        ? en ? "Active" : model ? "Активна" : "Активен"
        : en ? "Inactive" : model ? "Неактивна" : "Неактивен"}
    </span>
  );
}
