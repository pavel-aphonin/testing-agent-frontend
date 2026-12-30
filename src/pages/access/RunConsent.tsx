import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { RunProfilePanel } from "./RunProfilePanel";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  KeyOutlined,
  LoadingOutlined,
  LockOutlined,
  ApiOutlined,
  DeploymentUnitOutlined,
  LaptopOutlined,
  ToolOutlined,
  FileTextOutlined,
  WarningOutlined,
  DesktopOutlined,
} from "@ant-design/icons";
import type { LocalSelection } from "@/api/localDemo";
import { useWorkspaceStore } from "@/store/workspace";
import { getPersonal } from "@/api/byok";
import { Actions, Row, Note, Panel } from "./Shared";
import "./access.css";

export function RunConsent({
  build,
  device,
  demoKey,
  teamMac,
  computer,
  busy,
  quota,
  confirm,
  close,
}: {
  build: LocalSelection;
  device?: string;
  demoKey?: boolean;
  teamMac?: string;
  computer?: string;
  busy?: boolean;
  quota?: string;
  confirm: (allowed: boolean) => void;
  close: () => void;
}) {
  const { i18n } = useTranslation();
  const tr = (ru: string, en: string) =>
    i18n.language.startsWith("en") ? en : ru;
  const [step, setStep] = useState<"review" | "local" | "consent" | "key">(
    "review",
  );
  const navigate = useNavigate();
  const picked = build.selection!;
  const q = useQuery({
    queryKey: [
      "run-personal",
      build.workspace,
      build.upload_id,
      picked.generation,
    ],
    queryFn: () => getPersonal(build.workspace),
    retry: false,
    gcTime: 0,
  });
  const connection = q.data?.connections.find(
    (c) =>
      c.id === picked.connection &&
      c.node === build.upload_id.split(":")[1] &&
      c.generation === picked.generation &&
      c.service === picked.service,
  );
  const svc = q.data?.services.find((s) => s.id === picked.service);
  const role = q.data?.assignments.PLANNER;
  const model = svc?.models.find((m) => m.id === picked.model);
  const valid =
    !q.isError &&
    connection &&
    svc?.state === "enabled" &&
    svc.allowed &&
    model &&
    role?.connection === connection.id &&
    role.model === model.id &&
    svc.roles[model.id]?.includes("PLANNER");
  const blocked = !q.isPending && !valid;
  const env = computer || teamMac || "Mac";
  const os = build.platform === "ios" ? "iOS" : "Android";
  const planner = tr("Планировщик", "Planner");
  const isKey = demoKey || step === "key";
  const workspaceName = useWorkspaceStore((state) => state.current?.name);
  const account = connection && svc ? svc.name + " · " + connection.label : "";
  const fileName = build.app_name
    ? build.app_name + (build.platform === "ios" && !/\.app$/i.test(build.app_name) ? ".app" : "")
    : build.bundle_id;
  const summary = [
    fileName,
    teamMac ? workspaceName || teamMac : os,
  ]
    .filter(Boolean)
    .join("  /  ");
  const machine = (
    <Row
      title={env}
      sub={[
        teamMac
          ? tr("Компьютер команды", "Team computer")
          : tr("Ваш Mac", "Your Mac"),
        device || os,
      ].join(" · ")}
      icon={<LaptopOutlined />}
      tone={step === "local" ? "" : "good"}
      textTone={step === "local" ? "" : "good"}
      go={close}
    />
  );
  const goBack = () => {
    if (demoKey || step === "review" || (blocked && step !== "local")) close();
    else setStep("review");
  };
  const withoutKey = tr("Без личного ключа", "Without a personal key");
  const local = () => setStep("local");
  const panel = () => {
    if (busy)
      return (
        <div role="status" className="ac-run-start" aria-live="polite">
          <Panel
            title={tr("Создаём запуск", "Starting your run")}
            sub={[fileName, env].filter(Boolean).join("  /  ")}
            busy
            onBack={goBack}
          >
            <div className="ac-cloud-blocked">
              <LoadingOutlined />
              <strong>
                {tr("Подготовка среды", "Preparing the environment")}
              </strong>
              {step === "local"
                ? tr("Проверяем параметры запуска.", "Checking run settings.")
                : tr("Проверяем право использовать модель.", "Checking model permissions.")}
            </div>
            <div
              className="ac-start-progress"
              role="progressbar"
              aria-label={tr("Подготовка среды", "Preparing the environment")}
            />
          </Panel>
        </div>
      );
    if (step === "local")
      return (
        <Panel
          title={tr("Без личного ключа", "Without a personal key")}
          sub={tr(
            "Личные ключи не используются в этом запуске.",
            "This run will not use your personal API key.",
          )}
          onBack={goBack}
          onClose={close}
        >
          {machine}
          <Row
            icon={<ToolOutlined />}
            title={tr("Только код", "Code only")}
            sub={tr(
              "Без запросов к облачным моделям",
              "No cloud model requests",
            )}
          />
          {quota && <Note>{quota}</Note>}
          <Actions
            label={tr("Запустить", "Start")}
            run={() => confirm(false)}
            cancel={goBack}
          />
        </Panel>
      );
    if (q.isPending)
      return (
        <Panel
          title={tr("Проверяем доступ…", "Checking access…")}
          sub={summary}
          onBack={goBack}
          onClose={close}
        >
          <progress aria-label={tr("Проверяем доступ…", "Checking access…")} />
        </Panel>
      );
    if (!valid)
      return (
        <Panel
          title={
            q.isError
              ? tr("Проверка не удалась", "Access check failed")
              : tr("Правила изменились", "Access rules changed")
          }
          sub={tr(
            "Не удалось подтвердить доступ к ключу.",
            "Access to the key could not be confirmed.",
          )}
          onBack={goBack}
          onClose={close}
        >
          <div className="ac-cloud-blocked" role="alert">
            <LockOutlined aria-hidden />
            <strong>
              {tr("Облачный запрос отменён", "Cloud request cancelled")}
            </strong>
            {tr(
              "Данные не отправлены. Новый запуск не создан.",
              "No data was sent. The run has not started.",
            )}
          </div>
          <Actions
            label={
              demoKey ? tr("Вернуться к запуску", "Back to run") : withoutKey
            }
            alt={
              q.isFetching
                ? tr("Проверяем…", "Checking…")
                : tr("Проверить доступ", "Check access")
            }
            run={demoKey ? close : local}
            cancel={() => void q.refetch()}
          />
        </Panel>
      );
    if (isKey)
      return (
        <Panel
          title={tr("Ключ на этом Mac", "Key on this Mac")}
          sub={tr(
            "Локальное демо · Отдельная настройка",
            "Local demo · Separate setting",
          )}
          onBack={goBack}
          onClose={close}
        >
          <Row
            icon={<DesktopOutlined />}
            title={tr("Марков Агент", "Markov Agent")}
            sub={tr(
              "Ключ хранится в Связке ключей Mac.",
              "The key is stored in your Mac keychain.",
            )}
          />
          <Row
            icon={<KeyOutlined />}
            title={svc.name + " · " + model.name}
            sub={tr(
              "До 5 запросов за демозапуск",
              "Up to 5 requests per demo run",
            )}
          />
          <Note icon={<LockOutlined />}>
            {tr(
              "Каждый запуск требует согласия. Передаются типы и названия элементов, без снимков экрана.",
              "Each run needs your consent. Only control types and labels are shared. No screenshots are sent.",
            )}
          </Note>
          <Actions
            label={tr("Вернуться к запуску", "Back to run")}
            run={goBack}
            alt={tr("Мои ключи", "My keys")}
            cancel={() => navigate("/profile/keys")}
          />
        </Panel>
      );
    if (step === "review")
      return (
        <Panel
          title={tr("Параметры запуска", "Run settings")}
          sub={summary}
          onBack={close}
          onClose={close}
        >
          {machine}
          <Row
            icon={<DeploymentUnitOutlined />}
            title={planner}
            sub={model.name + " · " + tr("личный ключ", "personal key")}
            go={() => navigate("/profile/roles")}
          />
          <Row
            icon={<KeyOutlined />}
            title={account}
            sub={"•••• " + connection.suffix}
            go={() => setStep("key")}
          />
          <Note icon={<LockOutlined />}>
            {tr(
              "Личный ключ используется только после подтверждения.",
              "Your personal key requires confirmation for each run.",
            )}
          </Note>
          <Actions
            label={tr("Продолжить", "Continue")}
            run={() => setStep("consent")}
            alt={withoutKey}
            cancel={local}
          />
        </Panel>
      );
    return (
      <Panel
        title={tr("Разрешить на один запуск?", "Allow for this run?")}
        sub={[teamMac, planner, model.name].filter(Boolean).join("  /  ")}
        onBack={goBack}
        onClose={close}
      >
        <Row
          icon={<ApiOutlined />}
          tone="warn"
          textTone="warn"
          title={account + " · •••• " + connection.suffix}
          sub={tr(
            "До 5 запросов по тарифу вашего аккаунта.",
            "Your provider bills up to 5 requests.",
          )}
        />
        <Row
          icon={<FileTextOutlined />}
          title={tr("Данные приложения", "App data")}
          sub={tr(
            "Типы и названия элементов экрана",
            "Control types and labels",
          )}
        />
        <div className="access-note bad">
          <WarningOutlined aria-hidden />
          {teamMac
            ? svc.name +
              tr(
                " получит эти данные. Убедитесь, что в тесте нет личных данных.",
                " will receive this data. Make sure the test contains no personal information.",
              )
            : tr(
                "Исключите личные данные. Стоимость зависит от числа токенов.",
                "Remove personal information. Cost depends on token usage.",
              )}
        </div>
        <Actions
          disabled={q.isFetching}
          label={tr("Разрешить и запустить", "Allow and start")}
          alt={withoutKey}
          run={() => confirm(true)}
          cancel={local}
        />
      </Panel>
    );
  };
  return (
    <RunProfilePanel
      className={
        teamMac && valid && !isKey
          ? "ac-consent ac-consent-team" +
            (step === "local" && !busy ? " ac-consent-local" : "")
          : "ac-consent"
      }
    >
      {panel()}
    </RunProfilePanel>
  );
}
