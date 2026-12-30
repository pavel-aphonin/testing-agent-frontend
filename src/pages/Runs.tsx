import {
  DeleteOutlined,
  ExperimentOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  SearchOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Button, Input, Modal, Pagination, Segmented, Skeleton } from "antd";
import { RunQuickLook } from "@/components/runs/RunQuickLook";
import { useRunColumns } from "@/components/runs/RunColumns";
import {
  RunStatusPill,
  clockDuration,
  useRunCopy,
} from "@/components/runs/RunDesign";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";

import { deleteRun, listRuns } from "@/api/runs";

import { EmptyState } from "@/components/EmptyState";
import { NewRunModal } from "@/components/NewRunModal";

import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { Run } from "@/types";
import { compactDictLabel } from "@/utils/dictFormat";
import { humanizeAppDisplayName } from "@/utils/humanize";
import { notify } from "@/utils/notify";

const ACTIVE_RUN_STATUSES = new Set<string>([
  "pending",
  "queued",
  "starting",
  "booting",
  "installing",
  "running",
]);

function formatShortDate(iso: string | null, isEn: boolean): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (!isEn) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const time = d.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${day}.${month}.${year} ${time}`;
  }
  return d.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatFallbackTitleDate(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (!isEn) {
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const time = d.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${day}.${month} ${time}`;
  }
  return d.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function extractExecutedSteps(run: Run): number | null {
  const st = run.stats_json;
  if (!st || typeof st !== "object") return null;
  if (typeof st.step === "number") return st.step;
  if (typeof st.steps_completed === "number") return st.steps_completed;
  if (typeof st.total_steps === "number") return st.total_steps;
  return null;
}

const russianPlurals = new Intl.PluralRules("ru");
function defectNoun(count: number) {
  switch (russianPlurals.select(count)) {
    case "one": return "дефект";
    case "few": return "дефекта";
    default: return "дефектов";
  }
}

const VALID_STATUS_TABS = new Set([
  "all",
  "active",
  "completed",
  "failed",
  "cancelled",
]);

