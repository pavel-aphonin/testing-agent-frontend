import {
  BarChartOutlined,
  DeleteOutlined,
  EyeOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Button,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { SorterResult } from "antd/es/table/interface";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";

import { deleteRun, listRuns } from "@/api/runs";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { NewRunModal } from "@/components/NewRunModal";
import { PageHeader } from "@/components/PageHeader";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { Run, RunStatus } from "@/types";
import { compactDictLabel } from "@/utils/dictFormat";
import { humanizeAppDisplayName } from "@/utils/humanize";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const STATUS_COLOR: Record<string, string> = {
  pending: "default",
  queued: "default",
  starting: "processing",
  booting: "processing",
  installing: "processing",
  running: "processing",
  completed: "success",
  failed: "error",
  cancelled: "warning",
};

const ACTIVE_RUN_STATUSES = new Set<string>([
  "pending",
  "queued",
  "starting",
  "booting",
  "installing",
  "running",
]);

const LIVE_PULSE_STATUSES = new Set<string>([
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

function formatCompactDuration(
  startedAt: string | null,
  finishedAt: string | null,
  isEn: boolean,
): string {
  if (!startedAt || !finishedAt) return "—";
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (Number.isNaN(ms) || ms < 0) return "—";
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return isEn ? `${hours}h ${mins}m` : `${hours}ч ${mins}м`;
  }
  if (mins > 0) {
    return isEn ? `${mins}m ${secs}s` : `${mins}м ${secs}с`;
  }
  return isEn ? `${secs}s` : `${secs}с`;
}

function extractExecutedSteps(run: Run): number | null {
  const st = run.stats_json;
  if (!st || typeof st !== "object") return null;
  if (typeof st.step === "number") return st.step;
  if (typeof st.steps_completed === "number") return st.steps_completed;
  if (typeof st.total_steps === "number") return st.total_steps;
  return null;
}

const VALID_STATUS_TABS = new Set(["all", "active", "completed", "failed", "cancelled"]);

export function Runs() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const workspace = useWorkspaceStore((s) => s.current);
  const [modalOpen, setModalOpen] = useState(false);

  const qParam = searchParams.get("q") ?? "";
  const rawStatusParam = searchParams.get("status") ?? "all";
  const statusParam = VALID_STATUS_TABS.has(rawStatusParam) ? rawStatusParam : "all";
  const modeParam = searchParams.get("mode") ?? "";
  const sortByParam = searchParams.get("sort") ?? "created_at";
  const sortDirParam = searchParams.get("dir") === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const perPageRaw = Number(searchParams.get("per_page") || "20") || 20;
  const perPage = [10, 20, 50, 100].includes(perPageRaw) ? perPageRaw : 20;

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
      updateUrlParams({ q: trimmedDraft || null, page: "1" }, { replace: true });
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
  const statusesDict = useSystemDict("run-statuses");
  const platformsDict = useSystemDict("platforms");
  const tagColorProps = useTagColorProps();

  const apiStatus = statusParam === "all" ? undefined : statusParam;
  const apiMode = modeParam || undefined;
  const apiQuery = qParam.trim() || undefined;

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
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
    placeholderData: keepPreviousData,
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      const running = items.filter((r) => ACTIVE_RUN_STATUSES.has(String(r.status)));
      if (!running.length) return false;
      return running.every((r) => r.app_file_path?.startsWith("local:")) ? 20_000 : 4000;
    },
  });

  const runs: Run[] = data?.items ?? [];

  const deleteMutation = useMutation({
    mutationFn: deleteRun,
    onSuccess: () => {
      notify.success(t("runs.deleted"));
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
  const canCreate = perms.includes("runs.create");
  const canDelete = perms.includes("runs.delete");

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
        label: compactDictLabel(r.name),
      }));
    }
    return [
      { value: "ai", label: compactDictLabel(t("newRunModal.modes.ai")) },
      { value: "hybrid", label: compactDictLabel(t("newRunModal.modes.hybrid")) },
      { value: "mc", label: compactDictLabel(t("newRunModal.modes.mc")) },
    ];
  }, [modesDict.rows, t]);

  const getRunDisplayName = useCallback(
    (run: Run) =>
      run.title ||
      t("runs.defaultTitle", {
        date: formatFallbackTitleDate(run.created_at, isEn),
      }),
    [isEn, t],
  );

  const columns: DataTableColumn<Run>[] = [
    {
      title: t("runs.columns.title"),
      key: "title",
      minWidth: 165,
      ellipsis: { showTitle: false },
      sorter: true,
      render: (_: unknown, run: Run) => {
        const display = getRunDisplayName(run);
        return (
          <Tooltip title={display}>
            <Typography.Text
              strong={Boolean(run.title)}
              type={run.title ? undefined : "secondary"}
              ellipsis
              style={{ display: "block", maxWidth: "100%" }}
            >
              {display}
            </Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      title: t("runs.columns.app"),
      dataIndex: "bundle_id",
      key: "bundle_id",
      minWidth: 185,
      ellipsis: { showTitle: false },
      sorter: true,
      render: (val: unknown, run: Run) => {
        const platCode = String(run.platform ?? "").toLowerCase();
        const platRef = platformsDict.byCode.get(platCode);
        const platLabel =
          platRef?.name ??
          (platCode === "ios"
            ? "iOS"
            : platCode === "android"
              ? "Android"
              : run.platform);
        const bundleStr = String(val ?? "—");
        const appInfo = humanizeAppDisplayName({
          bundleId: bundleStr,
          appFilePath: run.app_file_path,
          isEn,
        });
        const tipText = appInfo.technicalId
          ? `${appInfo.title} (${appInfo.technicalId})`
          : appInfo.title;
        return (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
              maxWidth: "100%",
            }}
          >
            {platLabel && (
              <Tag
                {...tagColorProps(platRef?.color, {
                  margin: 0,
                  fontSize: 11,
                  lineHeight: "18px",
                  paddingInline: 5,
                  flexShrink: 0,
                })}
              >
                {platLabel}
              </Tag>
            )}
            <Tooltip title={tipText}>
              <Typography.Text
                ellipsis
                style={{
                  fontSize: 13,
                  minWidth: 0,
                  flex: 1,
                }}
              >
                {appInfo.title}
              </Typography.Text>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: t("runs.columns.mode"),
      dataIndex: "mode",
      key: "mode",
      width: 98,
      render: (mode: unknown) => {
        const code = String(mode ?? "");
        const ref = modesDict.byCode.get(code);
        const fullLabel =
          ref?.name ?? t(`newRunModal.modes.${code}`, { defaultValue: code });
        const badgeLabel = (compactDictLabel(fullLabel) || fullLabel).replace(
          /\bAI-only\b/gi,
          "AI Only",
        );
        const tooltipText =
          ref?.description || (badgeLabel !== fullLabel ? fullLabel : undefined);
        return (
          <Tooltip title={tooltipText}>
            <Tag
              {...tagColorProps(ref?.color, {
                margin: 0,
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                verticalAlign: "middle",
              })}
            >
              {badgeLabel}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: t("runs.columns.status"),
      dataIndex: "status",
      key: "status",
      width: 106,
      sorter: true,
      render: (status: unknown) => {
        const code = String(status ?? "") as RunStatus;
        const ref = statusesDict.byCode.get(code);
        const isLive = LIVE_PULSE_STATUSES.has(String(code));
        const label =
          ref?.name ??
          t(`runStatus.${code}`, { defaultValue: code });
        return (
          <Tag
            {...tagColorProps(ref?.color ?? STATUS_COLOR[code] ?? "default", {
              margin: 0,
              maxWidth: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            })}
          >
            {isLive && <span className="ta-live-dot" />}
            {label}
          </Tag>
        );
      },
    },
    {
      title: t("runs.columns.steps"),
      key: "steps",
      width: 68,
      align: "right",
      sorter: true,
      render: (_: unknown, run: Run) => {
        const executed = extractExecutedSteps(run);
        const shown = executed ?? run.max_steps;
        const tip =
          executed !== null
            ? executed > run.max_steps
              ? `${t("runs.columns.steps")}: ${executed}`
              : `${t("runs.columns.steps")}: ${executed} / ${run.max_steps}`
            : `${t("runs.columns.maxSteps")}: ${run.max_steps}`;
        return (
          <Tooltip title={tip}>
            <Typography.Text
              type={executed !== null ? undefined : "secondary"}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {shown}
            </Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      title: t("runs.columns.created"),
      dataIndex: "created_at",
      key: "created_at",
      width: 122,
      sorter: true,
      render: (_: unknown, run: Run) => {
        const startedOrCreated = run.started_at ?? run.created_at;
        const duration = formatCompactDuration(run.started_at, run.finished_at, isEn);
        const durationTooltip = `${t("runs.columns.duration")}: ${duration}`;
        return (
          <Tooltip title={durationTooltip}>
            <div style={{ lineHeight: 1.25 }}>
              <div style={{ fontSize: 12, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                {formatShortDate(startedOrCreated, isEn)}
              </div>
              <Typography.Text
                type="secondary"
                style={{ fontSize: 11, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
              >
                {duration}
              </Typography.Text>
            </div>
          </Tooltip>
        );
      },
    },
    {
      title: t("runs.columns.finished"),
      dataIndex: "finished_at",
      key: "finished_at",
      width: 140,
      defaultVisible: false,
      sorter: true,
      render: (v) => formatShortDate(v as string | null, isEn),
    },
    {
      title: t("runs.columns.maxSteps"),
      dataIndex: "max_steps",
      key: "max_steps",
      width: 96,
      align: "right",
      defaultVisible: false,
      sorter: true,
    },
    {
      title: t("common.actions"),
      key: "actions",
      width: 148,
      fixed: "right",
      align: "right",
      toggleable: false,
      render: (_: unknown, record: Run) => {
        const isActive = ACTIVE_RUN_STATUSES.has(String(record.status));
        const runTitle = getRunDisplayName(record);
        return (
          <Space size={4} style={{ whiteSpace: "nowrap" }}>
            {isActive ? (
              <Button
                size="small"
                type="primary"
                ghost
                icon={<EyeOutlined />}
                style={{ fontSize: 12, paddingInline: 6 }}
                onClick={() => navigate(`/runs/${record.id}/progress`)}
              >
                {t("runs.viewLive")}
              </Button>
            ) : (
              <Button
                size="small"
                icon={<BarChartOutlined />}
                style={{ fontSize: 12, paddingInline: 6 }}
                onClick={() => navigate(`/runs/${record.id}/results`)}
              >
                {t("runs.viewResults")}
              </Button>
            )}
            {canDelete && (
              <Popconfirm
                title={t("runs.deleteConfirm")}
                onConfirm={() => deleteMutation.mutateAsync(record.id)}
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
                okButtonProps={{ danger: true }}
              >
                <Tooltip title={t("common.delete")}>
                  <Button
                    danger
                    size="small"
                    type="text"
                    icon={<DeleteOutlined />}
                    aria-label={t("runs.deleteAria", { name: runTitle })}
                    style={{ width: 28, height: 28, minWidth: 28, padding: 0 }}
                    loading={
                      deleteMutation.isPending &&
                      deleteMutation.variables === record.id
                    }
                  />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const leftToolbar = (
    <>
      <Input.Search
        allowClear
        value={searchDraft}
        placeholder={t("runs.searchPlaceholder")}
        aria-label={t("runs.searchAria")}
        onChange={(e) => {
          const val = e.target.value;
          setSearchDraft(val);
          if (!val) {
            updateUrlParams({ q: null, page: "1" }, { replace: true });
          }
        }}
        onSearch={(val) => {
          setSearchDraft(val);
          updateUrlParams({ q: val.trim() || null, page: "1" }, { replace: true });
        }}
        style={{ width: 230, maxWidth: "100%" }}
      />
      <Segmented
        aria-label={t("runs.filterStatusAria")}
        value={statusParam}
        onChange={(val) =>
          updateUrlParams({ status: String(val), page: "1" }, { replace: false })
        }
        options={[
          { label: t("runs.statusTabs.all"), value: "all" },
          { label: t("runs.statusTabs.active"), value: "active" },
          { label: t("runs.statusTabs.completed"), value: "completed" },
          { label: t("runs.statusTabs.failed"), value: "failed" },
          { label: t("runs.statusTabs.cancelled"), value: "cancelled" },
        ]}
      />
      <Select
        allowClear
        value={modeParam || undefined}
        placeholder={t("runs.filterModePlaceholder")}
        aria-label={t("runs.filterModeAria")}
        options={modeFilterOptions}
        onChange={(val) =>
          updateUrlParams({ mode: val ?? null, page: "1" }, { replace: false })
        }
        style={{ width: 148 }}
      />
    </>
  );

  const emptyNode = hasActiveFilters ? (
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
      title={t("runs.emptyWorkspaceTitle")}
      description={t("runs.noRuns")}
      primaryAction={
        canCreate ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModalOpen(true)}
          >
            {t("runs.newRun")}
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <>
      <PageHeader
        title={t("runs.title")}
        subtitle={t("runs.subtitle")}
        onRefresh={() => refetch()}
        refreshLoading={isFetching && !isLoading}
        actions={
          canCreate ? (
            <Button
              type={!isLoading && runs.length === 0 && !hasActiveFilters ? "default" : "primary"}
              icon={<PlusOutlined />}
              onClick={() => setModalOpen(true)}
            >
              {t("runs.newRun")}
            </Button>
          ) : undefined
        }
      />

      <DataTable<Run>
        tableKey="runs.v15"
        rowKey="id"
        size="middle"
        fitContainer
        scroll={{ x: 820 }}
        columns={columns}
        dataSource={runs}
        loading={isLoading}
        error={error}
        onRetry={() => refetch()}
        leftToolbar={leftToolbar}
        locale={{ emptyText: emptyNode }}
        onChange={(_, __, sorter, extra) => {
          if (extra.action === "sort") {
            const s = (Array.isArray(sorter) ? sorter[0] : sorter) as SorterResult<Run>;
            const rawKey = String(s?.columnKey ?? "");
            const mappedKey = rawKey === "steps" ? "max_steps" : rawKey;
            if (!s?.order || !mappedKey) {
              updateUrlParams(
                { sort: "created_at", dir: "desc", page: "1" },
                { replace: true },
              );
            } else {
              updateUrlParams(
                {
                  sort: mappedKey,
                  dir: s.order === "ascend" ? "asc" : "desc",
                  page: "1",
                },
                { replace: true },
              );
            }
          }
        }}
        pagination={{
          current: page,
          pageSize: perPage,
          total: data?.total ?? runs.length,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
          showTotal: (tot, [from, to]) =>
            t("runs.paginationTotal", { from, to, total: tot }),
          onChange: (nextPage, nextPageSize) => {
            if (nextPageSize !== perPage) {
              updateUrlParams(
                { per_page: String(nextPageSize), page: "1" },
                { replace: false },
              );
            } else {
              updateUrlParams({ page: String(nextPage) }, { replace: false });
            }
          },
        }}
      />

      <NewRunModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
