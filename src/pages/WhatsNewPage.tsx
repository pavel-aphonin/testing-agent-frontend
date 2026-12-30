import { useWhatsNew } from "@/components/WhatsNew";
import { useAuthStore } from "@/store/auth";
import { releaseBody } from "@/utils/releaseBody";
import {
  BookOutlined,
  CalendarOutlined,
  CheckOutlined,
  SearchOutlined,
  InfoCircleOutlined,
  CheckCircleOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, Modal } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router-dom";
import remarkGfm from "remark-gfm";

import {
  dismissAllReleaseNotes,
  dismissReleaseNote,
  getReleaseNote,
  listReleaseNotes,
} from "@/api/releaseNotes";
import type { ReleaseNoteFull, ReleaseNoteSummary } from "@/types";
import { notify } from "@/utils/notify";
import "./whats-new.css";

type Highlight = { title: string; text: string };
function plain(text: string) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\*([^*]+)\*/g, "$1")
    .trim();
}

// Published notes use bold list labels. Preview a few, keeping the entire
// source available below, including tables, nested lists and code samples.
function highlights(note: ReleaseNoteFull): Highlight[] {
  const items: Highlight[] = [];
  for (const line of note.body_md.split(/\r?\n/)) {
    const item = /^[-*+]\s+\*\*(.+?)\*\*\s*[-—–:]?\s*(.+)$/.exec(line);
    if (!item) continue;
    const title = plain(item[1]),
      text = plain(item[2]);
    if (title && text) items.push({ title, text });
    if (items.length === 3) break;
  }
  return items.length
    ? items
    : [{ title: note.title, text: note.excerpt || plain(note.body_md) }];
}