export function Runs() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const workspace = useWorkspaceStore((s) => s.current);
  const [modalOpen, setModalOpen] = useState(false);

  const qParam = searchParams.get("q") ?? "";
  const rawStatusParam = searchParams.get("status") ?? "all";
  const statusParam = VALID_STATUS_TABS.has(rawStatusParam)
    ? rawStatusParam
    : "all";
  const modeParam = searchParams.get("mode") ?? "";
  const sortByParam = searchParams.get("sort") ?? "created_at";
  const sortDirParam = searchParams.get("dir") === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const perPageRaw = Number(searchParams.get("per_page") || "20") || 20;
  const perPage = [10, 20, 50, 100].includes(perPageRaw) ? perPageRaw : 20;

  const [submittedSearch, setSubmittedSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState(qParam);
  useEffect(() => {
    setSearchDraft(qParam);
  }, [qParam]);

  const updateUrlParams = useCallback(
    (
      patch: Record<string, string | null | undefined>,
      options?: { replace?: boolean },
    ) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            const clean = (v ?? "").trim();
            const isDefault =
              !clean ||
              (k === "status" && clean === "all") ||
              (k === "page" && clean === "1") ||
              (k === "per_page" && clean === "20") ||
              (k === "sort" && clean === "created_at") ||
              (k === "dir" && clean === "desc");
            if (isDefault) {
              next.delete(k);
            } else {
              next.set(k, clean);
            }
          }
          return next;
        },
        { replace: options?.replace ?? true },
      );
    },
    [setSearchParams],
  );

  // Debounce search input by 250ms into URL query param
  useEffect(() => {
    const trimmedDraft = searchDraft.trim();
    if (trimmedDraft === qParam.trim()) return;
    const timer = setTimeout(() => {
      updateUrlParams(
        { q: trimmedDraft || null, page: "1" },
        { replace: true },
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [searchDraft, qParam, updateUrlParams]);

  // Reset to page 1 only when switching from one loaded workspace to another
  const prevWsIdRef = useRef<string | undefined>(workspace?.id);
  useEffect(() => {
    if (
      prevWsIdRef.current !== undefined &&
      workspace?.id !== undefined &&
      prevWsIdRef.current !== workspace.id
    ) {
      updateUrlParams({ page: "1" }, { replace: true });
    }
    prevWsIdRef.current = workspace?.id;
  }, [workspace?.id, updateUrlParams]);

  const modesDict = useSystemDict("exploration-modes");

  const platformsDict = useSystemDict("platforms");
  const tr = useRunCopy();
  const { labels, columns, dialog, show, busy } = useRunColumns();
  const [deleting, setDeleting] = useState<Run | null>(null);
  const [quickId, setQuickId] = useState<string | null>(null);
  const [previewActive,setPreviewActive]=useState(false);
  useEffect(()=>{setQuickId(null);setPreviewActive(false)},[workspace?.id]);
  const [mobileFilter, setMobileFilter] = useState(false);
  const linked = searchParams.get("new") === "1";
  const closeModal = () => {
    setModalOpen(false);
    if (linked)
      updateUrlParams({
        new: null,
        device: null,
        installed: null,
        runner: null,
      });
  };

  const apiStatus = statusParam === "all" ? undefined : statusParam;
  const apiMode = modeParam || undefined;
  const apiQuery = qParam.trim() || undefined;

  const { data, isLoading, isFetching, isPlaceholderData, error, refetch } = useQuery({
    queryKey: [
      "runs",
      workspace?.id ?? "none",
      page,
      perPage,
      apiQuery ?? "",
      apiStatus ?? "",
      apiMode ?? "",
      sortByParam,
      sortDirParam,
    ],
    queryFn: () =>
      listRuns({
        workspaceId: workspace?.id,
        page,
        perPage,
        q: apiQuery,
        status: apiStatus,
        mode: apiMode,
        sortBy: sortByParam,
        sortDir: sortDirParam,
      }),
    placeholderData: (prev, query) =>
      query?.queryKey[1] === (workspace?.id ?? "none")
        ? keepPreviousData(prev)
        : undefined,
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      const running = items.filter((r) =>
        ACTIVE_RUN_STATUSES.has(String(r.status)),
      );
      if (!running.length) return false;
      return running.every((r) => r.app_file_path?.startsWith("local:"))
        ? 20_000
        : 4000;
    },
  });

  const runs: Run[] = data?.items ?? [];

  const quickRun = quickId ? runs.find(r=>r.id===quickId) :
    previewActive && statusParam==="active" && !isPlaceholderData && !error && data?.total===1 ? runs[0] : undefined;
  const closeQuickRun=()=>{setQuickId(null);setPreviewActive(false)};
  const deleteMutation = useMutation({
    mutationFn: deleteRun,
    onSuccess: () => {
      notify.success(t("runs.deleted"));
      setDeleting(null);
      if (runs.length === 1 && page > 1)
        updateUrlParams({ page: String(page - 1) });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("runs.deleteFailed");
      notify.error(detail);
    },
  });

  const perms = user?.permissions ?? [];
  const canCreate = user?.is_superuser || perms.includes("runs.create");
  const canDelete = user?.is_superuser || perms.includes("runs.delete");

  const hasActiveFilters = Boolean(apiQuery || apiStatus || apiMode);

  const resetFilters = useCallback(() => {
    setSearchDraft("");
    updateUrlParams(
      { q: null, status: null, mode: null, page: "1" },
      { replace: false },
    );
  }, [updateUrlParams]);

  const modeFilterOptions = useMemo(() => {
    if (modesDict.rows.length > 0) {
      return modesDict.rows.map((r) => ({
        value: r.code,
        label: isEn
          ? t("newRunModal.modes." + r.code, {
              defaultValue: compactDictLabel(r.name),
            })
          : compactDictLabel(r.name),
      }));
    }
    return [
      { value: "ai", label: compactDictLabel(t("newRunModal.modes.ai")) },
      {
        value: "hybrid",
        label: compactDictLabel(t("newRunModal.modes.hybrid")),
      },
      { value: "mc", label: compactDictLabel(t("newRunModal.modes.mc")) },
    ];
  }, [modesDict.rows, t, isEn]);

  const getRunDisplayName = useCallback(
    (run: Run) =>
      run.title ||
      t("runs.defaultTitle", {
        date: formatFallbackTitleDate(run.created_at, isEn),
      }),
    [isEn, t],
  );

  const filters = [
    { value: "all", label: t("runs.statusTabs.all") },
    { value: "active", label: t("runs.statusTabs.active") },
    { value: "completed", label: tr("Завершены", "Completed") },
    { value: "failed", label: tr("Ошибки", "Failed") },
    { value: "cancelled", label: tr("Отменены", "Cancelled") },
  ];
  const modeText = (code: string) =>
    (
      ({
        mc: tr("Локально", "Local"),
        deterministic: tr("Локально", "Local"),
        hybrid: tr("Гибрид", "Hybrid"),
        ai: tr("Только ИИ", "AI only"),
        llm_only: tr("Только ИИ", "AI only"),
      }) as Record<string, string>
    )[code] ||
    modeFilterOptions.find((m) => m.value === code)?.label ||
    code;
  const open = (r: Run) =>
    navigate(
      "/runs/" + r.id + (r.status === "completed" ? "/results" : "/progress"),
    );
  const actionText = (r: Run) =>
    r.status === "completed"
      ? t("runs.viewResults")
      : r.status === "running"
        ? tr("Наблюдать", "Watch")
        : ACTIVE_RUN_STATUSES.has(r.status)
          ? tr("Открыть", "Open")
          : tr("Подробнее", "Details");
  const date = (r: Run, compact: boolean) => {
    const started = r.started_at || r.created_at;
    const d = new Date(started);
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const stamp = d.toLocaleTimeString(isEn ? "en-GB" : "ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return d.toDateString() === now.toDateString()
      ? (compact ? "" : tr("Сегодня, ", "Today, ")) + stamp
      : d.toDateString() === yesterday.toDateString()
        ? tr("Вчера, ", "Yesterday, ") + stamp
        : formatShortDate(started, isEn);
  };
  const displayInfo = (r: Run) => {
    const app = humanizeAppDisplayName({
      bundleId: r.bundle_id,
      appFilePath: r.app_file_path,
      isEn,
    });
    const platform =
      platformsDict.byCode.get(r.platform?.toLowerCase())?.name ||
      (r.platform === "ios"
        ? "iOS"
        : r.platform === "android"
          ? "Android"
          : r.platform);
    const os = r.os_version
      ?.replace(/^.*SimRuntime\./, "")
      .replace(/^iOS-/, "")
      .replaceAll("-", ".");
    const duration = clockDuration(r.started_at, r.finished_at);
    const platformText = [
      platform,
      platform && os?.startsWith(platform)
        ? os.slice(platform.length).trim()
        : os,
    ]
      .filter(Boolean)
      .join(" ");
    const count = r.defect_count ?? 0;
    const noun = isEn
      ? (count === 1 ? "defect" : "defects")
      : defectNoun(count);
    const detail = [
      date(r, duration !== "—"),
      duration !== "—" && duration.replace(/^0(?=\d:\d{2}$)/, ""),
      count > 0 && `${count} ${noun}`,
      r.status === "failed" && /disconnect|offline|heartbeat|нет связи|не отвечает|связь с mac|сбой mac/i.test(r.error_message ?? "") && tr("сбой Mac", "Mac offline"),
    ]
      .filter(Boolean)
      .join(" · ");
    const steps = extractExecutedSteps(r);
    return { app, platformText, duration, detail, steps };
  };
  const del = (r: Run) =>
    canDelete &&
    !ACTIVE_RUN_STATUSES.has(r.status) && (
      <Button
        type="text"
        danger
        icon={<DeleteOutlined />}
        className="mk-run-trash"
        aria-label={t("runs.deleteAria", { name: getRunDisplayName(r) })}
        onClick={(e) => {
          e.stopPropagation();
          setDeleting(r);
        }}
      />
    );
  const cells = (r: Run) => {
    const { detail, app, platformText, steps } = displayInfo(r);
    return {
      title: (
        <>
          <strong>{getRunDisplayName(r)}</strong>
          <small>{detail}</small>
        </>
      ),
      bundle_id: (
        <span title={r.bundle_id}>
          <strong>{app.title}</strong>
          <small>{platformText}</small>
        </span>
      ),
      status: <RunStatusPill status={r.status} />,
      mode: modeText(r.mode),
      steps:
        (steps ?? (r.status === "pending" ? 0 : "—")) +
        tr(" из ", " of ") +
        r.max_steps,
      created_at: formatShortDate(r.created_at, isEn),
      finished_at: formatShortDate(r.finished_at, isEn),
      max_steps: r.max_steps,
      actions: (
        <div className="mk-run-actions">
          <button
            aria-label={actionText(r) + " · " + getRunDisplayName(r)}
            onClick={(e) => {
              e.stopPropagation();
              open(r);
            }}
          >
            {actionText(r)}
            <RightOutlined />
          </button>
          {del(r)}
        </div>
      ),
    } as Record<string, React.ReactNode>;
  };
  const widths: Record<string, number> = {
    title: 26.4,
    bundle_id: 18,
    mode: 12.5,
    status: 15,
    steps: 11,
    actions: 17.1,
    created_at: 15,
    finished_at: 15,
    max_steps: 11,
  };
  const weight = columns.reduce((a, k) => a + widths[k], 0);
  const picker = (
    <Segmented
      aria-label={t("runs.filterStatusAria")}
      block
      options={filters}
      value={statusParam}
      onChange={(v) =>
        updateUrlParams({ status: String(v), page: "1" }, { replace: false })
      }
    />
  );
  const create = canCreate && (
    <Button
      className="mk-run-create"
      type="primary"
      icon={<PlusOutlined />}
      onClick={() => setModalOpen(true)}
    >
      {t("runs.newRun")}
    </Button>
  );
  const total = data?.total ?? runs.length;
  const empty = hasActiveFilters ? (
    <EmptyState
      compact
      title={t("runs.emptyFilteredTitle")}
      description={t("runs.emptyFilteredDesc")}
      primaryAction={
        <Button onClick={resetFilters}>{t("runs.resetFilters")}</Button>
      }
    />
  ) : (
    <EmptyState
      compact
      icon={<ExperimentOutlined className="mk-history-flask" />}
      title={t("runs.emptyWorkspaceTitle")}
      description={canCreate ? tr("Подключите Mac и выберите сборку для первого исследования.", "Connect a Mac and choose a build for your first run.") : t("runs.emptyWorkspaceDesc")}
      primaryAction={canCreate && <div className="mk-wide">{create}</div>}
    />
  );
  return (
    <section className="run-page mk-history">
      <div className="mk-heading">
        <div>
          <h1>{t("runs.title")}</h1>
          <p className="mk-wide">
            {tr(
              "История исследований мобильных приложений",
              "Mobile app exploration history",
            )}
          </p>
          <p className="mk-compact">{workspace?.name}</p>
        </div>
        <div className="mk-wide mk-heading-actions">
          <Button
            icon={<ReloadOutlined />}
            onClick={() => refetch()}
            loading={isFetching && !isLoading}
          >
            {tr("Обновить", "Refresh")}
          </Button>
          {create}
        </div>
      </div>
      <div className="mk-run-tools">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={tr("Название или идентификатор", "Name or bundle ID")}
          aria-label={t("runs.searchAria")}
          value={searchDraft}
          onChange={(e) => { setSubmittedSearch(""); setSearchDraft(e.target.value); }}
          enterKeyHint="search"
          onPressEnter={(event) => {
            if (event.nativeEvent.isComposing) return;
            const value = searchDraft.trim();
            updateUrlParams({ q: value || null, page: "1" });
            if (window.innerWidth < 1100) setSubmittedSearch(value);
          }}
        />
        <Modal
          className="mk-quick-profile mk-search-hit"
          open={Boolean(submittedSearch && submittedSearch === apiQuery && !isFetching && !error && total === 1 && runs.length === 1)}
          title={tr("Результаты поиска", "Search results")}
          centered
          destroyOnHidden
          width="min(var(--mk-dialog-width, 358px), calc(100vw - 32px))"
          onCancel={() => setSubmittedSearch("")}
          footer={<Button type="primary" block onClick={() => { if (runs[0]) { setSubmittedSearch(""); open(runs[0]); } }}>
            {runs[0]?.status === "completed" ? tr("Открыть отчёт", "Open report") : tr("Открыть запуск", "Open run")}
          </Button>}
        >
          {runs.length === 1 && <>
            <p>{tr("По запросу «"+submittedSearch+"» найден один запуск.", "One run matches “"+submittedSearch+"”.")}</p>
            <div>
              <small>{getRunDisplayName(runs[0])}</small>
              <strong>
                {[displayInfo(runs[0]).platformText, displayInfo(runs[0]).duration]
                  .filter(value => value && value !== "—").join(" · ")}
                {" · "}<RunStatusPill status={runs[0].status} />
              </strong>
            </div>
          </>}
        </Modal>
        <div className="mk-wide">{picker}</div>
        <Button
          className="mk-wide"
          disabled={busy}
          icon={<SettingOutlined />}
          onClick={() => show(modeParam)}
        >
          {tr("Колонки", "Columns")}
        </Button>
      </div>
      {modeParam && (
        <Button
          type="link"
          onClick={() => updateUrlParams({ mode: null, page: "1" })}
        >
          {modeText(modeParam)} · {t("runs.resetFilters")}
        </Button>
      )}
      {error ? (
        <QueryErrorAlert error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : !runs.length ? (
        empty
      ) : (
        <>
          <div className="mk-wide mk-grid-scroll">
            <table
              className="mk-history-table"
              style={{ minWidth: Math.round(8.5 * weight) }}
            >
              <thead>
                <tr>
                  {columns.map((k) => {
                    const sort = k === "steps" ? "max_steps" : k;
                    const active = sortByParam === sort;
                    return (
                      <th
                        scope="col"
                        key={k}
                        aria-sort={
                          active
                            ? sortDirParam === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                        style={{ width: (widths[k] * 100) / weight + "%" }}
                      >
                        {k === "actions" || k === "mode" ? (
                          labels[k]
                        ) : (
                          <button
                            onClick={() =>
                              updateUrlParams({
                                sort,
                                dir:
                                  active && sortDirParam === "asc"
                                    ? "desc"
                                    : "asc",
                                page: "1",
                              })
                            }
                          >
                            {labels[k]}
                            {active
                              ? sortDirParam === "asc"
                                ? " ↑"
                                : " ↓"
                              : ""}
                          </button>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => {
                  const row = cells(r);
                  return (
                    <tr key={r.id} onClick={() => open(r)}>
                      {columns.map((k) => (
                        <td key={k}>{row[k]}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mk-compact mk-list-card">
            <div className="mk-history-mobile-title">
              <h2>{tr("История", "History")}</h2>
              <button
                aria-expanded={mobileFilter}
                onClick={() => setMobileFilter(!mobileFilter)}
              >
                {statusParam === "all"
                  ? tr("В работе", "In progress")
                  : filters.find((f) => f.value === statusParam)?.label}
              </button>
            </div>
            {mobileFilter && (
              <div className="mk-filter-options">
                {filters.map((f) => (
                  <Button
                    key={f.value}
                    type={statusParam === f.value ? "primary" : "default"}
                    onClick={() => {
                      updateUrlParams({ status: f.value, page: "1" });
                      setPreviewActive(f.value==="active");
                      setMobileFilter(false);
                    }}
                  >
                    {f.label}
                  </Button>
                ))}
                <Button onClick={() => show(modeParam)}>
                  {tr("Колонки", "Columns")}
                </Button>
              </div>
            )}
            {runs.map((r) => {
              const { platformText, duration, steps } = displayInfo(r);
              return (
                <div className="mk-mobile-history-item" key={r.id}>
                  <button
                    className="mk-mobile-history-row"
                    onClick={() => {
                      if(ACTIVE_RUN_STATUSES.has(r.status)||r.status==="failed")setQuickId(r.id)
                      else open(r)
                    }}
                  >
                    <ExperimentOutlined className={"mk-tone-" + r.status} />
                    <span>
                      <strong>{getRunDisplayName(r)}</strong>
                      <small>
                        {[r.status==="cancelled"&&steps!=null ? tr(steps+" из "+r.max_steps,steps+" of "+r.max_steps) : platformText, duration !== "—" && duration]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    <RunStatusPill status={r.status} />
                  </button>
                  {del(r)}
                </div>
              );
            })}
          </div>
          <div className={"mk-pager" + (total <= perPage ? " mk-wide" : "")}>
            <span>
              {tr("Показано ", "Showing ") +
                runs.length +
                tr(" из ", " of ") +
                total}
            </span>
            <Pagination
              current={page}
              total={total}
              pageSize={perPage}
              pageSizeOptions={[10, 20, 50, 100]}
              locale={{ items_per_page: tr("на странице", "per page") }}
              showSizeChanger
              showLessItems
              onChange={(next, size) =>
                updateUrlParams(
                  {
                    page: String(size !== perPage ? 1 : next),
                    per_page: String(size),
                  },
                  { replace: false },
                )
              }
            />
          </div>
        </>
      )}
      <div className="mk-compact mk-mobile-create">{create}</div>
      {dialog(modeFilterOptions, (v) => {
        if (v !== modeParam) updateUrlParams({ mode: v, page: "1" });
      })}
      <Modal
        title={tr("Удалить запуск?", "Delete run?")}
        width="min(528px, calc(100vw - 32px))"
        keyboard={!deleteMutation.isPending}
        closable={!deleteMutation.isPending}
        cancelButtonProps={{ disabled: deleteMutation.isPending }}
        centered
        open={!!deleting}
        className="mk-run-modal mk-delete-run"
        rootClassName="mk-delete-run-root"
        onCancel={() => { if (!deleteMutation.isPending) setDeleting(null); }}
        okText={t("common.delete")}
        cancelText={t("common.cancel")}
        okButtonProps={{ danger: true }}
        confirmLoading={deleteMutation.isPending}
        onOk={() => { if (deleting && !deleteMutation.isPending) deleteMutation.mutate(deleting.id); }}
      >
        {deleting && (
          <p className="mk-history-warning">
            {ACTIVE_RUN_STATUSES.has(deleting.status) && tr("Запуск остановится. ", "The run will stop. ")}
            {tr(
              `Результаты и снимки запуска «${getRunDisplayName(deleting)}» будут удалены.`,
              `Results and screenshots for “${getRunDisplayName(deleting)}” will be deleted.`,
            )}{" "}
            {deleting.app_file_path?.startsWith("local:")
              ? tr("Использованная попытка демо не вернётся.", "This won’t restore the demo run you used.")
              : tr("Восстановить их будет нельзя.", "This can’t be undone.")}
          </p>
        )}
      </Modal>
      {quickRun && workspace && <RunQuickLook key={quickRun.id} run={quickRun} workspace={workspace.id}
        title={getRunDisplayName(quickRun)} platform={displayInfo(quickRun).platformText}
        filtered={!quickId} close={closeQuickRun} inspect={()=>{closeQuickRun();open(quickRun)}}/>}
      {canCreate && (
        <NewRunModal
          open={modalOpen || linked}
          onClose={closeModal}
          initialDevice={searchParams.get("device")}
          initialRunner={searchParams.get("runner")}
          initialBundle={searchParams.get("installed")}
        />
      )}
    </section>
  );
}
