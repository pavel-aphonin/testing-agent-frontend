import { trAccess, locale } from "@/i18n/access";
import { useAuthStore } from "@/store/auth";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOutlined,
  EditOutlined,
  DeleteOutlined,
  ApiOutlined,
  LockOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
  TeamOutlined,
  SafetyCertificateOutlined,
  CheckCircleOutlined,
  StopOutlined,
} from "@ant-design/icons";
import { MarkovLogo } from "@/components/MarkovLogo";
import { createPortal } from "react-dom";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import {
  change,
  evaluate,
  getAdmin,
  type Admin,
  type Decision,
  type Group,
  type Rule,
  type Service,
  type Target,
  type Model,
} from "@/api/byok";
import { Panel, Actions, Note, Row, Field } from "./Shared";

import "./byok-admin.css";
const tx = (ru: string, en: string) => (locale() === "en" ? en : ru);
const when = (value: string) =>
  new Date(value).toLocaleString(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
type Ex = Admin["exceptions"][number];

function validServiceURL(url: string) {
  try {
    const u = new URL(url);
    return (
      url.startsWith("https://") &&
      !!u.hostname &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.search &&
      !u.hash &&
      !/[\\\s?#@]/.test(url)
    );
  } catch {
    return false;
  }
}
const blankModel: Model = {
  id: "",
  name: "",
  text: true,
  vision: false,
  embeddings: false,
};
const blankService: Service = {
  id: "",
  name: "",
  url: "",
  models: [],
  auth: "bearer",
  state: "draft",
};
const emptyTarget: Target = { workspace: "", user: "", service: "openai" };
export function AdminAccess({ screen }: { screen: string }) {
  const actor = useAuthStore((s) => s.user?.id);
  const q = useQuery({
    queryKey: ["byok-admin", actor],
    queryFn: getAdmin,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  if (q.isError && isAxiosError(q.error) && q.error.response?.status === 403)
    return <AccessDenied />;
  if (q.isError)
    return (
      <Note error>
        {trAccess("Настройки недоступны.")}{" "}
        <button onClick={() => q.refetch()}>{trAccess("Повторить")}</button>
      </Note>
    );
  if (!q.data) return <Note>{trAccess("Загружаем настройки…")}</Note>;
  return (
    <Editor
      d={q.data}
      refresh={async () => {
        await q.refetch();
      }}
      start={screen}
    />
  );
}
export function AccessDenied() {
  const nav = useNavigate();
  const leave = () => nav("/runs", { replace: true });
  // Hide the workspace including its keyboard targets when permission is lost.
  return createPortal(
    <dialog className="access-shell ac-denied"
      aria-label={tx("Недостаточно прав", "Insufficient permissions")}
      ref={(element) => { if (element && !element.open) element.showModal(); }}
      onCancel={(event) => { event.preventDefault(); leave(); }}>
      <div className="ac-denied-brand"><MarkovLogo size={34}/>{tx("Марков","Markov")}</div>
      <section className="access-card">
        <Panel
          title={tx("Недостаточно прав", "Insufficient permissions")}
          sub={tx("Настройки доступны системному администратору.", "Only a system administrator can manage these settings.")}
          onBack={leave}
          back={tx("Запуски", "Runs")}
        >
          <div className="ac-denied-message">
            <LockOutlined />
            <strong>{tx("Доступ ограничен", "Access restricted")}</strong>
            <span>{tx("Запросите доступ у администратора.", "Ask your administrator for access.")}</span>
          </div>
          <Actions label={tx("Вернуться", "Go back")} run={leave} />
        </Panel>
      </section>
    </dialog>, document.body
  );
}

function Editor({
  d,
  refresh,
  start,
}: {
  d: Admin;
  refresh: () => Promise<void>;
  start: string;
}) {
  const scopes = {
    workspace: trAccess("Рабочее пространство"),
    group: trAccess("Группа пользователей"),
    user: trAccess("Пользователь"),
  };
  const effects = {
    allow: trAccess("Разрешить"),
    deny: trAccess("Запретить"),
    inherit: trAccess("Наследовать"),
  };
  const effectsPast = {
    allow: trAccess("Разрешено"),
    deny: trAccess("Запрещено"),
    inherit: trAccess("Наследуется"),
  };
  const state = {
    enabled: trAccess("Включён"),
    disabled: trAccess("Отключён"),
    draft: trAccess("Черновик"),
  };
  const changes: Record<string, string> = {
    settings: trAccess("Общие настройки"),
    rule: trAccess("Изменение правила"),
    group: trAccess("Группа пользователей"),
    exception: trAccess("Исключение из запрета"),
    revoke: trAccess("Отзыв исключения"),
    service: trAccess("Изменение сервиса"),
    delete_service: trAccess("Удаление сервиса"),
  };

  const nav = useNavigate();
  const [view, go] = useState(start || "policy");
  const [find, search] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [rule, setRule] = useState<Rule>({
    scope: "workspace",
    subject: "",
    effect: "inherit",
    service: null,
  });
  const [group, setGroup] = useState<Group>({ id: "", name: "", members: [] });
  const [target, setTarget] = useState({
    ...emptyTarget,
    workspace: d.workspaces[0]?.id || "",
    user:
      d.members.find((m) => m.workspace_id === d.workspaces[0]?.id)?.user_id ||
      "",
    service: d.services.find((s) => s.state !== "draft")?.id || "",
  });
  const [reason, setReason] = useState("");
  const [expires, setExpires] = useState("");
  const [selectedId, selectException] = useState("");
  const [evaluatingFrom, returnTo] = useState("policy");
  const [savedRule, setSavedRule] = useState<Rule>();
  const [picked, setPicked] = useState(false);
  const [decision, result] = useState<Decision>();
  const [svc, setSvc] = useState<Service>(blankService);
  const [editingModel, setEditingModel] = useState(false);
  const builtIn = ["openai", "anthropic"].includes(svc.id);
  const [creating, setCreating] = useState(false);
  const activeCheck = useRef<AbortController | null>(null);
  useEffect(() => () => activeCheck.current?.abort(), []);
  const [candidate, setCandidate] = useState<Service>();
  const comparable = (url: string) =>
    validServiceURL(url) ? new URL(url).href.replace(/\/+$/, "") : "";
  const duplicateService = d.services.find(
    (s) =>
      s.id !== svc.id &&
      (s.name.toLowerCase() === svc.name.trim().toLowerCase() ||
        (validServiceURL(svc.url) &&
          comparable(s.url) === comparable(svc.url))),
  );
  const [model, setModel] = useState<Model>(blankModel);
  const [event, setEvent] = useState<Admin["history"][number]>();
  const [pending, confirm] = useState<{
    title: string;
    body: object;
    next: string;
    back: string;
  }>();
  const ask = (title: string, body: object, next: string) => {
    confirm({ title, body, next, back: view });
    fail("");
    go("ask");
  };
  const choices = {
    workspace: d.workspaces,
    group: d.groups,
    user: d.users.map((u) => ({ id: u.id, name: u.email })),
  };
  const name = (scope: Rule["scope"], id: string) =>
    choices[scope].find((v) => v.id === id)?.name || trAccess("Недоступно");
  const serviceName = (id?: string | null) =>
    id
      ? d.services.find((s) => s.id === id)?.name || id
      : trAccess("Все сервисы");
  function historyDetails(h: Admin["history"][number]) {
    const { before, change } = h.event;
    const [kind, value] = Object.entries(change)[0];
    const onOff = (v: boolean) =>
      v ? trAccess("Включены") : trAccess("Отключены");
    const settings = (v: Pick<Admin, "enabled" | "default_allow">) =>
      onOff(v.enabled) +
      trAccess(" · По умолчанию ") +
      (v.default_allow ? trAccess("разрешено") : trAccess("запрещено"));
    switch (kind) {
      case "rule": {
        const r = value as Rule;
        const old =
          effectsPast[before as Rule["effect"]] || effectsPast.inherit;
        return (
          <>
            <Row title={name(r.scope, r.subject)} sub={scopes[r.scope]} />
            <Row
              title={old + " → " + effectsPast[r.effect]}
              sub={serviceName(r.service)}
            />
          </>
        );
      }
      case "group": {
        const g = value as Group;
        return (
          <>
            <Row
              title={g.name}
              sub={trAccess("Участников: ") + g.members.length}
            />
            <Row
              title={trAccess("Состав группы")}
              sub={
                g.members.map((id) => name("user", id)).join(", ") ||
                trAccess("Нет участников")
              }
            />
          </>
        );
      }
      case "settings":
        return (
          <>
            <Row
              title={trAccess("До изменения")}
              sub={settings(before as Admin)}
            />
            <Row
              title={trAccess("После изменения")}
              sub={settings(value as Admin)}
            />
          </>
        );
      case "exception":
      case "revoke": {
        const x =
          kind === "exception"
            ? (value as Admin["exceptions"][number])
            : d.exceptions.find((e) => e.id === value);
        return x ? (
          <>
            <Row
              title={name("user", x.user)}
              sub={[
                name("group", x.group),
                name("workspace", x.workspace),
                serviceName(x.service),
              ].join(" · ")}
            />
            <Row
              title={x.reason}
              sub={
                kind === "revoke"
                  ? trAccess("Исключение отозвано")
                  : trAccess("До ") +
                    new Date(x.expires).toLocaleString(locale())
              }
            />
          </>
        ) : null;
      }
      case "delete_service":
      case "service": {
        const svc = (kind === "service" ? value : before) as Service;
        return (
          <>
            <Row
              title={svc.name}
              sub={
                kind === "service"
                  ? state[svc.state]
                  : trAccess("Сервис удалён")
              }
            />
            <Row
              title={svc.url}
              sub={
                svc.models.map((m) => m.name).join(", ") ||
                trAccess("Нет моделей")
              }
            />
          </>
        );
      }
      default:
        return <Note>{trAccess("Сведения об изменении недоступны.")}</Note>;
    }
  }
  const label = (s: string) => {
    const [scope, id] = s.split(":");
    return scope === "system"
      ? trAccess("Системный запрет")
      : scope === "service"
        ? trAccess("Сервис отключён")
        : scope === "default"
          ? trAccess("По умолчанию")
          : name(scope as Rule["scope"], id);
  };
  const match = (s: string) =>
    s.toLocaleLowerCase().includes(find.trim().toLocaleLowerCase());
  const filter = (
    <Field label={trAccess("Поиск")}>
      <input
        type="search"
        value={find}
        onChange={(e) => search(e.target.value)}
      />
    </Field>
  );
  const back = (v: string) => () => {
    fail("");
    search("");
    if (v === "evaluate" && view !== "result") returnTo(view);
    go(v);
  };
  const open = (r: Rule, fromPicker = false) => {
    setPicked(fromPicker);
    search("");
    setRule(r);
    go("rule");
  };
  function selectScope(scope: Rule["scope"]) {
    setRule({ scope, subject: "", effect: "inherit", service: null });
    search("");
    go("pick");
  }
  const update = async (fn: () => Promise<void>) => {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      const status = isAxiosError(e) ? e.response?.status : 0;
      const detail = isAxiosError(e) ? e.response?.data?.detail : undefined;
      if (status === 403) go("forbidden");
      else if (status === 409 && detail === "Service has connections")
        go("inUse");
      else if (view === "model" && creating && (!status || status >= 500))
        go("serviceError");
      else if (status === 409 && detail === "Duplicate service")
        go("duplicate");
      else if (status === 409 && (view === "exception" || view === "preview")) {
        result(detail && Array.isArray(detail.denied_by) ? detail : undefined);
        go("blocked");
      } else if (
        view === "ask" &&
        pending &&
        "rule" in pending.body &&
        (!status || status >= 500)
      )
        go("policyError");
      else if (
        status === 409 &&
        isAxiosError(e) &&
        String(e.response?.data?.detail).startsWith("Policy changed")
      )
        go("stale");
      else
        fail(
          status === 409
            ? trAccess(
                "Изменение недоступно. Проверьте другие запреты, дубликаты и действующие подключения.",
              )
            : status === 422
              ? trAccess("Проверьте заполненные поля, срок и область действия.")
              : status === 403
                ? trAccess(
                    "Доступ запрещён. Проверьте членство в пространстве.",
                  )
                : trAccess(
                    "Сохранить не удалось. Проверьте соединение и повторите.",
                  ),
        );
    } finally {
      wait(false);
    }
  };
  const save = (payload: object, next: string) =>
    update(async () => {
      const response = await change(d.version, payload);
      if ("rule" in payload) setSavedRule(payload.rule as Rule);
      if ("service" in payload) setSvc(payload.service as Service);
      if ("revoke" in payload) result(response.decision);
      await refresh();
      search("");
      go("rule" in payload ? "saved" : next);
    });
  const checkConfiguration = (draft: Service, next: string) => {
    setCandidate(draft);
    return update(async () => {
      const controller = new AbortController();
      activeCheck.current = controller;
      try {
        await change(d.version, { service: draft }, true, controller.signal);
        if (!controller.signal.aborted) go(next);
      } catch (e) {
        if (!controller.signal.aborted) throw e;
      } finally {
        activeCheck.current = null;
      }
    });
  };
  const cleanService = (): Service => ({
    ...svc,
    name: svc.name.trim(),
    url: svc.url.trim(),
    id: svc.id || "svc-" + crypto.randomUUID(),
  });
  const startModel = (forNew: boolean) => {
    setCreating(forNew);
    setEditingModel(false);
    setModel({ ...blankModel, vision: true });
    go("model");
  };
  const modelPayload = (): Service => {
    const next = { ...model, name: model.name.trim() };
    return {
      ...cleanService(),
      models: editingModel
        ? svc.models.map((m) => (m.id === model.id ? next : m))
        : [...svc.models, next],
    };
  };
  const validConfig =
    !!svc.name.trim() && !duplicateService && validServiceURL(svc.url);
  const confirmAvailability = (service: Service) => {
    const enabling = service.state !== "enabled";
    ask(
      (enabling ? tx("Включить ", "Enable ") : tx("Отключить ", "Disable ")) +
        service.name +
        "?",
      { service: { ...service, state: enabling ? "enabled" : "disabled" } },
      enabling ? "service" : "disabled",
    );
  };
  const subjects = choices[rule.scope].filter((x) => match(x.name));
  const members = d.users.filter(
    (u) =>
      d.members.some(
        (m) => m.workspace_id === target.workspace && m.user_id === u.id,
      ) &&
      (!["exception", "exceptionWho"].includes(view) ||
        group.members.includes(u.id)),
  );
  const services = d.services.filter((s) => s.state !== "draft");
  const pickService = (
    value: string,
    set: (v: string) => void,
    all = false,
  ) => (
    <Field label={trAccess("Сервис")}>
      <select value={value} onChange={(e) => set(e.target.value)}>
        {all && <option value="">{trAccess("Все сервисы")}</option>}
        {services.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const validTarget =
    members.some((m) => m.id === target.user) &&
    services.some((s) => s.id === target.service);
  const fields = (
    <>
      <Field label={trAccess("Пользователь")}>
        <select
          value={target.user}
          onChange={(e) => setTarget({ ...target, user: e.target.value })}
        >
          <option value="">{trAccess("Выберите участника")}</option>
          {members.map((u) => (
            <option value={u.id} key={u.id}>
              {u.email}
            </option>
          ))}
        </select>
      </Field>
      <Field label={trAccess("Пространство")}>
        <select
          value={target.workspace}
          onChange={(e) =>
            setTarget({ ...target, workspace: e.target.value, user: "" })
          }
        >
          {d.workspaces.map((w) => (
            <option value={w.id} key={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </Field>
      {pickService(target.service, (service) =>
        setTarget({ ...target, service }),
      )}
    </>
  );
  const exception = () => ({
    ...target,
    group: group.id,
    reason: reason.trim(),
    expires: new Date(expires).toISOString(),
  });
  const found = d.rules.filter((r) => match(name(r.scope, r.subject)));
  const entries = d.exceptions.filter(
    (x) =>
      x.group === group.id && (!rule.service || x.service === rule.service),
  );
  const selected =
    entries.find((x) => x.id === selectedId) ||
    (!selectedId
      ? [...entries]
          .reverse()
          .find(
            (x) =>
              x.user === target.user &&
              x.workspace === target.workspace &&
              x.service === target.service &&
              !x.revoked &&
              x.reason === reason.trim() &&
              Date.parse(x.expires) === Date.parse(expires),
          )
      : undefined);
  const validUntil = selected && Date.parse(selected.expires);
  useEffect(() => {
    if (!validUntil || !["active", "exResult", "exRevoke"].includes(view))
      return;
    let handle: number;
    const tick = () => {
      const left = validUntil - Date.now();
      if (left <= 0) go("expired");
      else handle = window.setTimeout(tick, Math.min(left, 2147483647));
    };
    tick();
    return () => window.clearTimeout(handle);
  }, [view, validUntil]);
  const openException = (x: Ex) => {
    setTarget({ workspace: x.workspace, user: x.user, service: x.service });
    selectException(x.id);
    result(undefined);
    go(
      x.revoked
        ? "revoked"
        : Date.parse(x.expires) <= Date.now()
          ? "expired"
          : "active",
    );
  };
  const targetFor = (r: Rule) => {
    const eligible = d.members.filter((m) =>
      r.scope === "workspace"
        ? m.workspace_id === r.subject
        : r.scope === "user"
          ? m.user_id === r.subject
          : d.groups
              .find((g) => g.id === r.subject)
              ?.members.includes(m.user_id),
    );
    const member =
      eligible.find((m) => m.workspace_id === target.workspace) || eligible[0];
    setTarget({
      workspace:
        member?.workspace_id ||
        (r.scope === "workspace" ? r.subject : target.workspace),
      user: member?.user_id || "",
      service: r.service || target.service,
    });
    returnTo(view);
    go("evaluate");
  };
  const openSource = (key: string) => {
    const [scope, subject] = key.split(":");
    const match = d.rules.find(
      (r) =>
        r.scope === scope &&
        r.subject === subject &&
        (!r.service || r.service === target.service),
    );
    return match
      ? () => open(match)
      : scope === "default"
        ? back("defaults")
        : undefined;
  };
  const canExempt =
    d.enabled && rule.scope === "group" && rule.effect === "deny";
  const people = members.filter((m) => match(m.email));
  const exceptionHistory = selected
    ? d.history.filter((h) => {
        const { exception, revoke } = h.event.change;
        return (
          (exception as Ex | undefined)?.id === selected.id ||
          revoke === selected.id
        );
      })
    : [];
  const exceptionDetails = selected && (
    <>
      <Row
        icon={<TeamOutlined />}
        title={name("user", selected.user)}
        sub={
          name("workspace", selected.workspace) +
          " · " +
          serviceName(selected.service)
        }
      />
      <Row
        icon={<ClockCircleOutlined />}
        title={trAccess("До ") + when(selected.expires)}
        sub={selected.reason}
      />
    </>
  );
  const enabled = d.enabled;
  const targetText = [
    name("user", target.user),
    name("workspace", target.workspace),
    d.services.find((s) => s.id === target.service)?.name,
  ].join("  /  ");
  const showResult = decision && (
    <>
      {decision.denied_by.map((n, i) => (
        <Row
          key={i}
          icon={<StopOutlined />}
          tone="bad"
          title={label(n)}
          go={openSource(n)}
          sub={trAccess("Доступ запрещён")}
        />
      ))}
      {decision.allowed_by.map((n, i) => (
        <Row
          key={i}
          icon={<CheckCircleOutlined />}
          tone="good"
          title={label(n)}
          go={openSource(n)}
          sub={trAccess("Разрешено")}
        />
      ))}
      {decision.exceptions.map((n) => (
        <Row key={n} title={label(n)} sub={trAccess("Действует исключение")} />
      ))}
      {decision.allowed && !decision.allowed_by.length && (
        <Note>{trAccess("Разрешено по умолчанию.")}</Note>
      )}
    </>
  );
  const modelCount = (n: number) => {
    if (locale() === "en") return n + (n === 1 ? " model" : " models");
    const form = new Intl.PluralRules("ru").select(n);
    return n + " " + (form === "one" ? "модель" : form === "few" ? "модели" : "моделей");
  };
  const editService = (s: Service) => {
    setCreating(false);
    setSvc(s);
    search("");
    go(
      s.state === "draft"
        ? "draft"
        : s.state === "disabled"
          ? "disabled"
          : "service",
    );
  };
  const tabs = Object.keys(scopes) as Rule["scope"][];
  const panel = (
    title: string,
    sub: string,
    prev: string,
    body: React.ReactNode,
    caption = trAccess("Назад"),
  ) => (
    <Panel
      title={title}
      sub={sub}
      back={
        prev === "policy"
          ? trAccess("Доступ к ключам")
          : prev === "catalog"
            ? trAccess("Облачные сервисы")
            : caption
      }
      onBack={prev === "dict" ? () => nav("/dictionaries") : back(prev)}
    >
      {busy && <Note>{trAccess("Проверяем данные…")}</Note>}
      {error && <Note error>{error}</Note>}
      {body}
    </Panel>
  );
  const screen = () => {
    switch (view) {
      case "forbidden":
        return <AccessDenied />;
      case "policyError":
        return panel(
          tx("Ошибка сохранения", "Could not save"),
          tx(
            "Предыдущее правило остаётся в силе.",
            "The previous rule is still in effect.",
          ),
          "rules",
          <>
            <Note error>
              {tx(
                "Проверьте соединение и обновите правила перед повтором.",
                "Check your connection and refresh the rules before retrying.",
              )}
            </Note>
            <Actions
              label={trAccess("К правилам")}
              run={() =>
                update(async () => {
                  await refresh();
                  go("rules");
                })
              }
              cancel={back("policy")}
            />
          </>,
        );
      case "saved":
        if (savedRule)
          return panel(
            savedRule.effect === "inherit"
              ? tx("Правило удалено", "Rule removed")
              : tx("Правило сохранено", "Rule saved"),
            scopes[savedRule.scope] + "  /  " + effectsPast[savedRule.effect],
            "policy",
            <>
              <Row
                icon={<CheckCircleOutlined />}
                tone="good"
                title={name(savedRule.scope, savedRule.subject)}
                sub={
                  effectsPast[savedRule.effect] +
                  " · " +
                  serviceName(savedRule.service)
                }
              />
              <Row
                icon={<ClockCircleOutlined />}
                title={trAccess("Журнал изменений")}
                go={back("log")}
              />
              <Note>
                {tx(
                  "Изменения вступят в силу при следующем запросе.",
                  "Changes take effect on the next request.",
                )}
              </Note>
              <Actions
                label={trAccess("Готово")}
                run={back("policy")}
                alt={trAccess("Проверить доступ")}
                cancel={() => targetFor(savedRule)}
              />
            </>,
          );
        break;
      case "defaultSaved":
        return panel(
          d.default_allow
            ? tx("Разрешено по умолчанию", "Allowed by default")
            : tx("Запрещено по умолчанию", "Denied by default"),
          trAccess("Для тех, у кого нет отдельного правила."),
          "policy",
          <>
            <Row
              title={trAccess("Правило по умолчанию")}
              sub={d.default_allow ? effectsPast.allow : effectsPast.deny}
              go={back("defaults")}
            />
            <Actions label={trAccess("Готово")} run={back("policy")} />
          </>,
        );
      case "stale":
        return panel(
          trAccess("Правило уже изменено"),
          trAccess("Другой администратор сохранил новую версию."),
          "policy",
          <>
            <Note error>
              {trAccess(
                "Изменения не сохранены. Сравните правила перед повтором.",
              )}
            </Note>
            <Actions
              label={trAccess("Обновить данные")}
              run={() =>
                update(async () => {
                  await refresh();
                  go("rules");
                })
              }
            />
          </>,
        );
      case "ask":
        if (pending && "rule" in pending.body) {
          const r = pending.body.rule as Rule;
          const remove = r.effect === "inherit";
          const title = remove
            ? tx("Удалить правило?", "Remove rule?")
            : r.effect === "allow"
              ? tx("Разрешить доступ?", "Allow access?")
              : tx("Запретить доступ?", "Deny access?");
          return panel(
            title,
            scopes[r.scope],
            pending.back,
            <>
              <Row
                title={name(r.scope, r.subject)}
                sub={serviceName(r.service)}
                icon={<TeamOutlined />}
              />
              <Row
                title={trAccess("Новое правило")}
                sub={effectsPast[r.effect]}
                icon={
                  r.effect === "deny" ? (
                    <StopOutlined />
                  ) : (
                    <SafetyCertificateOutlined />
                  )
                }
              />
              <Note>
                {remove
                  ? tx(
                      "Будут действовать остальные правила.",
                      "Other rules will still apply.",
                    )
                  : r.effect === "allow"
                    ? tx(
                        "Доступ появится, если нет других запретов.",
                        "Access will be granted unless another rule denies it.",
                      )
                    : tx(
                        "Личные ключи будут недоступны.",
                        "Personal keys will no longer be available.",
                      )}
              </Note>
              {r.scope === "group" && rule.effect !== r.effect && (
                <Note error>
                  {tx(
                    "Действующие исключения этого правила будут отозваны.",
                    "Active exceptions for this rule will be revoked.",
                  )}
                </Note>
              )}
              <Actions
                label={
                  remove
                    ? tx("Удалить правило", "Remove rule")
                    : effects[r.effect]
                }
                run={() => save(pending.body, pending.next)}
                cancel={back(pending.back)}
              />
            </>,
            name(r.scope, r.subject),
          );
        }
        if (pending)
          return panel(
            pending.title,
            trAccess("Проверьте действие перед сохранением."),
            pending.back,
            <>
              {"delete_service" in pending.body ? (
                <Note error>
                  {tx(
                    "Сохранённые настройки будут удалены.",
                    "Saved settings will be deleted.",
                  )}
                </Note>
              ) : (
                <Note>
                  {trAccess(
                    "После сохранения доступ будет проверен заново. Личные ключи останутся на компьютерах пользователей.",
                  )}
                </Note>
              )}
              <Actions
                label={trAccess("Подтвердить")}
                run={() => save(pending.body, pending.next)}
                cancel={back(pending.back)}
              />
            </>,
          );
        break;
      case "defaults":
        return panel(
          trAccess("Правило по умолчанию"),
          trAccess("Для тех, у кого нет отдельного правила."),
          "policy",
          <>
            {[true, false].map((b) => (
              <Row
                key={String(b)}
                title={b ? trAccess("Разрешать") : trAccess("Запрещать")}
                sub={
                  b
                    ? trAccess("Если нет отдельного правила")
                    : trAccess("Нужно явное разрешение")
                }
                icon={
                  b === d.default_allow ? (
                    <CheckCircleOutlined />
                  ) : (
                    <SafetyCertificateOutlined />
                  )
                }
                go={() =>
                  ask(
                    b
                      ? trAccess("Разрешать по умолчанию?")
                      : trAccess("Запрещать по умолчанию?"),
                    { settings: { enabled, default_allow: b } },
                    "defaultSaved",
                  )
                }
              />
            ))}
            <Note>
              {trAccess(
                "Явный запрет имеет приоритет. При отключении ключей в системе доступ закрыт для всех.",
              )}
            </Note>
          </>,
        );
      case "rules":
        return panel(
          trAccess("Правила доступа"),
          find.trim()
            ? found.length
              ? tx("Поиск правил", "Search rules")
              : tx("Нет совпадений", "No matches")
            : trAccess("Явный запрет имеет приоритет над разрешениями."),
          "policy",
          <>
            {filter}
            {find && (
              <button
                type="button"
                className="access-back"
                onClick={() => search("")}
              >
                {tx("Очистить поиск", "Clear search")}
              </button>
            )}
            {found.map((r, i) => (
              <Row
                key={i}
                title={name(r.scope, r.subject)}
                sub={[scopes[r.scope], effectsPast[r.effect], r.service]
                  .filter(Boolean)
                  .join(" · ")}
                go={() => open(r)}
              />
            ))}
            {!found.length && <Note>{trAccess("Правил не найдено.")}</Note>}
            <Actions
              label={trAccess("Новое правило")}
              run={back("add")}
              cancel={back("evaluate")}
              alt={trAccess("Проверить доступ")}
            />
          </>,
        );
      case "add":
        return panel(
          trAccess("Область действия"),
          trAccess("Для кого изменится доступ к личным ключам?"),
          "rules",
          <>
            <Row
              title={trAccess("Вся система")}
              sub={trAccess("Общие настройки доступа")}
              go={back("policy")}
            />
            {tabs.map((k) => (
              <Row key={k} title={scopes[k]} go={() => selectScope(k)} />
            ))}
          </>,
        );
      case "pick":
        return panel(
          scopes[rule.scope],
          trAccess("Выберите, для кого меняется правило."),
          "add",
          <>
            {filter}
            {subjects.map((x) => (
              <Row
                key={x.id}
                title={x.name}
                go={() =>
                  open(
                    d.rules.find(
                      (r) =>
                        r.scope === rule.scope &&
                        r.subject === x.id &&
                        !r.service,
                    ) || { ...rule, subject: x.id },
                    true,
                  )
                }
              />
            ))}
            {!subjects.length && <Note>{trAccess("Совпадений нет.")}</Note>}
            {rule.scope === "group" && (
              <Actions
                label={trAccess("Создать группу")}
                run={() => {
                  setGroup({ id: crypto.randomUUID(), members: [], name: "" });
                  go("group");
                }}
              />
            )}
          </>,
        );
      case "rule":
        return panel(
          name(rule.scope, rule.subject),
          scopes[rule.scope] + "  /  " + effectsPast[rule.effect],
          picked ? "pick" : "rules",
          <>
            {pickService(
              rule.service || "",
              (s) =>
                setRule(
                  d.rules.find(
                    (r) =>
                      r.scope === rule.scope &&
                      r.subject === rule.subject &&
                      r.service === (s || null),
                  ) || { ...rule, service: s || null, effect: "inherit" },
                ),
              true,
            )}
            {(["allow", "deny", "inherit"] as const).map((v, i) => (
              <Row
                key={v}
                title={effects[v]}
                icon={v === rule.effect ? <CheckCircleOutlined /> : undefined}
                sub={
                  [
                    trAccess("Если нет других запретов"),
                    trAccess("Отключить личные ключи"),
                    trAccess("Удалить отдельное правило"),
                  ][i]
                }
                go={() =>
                  ask(
                    effects[v] + " · " + name(rule.scope, rule.subject) + "?",
                    { rule: { ...rule, effect: v } },
                    "rules",
                  )
                }
              />
            ))}
            {rule.scope === "group" && (
              <>
                <Row
                  icon={<TeamOutlined />}
                  title={trAccess("Участники группы")}
                  go={() => {
                    setGroup(d.groups.find((g) => g.id === rule.subject)!);
                    go("group");
                  }}
                />
                <Row
                  title={trAccess("Исключения группы")}
                  sub={trAccess("Для отдельных участников")}
                  go={() => {
                    setGroup(d.groups.find((g) => g.id === rule.subject)!);
                    go("exceptions");
                  }}
                />
              </>
            )}
            <Note>
              {trAccess("Личное разрешение не отменяет запрет группы.")}
            </Note>
            <Actions
              label={trAccess("Проверить доступ")}
              run={() => targetFor(rule)}
              cancel={back(picked ? "pick" : "rules")}
            />
          </>,
        );
      case "group":
        return panel(
          trAccess("Группа пользователей"),
          trAccess("Управление составом группы."),
          "rules",
          <>
            <Field label={trAccess("Название")}>
              <input
                value={group.name}
                maxLength={100}
                onChange={(e) => setGroup({ ...group, name: e.target.value })}
              />
            </Field>
            {d.users.map((u) => (
              <div className="ac-options" key={u.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={group.members.includes(u.id)}
                    onChange={(e) =>
                      setGroup({
                        ...group,
                        members: e.target.checked
                          ? [...group.members, u.id]
                          : group.members.filter((id) => id !== u.id),
                      })
                    }
                  />
                  {u.email}
                </label>
              </div>
            ))}
            <Actions
              label={trAccess("Сохранить")}
              disabled={!group.name.trim()}
              run={() => save({ group }, "pick")}
              cancel={back("rules")}
            />
          </>,
        );
      case "exceptions":
        return panel(
          trAccess("Исключения группы"),
          group.name + "  /  " + effectsPast[rule.effect],
          "rule",
          <>
            <Row
              icon={<TeamOutlined />}
              title={group.name}
              sub={trAccess("Участников: ") + group.members.length}
            />
            {!entries.some(
              (x) => !x.revoked && Date.parse(x.expires) > Date.now(),
            ) && (
              <Row
                title={trAccess("Нет действующих исключений.")}
                sub={trAccess("Личное разрешение не отменяет запрет группы.")}
              />
            )}
            {entries.map((x) => (
              <Row
                key={x.id}
                title={name("user", x.user)}
                sub={[
                  name("workspace", x.workspace),
                  serviceName(x.service),
                  x.revoked
                    ? trAccess("Отозвано")
                    : Date.parse(x.expires) <= Date.now()
                      ? trAccess("Истекло")
                      : trAccess("До ") + when(x.expires),
                ].join(" · ")}
                go={() => openException(x)}
              />
            ))}
            <Note>
              {canExempt
                ? trAccess(
                    "Исключение не отменяет запреты системы, пространства и других групп.",
                  )
                : tx(
                    "Исключение можно добавить только для действующего запрета группы.",
                    "Only an active group denial can have exceptions.",
                  )}
            </Note>
            <Actions
              label={trAccess("Добавить исключение")}
              run={() => {
                search("");
                setTarget({
                  ...target,
                  user: "",
                  service: rule.service || target.service,
                });
                selectException("");
                setReason("");
                setExpires("");
                go("exceptionWho");
              }}
              disabled={!canExempt}
              alt={tx("К правилу", "Back to rule")}
              cancel={back("rule")}
            />
          </>,
        );
      case "exceptionWho":
        return panel(
          trAccess("Выберите участника"),
          group.name,
          "exceptions",
          <>
            <Field label={trAccess("Пространство")}>
              <select
                value={target.workspace}
                onChange={(e) =>
                  setTarget({ ...target, workspace: e.target.value, user: "" })
                }
              >
                {d.workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </Field>
            {filter}
            {people.map((m) => (
              <Row
                key={m.id}
                title={m.email}
                icon={<TeamOutlined />}
                sub={group.name}
                go={() => {
                  search("");
                  setTarget({ ...target, user: m.id });
                  go("exception");
                }}
              />
            ))}
            {!people.length && (
              <Note>{tx("Никого не нашли", "No members found")}</Note>
            )}
            <Actions
              label={
                find ? tx("Очистить поиск", "Clear search") : trAccess("Отмена")
              }
              run={find ? () => search("") : back("exceptions")}
              cancel={find ? back("exceptions") : undefined}
            />
          </>,
        );
      case "exception":
        return panel(
          trAccess("Новое исключение"),
          name("user", target.user) +
            "  /  " +
            name("workspace", target.workspace),
          "exceptionWho",
          <>
            {rule.service ? (
              <Row
                title={serviceName(rule.service)}
                sub={name("workspace", target.workspace)}
              />
            ) : (
              pickService(target.service, (service) =>
                setTarget({ ...target, service }),
              )
            )}
            <Field label={trAccess("Действует до · местное время")}>
              <input
                type="datetime-local"
                value={expires}
                onChange={(e) => setExpires(e.target.value)}
                aria-invalid={!!expires && !(Date.parse(expires) > Date.now())}
              />
            </Field>
            {!!expires && !(Date.parse(expires) > Date.now()) && (
              <Note error>
                {tx("Выберите дату в будущем.", "Select a future date.")}
              </Note>
            )}
            <Field label={trAccess("Причина")}>
              <textarea
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={trAccess("Укажите основание")}
              />
            </Field>
            <Note>
              {tx(
                "Укажите причину для журнала изменений. Исключение ещё не действует.",
                "Give a reason for the audit log. The exception is not active yet.",
              )}
            </Note>
            <Actions
              label={trAccess("Проверить доступ")}
              disabled={!validTarget || !(Date.parse(expires) > Date.now())}
              run={() => {
                if (!reason.trim()) {
                  go("invalidReason");
                  return;
                }
                update(async () => {
                  const { decision: check } = await change(
                    d.version,
                    { exception: exception() },
                    true,
                  );
                  result(check);
                  go(check.allowed ? "preview" : "blocked");
                });
              }}
              cancel={back("exceptions")}
            />
          </>,
          tx("Выбор участника", "Select member"),
        );
      case "invalidReason":
        return panel(
          tx("Укажите причину", "Provide a reason"),
          targetText,
          "exception",
          <>
            <Note error>
              {tx("Причина не заполнена", "Reason is required")}
            </Note>
            <Actions
              label={tx("Ввести причину", "Enter reason")}
              run={back("exception")}
              cancel={back("exceptions")}
            />
          </>,
        );
      case "blocked":
        return panel(
          tx("Исключение не сохранено", "Exception not saved"),
          targetText,
          "exceptions",
          <>
            <Row
              title={trAccess("Доступ запрещён")}
              tone="bad"
              icon={<StopOutlined />}
            />
            {showResult}
            <Note error>
              {trAccess(
                "Исключение не отменяет запреты системы, пространства и других групп.",
              )}
            </Note>
            <Actions
              label={tx("К исключениям", "Back to exceptions")}
              run={back("exceptions")}
            />
          </>,
        );
      case "active":
        return panel(
          selected
            ? tx("Исключение действует", "Exception active")
            : tx("Исключение сохранено", "Exception saved"),
          group.name,
          "rule",
          <>
            {exceptionDetails}
            <Row
              icon={<ClockCircleOutlined />}
              title={trAccess("Журнал изменений")}
              sub={tx(
                "Кто и когда добавил исключение",
                "Who added the exception and when",
              )}
              go={back("exLog")}
            />
            <Note>
              {tx(
                "Другие участники и сервисы остаются под запретом группы.",
                "The group denial still applies to other members and services.",
              )}
            </Note>
            <Actions
              label={trAccess("Проверить доступ")}
              run={() =>
                update(async () => {
                  result(await evaluate(target));
                  go("exResult");
                })
              }
              alt={tx("Отозвать", "Revoke")}
              cancel={selected ? back("exRevoke") : undefined}
            />
          </>,
          trAccess("Исключения группы"),
        );
      case "exResult":
        return panel(
          decision?.allowed
            ? trAccess("Доступ разрешён")
            : trAccess("Доступ запрещён"),
          targetText,
          "active",
          <>
            {showResult}
            {exceptionDetails}
            <Actions
              label={tx("К исключению", "Back to exception")}
              run={back("active")}
              alt={tx("Отозвать", "Revoke")}
              cancel={back("exRevoke")}
            />
          </>,
        );
      case "exRevoke":
        return panel(
          trAccess("Отозвать исключение?"),
          targetText,
          "active",
          <>
            {exceptionDetails}
            <Note>
              {tx(
                "После отзыва снова применяются правила группы.",
                "Group rules will apply again after revocation.",
              )}
            </Note>
            <Actions
              label={tx("Отозвать исключение", "Revoke exception")}
              disabled={!selected}
              run={() => {
                if (selected) {
                  selectException(selected.id);
                  save({ revoke: selected.id }, "revoked");
                }
              }}
              cancel={back("active")}
            />
          </>,
        );
      case "revoked":
      case "expired":
        return panel(
          view === "revoked"
            ? trAccess("Исключение отозвано")
            : tx("Срок истёк", "Exception expired"),
          targetText,
          "exceptions",
          <>
            {exceptionDetails}
            {view === "revoked" && showResult}
            <Row
              title={tx("История исключений", "Exception history")}
              icon={<ClockCircleOutlined />}
              go={back("exLog")}
            />
            <Actions
              label={tx("К исключениям", "Back to exceptions")}
              run={back("exceptions")}
            />
          </>,
        );
      case "exLog": {
        const previous = selected?.revoked
          ? "revoked"
          : selected && Date.parse(selected.expires) <= Date.now()
            ? "expired"
            : "active";
        return panel(
          selected?.revoked
            ? tx("История исключений", "Exception history")
            : trAccess("Журнал изменений"),
          group.name,
          "exceptions",
          <>
            {exceptionHistory.map((h) => (
              <Row
                key={h.version}
                title={changes[Object.keys(h.event.change)[0]]}
                sub={name("user", h.actor) + " · " + when(h.at)}
                icon={<ClockCircleOutlined />}
              />
            ))}
            {!exceptionHistory.length && (
              <Note>{trAccess("Изменений пока нет.")}</Note>
            )}
            <Actions
              label={tx("К исключению", "Back to exception")}
              run={back(previous)}
            />
          </>,
        );
      }
      case "preview":
        return panel(
          trAccess("Проверка доступа"),
          targetText,
          "exception",
          <>
            <Row
              title={trAccess("Сейчас доступ закрыт")}
              sub={
                trAccess("Действует запрет группы «") +
                group.name +
                (locale() === "en" ? "”" : "»")
              }
              icon={<StopOutlined />}
              tone="bad"
            />
            <Note error={!decision?.allowed}>
              {decision?.allowed
                ? trAccess("После сохранения доступ откроется")
                : trAccess("Доступ останется закрыт")}
            </Note>
            {showResult}
            <Row
              title={reason}
              sub={new Date(expires).toLocaleString(locale())}
            />
            <Note>
              {trAccess(
                "При сохранении система ещё раз проверит правила. Доступ остальных участников не изменится.",
              )}
            </Note>
            <Actions
              label={trAccess("Сохранить исключение")}
              disabled={!decision?.allowed}
              run={() => save({ exception: exception() }, "active")}
              cancel={back("exception")}
            />
          </>,
        );
      case "evaluate":
        return panel(
          trAccess("Проверить доступ"),
          name("workspace", target.workspace) +
            "  /  " +
            trAccess("Выберите пользователя и сервис."),
          evaluatingFrom,
          <>
            {fields}
            <Note icon={<LockOutlined />}>
              {trAccess("Для проверки не нужны ключ и запрос к модели.")}
            </Note>
            <Actions
              label={trAccess("Проверить")}
              disabled={!validTarget}
              run={() =>
                update(async () => {
                  result(await evaluate(target));
                  go(evaluatingFrom === "saved" ? "savedResult" : "result");
                })
              }
              cancel={back(evaluatingFrom)}
            />
          </>,
        );
      case "savedResult":
        return panel(
          tx("Проверка", "Access check"),
          targetText,
          "saved",
          <>
            {showResult}
            <Actions
              label={tx("К настройкам", "Back to settings")}
              run={back("policy")}
              alt={trAccess("Назад")}
              cancel={back("saved")}
            />
          </>,
        );
      case "result":
        if (decision?.denied_by.includes("system"))
          return panel(
            tx("Глобальный запрет", "Global restriction"),
            tx(
              "Доступ закрыт системным администратором.",
              "Access was disabled by a system administrator.",
            ),
            "policy",
            <>
              {showResult}
              <Actions
                label={tx("К настройкам", "Back to settings")}
                run={back("policy")}
              />
            </>,
          );
        return panel(
          decision?.allowed
            ? trAccess("Доступ разрешён")
            : trAccess("Доступ запрещён"),
          targetText,
          "evaluate",
          <>
            {showResult}
            <Actions
              label={trAccess("Другой пользователь")}
              run={back("evaluate")}
              alt={trAccess("К правилам")}
              cancel={back("rules")}
            />
          </>,
        );
      case "log":
        return panel(
          trAccess("Журнал изменений"),
          trAccess("Изменения правил, исключений и сервисов."),
          "policy",
          <>
            {!d.history.length && (
              <Note>{trAccess("Изменений пока нет.")}</Note>
            )}
            {d.history.map((h) => (
              <Row
                key={h.version}
                title={changes[Object.keys(h.event.change)[0]]}
                sub={
                  name("user", h.actor) +
                  " · " +
                  new Date(h.at).toLocaleString(locale())
                }
                go={() => {
                  setEvent(h);
                  go("item");
                }}
              />
            ))}
          </>,
        );
      case "item":
        if (event)
          return panel(
            changes[Object.keys(event.event.change)[0]] ||
              trAccess("Изменение № ") + event.version,
            new Date(event.at).toLocaleString(locale()),
            "log",
            <>
              <Row title={trAccess("Автор")} sub={name("user", event.actor)} />
              {historyDetails(event)}
              <Row
                tone="good"
                icon={<CheckCircleOutlined />}
                title={trAccess("Применено")}
                sub={trAccess("Версия правил № ") + event.version}
              />
              <Actions label={trAccess("Назад к журналу")} run={back("log")} />
            </>,
          );
        break;
      case "auth":
        return panel(
          trAccess("Авторизация"),
          tx("Выберите способ передачи ключа.", "Choose how to pass the key."),
          "edit",
          <>
            {(["bearer", "x-api-key"] as const).map((auth) => (
              <Row
                key={auth}
                title={auth === "bearer" ? "Bearer" : "API key"}
                sub={auth === "bearer" ? "Authorization" : "x-api-key"}
                selected={svc.auth === auth}
                go={() => {
                  setSvc({ ...svc, auth });
                  go("edit");
                }}
              />
            ))}
          </>,
        );
      case "draft":
        return panel(
          tx("Черновик сервиса", "Service draft"),
          tx(
            "Пользователи пока не видят этот сервис.",
            "Users cannot see this service yet.",
          ),
          "catalog",
          <>
            <Row
              title={svc.name}
              sub={svc.url}
              icon={<EditOutlined />}
              go={back("edit")}
            />
            <Row
              title={trAccess("Модели и возможности")}
              sub={modelCount(svc.models.length)}
              go={back("models")}
            />
            <Row
              icon={<DeleteOutlined />}
              tone="bad"
              title={tx("Удалить черновик", "Delete draft")}
              go={() =>
                ask(
                  tx("Удалить черновик?", "Delete draft?"),
                  { delete_service: svc.id },
                  "deleted",
                )
              }
            />
            <Actions
              label={tx("Продолжить настройку", "Continue setup")}
              run={() =>
                svc.models.length
                  ? checkConfiguration({ ...svc, state: "enabled" }, "publish")
                  : startModel(true)
              }
              cancel={back("catalog")}
              alt={trAccess("К справочнику")}
            />
          </>,
        );
      case "deleted":
      case "published":
        return panel(
          view === "deleted"
            ? tx("Черновик удалён", "Draft deleted")
            : tx("Сервис добавлен", "Service added"),
          view === "deleted"
            ? tx(
                "Действующие сервисы не изменились.",
                "Active services are unchanged.",
              )
            : svc.name + tx(" доступно для личных ключей.", " is available for personal keys."),
          view === "deleted" ? "catalog" : svc.models.some(m => m.vision) ? "dict" : "policy",
          <>
            {[...d.services].sort((a,b) => Number(b.id === svc.id) - Number(a.id === svc.id)).map((s) => (
              <Row
                key={s.id}
                title={s.name}
                sub={state[s.state] + " · " + modelCount(s.models.length)}
                tone={s.state === "enabled" ? "good" : ""}
                textTone={s.state === "enabled" ? "good" : ""}
                icon={s.id === svc.id ? <CheckCircleOutlined/> : <ApiOutlined/>}
                go={() => {
                  if (view === "published" && s.id === svc.id) {setSvc(s);go("serviceInfo");}
                  else editService(s);
                }}
              />
            ))}
            <Actions
              label={
                view === "deleted"
                  ? trAccess("К справочнику")
                  : trAccess("Готово")
              }
              run={back(view === "deleted" ? "catalog" : "policy")}
              alt={trAccess("Журнал")}
              cancel={back("log")}
            />
          </>,
          trAccess("Справочники"),
        );
      case "disabled":
        return panel(
          svc.name + tx(" отключён", " disabled"),
          tx(
            "Сервис скрыт при добавлении ключа.",
            "This service is hidden when adding a key.",
          ),
          "catalog",
          <>
            <Row
              title={trAccess("Настройки сервиса")}
              sub={svc.url}
              go={back("edit")}
            />
            <Row
              title={trAccess("Модели и возможности")}
              sub={modelCount(svc.models.length)}
              go={back("models")}
            />
            <Row
              icon={<DeleteOutlined />}
              title={trAccess("Удалить сервис")}
              tone="bad"
              go={() =>
                ask(
                  trAccess("Удалить сервис?"),
                  { delete_service: svc.id },
                  "catalog",
                )
              }
            />
            <Actions
              label={tx("Включить снова", "Enable again")}
              disabled={!svc.models.length}
              run={() => confirmAvailability(svc)}
              cancel={back("catalog")}
              alt={trAccess("К справочнику")}
            />
          </>,
        );
      case "inUse":
        return panel(
          tx("Удаление недоступно", "Cannot remove service"),
          tx(
            "У сервиса есть действующие подключения.",
            "This service has active connections.",
          ),
          svc.state === "disabled" ? "disabled" : "service",
          <>
            <Row icon={<LockOutlined />} title={svc.name} sub={svc.url} />
            <Actions
              label={
                svc.state === "enabled"
                  ? trAccess("Отключить сервис")
                  : trAccess("К справочнику")
              }
              run={
                svc.state === "enabled"
                  ? () => confirmAvailability(svc)
                  : back("catalog")
              }
              cancel={back(svc.state === "disabled" ? "disabled" : "service")}
            />
          </>,
        );
      case "duplicate":
        return panel(
          tx("Сервис уже существует", "Service already exists"),
          tx(
            "Проверьте название и адрес сервиса.",
            "Check the service name and URL.",
          ),
          "edit",
          <>
            {duplicateService && (
              <Row
                title={duplicateService.name}
                sub={duplicateService.url}
                go={() => editService(duplicateService)}
              />
            )}
            <Actions label={tx("Изменить", "Edit")} run={back("edit")} />
          </>,
        );
      case "publish":
        if (candidate)
          return panel(
            tx("Включить сервис?", "Enable service?"),
            candidate.name +
              tx("  /  Настройки проверены", "  /  Settings verified"),
            creating ? "model" : "draft",
            <>
              <Row
                title={candidate.name}
                sub={candidate.url}
                icon={<CheckCircleOutlined />}
                tone="good"
              />
              {candidate.models.map((m) => (
                <Row
                  key={m.id}
                  title={m.name}
                  sub={[
                    m.text && trAccess("Текст"),
                    m.vision && trAccess("Изображения"),
                    m.embeddings && trAccess("Эмбеддинги"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
              <Note>
                {tx(
                  "Сервис появится у пользователей с разрешением на личные ключи.",
                  "The service will be available to users allowed to use personal keys.",
                )}
              </Note>
              <Actions
                label={trAccess("Включить")}
                run={() => save({ service: candidate }, "published")}
                alt={tx("В черновики", "Save as draft")}
                cancel={() =>
                  save({ service: { ...candidate, state: "draft" } }, "draft")
                }
              />
            </>,
          );
        break;
      case "serviceError":
        return panel(
          tx("Не удалось проверить сервис", "Could not check settings"),
          svc.name,
          "edit",
          <>
            <Note error>
              {tx(
                "Проверьте соединение и повторите проверку.",
                "Check your connection and try again.",
              )}
            </Note>
            <Actions
              label={trAccess("Повторить")}
              run={back("model")}
              cancel={back("edit")}
              alt={tx("Изменить", "Edit")}
            />
          </>,
        );
      case "checked":
        return panel(
          tx("Проверка завершена", "Settings verified"),
          tx("Личные ключи не использовались.", "No personal keys were used."),
          "service",
          <>
            <Row
              icon={<CheckCircleOutlined />}
              title={svc.name}
              sub={svc.url}
              tone="good"
            />
            <Note>
              {tx(
                "Проверены настройки сервиса. Запросы к провайдеру не отправлялись.",
                "Service settings were validated. No request was sent to the provider.",
              )}
            </Note>
            <Actions label={trAccess("Готово")} run={back("service")} />
          </>,
        );
      case "catalog":
        return panel(
          trAccess("Облачные сервисы"),
          !d.services.length
            ? tx("Пока нет ни одного сервиса.", "No services yet.")
            : find
              ? tx("Поиск по названию.", "Search by name.")
              : trAccess("Справочники  /  Сервисы для личных ключей"),
          "policy",
          <>
            {filter}
            {find && (
              <button
                className="access-back"
                type="button"
                onClick={() => search("")}
              >
                {tx("Сбросить", "Reset")}
              </button>
            )}
            {!!find && !d.services.some((s) => match(s.name)) && (
              <Note>{trAccess("Нет подходящих сервисов.")}</Note>
            )}
            {d.services
              .filter((s) => match(s.name))
              .map((s) => (
                <Row
                  icon={<BookOutlined />}
                  key={s.id}
                  title={s.name}
                  sub={
                    state[s.state] + " · " + modelCount(s.models.length)
                  }
                  go={() => editService(s)}
                />
              ))}
            <Row
              title={trAccess("Доступ к личным ключам")}
              sub={trAccess("Правила и исключения")}
              go={back("policy")}
            />
            <Actions
              label={trAccess("Добавить сервис")}
              run={() => {
                setCreating(false);
                search("");
                setSvc(blankService);
                go("edit");
              }}
              alt={trAccess("Журнал")}
              cancel={back("log")}
            />
          </>,
        );
      case "serviceInfo":
        return panel(svc.name, state[svc.state] + "  /  " + tx("Совместимый API", "Compatible API"), "published",
          <>
            {svc.models.map(m => <Row key={m.id} icon={<ApiOutlined/>} title={m.name} sub={
              m.vision ? tx("Текст и изображения", "Text and images") : m.embeddings ? trAccess("Эмбеддинги") : tx("Только текст","Text only")
            }/>)}
            <Row icon={<ApiOutlined/>} title={tx("Адрес API","API address")} sub={new URL(svc.url).host}/>
            <Row icon={<SafetyCertificateOutlined/>} title={trAccess("Правила доступа")} go={back("policy")} />
            <Actions label={trAccess("К справочнику")} run={back("published")}/>
          </>, trAccess("Облачные сервисы"));
      case "service":
        return panel(
          svc.name,
          state[svc.state] +
            (svc.state === "enabled"
              ? "  /  " + trAccess("Доступен по правилам команды")
              : ""),
          "catalog",
          <>
            <Row
              icon={<EditOutlined />}
              title={trAccess("Настройки сервиса")}
              sub={
                (svc.auth === "bearer" ? "Bearer" : "x-api-key") +
                "  ·  " +
                svc.url.replace(/^https:\/\//, "").split("/")[0]
              }
              go={back("edit")}
            />
            <Row
              icon={<ApiOutlined />}
              title={trAccess("Модели и возможности")}
              sub={modelCount(svc.models.length)}
              go={back("models")}
            />
            {svc.state !== "draft" && (
              <Row
                icon={<SafetyCertificateOutlined />}
                title={trAccess("Проверить доступ")}
                go={() => {
                  returnTo("service");
                  setTarget({ ...target, service: svc.id });
                  go("evaluate");
                }}
              />
            )}
            {svc.models.length === 0 ? (
              <Note>
                {trAccess("Добавьте модель перед включением сервиса.")}
              </Note>
            ) : (
              <Row
                tone={svc.state === "enabled" ? "bad" : "good"}
                icon={
                  svc.state === "enabled" ? (
                    <StopOutlined />
                  ) : (
                    <CheckCircleOutlined />
                  )
                }
                title={
                  svc.state === "enabled"
                    ? trAccess("Отключить сервис")
                    : trAccess("Включить сервис")
                }
                go={() => confirmAvailability(svc)}
              />
            )}
            <Row
              icon={<DeleteOutlined />}
              title={trAccess("Удалить сервис")}
              tone="bad"
              go={() =>
                ask(
                  trAccess("Удалить сервис?"),
                  { delete_service: svc.id },
                  "catalog",
                )
              }
            />
            <Actions label={tx("Проверить настройки", "Check settings")} run={() => checkConfiguration(svc, "checked")}
              alt={trAccess("К справочнику")} cancel={back("catalog")} />
          </>,
        );
      case "models": {
        const previous =
          svc.state === "draft"
            ? "draft"
            : svc.state === "disabled"
              ? "disabled"
              : "service";
        return panel(
          trAccess("Модели ") + svc.name,
          trAccess("Назначайте только совместимые модели."),
          previous,
          <>
            {svc.models.map((m) => (
              <Row
                key={m.id}
                title={m.name}
                sub={[
                  m.text && trAccess("Текст"),
                  m.vision && trAccess("Изображения"),
                  m.embeddings && trAccess("Эмбеддинги"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                go={() => {
                  setCreating(false);
                  setEditingModel(true);
                  setModel(m);
                  go("model");
                }}
              />
            ))}
            <Row
              title={trAccess("Добавить модель")}
              go={() => startModel(false)}
            />
            <Actions label={trAccess("Готово")} run={back(previous)} />
          </>,
        );
      }
      case "edit":
        return panel(
          svc.id
            ? tx("Изменить сервис", "Edit service")
            : trAccess("Новый сервис"),
          trAccess("Подключение  /  Без личных ключей"),
          svc.id
            ? svc.state === "draft"
              ? "draft"
              : svc.state === "disabled"
                ? "disabled"
                : "service"
            : "catalog",
          <>
            <Field label={trAccess("Название сервиса")}>
              <input
                maxLength={64}
                value={svc.name}
                onChange={(e) => setSvc({ ...svc, name: e.target.value })}
              />
            </Field>
            {duplicateService && (
              <Row
                icon={<StopOutlined />}
                tone="bad"
                title={tx("Сервис уже существует", "Service already exists")}
                sub={duplicateService.name}
                go={back("duplicate")}
              />
            )}
            <Field label={trAccess("Адрес API")}>
              <input
                type="url"
                maxLength={256}
                readOnly={builtIn}
                value={svc.url}
                onChange={(e) => setSvc({ ...svc, url: e.target.value })}
              />
            </Field>
            {svc.url && !validServiceURL(svc.url) && (
              <Note error>
                {trAccess(
                  "Укажите адрес HTTPS без логина, пароля и параметров.",
                )}
              </Note>
            )}
            <Row
              title={trAccess("Авторизация")}
              sub={
                svc.auth === "bearer"
                  ? "Bearer · Authorization"
                  : "API key · x-api-key"
              }
              go={builtIn ? undefined : back("auth")}
            />
            <Note>
              {trAccess(
                "Указывайте только адрес сервиса. Демо на Mac поддерживает OpenAI и Anthropic.",
              )}
            </Note>
            {!svc.id && (
              <Row
                title={trAccess("Добавить модель")}
                icon={<ApiOutlined />}
                go={validConfig ? () => startModel(true) : undefined}
              />
            )}
            <Actions
              label={
                svc.id
                  ? trAccess("Сохранить")
                  : tx("Сохранить черновик", "Save draft")
              }
              disabled={!validConfig}
              run={() =>
                save(
                  { service: cleanService() },
                  svc.state === "draft"
                    ? "draft"
                    : svc.state === "disabled"
                      ? "disabled"
                      : "service",
                )
              }
              cancel={back(
                svc.id
                  ? svc.state === "draft"
                    ? "draft"
                    : svc.state === "disabled"
                      ? "disabled"
                      : "service"
                  : "catalog",
              )}
            />
          </>,
        );
      case "model":
        if (busy && creating) {
          const cancel = () => activeCheck.current?.abort();
          const label = tx("Проверяем адрес и формат API", "Checking the address and API format");
          return <Panel title={tx("Проверка сервиса", "Checking service")}
            sub={svc.name + "  /  " + tx("Проверка настроек", "Validating settings")}
            back={tx("Добавление модели","Add model")}
            onBack={cancel} onClose={cancel}>
            <div role="status" className="ac-check-progress">
              <LoadingOutlined />
              <strong>{label}</strong>
              <span>{tx("Пользовательские ключи не используются.","No personal keys are used.")}</span>
            </div>
            <progress aria-label={label} />
            <div className="access-actions">
              <button className="access-action" type="button" onClick={cancel}>{trAccess("Отмена")}</button>
            </div>
          </Panel>;
        }
        return panel(
          editingModel
            ? svc.models.find((m) => m.id === model.id)?.name ||
                trAccess("Модель")
            : trAccess("Добавить модель"),
          svc.name +
            "  /  " +
            (editingModel
              ? tx("Совместимость", "Compatibility")
              : tx("Возможности модели", "Model capabilities")),
          creating ? "edit" : "models",
          <>
            <Field label={trAccess("Название")}>
              <input
                maxLength={100}
                value={model.name}
                onChange={(e) => setModel({ ...model, name: e.target.value })}
              />
            </Field>
            <Field label={trAccess("Идентификатор модели")}>
              <input
                readOnly={editingModel}
                maxLength={128}
                value={model.id}
                onChange={(e) => setModel({ ...model, id: e.target.value })}
              />
            </Field>
            {!editingModel && svc.models.some((m) => m.id === model.id) && (
              <Note error>{trAccess("Этот идентификатор уже занят.")}</Note>
            )}
            <div className="ac-options">
              {(["text", "vision", "embeddings"] as const).map((k, i) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={model[k]}
                    onChange={(e) =>
                      setModel({ ...model, [k]: e.target.checked })
                    }
                  />
                  {
                    [
                      trAccess("Текст"),
                      trAccess("Изображения"),
                      trAccess("Эмбеддинги"),
                    ][i]
                  }
                </label>
              ))}
            </div>
            {model.embeddings && (
              <Note>
                {tx(
                  "Эмбеддинги используются для поиска похожих экранов.",
                  "Embeddings are used to find similar screens.",
                )}
              </Note>
            )}
            {!model.vision && model.text && (
              <Note>
                {tx(
                  "Модель обрабатывает только текст.",
                  "The model processes text only.",
                )}
              </Note>
            )}
            <Actions
              label={creating ? trAccess("Проверить") : trAccess("Сохранить")}
              disabled={
                !model.name.trim() ||
                !/^[\p{L}\p{N}_./:-]{1,128}$/u.test(model.id) ||
                (!editingModel && svc.models.some((m) => m.id === model.id)) ||
                !(model.text || model.vision || model.embeddings)
              }
              run={() =>
                creating
                  ? checkConfiguration(
                      { ...modelPayload(), state: "enabled" },
                      "publish",
                    )
                  : save({ service: modelPayload() }, "models")
              }
              cancel={back(creating ? "edit" : "models")}
            />
          </>,
        );
    }
    return panel(
      enabled
        ? trAccess("Доступ к личным ключам")
        : trAccess("Личные ключи отключены"),
      enabled
        ? trAccess("Системные настройки  /  Для всех сервисов")
        : trAccess("Действует глобальный запрет."),
      "dict",
      <>
        <Row
          icon={<SafetyCertificateOutlined />}
          tone={enabled ? "good" : "bad"}
          textTone={enabled ? "link" : "bad"}
          title={
            enabled
              ? trAccess("Личные ключи включены")
              : trAccess("Запрещено для всех")
          }
          sub={
            enabled
              ? trAccess("Отключить для всех")
              : trAccess("Нет исключений")
          }
          go={() =>
            ask(
              enabled
                ? trAccess("Отключить для всех?")
                : trAccess("Включить личные ключи?"),
              {
                settings: { enabled: !enabled, default_allow: d.default_allow },
              },
              "policy",
            )
          }
        />
        {enabled && (
          <Row
            title={trAccess("По умолчанию")}
            sub={
              (d.default_allow
                ? trAccess("Разрешено")
                : trAccess("Запрещено")) + trAccess("  ·  изменить")
            }
            go={back("defaults")}
          />
        )}
        <Row
          icon={<TeamOutlined />}
          title={
            enabled
              ? trAccess("Правила доступа")
              : trAccess("Сохранённые правила")
          }
          sub={
            enabled
              ? trAccess("Пространства, группы и люди")
              : trAccess("Не применяются до включения")
          }
          go={back("rules")}
        />
        {enabled && (
          <Row
            icon={<BookOutlined />}
            title={trAccess("Облачные сервисы")}
            sub={trAccess("Справочник для личных ключей")}
            go={back("catalog")}
          />
        )}
        <Row
          icon={<ClockCircleOutlined />}
          title={trAccess("Журнал изменений")}
          go={back("log")}
        />
        {enabled ? (
          <Actions
            label={trAccess("Проверить доступ")}
            run={back("evaluate")}
            alt={trAccess("Новое правило")}
            cancel={back("add")}
          />
        ) : (
          <Actions
            label={trAccess("Включить")}
            run={() =>
              ask(
                trAccess("Включить личные ключи?"),
                { settings: { enabled: true, default_allow: d.default_allow } },
                "policy",
              )
            }
            alt={trAccess("Проверить доступ")}
            cancel={back("evaluate")}
          />
        )}
      </>,
      trAccess("Справочники"),
    );
  };
  return (
    <fieldset
      className="byok-admin"
      data-view={view}
      disabled={busy && !(view === "model" && creating)}
      aria-busy={busy}
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
    >
      {screen()}
    </fieldset>
  );
}
