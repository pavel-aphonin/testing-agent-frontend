import { useState } from "react";
import { FileTextOutlined, LaptopOutlined, LockOutlined, UserOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { Actions, Note, Panel, Row } from "@/pages/access/Shared";
import "@/pages/access/access.css";
import { useRunCopy } from "./RunDesign";
import type { AppUploadResponse, DeviceConfigRead } from "@/types";
import "./device-start.css";

interface Props {
  device: DeviceConfigRead;
  installed?: string;
  upload: AppUploadResponse | null;
  available: AppUploadResponse[];
  reset: boolean;
  scenarios: {id: string; title: string; is_active: boolean}[];
  selected?: string;
  pending: boolean;
  ready: boolean;
  replace: boolean;
  onReset: () => void;
  onSelect: (s?: string) => void;
  onFile: (file: AppUploadResponse) => void;
  onStrategy: (choice: "replace" | "side_by_side") => void;
  configure: () => void;
  close: () => void;
  catalog: () => void;
  start: () => void;
}

/** Compact device launch steps. The parent form owns the run and its validation. */
export function DeviceStart(p: Props) {
  const tr = useRunCopy();
  const [step, change] = useState<"main"|"pick"|"replace"|"entry">("main");
  const { device, upload, available, reset } = p;
  const apps = device.installed_apps ?? [];
  const installed = apps.find(a => a.bundle_id === p.installed);
  const match = upload && apps.find(a => a.bundle_id === upload.bundle_id || a.base_bundle_id === upload.bundle_id);
  const file = upload?.app_name || upload?.bundle_id || "";
  const chosen = p.scenarios.find(s => s.id === p.selected)?.title;
  const main = () => change("main");
  const changeDevice = <Row icon={<InfoCircleOutlined />} title={tr("Сменить устройство","Change device")} sub={tr("Вернуться в справочник","Back to device catalog")} go={p.catalog} />;
  const pick = (v: AppUploadResponse) => { p.onFile(v); main(); };
  const edit = <button type="button" className="access-back mk-adjust" onClick={p.configure}>{tr("Все параметры","All settings")}</button>;
  const common = {onClose:p.close,back:tr("Назад","Back")};
  if (step === "entry") return (
    <Panel {...common} title={tr("Сценарий входа","Sign-in scenario")} sub={tr("Выполняется перед исследованием.","Runs before exploration.")} onBack={main}>
      <Row icon={<FileTextOutlined />} title={tr("Без отдельного входа","No separate sign-in")} sub={tr("Начать с первого экрана","Start on the first screen")} go={() => {p.onSelect();main();}}/>
      {p.scenarios.filter(s => s.is_active).map(s => <Row key={s.id} icon={<InfoCircleOutlined />} title={s.title} sub={tr("Выполнить сценарий входа","Run sign-in scenario")} go={()=>{p.onSelect(s.id);main();}} />)}
      <Note icon={<LockOutlined />}>{reset ? tr("Вход выполнится после сброса данных.","Sign-in follows the data reset.") : tr("Вход выполняется как обычный сценарий.","Sign-in runs as a regular scenario.")}</Note>
      <Actions label={tr("Отмена","Cancel")} run={main}/>
    </Panel>
  );
  if (step === "replace" && match) return (
    <Panel {...common} title={tr("Обновить сборку?","Update build?")} sub={match.version
      ? tr(`${file} · Сборка ${match.version} будет заменена`,`${file} · Build ${match.version} will be replaced`)
      : tr("Будет заменена установленная версия.","The installed version will be replaced.")} onBack={main}>
      <Row icon={<FileTextOutlined />} title={tr("Текущая версия","Current version")} sub={match.version || match.bundle_id}/>
      <Row icon={<InfoCircleOutlined />} title={tr("Новая версия","New version")} sub={file}/>
      <Row icon={<InfoCircleOutlined />} title={tr("Установить рядом","Install side by side")} sub={tr("Оставить обе версии","Keep both versions")} go={()=>{p.onStrategy("side_by_side");main();}}/>
      <Note icon={<LockOutlined />}>{tr("При обновлении прежняя версия станет недоступна.","The previous version will no longer be available.")}</Note>
      <Actions label={tr("Выбрать обновление","Choose update")} run={()=>{p.onStrategy("replace");main();}}/>
    </Panel>
  );
  if (step === "pick" || (!installed && !upload)) {
    const empty = !apps.length && step === "main";
    return (
      <Panel {...common} title={empty ? tr("Новая сборка","New build") : tr("Выбор файла","Choose a file")} sub={empty ? device.name+" · "+tr("Сборок пока нет","No builds installed") : tr("Доступные сборки","Available builds")} onBack={step === "pick" ? main : p.catalog}>
        {available.map(v => <Row key={v.upload_id} icon={<FileTextOutlined />} title={v.app_name || v.bundle_id} sub={tr("Новая сборка","New build")+" · "+(v.platform === "ios" ? "iOS" : "Android")} go={()=>pick(v)}/>)}
        {!available.length && <Row icon={<FileTextOutlined />} title={tr("Загрузить файл","Upload a file")} go={p.configure}/>}
        {changeDevice}
        <Note icon={<LockOutlined />}>{tr("Установка начнётся после подтверждения запуска.","Installation begins once you confirm the run.")}</Note>
        <Actions label={empty && available.length === 1 ? tr("Продолжить","Continue") : tr("Отмена","Cancel")}
          run={empty && available.length === 1 ? () => pick(available[0]) : upload || installed ? main : p.catalog}/>
        {available.length > 0 && <button type="button" className="access-back mk-adjust" onClick={p.configure}>{tr("Загрузить другой файл","Upload another file")}</button>}
      </Panel>
    );
  }
  if (upload) return (
    <Panel {...common} title={tr("Установка сборки","Install build")} sub={file+" · "+tr("Выбран новый файл","New file selected")} onBack={()=>change("pick")}>
      {match && <>
        <Row icon={<FileTextOutlined />} title={tr("Установить рядом","Install side by side")} sub={tr("Сохранить прежнюю версию","Keep the previous version")} selected={!p.replace} go={()=>p.onStrategy("side_by_side")}/>
        <Row icon={<InfoCircleOutlined />} title={tr("Обновить текущую","Update current build")} sub={tr("Заменить сборку ","Replace build ")+(match.version || match.bundle_id)} selected={p.replace} go={()=>change("replace")}/>
      </>}
      <Row icon={<InfoCircleOutlined />} title={tr("Другой файл","Another file")} sub={tr("Открыть выбор файла","Open file selection")} go={()=>change("pick")}/>
      {changeDevice}
      <Note icon={<LockOutlined />}>{match && !p.replace ? tr("При установке рядом обе версии останутся доступны.","Both versions remain available when installed side by side.") : tr("Установка начнётся при запуске.","Installation begins when the run starts.")}</Note>
      <Actions label={match && !p.replace ? tr("Установить рядом","Install side by side") : tr("Продолжить","Continue")} run={p.configure}/>
    </Panel>
  );
  return (
    <Panel {...common} title={tr("Перед запуском","Before you start")} sub={tr("Проверьте сборку и данные приложения.","Check the build and app data.")} onBack={p.catalog}>
      <Row icon={<LaptopOutlined />} tone="good" title={tr("Устройство","Device")} sub={device.name+" · "+(device.scope === "cloud" ? tr("Облако","Cloud") : tr("Личное","Personal"))} go={p.catalog}/>
      <Row icon={<FileTextOutlined />} title={tr("Сборка","Build")} sub={[installed?.app_name || installed?.bundle_id,installed?.version].filter(Boolean).join(" · ")} go={p.configure}/>
      <Row icon={<InfoCircleOutlined />} title={tr("Сброс данных","Reset data")+" · "+(reset ? tr("Вкл.","On") : tr("Выкл.","Off"))} sub={tr("Очистить данные этой сборки","Clear data for this build")} go={p.onReset}/>
      <Row icon={<UserOutlined />} title={tr("Сценарий входа","Sign-in scenario")} sub={chosen || tr("Без отдельного входа","No separate sign-in")} go={()=>change("entry")}/>
      <Note icon={<LockOutlined />}>{reset ? tr("Перед запуском будут удалены только данные этой сборки.","Only this build’s data will be cleared before launch.") : tr("Данные приложения сохранятся.","App data will be preserved.")}</Note>
      <Actions label={reset ? tr("Сбросить и запустить","Reset and start") : tr("Запустить","Start")} disabled={p.pending || !p.ready} run={p.start}/>
      {edit}
    </Panel>
  );
}
