import { trAccess } from "@/i18n/access";
import { Activity, useEffect, useSyncExternalStore } from "react";
import {personalLinks,AccessNavigation} from "./AccessNavigation";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  UserOutlined,
  InfoCircleOutlined,
  DesktopOutlined,
  GlobalOutlined,
  SunOutlined,
  MoonOutlined,
  LogoutOutlined,
} from "@ant-design/icons";
import { useSwitchLanguage } from "@/components/LanguageSwitcher";
import { useWorkspaceStore } from "@/store/workspace";
import { useAuthStore } from "@/store/auth";
import { useThemeStore } from "@/store/theme";
import { Row, Panel, Actions, Note } from "./Shared";
import { AccessDenied, AdminAccess } from "./Admin";
import { PersonalAccess, Computers } from "./Personal";
import "./access.css";
const desktop = window.matchMedia("(min-width:1100px)");
function subscribeWidth(callback: () => void) {
  desktop.addEventListener("change", callback);
  return () => desktop.removeEventListener("change", callback);
}
export function Access() {
  const wide = useSyncExternalStore(subscribeWidth, () => desktop.matches);
  const { i18n } = useTranslation();
  const nav = useNavigate();
  const { setLanguage } = useSwitchLanguage();
  const { pathname, search, state, key: locationKey } = useLocation();
  const user = useAuthStore((s) => s.user)!;
  const logout = useAuthStore((s) => s.logout);
  const ws = useWorkspaceStore((s) => s.current);
  const mode = useThemeStore((s) => s.mode);
  const dark = useThemeStore((s) => s.resolved) === "dark";
  const setMode = useThemeStore((s) => s.setMode);
  const admin = pathname.startsWith("/admin/byok");
  const home = admin ? "/admin/byok" : "/profile";
  const page = pathname.slice(home.length + 1);
  const isEn = i18n.language.startsWith("en");
  const personal = personalLinks(isEn);
  const close = () => nav("/runs");
  const from = typeof state?.from==="string" && /^\/(?![\/\\])/.test(state.from) ? state.from : "";
  const back = () => page==="look"&&from?nav(-1):nav(home);
  // Keep a one-time pairing code in memory while switching the theme.
  // Unmount the panel on every other navigation or workspace change.
  const pairOnHold=page==="look"&&from.split("?")[0]==="/profile/computers";
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  if (admin && !user.is_superuser) return <AccessDenied />;
  if (!admin && !page && search.includes("tab="))
    return <Navigate replace to={"/profile/account" + search} />;
  const content = () => {
    if (admin) return <AdminAccess screen={page} />;
    if (page === "exit")
      return (
        <Panel
          title={trAccess("Выйти из «Маркова»?")}
          sub={trAccess("Чтобы вернуться к работе, потребуется снова войти.")}
          onBack={back}
          back={trAccess("Мой профиль")}
        >
          <Row icon={<UserOutlined />} title={user.email} sub={ws?.name} />
          <Row
            icon={<InfoCircleOutlined />}
            title={trAccess("Активные запуски сохранятся")}
            sub={trAccess("Выход завершит только этот сеанс.")}
          />
          <Actions
            label={trAccess("Выйти")}
            run={() => {
              logout();
              nav("/login", { replace: true });
            }}
            cancel={back}
          />
        </Panel>
      );
    if (page === "language")
      return (
        <Panel
          title={trAccess("Язык")}
          onBack={back}
          sub={trAccess("Выберите язык интерфейса.")}
          back={trAccess("Мой профиль")}
        >
          {["ru", "en"].map((v, i) => (
            <Row
              key={v}
              title={i ? "English" : "Русский"}
              selected={i18n.language.startsWith(v)}
              icon={<GlobalOutlined />}
              go={() => {
                void setLanguage(v === "en" ? "en" : "ru");
                back();
              }}
            />
          ))}
        </Panel>
      );
    if (page === "look")
      return (
        <Panel
          title={trAccess("Внешний вид")}
          onBack={back}
          sub={trAccess("Выберите тему интерфейса.")}
          onClose={from?back:undefined}
          back={from?trAccess("Назад"):trAccess("Мой профиль")}
        >
          {(["system", "light", "dark"] as const).map((v, i) => (
            <Row
              key={v}
              title={
                [
                  trAccess("Системная"),
                  trAccess("Светлая"),
                  trAccess("Тёмная"),
                ][i]
              }
              icon={[<DesktopOutlined />, <SunOutlined />, <MoonOutlined />][i]}
              selected={mode === v}
              sub={
                i === 0
                  ? trAccess("Следовать настройкам устройства")
                  : undefined
              }
              go={() => {
                setMode(v);
                back();
              }}
            />
          ))}
        </Panel>
      );
    if (["computers", "keys", "roles"].includes(page)) {
      if (!ws) return <Note>{trAccess("Выберите рабочее пространство.")}</Note>;
      return page === "computers" ? (
        <Computers ws={ws.id} />
      ) : (
        <PersonalAccess ws={ws.id} start={page} />
      );
    }
    return (
      <Panel
        title={wide ? user.email : trAccess("Мой профиль")}
        sub={
          (ws?.name || trAccess("Марков")) +
          "  /  " +
          (wide ? trAccess("Управление профилем") : user.email)
        }
        onBack={close}
        back={trAccess("Рабочее пространство")}
      >
        {personal
          .filter(([v]) => !wide || v !== "roles")
          .map(([v, t, ic, sub]) => (
            <Row
              key={v}
              title={t}
              sub={sub}
              icon={ic}
              go={() => nav(home + "/" + v)}
            />
          ))}
        <Row
          title={trAccess("Выйти")}
          icon={<LogoutOutlined />}
          tone="bad"
          go={() => nav("/profile/exit")}
        />
      </Panel>
    );
  };
  return (
    <div className={"access-shell " + (dark ? "dark" : "light")}>
      <AccessNavigation admin={admin} page={page} />
      {ws && !admin && (page==="computers"||pairOnHold)&&
        <Activity mode={pairOnHold?"hidden":"visible"}>
          <section className="access-card" key={user.id + ws.id}>
            <Computers ws={ws.id}/>
          </section>
        </Activity>
      }
      {(!ws||admin||page!=="computers")&&<section
        className={!page && !admin ? "access-card ac-profile" : "access-card"}
        key={locationKey + pathname + user.id + ws?.id}
      >
        {content()}
      </section>}
    </div>
  );
}
