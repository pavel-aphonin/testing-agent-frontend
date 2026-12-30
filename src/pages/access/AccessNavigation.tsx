import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import {
  UserOutlined,
  LaptopOutlined,
  GlobalOutlined,
  KeyOutlined,
  ApartmentOutlined,
  SunOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  BookOutlined,
  ClockCircleOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { trAccess } from "@/i18n/access";

export function personalLinks(isEn: boolean) {
  const personal: [string, string, ReactNode, string][] = [
    [
      "account",
      trAccess("Мой профиль"),
      <UserOutlined />,
      trAccess("Личные данные и пароль"),
    ],
    [
      "computers",
      trAccess("Компьютеры"),
      <LaptopOutlined />,
      trAccess("Личные и командные"),
    ],
    [
      "keys",
      trAccess("Мои ключи API"),
      <KeyOutlined />,
      trAccess("Подключения к облачным моделям"),
    ],
    [
      "roles",
      trAccess("Модели по ролям"),
      <ApartmentOutlined />,
      trAccess("11 с моделью, 2 без модели"),
    ],
    [
      "look",
      trAccess("Внешний вид"),
      <SunOutlined />,
      trAccess("Настроить тему"),
    ],
    [
      "language",
      trAccess("Язык"),
      <GlobalOutlined />,
      isEn ? "English" : "Русский",
    ],
  ];
  return personal;
}

export function AccessNavigation({
  admin = false,
  page,
}: {
  admin?: boolean;
  page: string;
}) {
  const nav = useNavigate();
  const { i18n } = useTranslation();
  const personal = personalLinks(i18n.language.startsWith("en"));
  const home = admin ? "/admin/byok" : "/profile";
  const links: [string, string, ReactNode][] = admin
    ? [
        ["", trAccess("Доступ к ключам"), <SafetyCertificateOutlined />],
        ["catalog", trAccess("Облачные сервисы"), <BookOutlined />],
        ["evaluate", trAccess("Проверить доступ"), <SearchOutlined />],
        ["log", trAccess("Журнал изменений"), <ClockCircleOutlined />],
      ]
    : personal.map(([v, t, ic]) => [v, t, ic]);
  return (
    <nav
      className="access-nav"
      aria-label={
        admin ? trAccess("Администрирование") : trAccess("Личный кабинет")
      }
    >
      <h2>
        {admin ? trAccess("Администрирование") : trAccess("Личный кабинет")}
      </h2>
      {links.map(([v, title, icon]) => (
        <Link
          key={v}
          to={home + (v ? "/" + v : "")}
          aria-current={
            v === (page || (!admin ? "account" : "")) ? "page" : undefined
          }
        >
          {icon}
          {title}
        </Link>
      ))}
      <p>
        {admin
          ? trAccess(
              "Администраторы управляют доступом, но не видят личные ключи.",
            )
          : trAccess(
              "Личные настройки действуют только для вашей учётной записи.",
            )}
      </p>
      <button
        className="access-action"
        onClick={() => nav(admin ? "/dictionaries" : "/profile/exit")}
      >
        {admin ? (
          <>
            <BookOutlined />
            {trAccess("К справочникам")}
          </>
        ) : (
          <>
            <LogoutOutlined />
            {trAccess("Выйти")}
          </>
        )}
      </button>
    </nav>
  );
}
