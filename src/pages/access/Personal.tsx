import { trAccess, locale } from "@/i18n/access";
import { listActiveDevices } from "@/api/devices";
import {
  LaptopOutlined,
  DeleteOutlined,
  EditOutlined,
  TeamOutlined,
  MobileOutlined,
} from "@ant-design/icons";
import { useEffect, useRef, useState } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  ApiOutlined,
  KeyOutlined,
  SafetyCertificateOutlined,
  ApartmentOutlined,
  NodeIndexOutlined,
  CheckCircleOutlined,
  UserOutlined,
  SearchOutlined,
  CopyOutlined,
  LockOutlined,
} from "@ant-design/icons";
import { isAxiosError } from "axios";
import { apiClient } from "@/api/client";
import {
  personalUrl,
  getPersonal,
  localKey,
  type Connection,
  type Personal,
} from "@/api/byok";
import {
  listRunners,
  createRunner,
  updateRunner,
  deleteRunner,
  isRunnerOnline,
  type RunnerNodeCreated,
} from "@/api/runners";
import { useWorkspaceStore } from "@/store/workspace";
import { useAuthStore } from "@/store/auth";
import { Actions, Field, Note, Panel, Row } from "./Shared";
const t = (ru: string, en: string) => (locale() === "en" ? en : ru);
const codes = [
  "SCREEN_PARSER",
  "DYNAMIC_PERCEIVER",
  "CONTEXT_IDENTIFIER",
  "PLANNER",
  "GROUNDER",
  "GROUNDING_VERIFIER",
  "MEMORY",
  "REFLECTION",
  "SAFETY_GUARD",
  "REWARD_CRITIC",
  "AMBIGUITY_RESOLVER",
];
export function PersonalAccess({ ws, start }: { ws: string; start: string }) {
  const user = useAuthStore((s) => s.user)!;
  const q = useQuery({
    queryKey: ["personal-byok", ws, user.id],
    queryFn: () => getPersonal(ws),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: true,
  });
  if (q.isError)
    return (
      <Note error>
        {trAccess(
          "Не удалось загрузить подключения. Проверьте доступ к пространству.",
        )}{" "}
        <button onClick={() => q.refetch()}>{trAccess("Повторить")}</button>
      </Note>
    );
  if (!q.data) return <Note>{trAccess("Загрузка подключений…")}</Note>;
  return (
    <Keys
      data={q.data}
      ws={ws}
      start={start}
      refresh={async () => {
        await q.refetch();
      }}
    />
  );
}
function Keys({
  data,
  ws,
  start,
  refresh,
}: {
  data: Personal;
  ws: string;
  start: string;
  refresh: () => Promise<void>;
}) {
  const workspaceName = useWorkspaceStore((s) => s.current?.name);
  const [hasSecret, setHasSecret] = useState(false);
  const descriptions = [
    trAccess("Находит элементы на снимках экрана."),
    trAccess("Сравнивает экран до и после действия."),
    trAccess("Определяет тип и назначение экрана."),
    trAccess("Выбирает следующий шаг исследования."),
    trAccess("Находит элемент по его описанию."),
    trAccess("Оценивает точность выбранной точки."),
    trAccess("Ищет похожие экраны по векторам."),
    trAccess("Замечает повторяющиеся действия."),
    trAccess("Проверяет допустимость действий."),
    trAccess("Оценивает пользу переходов."),
    trAccess("Выбирает путь при нескольких вариантах."),
  ];
  const roleNames = [
    trAccess("Парсер экрана"),
    trAccess("Детектор изменений"),
    trAccess("Классификатор контекста"),
    trAccess("Планировщик"),
    trAccess("Поиск координат"),
    trAccess("Верификатор нажатий"),
    trAccess("Эпизодическая память"),
    trAccess("Анализ циклов"),
    trAccess("Фильтр безопасности"),
    trAccess("Оценка переходов"),
    trAccess("Разрешение неоднозначностей"),
    trAccess("Исполнение плана"),
    trAccess("Уточнение точки нажатия"),
  ];

  const nav = useNavigate();
  const [view, go] = useState(start);
  const [page, setPage] = useState(0);
  const [role, setRole] = useState(0);
  const [choice, choose] = useState("");
  const [id, select] = useState("");
  const [provider, setProvider] = useState("");
  const [label, setLabel] = useState("");
  const [error, fail] = useState("");
  const [notice, info] = useState("");
  const [busy, setBusy] = useState(false);
  const secret = useRef<HTMLInputElement>(null);
  // The temporary key itself never enters React state or the workspace API.
  // Keep only the agent's reference until the user confirms association.
  const pendingKey = useRef<Connection | null>(null);
  const alive = useRef(true);
  const [checking, setChecking] = useState(false);
  const [invalidSecret, setInvalidSecret] = useState(false);
  useEffect(() => {
    alive.current = true;
    const discard = () => {
      const entry = pendingKey.current;
      pendingKey.current = null;
      if (entry)
        void localKey(
          "delete",
          ws,
          entry.id,
          entry.service,
          entry.generation,
        ).catch(() => {});
    };
    window.addEventListener("pagehide", discard);
    return () => {
      alive.current = false;
      window.removeEventListener("pagehide", discard);
      discard();
    };
  }, [ws]);
  const key = data.connections.find((c) => c.id === id);
  const svc = (s: string) => data.services.find((c) => c.id === s);
  const title = (c: Connection) => svc(c.service)?.name || c.service;
  const api = personalUrl(ws);
  const back = (v: string) => () => {
    setHasSecret(false);
    setInvalidSecret(false);
    go(v);
    fail("");
    info("");
  };
  const home = () => nav("/profile");
  const act = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    fail("");
    info("");
    try {
      await fn();
    } catch (e) {
      fail(
        isAxiosError(e)
          ? e.response?.status === 403
            ? trAccess("Доступ закрыт. Проверьте правила.")
            : trAccess("Подключение изменилось. Обновите данные.")
          : e instanceof TypeError
            ? trAccess("Нет связи с агентом на этом Mac.")
            : e instanceof Error
              ? e.message
              : trAccess("Не удалось выполнить действие."),
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const forget = async (c: Connection) => {
    try {
      await localKey("delete", ws, c.id, c.service, c.generation);
    } catch {
      info(
        trAccess(
          "Подключение отозвано. Локальную копию не удалось удалить. Проверьте Связку ключей на этом Mac.",
        ),
      );
      return false;
    }
  };
  const discardKey = () =>
    act(async () => {
      const c = pendingKey.current;
      if (c) await localKey("delete", ws, c.id, c.service, c.generation);
      pendingKey.current = null;
      go("keys");
    });
  const saveKey = (importing = false) =>
    act(async () => {
      const existing = view === "rotate" ? key : undefined;
      if (view === "rotate" && !existing) throw Error(trAccess("Ключ удалён."));
      const connection = existing?.id || crypto.randomUUID();
      const service = existing?.service || provider;
      if (!importing && !secret.current?.value.trim())
        throw Error(trAccess("Введите значение"));
      setChecking(true);
      const pending = localKey(
        importing ? "import" : "store",
        ws,
        connection,
        service,
        undefined,
        importing ? undefined : secret.current?.value.trim(),
      );
      if (secret.current) secret.current.value = "";
      setHasSecret(false);
      let entry;
      try {
        entry = await pending;
      } catch (err) {
        if (alive.current) go(existing ? "rotateError" : "verifyError");
        throw err;
      } finally {
        if (alive.current) setChecking(false);
      }
      if (!alive.current) {
        await localKey(
          "delete",
          ws,
          connection,
          service,
          entry.generation,
        ).catch(() => {});
        return;
      }
      const prepared = {
        ...entry,
        label: label.trim(),
        service,
        id: connection,
      };
      if (!existing) {
        pendingKey.current = prepared;
        go("verified");
        return;
      }
      await publish(prepared, existing);
    });
  const publish = async (item: Connection, existing?: Connection) => {
    const { id: connection, label, service, ...entry } = item;
    pendingKey.current = null;
    try {
      await apiClient.put(api + "/keys/" + connection, {
        ...entry,
        label,
        service,
        previous: existing?.generation,
      });
    } catch (e) {
      await localKey("delete", ws, connection, service, entry.generation).catch(
        () =>
          info(
            trAccess(
              "Не удалось удалить локальную запись. Проверьте Связку ключей на этом Mac.",
            ),
          ),
      );
      go(existing ? "rotate" : "form");
      throw e;
    }
    const cleaned = !existing || (await forget(existing)) !== false;
    await refresh();
    select(connection);
    go(existing ? "rotated" : "saved");
    if (cleaned)
      info(
        existing
          ? trAccess(
              "Ключ заменён. Назначения ролей сохранены. Отзовите старый ключ у провайдера.",
            )
          : trAccess("Ключ проверен и сохранён в Связке ключей Mac."),
      );
  };
  const code = codes[role];
  const current = data.assignments[code];
  const roleText = (i: number) => {
    const a = data.assignments[codes[i]];
    if (i > 10) return trAccess("Работает без модели");
    if (!a) return trAccess("Модель команды");
    const c = data.connections.find((c) => c.id === a.connection);
    const p = c && svc(c.service);
    return p?.allowed && p.roles[a.model]?.includes(codes[i])
      ? p.name +
          " · " +
          (p.models.find((m) => m.id === a.model)?.name || a.model)
      : trAccess("Личный ключ недоступен");
  };
  const options = data.connections.flatMap((c) => {
    const p = svc(c.service);
    return p?.allowed
      ? p.models
          .filter((m) => p.roles[m.id]?.includes(code))
          .map((m) => ({ c, m, value: c.id + "/" + m.id }))
      : [];
  });
  const selected = options.find((o) => o.value === choice);
  const keyTitle = (c: Connection) => c.label + "  ·  •••• " + c.suffix;
  const capability = (m: (typeof options)[number]["m"]) =>
    m.embeddings
      ? trAccess("Эмбеддинги")
      : m.vision
        ? trAccess("Текст и изображения")
        : trAccess("Текст");
  const openRole = (index: number, preferred?: Connection, inspect = false) => {
    const a = data.assignments[codes[index]];
    const available = data.connections.flatMap((c) => {
      const service = svc(c.service);
      return service?.allowed
        ? service.models
            .filter((m) => service.roles[m.id]?.includes(codes[index]))
            .map((m) => c.id + "/" + m.id)
        : [];
    });
    const existing = a && a.connection + "/" + a.model;
    const fallback = preferred
      ? available.find((v) => v.startsWith(preferred.id + "/"))
      : undefined;
    choose(
      preferred
        ? preferred.id === a?.connection && existing
          ? existing
          : fallback || ""
        : existing || available[0] || "",
    );
    if (preferred) select(preferred.id);
    setPage(Math.floor(index / 5));
    setRole(index);
    back(
      inspect && existing
        ? "assignment"
        : preferred && !fallback
          ? "selectModel"
          : "role",
    )();
  };
  const chooseModel = () => {
    if (selected) select(selected.c.id);
    back(role === 3 ? (selected ? "selectModel" : "selectKey") : "models")();
  };
  const connectionsForRole = data.connections.filter(
    (c) => svc(c.service)?.allowed,
  );
  const activeAssignments = (c: Connection) =>
    codes.flatMap((code, index) =>
      data.assignments[code]?.connection === c.id ? [index] : [],
    );
  const assign = (remove = false) =>
    act(async () => {
      const option = options.find((o) => o.value === choice);
      if (!remove && !option) throw Error(trAccess("Выберите модель."));
      if (remove) await apiClient.delete(api + "/roles/" + code);
      else if (option)
        await apiClient.put(api + "/roles/" + code, {
          connection: option.c.id,
          generation: option.c.generation,
          model: option.m.id,
        });
      await refresh();
      const previous = data.assignments[code];
      const changedModel = previous && option && previous.connection === option.c.id && previous.model !== option.m.id;
      go(remove ? "unassigned" : changedModel ? "changedModel" : "assigned");
    });
  const panel = (
    name: string,
    sub: string,
    prev: string,
    body: React.ReactNode,
  ) => (
    <Panel
      title={name}
      sub={sub}
      onBack={
        view === "verified"
          ? discardKey
          : prev === "profile"
            ? home
            : back(prev)
      }
      back={prev === "profile" ? trAccess("Мой профиль") : trAccess("Назад")}
    >
      {error && <Note error>{error}</Note>}
      {notice && <Note>{notice}</Note>}
      {busy && !checking && <Note>{trAccess("Проверяем данные…")}</Note>}
      {body}
    </Panel>
  );
  const body = () => {
    if (checking)
      return panel(
        t("Проверяем ключ", "Checking key"),
        (svc(view === "rotate" ? key?.service || "" : provider)?.name || "") +
          "  /  " +
          label,
        "keys",
        <Note icon={<LockOutlined />}>
          {t(
            "Проверяем доступ к моделям без передачи данных приложения.",
            "Checking access to models without sending app data.",
          )}
        </Note>,
      );
    if (view === "verifyError" || view === "rotateError") {
      const rotating = view === "rotateError";
      const reason =
        error === trAccess("Слишком много запросов. Повторите позже.")
          ? t("Лимит провайдера", "Provider rate limit")
          : error === trAccess("Ключ отклонён провайдером")
            ? t("Ключ не принят", "Key rejected")
            : t("Не удалось проверить", "Verification failed");
      return panel(
        rotating ? t("Замена не выполнена", "Replacement failed") : reason,
        rotating
          ? t(
              "Прежний ключ продолжает действовать.",
              "The previous key remains active.",
            )
          : svc(provider)?.name || "",
        rotating ? "info" : "keys",
        <Actions
          label={t("Ввести заново", "Re-enter key")}
          run={back(rotating ? "rotate" : "form")}
          cancel={back("keys")}
          alt={trAccess("К ключам")}
        />,
      );
    }
    if (view === "verified") {
      const item = pendingKey.current;
      return panel(
        t("Ключ действителен", "Key verified"),
        t(
          "Сохраните подключение, чтобы назначить модель.",
          "Save the connection to assign a model.",
        ),
        "keys",
        <>
          {item && (
            <Row
              title={title(item)}
              sub={keyTitle(item)}
              tone="good"
              textTone="good"
              icon={<CheckCircleOutlined />}
            />
          )}
          <Row
            title={t("Личное хранилище", "Personal storage")}
            sub={t(
              "Ключ не виден другим участникам.",
              "Other members cannot see your key.",
            )}
            icon={<LockOutlined />}
          />
          <Note>
            {trAccess("Запросы оплачиваются с вашего счёта у провайдера.")}
          </Note>
          <Actions
            label={trAccess("Сохранить")}
            disabled={!item || !svc(item.service)?.allowed}
            run={() =>
              act(async () => {
                const c = pendingKey.current;
                if (c) await publish(c);
              })
            }
            cancel={discardKey}
          />
        </>,
      );
    }
    if ((view === "saved" || view === "rotated") && key) {
      const rotate = view === "rotated";
      return panel(
        rotate
          ? t("Ключ заменён", "Key replaced")
          : t("Ключ добавлен", "Key added"),
        rotate
          ? t("Назначения ролей сохранены.", "Role assignments are unchanged.")
          : t(
              "Теперь выберите роль и облачную модель.",
              "Now choose a role and cloud model.",
            ),
        "keys",
        <>
          <Row
            title={title(key)}
            sub={keyTitle(key)}
            icon={<CheckCircleOutlined />}
            tone="good"
            go={back("info")}
          />
          {rotate ? (
            activeAssignments(key).map((i) => (
              <Row
                key={i}
                title={roleNames[i]}
                sub={roleText(i)}
                go={() => openRole(i, key, true)}
              />
            ))
          ) : (
            <Row
              title={trAccess("Модели по ролям")}
              sub={trAccess("Посмотреть назначения")}
              go={back("roles")}
            />
          )}
          {rotate ? (
            <Actions label={trAccess("Готово")} run={back("keys")} />
          ) : (
            <Actions
              label={trAccess("Назначить роль")}
              run={back("choose")}
              cancel={back("keys")}
              alt={trAccess("К ключам")}
            />
          )}
        </>,
      );
    }
    if (view === "removed")
      return panel(
        t("Ключ удалён", "Key removed"),
        t(
          "Связанные назначения сняты.",
          "Associated assignments have been removed.",
        ),
        "keys",
        <Actions label={trAccess("К ключам")} run={back("keys")} />,
      );
    if (view === "restriction") {
      const service = svc(provider);
      return panel(
        service?.state === "disabled"
          ? trAccess("Сервис отключён")
          : t("Личные ключи запрещены", "Personal keys prohibited"),
        service?.name || "",
        "rules",
        <>
          <Note>
            {trAccess("Изменить правила может системный администратор.")}
          </Note>
          <Actions label={trAccess("К ключам")} run={back("keys")} />
        </>,
      );
    }
    if (view === "rules")
      return panel(
        trAccess("Доступ к ключам"),
        trAccess("Действующие правила для вашего профиля."),
        "keys",
        <>
          {data.services.map((p) => (
            <Row
              key={p.id}
              title={p.name}
              icon={<SafetyCertificateOutlined />}
              tone={p.allowed ? "good" : "bad"}
              go={
                p.allowed
                  ? undefined
                  : () => {
                      setProvider(p.id);
                      back("restriction")();
                    }
              }
              sub={
                p.allowed
                  ? trAccess("Личные ключи разрешены")
                  : p.state === "disabled"
                    ? trAccess("Сервис отключён")
                    : trAccess("Доступ запрещён")
              }
            />
          ))}
          <Note>
            {trAccess("Изменить правила может системный администратор.")}
          </Note>
          <Actions label={trAccess("К ключам")} run={back("keys")} />
        </>,
      );
    if (view === "provider")
      return panel(
        trAccess("Выберите сервис"),
        trAccess("Доступные сервисы определяет администратор."),
        "keys",
        <>
          {data.services.map((p) => {
            const supported = ["openai", "anthropic"].includes(p.id);
            return (
              <Row
                key={p.id}
                icon={<ApiOutlined />}
                title={p.name}
                sub={
                  !p.allowed
                    ? trAccess("Доступ запрещён")
                    : supported
                      ? p.models.some((m) => m.embeddings) &&
                        p.models.some((m) => m.vision)
                        ? trAccess("Текст, изображения, эмбеддинги")
                        : p.models.some((m) => m.vision)
                          ? trAccess("Текст и изображения")
                          : trAccess("Личное подключение")
                      : trAccess("Требуется поддержка в Mac-агенте")
                }
                go={
                  p.allowed && supported
                    ? () => {
                        setProvider(p.id);
                        setLabel("");
                        back("form")();
                      }
                    : !p.allowed
                      ? () => {
                          setProvider(p.id);
                          back("restriction")();
                        }
                      : undefined
                }
              />
            );
          })}
          <Row
            icon={<LockOutlined />}
            title={trAccess("Другой сервис")}
            sub={trAccess("Нет в списке? Узнайте почему.")}
            go={back("rules")}
          />
          <Note icon={<LockOutlined />}>
            {trAccess("Ключи хранятся отдельно для каждого сервиса.")}
          </Note>
          <Actions label={trAccess("Отмена")} run={back("keys")} />
        </>,
      );
    if (["info", "rotate", "delete"].includes(view) && !key)
      return panel(
        trAccess("Ключ удалён"),
        trAccess("Подключение больше не доступно."),
        "keys",
        <Actions label={trAccess("К ключам")} run={back("keys")} />,
      );
    if (view === "form" || view === "rotate")
      return panel(
        view === "rotate"
          ? trAccess("Заменить ключ")
          : trAccess("Добавить ключ"),
        (svc(view === "rotate" ? key!.service : provider)?.name || "") +
          trAccess("  /  Личное подключение"),
        view === "rotate" ? "info" : "provider",
        <>
          <Field label={trAccess("Название")}>
            <input
              placeholder={trAccess("Рабочий")}
              value={label}
              maxLength={64}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          <Field label={trAccess("Ключ API")}>
            <input
              type="password"
              ref={secret}
              aria-invalid={invalidSecret}
              onBlur={(e) => setInvalidSecret(!e.target.value.trim())}
              onChange={(e) => {
                setHasSecret(Boolean(e.target.value.trim()));
                setInvalidSecret(false);
              }}
              autoComplete="off"
              spellCheck={false}
              maxLength={4096}
              placeholder={trAccess("Введите значение")}
            />
          </Field>
          {invalidSecret && <Note error>{trAccess("Введите значение")}</Note>}
          <Note>
            {trAccess(
              "Ключ хранится в Связке ключей этого Mac. Проверим доступ к моделям без передачи данных приложения. После сохранения будут видны только последние четыре символа.",
            )}
          </Note>
          {provider === "openai" && view === "form" && (
            <button
              className="access-action"
              disabled={busy || !label.trim()}
              onClick={() => saveKey(true)}
            >
              {trAccess("Связать ключ из «Марков Агент»")}
            </button>
          )}
          <Actions
            label={
              view === "rotate"
                ? trAccess("Проверить и заменить")
                : trAccess("Проверить ключ")
            }
            disabled={!label.trim() || !hasSecret || busy}
            run={() => saveKey()}
            cancel={back(view === "rotate" ? "info" : "provider")}
          />
        </>,
      );
    if (view === "info" && key)
      return panel(
        key.label,
        title(key) + trAccess("  /  Личный ключ API"),
        "keys",
        <>
          <Row
            title={"•••• " + key.suffix}
            icon={<CheckCircleOutlined />}
            sub={trAccess("Проверить снова")}
            go={() =>
              act(async () => {
                await localKey(
                  "check",
                  ws,
                  key.id,
                  key.service,
                  key.generation,
                );
                info(trAccess("Ключ действует."));
              })
            }
          />
          {activeAssignments(key).map((i) => (
            <Row
              key={i}
              icon={<ApartmentOutlined />}
              title={roleNames[i]}
              sub={roleText(i)}
              go={() => openRole(i, key, true)}
            />
          ))}
          {!activeAssignments(key).length && (
            <Row
              title={trAccess("Модели по ролям")}
              sub={trAccess("Посмотреть назначения")}
              go={back("roles")}
            />
          )}
          <Row
            title={trAccess("Заменить ключ")}
            go={() => {
              setLabel(key.label);
              back("rotate")();
            }}
          />
          <Row
            title={trAccess("Удалить ключ")}
            tone="bad"
            go={back("delete")}
          />
          <Note>
            {trAccess("Запросы оплачиваются с вашего счёта у провайдера.")}
          </Note>
          <Actions
            label={trAccess("Назначить роль")}
            run={back("choose")}
            cancel={back("keys")}
            alt={trAccess("К ключам")}
          />
        </>,
      );
    if (view === "delete" && key)
      return panel(
        trAccess("Удалить ключ?"),
        key.label + " · •••• " + key.suffix,
        "info",
        <>
          <Note error>
            {trAccess(
              "Назначения этого ключа будут сняты. Сам ключ у провайдера останется действующим.",
            )}
          </Note>
          <Actions
            label={trAccess("Удалить ключ")}
            run={() =>
              act(async () => {
                await apiClient.delete(api + "/keys/" + key.id, {
                  params: { generation: key.generation },
                });
                await forget(key);
                await refresh();
                go("removed");
              })
            }
            cancel={back("info")}
          />
        </>,
      );
    if (view === "choose" && key)
      return panel(
        trAccess("Назначить модель"),
        title(key) + "  /  " + keyTitle(key),
        "info",
        <>
          <Row
            title={t("Все 13 ролей", "All 13 roles")}
            icon={<SearchOutlined />}
            sub={t("Посмотреть текущие назначения", "View current assignments")}
            go={back("roles")}
          />
          {[3, 0, 6].map((i) => (
            <Row
              key={i}
              title={roleNames[i]}
              sub={roleText(i)}
              icon={<NodeIndexOutlined />}
              go={() => openRole(i, key)}
            />
          ))}
          <Note icon={<UserOutlined />}>
            {t(
              "Модель применяется только в ваших запусках.",
              "This model applies only to your runs.",
            )}
          </Note>
          <button className="access-action" onClick={back("keys")}>
            {trAccess("Отмена")}
          </button>
        </>,
      );
    if (view === "models") {
      if (!options.length)
        return panel(
          trAccess("Нет совместимых моделей"),
          trAccess("В выбранном сервисе нет подходящей модели."),
          "role",
          <Actions
            label={trAccess("Добавить ключ")}
            run={back("provider")}
            cancel={back("roles")}
          />,
        );
      return panel(
        role === 6
          ? t("Модель для памяти", "Memory model")
          : t("Ключ и модель", "Key and model"),
        role === 6
          ? t(
              "Эпизодическая память использует эмбеддинги.",
              "Episodic memory uses embeddings.",
            )
          : roleNames[role],
        "role",
        <>
          {options.map((o) => (
            <Row
              key={o.value}
              title={o.m.name}
              sub={title(o.c) + " · " + o.c.label}
              icon={<ApiOutlined />}
              tone={choice === o.value ? "link" : ""}
              textTone={choice === o.value ? "link" : ""}
              go={() => {
                select(o.c.id);
                choose(o.value);
                back("role")();
              }}
            />
          ))}
          <Note>
            {t(
              "После выбора проверьте роль и подтвердите назначение.",
              "Review the role and confirm your selection.",
            )}
          </Note>
          <Actions
            label={
              role === 6
                ? t("Продолжить", "Continue")
                : t("К списку ролей", "Back to roles")
            }
            run={back(role === 6 ? "role" : "roles")}
          />
        </>,
      );
    }
    if (view === "assignment" && current)
      return panel(
        t("Личное назначение", "Personal assignment"),
        roleNames[role] + "  /  " + workspaceName,
        "info",
        <>
          <Row
            title={selected?.m.name || current.model}
            sub={
              selected
                ? selected.c.label + " · " + title(selected.c)
                : trAccess("Личный ключ недоступен")
            }
            icon={<ApiOutlined />}
            go={chooseModel}
          />
          <Row
            title={t("Изменить назначение", "Change assignment")}
            icon={<EditOutlined />}
            go={back("role")}
          />
          <Row
            title={trAccess("Снять назначение")}
            icon={<DeleteOutlined />}
            tone="bad"
            go={back("unassign")}
          />
          <Actions label={trAccess("Готово")} run={back("roles")} />
        </>,
      );
    if (view === "unassigned")
      return panel(
        t("Назначение снято", "Assignment removed"),
        trAccess("Роль использует модель команды."),
        "roles",
        <>
          {key && (
            <Row
              title={title(key)}
              sub={keyTitle(key)}
              icon={<KeyOutlined />}
              go={back("info")}
            />
          )}
          <Actions label={t("К ролям", "Back to roles")} run={back("roles")} />
        </>,
      );
    if (view === "roles")
      return panel(
        trAccess("Модели по ролям"),
        trAccess("11 ролей используют модели, 2 работают по алгоритму."),
        "keys",
        <>
          <div className="ac-tabs">
            {["1–5", "6–10", "11–13"].map((name, i) => (
              <button
                aria-pressed={page === i}
                key={name}
                onClick={() => setPage(i)}
              >
                {name}
              </button>
            ))}
          </div>
          {roleNames.map(
            (name, i) =>
              Math.floor(i / 5) === page && (
                <Row
                  key={name}
                  icon={i > 10 ? <LockOutlined /> : <NodeIndexOutlined />}
                  title={name}
                  sub={roleText(i)}
                  go={() => openRole(i)}
                />
              ),
          )}
          <Actions
            label={page === 2 ? trAccess("Мои ключи") : trAccess("Далее")}
            run={() => (page === 2 ? back("keys")() : setPage(page + 1))}
          />
        </>,
      );
    if (view === "changedModel" && selected)
      return panel(
        t("Назначение сохранено", "Assignment saved"),
        [roleNames[role], workspaceName].filter(Boolean).join("  /  "),
        "roles",
        <>
          <Row icon={<CheckCircleOutlined />} title={selected.m.name}
            sub={title(selected.c) + "  ·  " + t("ваш ключ", "your key")}
            tone="good" textTone="good" />
          <Note icon={<UserOutlined />}>{t("Действует только для ваших запусков.", "Applies only to your runs.")}</Note>
          <Actions label={t("К ролям", "Back to roles")} run={back("roles")} />
        </>,
      );
    if (view === "assigned")
      return panel(
        trAccess("Модель назначена"),
        trAccess("Настройка вступит в силу при следующем запуске."),
        "roles",
        <>
          <Row
            icon={<CheckCircleOutlined />}
            title={roleNames[role]}
            sub={selected?.m.name ?? roleText(role)}
            textTone="good"
            tone="good"
          />
          <Row
            icon={<KeyOutlined />}
            title={selected ? title(selected.c) + " · " + selected.c.label : trAccess("Мои ключи API")}
            sub={selected ? "•••• " + selected.c.suffix : trAccess("Управлять подключениями")}
            go={() => {
              if (selected) select(selected.c.id);
              back(selected ? "info" : "keys")();
            }}
          />
          <Row
            icon={<EditOutlined />}
            title={trAccess("Изменить выбор")}
            go={back("role")}
          />
          <Note>
            {trAccess(
              "Перед отправкой данных потребуется подтвердить использование ключа.",
            )}
          </Note>
          <Actions label={trAccess("Готово")} run={back("roles")} alt={t("К запуску", "New run")} cancel={() => nav("/runs?new=1")} />
        </>,
      );
    if (view === "selectKey")
      return panel(
        trAccess("Выберите ключ"),
        trAccess("Показаны доступные личные подключения."),
        "role",
        <>
          {connectionsForRole.map((c) => (
            <Row
              key={c.id}
              title={title(c)}
              sub={keyTitle(c)}
              icon={<KeyOutlined />}
              selected={selected?.c.id === c.id}
              go={() => {
                select(c.id);
                const compatible = options.filter((o) => o.c.id === c.id);
                if (compatible.length)
                  choose(
                    compatible.find((o) => o.value === choice)?.value ||
                      compatible[0].value,
                  );
                back(compatible.length ? "role" : "selectModel")();
              }}
            />
          ))}
          <Actions
            label={trAccess("Добавить ключ")}
            run={back("provider")}
            cancel={back("role")}
          />
        </>,
      );
    if (view === "selectModel") {
      const compatible = options.filter((o) => o.c.id === id);
      if (!key || !compatible.length)
        return panel(
          trAccess("Нет совместимых моделей"),
          trAccess("В выбранном сервисе нет подходящей модели."),
          "selectKey",
          <Actions
            label={trAccess("Выберите ключ")}
            run={back("selectKey")}
            cancel={back("role")}
          />,
        );
      return panel(
        trAccess("Модели ") + title(key),
        trAccess("Доступные варианты зависят от требований роли."),
        "role",
        <>
          {compatible.map((o) => (
            <Row
              icon={<ApiOutlined />}
              key={o.value}
              title={o.m.name}
              sub={capability(o.m)}
              selected={choice === o.value}
              go={() => {
                choose(o.value);
                back("role")();
              }}
            />
          ))}
          <Actions
            label={trAccess("Выберите ключ")}
            run={back("selectKey")}
            cancel={back("role")}
          />
        </>,
      );
    }
    if (view === "role" && role > 10)
      return panel(
        trAccess("Без модели"),
        trAccess("Эти роли выполняются кодом."),
        "roles",
        <>
          {roleNames.slice(11).map((name) => (
            <Row
              key={name}
              title={name}
              sub={trAccess("Работает без модели")}
              icon={<LockOutlined />}
            />
          ))}
          <Actions label={trAccess("Готово")} run={back("roles")} />
        </>,
      );
    if (view === "role")
      return panel(
        roleNames[role],
        descriptions[role],
        "roles",
        <>
          {options.length ? (
            <>
              <Row
                title={
                  selected ? keyTitle(selected.c) : trAccess("Выберите ключ")
                }
                sub={selected ? title(selected.c) : roleText(role)}
                icon={<KeyOutlined />}
                go={role === 3 ? back("selectKey") : chooseModel}
              />
              <Row
                title={selected?.m.name || trAccess("Выберите модель")}
                icon={<ApiOutlined />}
                sub={selected ? capability(selected.m) : undefined}
                go={chooseModel}
              />
            </>
          ) : (
            <Row
              title={trAccess("Нет совместимых моделей")}
              sub={trAccess("Добавить ключ")}
              go={back("provider")}
            />
          )}
          {selected?.m.vision && (
            <Note>
              {trAccess(
                "При запуске сервису могут передаваться снимки приложения.",
              )}
            </Note>
          )}
          <Row
            title={trAccess("Только мои запуски")}
            sub={workspaceName}
            icon={<UserOutlined />}
          />
          <details className="ac-demo-description">
            <summary>
              {t("Как работает локальное демо", "How the local demo works")}
            </summary>
            <Note>
              {role === 3
                ? trAccess(
                    "Для демо включите «Предлагать модель из профиля» в «Марков Агент» и перезапустите агент. Каждый запуск требует отдельного согласия.",
                  )
                : trAccess(
                    "Назначение сохраняется для этого пространства. В локальном демо эта роль не вызывает облачную модель.",
                  )}
            </Note>
          </details>
          <Actions
            label={trAccess("Назначить модель")}
            disabled={!choice || !options.some((o) => o.value === choice)}
            run={() => assign()}
            cancel={current ? back("unassign") : back("roles")}
            alt={current ? trAccess("Снять назначение") : trAccess("Отмена")}
          />
        </>,
      );
    if (view === "unassign")
      return panel(
        trAccess("Снять назначение?"),
        roleNames[role],
        "role",
        <Actions
          label={trAccess("Снять назначение")}
          run={() => assign(true)}
          cancel={back("role")}
        />,
      );
    if (!data.connections.length)
      return panel(
        trAccess("Мои ключи API"),
        trAccess("Подключите свой счёт в облачном сервисе."),
        "profile",
        <>
          <div className="ac-empty">
            <KeyOutlined />
            <b>{trAccess("Ключей пока нет")}</b>
            <span>
              {trAccess(
                "Добавьте ключ, затем выберите модель для одной или нескольких ролей.",
              )}
            </span>
          </div>
          <Note>
            {trAccess("Запросы оплачиваются с вашего счёта у провайдера.")}
          </Note>
          <Actions
            label={trAccess("Добавить ключ")}
            run={back("provider")}
            alt={trAccess("В профиль")}
            cancel={home}
          />
        </>,
      );
    return panel(
      trAccess("Мои ключи API"),
      trAccess("Используйте свои облачные модели для отдельных ролей."),
      "profile",
      <>
        {data.connections.map((c) => (
          <Row
            key={c.id}
            title={title(c)}
            sub={c.label + "  ·  •••• " + c.suffix}
            textTone={svc(c.service)?.allowed ? "good" : "warn"}
            icon={<ApiOutlined />}
            go={() => {
              select(c.id);
              back("info")();
            }}
          />
        ))}
        <Row
          title={trAccess("Модели по ролям")}
          sub={trAccess("11 настраиваемых, 2 алгоритмические")}
          icon={<ApartmentOutlined />}
          go={back("roles")}
        />
        <Row
          icon={<SafetyCertificateOutlined />}
          title={trAccess("Кто разрешил доступ")}
          sub={trAccess("Правила рабочего пространства")}
          go={back("rules")}
        />
        <Note>
          {trAccess("Запросы оплачиваются с вашего счёта у провайдера.")}
        </Note>
        <Actions label={trAccess("Добавить ключ")} run={back("provider")} />
      </>,
    );
  };
  return (
    <fieldset
      disabled={busy}
      aria-busy={busy}
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
    >
      {body()}
    </fieldset>
  );
}

export function Computers({ ws }: { ws: string }) {
  const workspace = useWorkspaceStore((s) => s.current?.name);
  const [invalidName, setInvalidName] = useState(false);
  const uid = useAuthStore((s) => s.user?.id);
  const nav = useNavigate();
  const cache = useQueryClient();
  const [team, setTeam] = useState(false);
  const [view, go] = useState("list");
  const [id, select] = useState("");
  const [name, rename] = useState("");
  const [pair, setPair] = useState<RunnerNodeCreated>();
  const [busy, wait] = useState(false);
  const [msg, note] = useState("");
  const [error, fail] = useState("");
  const query = useQuery({
    queryKey: ["profile-computers", uid, ws],
    queryFn: () => listRunners(ws),
    refetchInterval: view === "checking" ? 3000 : 30000,
    retry: 1,
  });
  const list =
    query.data?.filter(
      (n) =>
        n.workspace_id === ws && (team ? n.is_shared : n.created_by_id === uid),
    ) || [];
  const node = query.data?.find((n) => n.id === id && n.workspace_id === ws);
  const mine = !!node && node.created_by_id === uid;
  const active = !!node && (node.status === "busy" || !!node.current_run_id);
  const online = !!node && isRunnerOnline(node);
  const devices = useQuery({
    queryKey: ["profile-devices", ws, uid],
    queryFn: () => listActiveDevices(ws),
    enabled: view === "info" || view === "success",
  });
  const installed =
    devices.data?.filter((d) => d.runner_node_id === id).map((d) => d.name) ||
    [];
  const status = {
    online: trAccess("В сети"),
    busy: trAccess("Занят"),
    offline: trAccess("Нет связи"),
    disabled: trAccess("Отключён"),
  };
  const more = (dest: string) => () => {
    fail("");
    note("");
    go(dest);
  };
  const back = () => {
    more("list")();
    setPair(undefined);
    select("");
    rename("");
    setInvalidName(false);
  };
  const detail = more("info");
  const cancel =
    view === "list"
      ? () => nav("/profile")
      : view === "install" || view === "checking" || view === "timeout"
        ? more("key")
        : ["share", "private"].includes(view)
          ? more("scope")
          : ["rename", "scope", "remove", "named", "published"].includes(view)
            ? detail
            : back;
  const action = async (fn: () => Promise<void>) => {
    if (busy) return;
    wait(true);
    fail("");
    note("");
    try {
      await fn();
      await query.refetch();
      await cache.invalidateQueries({ queryKey: ["runners"] });
    } catch (e) {
      fail(
        isAxiosError(e) && e.response?.status === 409
          ? trAccess("Сначала дождитесь завершения запуска.")
          : trAccess(
              "Не удалось выполнить действие. Проверьте права доступа и подключение.",
            ),
      );
    } finally {
      wait(false);
    }
  };
  useEffect(() => {
    if (view !== "checking") return;
    if (online) {
      setPair(undefined);
      go("success");
      return;
    }
    const timer = window.setTimeout(() => go("timeout"), 60000);
    return () => window.clearTimeout(timer);
  }, [view, online]);
  useEffect(() => {
    if (
      !pair ||
      !query.isSuccess ||
      query.isFetching ||
      busy ||
      !["key", "checking", "install", "timeout"].includes(view)
    )
      return;
    if (!node || node.status === "disabled" || !node.is_active) {
      setPair(undefined);
      go("expired");
    }
  }, [pair, query.isSuccess, query.isFetching, busy, node, view]);
  const copy = async (value: string) => {
    note("");
    fail("");
    try {
      await navigator.clipboard.writeText(value);
      note(
        value === pair?.token
          ? t("Ключ скопирован", "Key copied")
          : t("Адрес скопирован", "Address copied"),
      );
    } catch {
      fail(trAccess("Разрешите доступ к буферу обмена и попробуйте снова."));
    }
  };
  const config = (n: NonNullable<typeof node>) =>
    [n.chip_name, n.ram_gb && n.ram_gb + trAccess(" ГБ")]
      .filter(Boolean)
      .join("  ·  ");
  const panel = (title: string, sub: string, body: React.ReactNode) => (
    <Panel
      title={title}
      sub={sub}
      back={view === "list" ? trAccess("Мой профиль") : undefined}
      onBack={cancel}
    >
      {error && <Note error>{error}</Note>}
      {msg && <Note>{msg}</Note>}
      {busy && <Note>{trAccess("Сохраняем…")}</Note>}
      <fieldset disabled={busy} className="access-body">
        {body}
      </fieldset>
    </Panel>
  );
  const nameInput = (
    <Field
      label={view === "rename" ? t("Имя", "Name") : trAccess("Имя компьютера")}
    >
      <input
        autoComplete="off"
        placeholder={trAccess("Например, MacBook Pro")}
        maxLength={128}
        value={name}
        aria-invalid={invalidName}
        onBlur={(e) => setInvalidName(!e.target.value.trim())}
        onChange={(e) => {
          rename(e.target.value);
          setInvalidName(false);
        }}
      />
    </Field>
  );
  const fresh = () => {
    rename("");
    setInvalidName(false);
    more("pair")();
  };
  const check = () => {
    more("checking")();
    void query.refetch();
  };
  if (view === "pair")
    return panel(
      trAccess("Подключить Mac"),
      invalidName
        ? t("Имя обязательно.", "A name is required.")
        : name.trim()
          ? t("Проверьте имя компьютера.", "Check the computer name.")
          : trAccess("Назовите компьютер, чтобы узнавать его при запуске."),
      <>
        {nameInput}
        <Note icon={<LockOutlined />}>
          {trAccess(
            "Создавайте ключ на доверенном компьютере. Он нужен только для подключения агента.",
          )}
        </Note>
        <Actions
          label={trAccess("Создать ключ")}
          disabled={!name.trim()}
          cancel={back}
          run={() =>
            action(async () => {
              const created = await createRunner({
                name: name.trim(),
                workspace_id: ws,
              });
              setTeam(false);
              setPair(created);
              select(created.id);
              go("key");
            })
          }
        />
      </>,
    );
  if (view === "install" && pair)
    return panel(
      t("Установка агента", "Installing the agent"),
      pair.name,
      <>
        <a
          className="access-action primary"
          href="/downloads/MarkovAgent-macos-arm64.zip"
          download
        >
          {trAccess("Скачать «Марков Агент»")}
        </a>
        <Note>
          {trAccess(
            "Распакуйте архив, перенесите приложение в «Программы» и откройте его на Mac.",
          )}
        </Note>
        <a
          className="access-action"
          href={pair.pairing_uri}
          referrerPolicy="no-referrer"
        >
          {trAccess("Открыть «Марков Агент»")}
        </a>
        <Actions label={trAccess("Вернуться к ключу")} run={cancel} />
      </>,
    );
  if (view === "key" && pair)
    return panel(
      trAccess("Подключить Mac"),
      trAccess("На «") +
        pair.name +
        trAccess("» введите данные в «Марков Агенте»."),
      <>
        <Row
          title={trAccess("Скопировать адрес сервера")}
          icon={<CopyOutlined />}
          sub={pair.server_url}
          go={() => copy(pair.server_url)}
        />
        <Row
          title={trAccess("Скопировать ключ")}
          icon={<KeyOutlined />}
          sub={"•••• •••• •••• " + pair.token.slice(-4)}
          go={() => copy(pair.token)}
        />
        <Note>
          {trAccess(
            "Сохраните ключ до закрытия окна. Повторно посмотреть его нельзя.",
          )}
        </Note>
        <Row
          icon={<LaptopOutlined />}
          title={trAccess("Как установить агент")}
          go={more("install")}
        />
        <Actions
          label={trAccess("Проверить подключение")}
          run={check}
          alt={trAccess("Позже")}
          cancel={back}
        />
      </>,
    );
  if (view === "expired")
    return panel(
      t("Ключ недействителен", "Key no longer valid"),
      t(
        "Ключ отозван или компьютер отключён.",
        "The key was revoked or the Mac was disconnected.",
      ),
      <Actions
        label={trAccess("Создать ключ")}
        run={fresh}
        cancel={back}
        alt={trAccess("Назад")}
      />,
    );
  if (view === "checking" || view === "timeout")
    return panel(
      view === "checking"
        ? t("Ожидаем подключения", "Waiting for connection")
        : t("Mac не отвечает", "Mac is not responding"),
      name,
      <>
        <Note>{trAccess("На компьютере должен работать «Марков Агент».")}</Note>
        {view === "timeout" ? (
          <Actions
            label={trAccess("Повторить")}
            run={check}
            cancel={cancel}
            alt={trAccess("Вернуться к ключу")}
          />
        ) : (
          <Actions label={trAccess("Назад")} run={cancel} />
        )}
      </>,
    );
  if (view === "success" && node)
    return panel(
      t("Mac подключён", "Mac connected"),
      t("Компьютер готов к работе.", "The computer is ready."),
      <>
        <Row
          title={node.name}
          sub={[status[node.status], config(node)].filter(Boolean).join(" · ")}
          icon={<LaptopOutlined />}
          tone={online ? "good" : "warn"}
          textTone={online ? "good" : "warn"}
          go={detail}
        />
        <Row
          title={
            devices.isPending
              ? trAccess("Загрузка…")
              : devices.isError
                ? trAccess("Устройства недоступны")
                : t("Доступные устройства", "Available devices") +
                  " · " +
                  installed.length
          }
          sub={installed.join(", ")}
          icon={<MobileOutlined />}
        />
        <Actions
          label={t("Создать запуск", "Create run")}
          disabled={!online || active}
          run={() => nav("/runs?new=1&runner=" + node.id)}
          alt={trAccess("Готово")}
          cancel={back}
        />
      </>,
    );
  if (view === "status")
    return panel(
      trAccess("Состояние подключения"),
      trAccess("Рабочее пространство"),
      <>
        <Note error={query.isError}>
          {query.isError
            ? trAccess("Не удалось загрузить список")
            : query.isFetching
              ? trAccess("Обновляем…")
              : trAccess("В сети: ") +
                list.filter(isRunnerOnline).length +
                " / " +
                list.length}
        </Note>
        <Actions
          label={trAccess("Обновить")}
          run={() => query.refetch()}
          disabled={query.isFetching}
          cancel={back}
          alt={trAccess("Готово")}
        />
      </>,
    );
  if (view !== "list" && !node)
    return panel(
      trAccess("Компьютер недоступен"),
      trAccess("Обновите список компьютеров."),
      <Actions label={trAccess("Назад")} run={back} />,
    );
  if (node && view === "info")
    return panel(
      node.name,
      (mine ? trAccess("Мой компьютер") : trAccess("Командный компьютер")) +
        "  /  " +
        status[node.status],
      <>
        <Row
          icon={<LaptopOutlined />}
          tone={online ? "good" : "warn"}
          textTone={online ? "good" : "warn"}
          title={config(node) || node.hostname || "Mac"}
          sub={node.os_info || status[node.status]}
        />
        <Row
          icon={<MobileOutlined />}
          title={
            devices.isPending
              ? trAccess("Загрузка…")
              : devices.isError
                ? trAccess("Устройства недоступны")
                : installed.join(", ") || trAccess("Нет доступных устройств")
          }
          sub={
            devices.isError
              ? trAccess("Повторить")
              : trAccess("Устройства и эмуляторы")
          }
          go={devices.isError ? () => devices.refetch() : undefined}
        />
        {mine && (
          <>
            <Row
              title={trAccess("Общий доступ")}
              icon={<TeamOutlined />}
              sub={node.is_shared ? trAccess("Команда") : trAccess("Только я")}
              go={more("scope")}
            />
            <Row
              title={trAccess("Переименовать")}
              icon={<EditOutlined />}
              go={() => {
                rename(node.name);
                setInvalidName(false);
                more("rename")();
              }}
            />
            <Row
              title={trAccess("Отключить компьютер")}
              icon={<DeleteOutlined />}
              tone="bad"
              go={more("remove")}
            />
          </>
        )}
        {active ? (
          <>
            <Note>{trAccess("На компьютере идёт запуск.")}</Note>
            {node.current_run_id && (
              <Actions
                label={trAccess("Открыть запуск")}
                run={() => nav("/runs/" + node.current_run_id + "/progress")}
              />
            )}
          </>
        ) : online ? (
          <Actions
            label={trAccess("Новый запуск")}
            run={() => nav("/runs?new=1&runner=" + id)}
          />
        ) : (
          <Actions
            label={trAccess("Проверить подключение")}
            run={() => query.refetch()}
            disabled={query.isFetching}
          />
        )}
      </>,
    );
  if (node && mine && view === "scope")
    return panel(
      trAccess("Общий доступ"),
      t("Кто сможет запускать тесты на ", "Who can run tests on ") +
        node.name +
        "?",
      <>
        <Row
          title={trAccess("Только я")}
          sub={t("Личный компьютер", "Personal computer")}
          icon={<UserOutlined />}
          selected={!node.is_shared}
          go={node.is_shared ? more("private") : detail}
        />
        <Row
          title={workspace || trAccess("Команда")}
          sub={t("Участники рабочего пространства", "Workspace members")}
          icon={<TeamOutlined />}
          selected={!!node.is_shared}
          go={node.is_shared ? detail : more("share")}
        />
        <Note icon={<LockOutlined />}>
          {t(
            "Личные ключи API останутся доступны только вам.",
            "Only you can use your personal API keys.",
          )}
        </Note>
      </>,
    );
  if (node && mine && (view === "named" || view === "published"))
    return panel(
      view === "named"
        ? t("Имя сохранено", "Name saved")
        : t("Доступ открыт", "Access granted"),
      view === "named"
        ? t(
            "Изменения видны при выборе компьютера.",
            "The new name appears when choosing a computer.",
          )
        : t(
            "Теперь компьютер доступен команде.",
            "The team can now use this Mac.",
          ),
      <>
        <Row
          title={node.name}
          sub={config(node)}
          icon={<LaptopOutlined />}
          tone="good"
          go={detail}
        />
        <Row
          title={trAccess("Общий доступ")}
          sub={node.is_shared ? workspace : trAccess("Только я")}
          icon={<TeamOutlined />}
          go={more("scope")}
        />
        <Actions label={trAccess("Готово")} run={back} />
      </>,
    );
  if (node && mine && view === "rename")
    return panel(
      trAccess("Имя компьютера"),
      t(
        "Это имя будет видно участникам с доступом.",
        "Members with access will see this name.",
      ),
      <>
        {nameInput}
        <Note>
          {t(
            "Название в macOS останется прежним.",
            "The macOS computer name will stay the same.",
          )}
        </Note>
        <Actions
          label={trAccess("Сохранить")}
          disabled={!name.trim() || name.trim() === node.name}
          run={() =>
            action(async () => {
              await updateRunner(id, { name: name.trim() });
              go("named");
            })
          }
          cancel={detail}
        />
      </>,
    );
  if (node && mine && ["share", "private", "remove"].includes(view)) {
    const remove = view === "remove",
      share = view === "share";
    return panel(
      remove
        ? trAccess("Отключить компьютер?")
        : share
          ? trAccess("Открыть доступ команде?")
          : trAccess("Сделать компьютер личным?"),
      node.name,
      <>
        <Note error={active || remove}>
          {active
            ? trAccess("Сначала дождитесь завершения запуска.")
            : remove
              ? trAccess(
                  "Ключ подключения перестанет работать. Чтобы подключить Mac снова, создайте новый ключ.",
                )
              : share
                ? trAccess(
                    "Участники пространства смогут запускать тесты на общих устройствах. Личные ключи останутся у вас.",
                  )
                : trAccess("Только вы сможете запускать тесты на этом Mac.")}
        </Note>
        <Actions
          label={
            remove
              ? trAccess("Отключить")
              : share
                ? trAccess("Открыть доступ")
                : trAccess("Сделать личным")
          }
          disabled={active}
          run={() =>
            action(async () => {
              if (remove) await deleteRunner(id);
              else await updateRunner(id, { is_shared: share });
              setTeam(share);
              if (share) {
                go("published");
                return;
              }
              back();
              note(
                remove
                  ? trAccess("Компьютер отключён.")
                  : trAccess("Доступ изменён."),
              );
            })
          }
          cancel={remove ? detail : more("scope")}
        />
      </>,
    );
  }
  if (view === "list" && query.isPending)
    return panel(
      t("Ищем компьютеры", "Finding computers"),
      t("Проверяем доступность агентов.", "Checking agent availability."),
      <Note>{trAccess("Загрузка…")}</Note>,
    );
  if (view === "list" && query.isError)
    return panel(
      t("Нет связи с сервером", "Server unreachable"),
      t(
        "Не удалось обновить список компьютеров.",
        "Could not refresh computers.",
      ),
      <Actions
        label={trAccess("Повторить")}
        run={() => query.refetch()}
        disabled={query.isFetching}
        cancel={cancel}
      />,
    );
  if (view === "list" && !team && query.isSuccess && !list.length)
    return panel(
      trAccess("Подключённые компьютеры"),
      trAccess("Пока нет личных компьютеров."),
      <>
        <div className="ac-empty">
          <LaptopOutlined />
          <b>{trAccess("Подключите первый Mac")}</b>
          <span>
            {trAccess(
              "Установите агент и подтвердите подключение на компьютере.",
            )}
          </span>
        </div>
        <Actions
          label={trAccess("Подключить Mac")}
          run={fresh}
          alt={trAccess("Компьютеры команды")}
          cancel={() => setTeam(true)}
        />
      </>,
    );
  return panel(
    trAccess("Подключённые компьютеры"),
    trAccess("Управляйте компьютерами для запуска тестов."),
    <>
      <div className="ac-tabs">
        {[trAccess("Мои"), trAccess("Командные")].map((v, i) => (
          <button
            key={v}
            aria-pressed={team === !!i}
            onClick={() => {
              setTeam(!!i);
              note("");
              void query.refetch();
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {query.isFetching && <Note>{trAccess("Обновляем…")}</Note>}
      {list.length === 0 ? (
        <Note>
          {team
            ? trAccess("Пока нет общих компьютеров.")
            : trAccess("Компьютеров пока нет.")}
        </Note>
      ) : (
        list.map((n) => (
          <Row
            key={n.id}
            title={n.name}
            icon={<LaptopOutlined />}
            tone={isRunnerOnline(n) ? "good" : "warn"}
            textTone={isRunnerOnline(n) ? "good" : "warn"}
            sub={[
              status[n.status],
              isRunnerOnline(n)
                ? config(n)
                : n.last_heartbeat_at &&
                  new Date(n.last_heartbeat_at).toLocaleString(locale()),
            ]
              .filter(Boolean)
              .join("  ·  ")}
            go={() => {
              select(n.id);
              detail();
            }}
          />
        ))
      )}
      {!team && (
        <Note>{trAccess("На компьютере должен работать «Марков Агент».")}</Note>
      )}
      <Actions
        label={trAccess("Подключить Mac")}
        run={fresh}
        cancel={more("status")}
        alt={trAccess("Состояние")}
      />
    </>,
  );
}