function dateLabel(iso: string, english: boolean, month = false) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const label = date
    .toLocaleDateString(english ? "en-US" : "ru-RU", {
      month: "long",
      year: "numeric",
      day: month ? undefined : "numeric",
    })
    .replace(/\s*г\.$/, "");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function WhatsNewPage() {
  const { i18n } = useTranslation();
  const en = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const tr = (ru: string, eng: string) => (en ? eng : ru);
  const { open } = useWhatsNew();
  const user = useAuthStore(s => s.user);
  const canManage = user?.is_superuser || user?.permissions?.includes("users.view");
  const { version } = useParams<{ version?: string }>();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [summary, setSummary] = useState<Highlight>();
  const [notice, setNotice] = useState<"one" | "all">();
  const listRef = useRef<HTMLDivElement>(null);
  const releases = useQuery({
    queryKey: ["whats-new-list", "all"],
    queryFn: () => listReleaseNotes(),
    staleTime: 30000,
    refetchOnMount: "always",
    retry: 1,
  });
  const notes = Array.isArray(releases.data) ? releases.data : [];
  const selected = version ?? notes[0]?.version;
  const details = useQuery({
    queryKey: ["release-note", selected],
    queryFn: () => getReleaseNote(selected!),
    enabled: Boolean(selected),
    retry: 1,
  });
  const note = details.data;
  const link = (v: string) => "/whats-new/" + encodeURIComponent(v);
  const query = search.trim().toLocaleLowerCase();
  const matches = notes.filter(
    (n) =>
      !query ||
      [
        "v" + n.version,
        n.title,
        n.excerpt,
        n.body_md,
        dateLabel(n.released_at, en, true),
        dateLabel(n.released_at, en),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query),
  );
  useEffect(() => {
    setSummary(undefined);
    setNotice(undefined);
  }, [selected]);
  useEffect(() => {
    const box = listRef.current;
    const active = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box) return;
    if (!active || query) {
      box.scrollTop = 0;
      return;
    }
    if (
      active.offsetTop < box.scrollTop ||
      active.offsetTop + active.offsetHeight > box.scrollTop + box.clientHeight
    )
      box.scrollTop = active.offsetTop;
  }, [selected, query, notes.length]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(undefined), 4200);
    return () => window.clearTimeout(id);
  }, [notice]);
  const read = useMutation({
    mutationFn: (id: string | null) =>
      id ? dismissReleaseNote(id) : dismissAllReleaseNotes(),
    onSuccess: (_, id) => {
      const mark = <T extends ReleaseNoteSummary>(n: T) =>
        !id || n.id === id ? { ...n, dismissed: true } : n;
      qc.setQueryData<ReleaseNoteSummary[]>(["whats-new-list", "all"], (old) =>
        old?.map(mark),
      );
      qc.setQueriesData<ReleaseNoteFull>(
        { queryKey: ["release-note"] },
        (old) => old && mark(old),
      );
      for (const key of ["release-note", "whats-new-list", "whats-new-unread"])
        void qc.invalidateQueries({ queryKey: [key] });
      setSummary(undefined);
      setNotice(id ? "one" : "all");
    },
    onError: () =>
      notify.error(
        tr(
          "Не удалось отметить прочитанным. Попробуйте ещё раз.",
          "Could not mark as read. Please try again.",
        ),
      ),
  });
  const pending = releases.isLoading || Boolean(selected && details.isLoading);
  const failed = releases.isError || details.isError;
  const retry = () => {
    if (releases.isError || !notes.length) void releases.refetch();
    else void details.refetch();
  };
  const versionLabel = tr("Версия", "Version");
  const searchHelp = tr(
    "Поиск по версии, месяцу или тексту",
    "Search by version, month or text",
  );
  const markAll = tr("Отметить все прочитанными", "Mark all as read");
  return (
    <section className="mk-news">
      <header>
        <div style={{display:"flex", gap:12, flexWrap:"wrap", justifyContent:"space-between"}}>
          <h1>{tr("Что нового", "What’s new")}</h1>
          {canManage && <Button style={{minHeight:40}} onClick={open}>{tr("Управление версиями","Manage releases")}</Button>}
        </div>
        <p>
          {tr(
            "Изменения в веб-приложении и агенте для Mac.",
            "Updates to the web app and Mac agent.",
          )}
        </p>
      </header>
      {notice && (
        <div role="status" className="mk-news-notice">
          <CheckCircleOutlined />
          {notice === "one"
            ? tr("Уведомление прочитано", "Notification marked as read")
            : tr(
                "Все уведомления прочитаны",
                "All notifications marked as read",
              )}
          <Button
            type="text"
            aria-label={tr("Закрыть", "Close")}
            icon={<CloseOutlined />}
            onClick={() => setNotice(undefined)}
          />
        </div>
      )}
      {pending && !releases.data ? (
        <div
          className="mk-news-loading"
          role="status"
          aria-label={tr("Загрузка выпусков", "Loading releases")}
        >
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      ) : failed || !selected || !notes.length ? (
        <div className="mk-news-empty" role={failed ? "alert" : "status"}>
          <BookOutlined />
          <h2>
            {failed
              ? tr("Версия недоступна", "Version unavailable")
              : tr("Нет опубликованных версий", "No published versions")}
          </h2>
          <p>
            {tr(
              "Данные можно запросить ещё раз.",
              "You can request the data again.",
            )}
          </p>
          <Button
            type="primary"
            loading={releases.isFetching || details.isFetching}
            onClick={retry}
          >
            {tr("Обновить", "Refresh")}
          </Button>
          {version && (
            <Link to="/whats-new">
              {tr("К последней версии", "Latest version")}
            </Link>
          )}
        </div>
      ) : (
        <div className="mk-news-grid">
          <nav aria-label={tr("Версии", "Releases")}>
            <Input
              allowClear
              type="search"
              value={search}
              aria-label={searchHelp}
              title={searchHelp}
              prefix={
                searching || query ? <SearchOutlined /> : <CalendarOutlined />
              }
              placeholder={
                !searching && note
                  ? dateLabel(note.released_at, en, true)
                  : searchHelp
              }
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setSearching(true)}
              onBlur={() => setSearching(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearch("");
                if (
                  e.key === "Enter" &&
                  matches[0] &&
                  !e.nativeEvent.isComposing
                )
                  nav(link(matches[0].version));
              }}
            />
            <div className="mk-news-versions" ref={listRef}>
              {matches.map((n) => (
                <Link
                  to={link(n.version)}
                  key={n.id}
                  aria-current={n.version === selected ? "page" : undefined}
                  title={dateLabel(n.released_at, en) + " · " + n.title}
                >
                  {versionLabel} {n.version}
                  {n.dismissed && (
                    <CheckOutlined aria-label={tr("Прочитано", "Read")} />
                  )}
                </Link>
              ))}
              {!matches.length && (
                <p role="status">
                  {tr("Ничего не найдено", "No matching releases")}
                </p>
              )}
            </div>
            <Button
              type="text"
              icon={<CheckOutlined />}
              disabled={read.isPending || notes.every((n) => n.dismissed)}
              onClick={() => read.mutate(null)}
            >
              {markAll}
            </Button>
          </nav>
          {note ? (
            <article key={note.version}>
              <h2>
                {versionLabel} {note.version}
              </h2>
              <div className="mk-news-highlights">
                {highlights(note).map((item, i) => (
                  <button
                    key={i}
                    aria-haspopup="dialog"
                    onClick={() => setSummary(item)}
                  >
                    <strong>{item.title}</strong>
                    <span>{item.text}</span>
                  </button>
                ))}
              </div>
              <div className="mk-news-actions">
                {note.dismissed ? (
                  <span>
                    <CheckOutlined />
                    {tr("Прочитано", "Read")}
                  </span>
                ) : (
                  <Button
                    type="primary"
                    icon={<CheckOutlined />}
                    loading={read.isPending}
                    onClick={() => read.mutate(note.id)}
                  >
                    {tr("Отметить прочитанным", "Mark as read")}
                  </Button>
                )}
              </div>
              <details className="mk-news-full">
                <summary>
                  {tr("Полное описание", "Full release notes")} ·{" "}
                  {dateLabel(note.released_at, en)}
                </summary>
                <p>
                  {note.version === notes[0].version
                    ? tr("Актуальная версия", "Latest release")
                    : tr("Архивный выпуск", "Archived release")}
                </p>
                <h3>{note.title}</h3>
                {note.excerpt && <p>{note.excerpt}</p>}
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {releaseBody(note.body_md,note.version)}
                </ReactMarkdown>
              </details>
              <Modal
                className="mk-news-modal"
                open={!!summary}
                centered
                width={612}
                title={tr("Краткая сводка", "Quick summary")}
                onCancel={() => setSummary(undefined)}
                onOk={() =>
                  note.dismissed ? setSummary(undefined) : read.mutate(note.id)
                }
                okText={
                  note.dismissed
                    ? tr("Закрыть", "Close")
                    : tr("Прочитано", "Mark as read")
                }
                cancelText={tr("Отмена", "Cancel")}
                confirmLoading={read.isPending}
              >
                <label htmlFor="news-version">{versionLabel}</label>
                <Input readOnly id="news-version" value={note.version} />
                <label htmlFor="news-topic">{tr("Обновление", "Update")}</label>
                <div id="news-topic">{summary?.title}</div>
                <p>
                  <InfoCircleOutlined />
                  {summary?.text}
                </p>
              </Modal>
            </article>
          ) : (
            <div
              className="mk-news-loading"
              role="status"
              aria-label={tr("Загрузка версии", "Loading release")}
            >
              {Array.from({ length: 24 }, (_, i) => (
                <span key={i} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
