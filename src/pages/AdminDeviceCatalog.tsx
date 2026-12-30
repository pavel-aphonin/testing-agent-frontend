import {
  BookOutlined,
  ClockCircleOutlined,
  DesktopOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  KeyOutlined,
  LaptopOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { listActiveDevices } from "@/api/devices";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { DeviceConfigRead, DeviceScope, DeviceKind } from "@/types";
import { humanizeSimMeta } from "@/utils/humanize";
import { Actions, Note, Panel, Row } from "./access/Shared";
import "./access/access.css";
import "./admin-design.css";

function category(d: DeviceConfigRead) {
  return d.scope + "_" + d.device_kind;
}

export function AdminDeviceCatalog() {
  const { i18n } = useTranslation();
  const isEn = i18n.language.startsWith("en");
  const tr = (ru: string, en: string) => (isEn ? en : ru);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const me = useAuthStore((s) => s.user);
  const ws = useWorkspaceStore((s) => s.current);
  const canLaunch = !!(
    me?.is_superuser || me?.permissions?.includes("runs.create")
  );
  const devices = useQuery({
    queryKey: ["active-devices", ws?.id, me?.id],
    queryFn: () => listActiveDevices(ws?.id),
    enabled: !!ws && !!me,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (q) =>
      q.state.data?.some((d) => d.provisioning_state === "provisioning")
        ? 5000
        : false,
    gcTime: 0,
  });
  const categories: Record<`${DeviceScope}_${DeviceKind}`, [string, string]> = {
    cloud_emulator: [
      tr("Облачные эмуляторы", "Cloud emulators"),
      tr("Облачный эмулятор", "Cloud emulator"),
    ],
    local_emulator: [
      tr("Локальные эмуляторы", "Local emulators"),
      tr("Локальный эмулятор", "Local emulator"),
    ],
    cloud_physical: [
      tr("Облачные · физические", "Cloud · physical"),
      tr("Облачное устройство", "Cloud device"),
    ],
    local_physical: [
      tr("Локальные · физические", "Local · physical"),
      tr("Локальное устройство", "Local device"),
    ],
  };
  const all = devices.data ?? [];
  const groups = Object.entries(categories).map(([id, [label, singular]]) => ({
    id,
    label,
    singular,
    list: all.filter((d) => category(d) === id),
  }));
  const group = groups.find((g) => g.id === params.get("category"));
  const current = all.find((d) => d.id === params.get("device"));
  const parent = current && groups.find((g) => g.id === category(current));
  const hasDirectories = !!(me?.is_superuser || me?.permissions?.includes("dictionaries.view"));
  const home = "/admin/devices";
  const manager = home + "?manage=1";
  const detail = (device: DeviceConfigRead) =>
    home + "?" + new URLSearchParams({ device: device.id });
  const groupPage = (id: string) => home + "?category=" + id;
  const launch = (d: DeviceConfigRead, installed?: string) => () =>
    nav(
      "/runs?" +
        new URLSearchParams({
          new: "1",
          device: d.id,
          ...(installed ? { installed } : {}),
        }),
    );
  const caption = (d: DeviceConfigRead) =>
    d.name || humanizeSimMeta(d.device_type, isEn);
  const version = (d: DeviceConfigRead) => {
    const raw = humanizeSimMeta(d.os_version, isEn);
    const os =
      d.platform === "android"
        ? "Android"
        : /iPad/i.test(caption(d))
          ? "iPadOS"
          : "iOS";
    return /^(?:iOS|iPadOS|Android)\b/i.test(raw) ? raw : os + " " + raw;
  };
  const back =
    current && parent && parent.list.length > 1
      ? groupPage(parent.id)
      : group || params.has("device")
        ? home
        : "/runs";
  const subtitle = current
    ? [
        parent?.singular,
        version(current),
        current.scope === "local" ? tr("Только я", "Only me") : ws?.name,
      ]
        .filter(Boolean)
        .join(" · ")
    : tr(
        "Облачные доступны команде, локальные — только вам.",
        "Cloud devices are shared with the team. Only you can use your local devices.",
      );
  const title = current
    ? caption(current)
    : (group?.label ?? tr("Эмуляторы и устройства", "Emulators and devices"));
  const seeDevices = () => nav(home);
  const entries = () => {
    if (!ws)
      return (
        <Note>
          {tr("Выберите рабочее пространство.", "Select a workspace.")}
        </Note>
      );
    if (devices.isPending)
      return <Note>{tr("Загружаем устройства…", "Loading devices…")}</Note>;
    if (devices.isError)
      return (
        <>
          <Note error>
            {tr("Не удалось загрузить устройства.", "Unable to load devices.")}
          </Note>
          <Actions
            label={tr("Повторить", "Retry")}
            run={() => void devices.refetch()}
            disabled={devices.isFetching}
          />
        </>
      );
    if (current) {
      const builds = current.installed_apps ?? [];
      const ready =
        !current.provisioning_state || current.provisioning_state === "ready";
      const available = ready && canLaunch;
      return (
        <>
          {!ready && (
            <Note error={current.provisioning_state === "error"}>
              {current.provisioning_state === "provisioning"
                ? tr("Подготовка устройства…", "Preparing device…")
                : tr(
                    "Устройство недоступно. Проверьте его в справочнике.",
                    "Device unavailable. Check the device directory.",
                  )}
            </Note>
          )}
          {builds.map((b) => (
            <Row
              key={b.bundle_id}
              icon={<FileTextOutlined />}
              title={[b.app_name || b.bundle_id, b.version, b.build_number]
                .filter(Boolean)
                .join(" · ")}
              sub={tr("Установлена", "Installed") + " · " + b.bundle_id}
              go={available ? launch(current, b.bundle_id) : undefined}
            />
          ))}
          {!builds.length && (
            <Note>{tr("Сборок пока нет.", "No installed builds yet.")}</Note>
          )}
          {available && (
            <Row
              icon={<InfoCircleOutlined />}
              tone="link"
              title={tr("Установить сборку", "Install a build")}
              sub={tr("Из файла на компьютере", "From a file on your computer")}
              go={launch(current)}
            />
          )}
          <Row
            icon={<InfoCircleOutlined />}
            tone="link"
            title={tr("Выбрать устройство", "Choose a device")}
            sub={tr("Все четыре категории", "All four categories")}
            go={seeDevices}
          />
          <div className="access-note link">
            <LockOutlined />
            <span>
              {!canLaunch
                ? tr(
                    "Для запуска нужны права на создание исследований.",
                    "You need permission to create runs.",
                  )
                : available && builds.length
                  ? tr(
                      "Выберите установленную сборку или добавьте новую.",
                      "Choose an installed build or add a new one.",
                    )
                  : tr(
                      "Подготовьте устройство перед запуском.",
                      "Prepare your device before starting a run.",
                    )}
            </span>
          </div>
          <Actions
            label={tr("К устройствам", "Back to devices")}
            run={seeDevices}
          />
        </>
      );
    }
    if (params.has("device"))
      return (
        <>
          <Note error>
            {tr(
              "Устройство недоступно в этом пространстве.",
              "This device is unavailable in this workspace.",
            )}
          </Note>
          <Actions
            label={tr("К устройствам", "Back to devices")}
            run={seeDevices}
          />
        </>
      );
    if (group)
      return (
        <>
          {group.list.map((d) => (
            <Row
              key={d.id}
              icon={<LaptopOutlined />}
              tone="bad"
              title={caption(d)}
              sub={[version(d), d.target_udid?.slice(-6)]
                .filter(Boolean)
                .join(" · ")}
              go={() => nav(detail(d))}
            />
          ))}
          {!group.list.length && (
            <Note>
              {tr(
                "В этой категории пока нет устройств.",
                "No devices in this category yet.",
              )}
            </Note>
          )}
          <Actions
            label={tr("Управление устройствами", "Manage devices")}
            run={() => nav(manager)}
            cancel={seeDevices}
            alt={tr("К устройствам", "Back to devices")}
          />
        </>
      );
    return (
      <>
        {groups.map(({ label, id, list }) => (
          <Row
            key={id}
            title={label}
            sub={
              !list.length
                ? tr("Нет устройств", "No devices")
                : list.length === 1
                  ? caption(list[0]) + " · " + version(list[0])
                  : list.length +
                    " · " +
                    list.map(caption).slice(0, 2).join(", ") +
                    (list.length > 2 ? "…" : "")
            }
            icon={<LaptopOutlined />}
            tone="bad"
            go={() => nav(list.length === 1 ? detail(list[0]) : groupPage(id))}
          />
        ))}
        <div className="access-note link">
          <LockOutlined />
          <span>
            {tr(
              "Выберите устройство, чтобы увидеть его сборки.",
              "Select a device to see its installed builds.",
            )}
          </span>
        </div>
        <Actions
          label={tr("К запускам", "Back to runs")}
          run={() => nav("/runs")}
        />
      </>
    );
  };
  return (
    <div className="access-shell admin-device-catalog">
      <nav
        aria-label={tr("Новое исследование", "New run")}
        className="access-nav"
      >
        <h2>{tr("Новое исследование", "New run")}</h2>
        <Link aria-current="page" to={home}>
          <SafetyCertificateOutlined />
          {tr("Устройства", "Devices")}
        </Link>
        <Link to="/profile/computers">
          <DesktopOutlined />
          {tr("Компьютеры", "Computers")}
        </Link>
        <Link to="/profile/keys">
          <KeyOutlined />
          {tr("Мои ключи API", "My API keys")}
        </Link>
        <Link to="/runs">
          <ClockCircleOutlined />
          {tr("Запуски", "Runs")}
        </Link>
        <p>
          {tr(
            "Локальные устройства доступны только вам.",
            "Only you can access your local devices.",
          )}
        </p>
        <Link className="access-action" to={hasDirectories ? "/dictionaries?tab=simulators" : manager}>
          <BookOutlined />
          {hasDirectories ? tr("К справочникам", "Directories") : tr("Управление устройствами", "Manage devices")}
        </Link>
      </nav>
      <section className="access-card" key={ws?.id + params.toString()}>
        <Panel
          title={title}
          sub={subtitle}
          back={tr("Назад", "Back")}
          onBack={() => nav(back)}
        >
          {entries()}
          {!hasDirectories && !current && !group && all.length > 0 && (
            <Link className="admin-device-manage" to={manager}>
              <BookOutlined />
              {tr("Управление устройствами", "Manage devices")}
            </Link>
          )}
        </Panel>
      </section>
    </div>
  );
}
