import { ApartmentOutlined, EyeOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Card,
  Collapse,
  Descriptions,
  Drawer,
  Image,
  Input,
  Radio,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme as antdTheme,
} from "antd";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { apiClient } from "@/api/client";
import {
  listRunDefects,
  updateRunDefect,
  type DefectRead,
} from "@/api/defects";
import { useRunCopy } from "./runs/RunDesign";
import { EmptyState } from "@/components/EmptyState";
import { useActionLabel, useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface Props {
  quiet?: boolean;
  runId: string;
  screenNames?: Map<string, string>;
  onInspectScreen?: (screenHash: string) => void;
}

const FALLBACK_STATUS_CODES = [
  "new",
  "confirmed",
  "in_progress",
  "fixed",
  "false_positive",
  "wont_fix",
] as const;

const FALLBACK_STATUS_COLOR: Record<string, string> = {
  new: "blue",
  confirmed: "volcano",
  in_progress: "gold",
  fixed: "green",
  false_positive: "default",
  wont_fix: "default",
};

export function DefectsPanel({ quiet, runId, screenNames, onInspectScreen }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [, setSearchParams] = useSearchParams();

  const [priorityParam, setPriorityParam] = useUrlParam("priority", "", {
    replace: true,
  });
  const [statusParam, setStatusParam] = useUrlParam("status", "", {
    replace: true,
  });
  const [severityParam, setSeverityParam] = useUrlParam("severity", "", {
    replace: true,
  });
  const [kindParam, setKindParam] = useUrlParam("kind", "", {
    replace: true,
  });
  const [searchParam, setSearchParam] = useUrlParam("q", "", {
    replace: true,
  });

  const { rows: priorityDict, byCode: priorityByCode } = useSystemDict(
    "defect-priorities",
    true,
  );
  const { rows: severityDict, byCode: severityByCode } = useSystemDict(
    "defect-severities",
  );
  const { rows: kindDict, byCode: kindByCode } = useSystemDict("defect-kinds");
  const { rows: statusDict, byCode: statusByCode } = useSystemDict(
    "defect-statuses",
    true,
  );

  const { data: allDefects, isLoading } = useQuery({
    queryKey: ["run-defects", runId],
    queryFn: () => listRunDefects(runId),
    refetchInterval: quiet ? false : 5000,
  });

  const statusOptions = useMemo(() => {
    if (statusDict.length > 0) {
      return statusDict.map((s) => ({
        value: s.code,
        label: s.name,
        color: s.color ?? FALLBACK_STATUS_COLOR[s.code] ?? "default",
      }));
    }
    return FALLBACK_STATUS_CODES.map((code) => ({
      value: code,
      label: t(`defectsPanel.statuses.${code}`, { defaultValue: code }),
      color: FALLBACK_STATUS_COLOR[code] ?? "default",
    }));
  }, [statusDict, t]);

  const updateStatusM = useMutation({
    mutationFn: ({
      defectId,
      status,
    }: {
      defectId: string | number;
      status: string;
    }) => updateRunDefect(runId, defectId as any, { status } as any),
    onMutate: async ({ defectId, status }) => {
      await qc.cancelQueries({ queryKey: ["run-defects", runId] });
      const prev = qc.getQueryData<DefectRead[]>(["run-defects", runId]);
      const dictRow = statusByCode.get(status);
      qc.setQueryData<DefectRead[]>(["run-defects", runId], (old) =>
        (old ?? []).map((d) =>
          String(d.id) === String(defectId)
            ? ({
                ...d,
                status,
                status_ref: dictRow
                  ? {
                      code: dictRow.code,
                      name: dictRow.name,
                      color: dictRow.color ?? FALLBACK_STATUS_COLOR[status] ?? "default",
                      sort_order: dictRow.sort_order ?? 0,
                    }
                  : (d as any).status_ref,
              } as DefectRead)
            : d,
        ),
      );
      return { prev };
    },
    onError: (err: unknown, _vars, ctx) => {
      if (ctx?.prev) {
        qc.setQueryData(["run-defects", runId], ctx.prev);
      }
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ??
        t("defectsPanel.statusUpdateFailed", {
          defaultValue: "Не удалось обновить статус дефекта",
        });
      notify.error(detail);
    },
    onSuccess: () => {
      notify.success(
        t("defectsPanel.statusUpdated", {
          defaultValue: "Статус дефекта обновлён",
        }),
      );
      qc.invalidateQueries({ queryKey: ["run-defects", runId] });
    },
  });

  const counts = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const d of allDefects ?? []) {
      const code = d.priority_ref?.code ?? d.priority;
      acc[code] = (acc[code] ?? 0) + 1;
    }
    return acc;
  }, [allDefects]);

  const priorityTabs = useMemo(() => {
    if (priorityDict.length > 0) {
      return priorityDict;
    }
    const seen = new Map<
      string,
      { code: string; name: string; color: string; sort_order: number }
    >();
    for (const d of allDefects ?? []) {
      const p = d.priority_ref;
      if (p && !seen.has(p.code)) {
        seen.set(p.code, p);
      }
    }
    return [...seen.values()].sort((a, b) => a.sort_order - b.sort_order);
  }, [priorityDict, allDefects]);

  const severityOptions = useMemo(() => {
    if (severityDict.length > 0) {
      return severityDict.map((s) => ({ value: s.code, label: s.name }));
    }
    const seen = new Map<string, string>();
    for (const d of allDefects ?? []) {
      const code = d.severity_ref?.code;
      if (code && !seen.has(code)) {
        seen.set(code, d.severity_ref?.name ?? code);
      }
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  }, [severityDict, allDefects]);

  const kindOptions = useMemo(() => {
    if (kindDict.length > 0) {
      return kindDict.map((k) => ({ value: k.code, label: k.name }));
    }
    const seen = new Set<string>();
    for (const d of allDefects ?? []) {
      if (d.kind) seen.add(d.kind);
    }
    return Array.from(seen).map((value) => ({ value, label: value }));
  }, [kindDict, allDefects]);

  const hasAnyFilter = Boolean(
    priorityParam || statusParam || severityParam || kindParam || searchParam.trim(),
  );

  const resetAllFilters = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("priority");
        next.delete("status");
        next.delete("severity");
        next.delete("kind");
        next.delete("q");
        return next;
      },
      { replace: true },
    );
  };

  const handleOpenScreenDrawer = (hash: string) => {
    if (onInspectScreen) {
      onInspectScreen(hash);
      return;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("screen", hash);
        return next;
      },
      { replace: true },
    );
  };

  const handleJumpToGraph = (hash: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "graph");
        next.set("screen", hash);
        return next;
      },
      { replace: true },
    );
  };

  const visibleDefects = useMemo(() => {
    const list = allDefects ?? [];
    const q = searchParam.trim().toLowerCase();
    return list.filter((d) => {
      const pCode = d.priority_ref?.code ?? d.priority;
      const sCode = d.severity_ref?.code ?? "";
      const stCode =
        (d as { status_ref?: { code?: string }; status?: string }).status_ref
          ?.code ??
        (d as { status?: string }).status ??
        "new";
      if (priorityParam && pCode !== priorityParam) return false;
      if (statusParam && stCode !== statusParam) return false;
      if (severityParam && sCode !== severityParam) return false;
      if (kindParam && d.kind !== kindParam) return false;
      if (q) {
        const screenLabel =
          (d.screen_id_hash && screenNames?.get(d.screen_id_hash)) ||
          d.screen_name ||
          d.screen_id_hash ||
          "";
        const hay = `${d.title ?? ""} ${d.description ?? ""} ${screenLabel} ${d.external_ticket_id ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allDefects,
    priorityParam,
    statusParam,
    severityParam,
    kindParam,
    searchParam,
    screenNames,
  ]);

  if (isLoading && !allDefects) {
    return <Skeleton active paragraph={{ rows: 3 }} />;
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          marginBottom: 16,
        }}
      >
        <Radio.Group
          value={priorityParam || "all"}
          onChange={(e) =>
            setPriorityParam(e.target.value === "all" ? "" : e.target.value)
          }
          optionType="button"
          buttonStyle="solid"
          size="small"
          style={{ display: "flex", flexWrap: "wrap", rowGap: 6 }}
        >
          <Radio.Button value="all">
            {t("defectsPanel.allCount", { count: (allDefects ?? []).length })}
          </Radio.Button>
          {priorityTabs.map((p) => (
            <Radio.Button
              key={p.code}
              value={p.code}
              disabled={!counts[p.code] && priorityParam !== p.code}
            >
              <Badge
                count={counts[p.code] ?? 0}
                color={p.color || "#d48806"}
                size="small"
                offset={[6, -4]}
              >
                <span style={{ paddingRight: counts[p.code] ? 8 : 0 }}>
                  {p.name}
                </span>
              </Badge>
            </Radio.Button>
          ))}
        </Radio.Group>

        <Space wrap size={8}>
          <Input.Search
            allowClear
            size="small"
            value={searchParam}
            onChange={(e) => setSearchParam(e.target.value)}
            placeholder={t("defectsPanel.searchPlaceholder", {
              defaultValue: "Поиск по названию, описанию, экрану…",
            })}
            aria-label={t("defectsPanel.searchPlaceholder", {
              defaultValue: "Поиск по названию, описанию, экрану…",
            })}
            style={{ width: 240, maxWidth: "100%" }}
          />
          <Select
            allowClear
            size="small"
            value={statusParam || undefined}
            onChange={(v) => setStatusParam(v ?? "")}
            placeholder={t("defectsPanel.statusPlaceholder", {
              defaultValue: "Все статусы",
            })}
            aria-label={t("defectsPanel.statusPlaceholder", {
              defaultValue: "Все статусы",
            })}
            options={statusOptions.map(({ value, label }) => ({ value, label }))}
            style={{ minWidth: 165 }}
          />
          {severityOptions.length > 0 && (
            <Select
              allowClear
              size="small"
              value={severityParam || undefined}
              onChange={(v) => setSeverityParam(v ?? "")}
              placeholder={t("defectsPanel.severityFilterPlaceholder", {
                defaultValue: "Серьёзность",
              })}
              aria-label={t("defectsPanel.severityFilterPlaceholder", {
                defaultValue: "Серьёзность",
              })}
              options={severityOptions}
              style={{ minWidth: 145 }}
            />
          )}
          {kindOptions.length > 0 && (
            <Select
              allowClear
              size="small"
              value={kindParam || undefined}
              onChange={(v) => setKindParam(v ?? "")}
              placeholder={t("defectsPanel.kindFilterPlaceholder", {
                defaultValue: "Тип дефекта",
              })}
              aria-label={t("defectsPanel.kindFilterPlaceholder", {
                defaultValue: "Тип дефекта",
              })}
              options={kindOptions}
              style={{ minWidth: 155 }}
            />
          )}
          {hasAnyFilter && (
            <Button size="small" onClick={resetAllFilters}>
              {t("defectsPanel.resetFilters", {
                defaultValue: "Сбросить фильтры",
              })}
            </Button>
          )}
        </Space>
      </div>

      {visibleDefects.length === 0 ? (
        hasAnyFilter && (allDefects ?? []).length > 0 ? (
          <EmptyState
            compact
            title={t("defectsPanel.emptyFilteredTitle", {
              defaultValue: "Нет дефектов по выбранным фильтрам",
            })}
            description={t("defectsPanel.emptyFilteredDesc", {
              defaultValue:
                "Попробуйте изменить параметры поиска или сбросить фильтры.",
            })}
            primaryAction={
              <Button size="small" onClick={resetAllFilters}>
                {t("defectsPanel.resetFilters", {
                  defaultValue: "Сбросить фильтры",
                })}
              </Button>
            }
          />
        ) : (
          <EmptyState compact title={t("defectsPanel.noDefects")} />
        )
      ) : (
        <Space orientation="vertical" style={{ width: "100%" }} size="middle">
          {visibleDefects.map((d) => {
            const pCode = d.priority_ref?.code ?? d.priority;
            const sCode = d.severity_ref?.code ?? "";
            const stCode =
              (d as { status_ref?: { code?: string }; status?: string })
                .status_ref?.code ??
              (d as { status?: string }).status ??
              "new";
            const pDict = priorityByCode.get(pCode);
            const sDict = sCode ? severityByCode.get(sCode) : undefined;
            const kDict = kindByCode.get(d.kind);
            const stDict = statusByCode.get(stCode);
            const resolvedScreenName =
              (d.screen_id_hash && screenNames?.get(d.screen_id_hash)) ||
              d.screen_name ||
              (d.screen_id_hash ? d.screen_id_hash.slice(0, 8) : null);

            return (
              <DefectCard
                key={d.id}
                runId={runId}
                defect={d}
                statusCode={stCode}
                statusColor={
                  stDict?.color ??
                  (d as { status_ref?: { color?: string } }).status_ref?.color ??
                  FALLBACK_STATUS_COLOR[stCode] ??
                  "default"
                }
                statusOptions={statusOptions}
                statusUpdating={
                  updateStatusM.isPending &&
                  String(updateStatusM.variables?.defectId) === String(d.id)
                }
                onStatusChange={(nextStatus) =>
                  updateStatusM.mutateAsync({ defectId: d.id, status: nextStatus })
                }
                priorityName={pDict?.name ?? d.priority_ref?.name ?? pCode}
                priorityColor={
                  pDict?.color ?? d.priority_ref?.color ?? "orange"
                }
                priorityDescription={
                  pDict?.description || d.priority_ref?.description
                }
                severityName={sDict?.name ?? d.severity_ref?.name ?? sCode}
                severityColor={
                  sDict?.color ?? d.severity_ref?.color ?? "default"
                }
                severityDescription={
                  sDict?.description || d.severity_ref?.description
                }
                kindName={kDict?.name ?? d.kind}
                kindColor={kDict?.color}
                kindDescription={kDict?.description}
                resolvedScreenName={resolvedScreenName}
                onOpenScreen={handleOpenScreenDrawer}
                onJumpToGraph={handleJumpToGraph}
              />
            );
          })}
        </Space>
      )}
    </div>
  );
}

function DefectCard({
  runId,
  defect,
  statusCode,
  statusColor,
  statusOptions,
  statusUpdating,
  onStatusChange,
  priorityName,
  priorityColor,
  priorityDescription,
  severityName,
  severityColor,
  severityDescription,
  kindName,
  kindColor,
  kindDescription,
  resolvedScreenName,
  onOpenScreen,
  onJumpToGraph,
}: {
  runId: string;
  defect: DefectRead;
  statusCode: string;
  statusColor?: string | null;
  statusOptions: { value: string; label: string; color: string }[];
  statusUpdating: boolean;
  onStatusChange: (nextStatus: string) => Promise<unknown>;
  priorityName: string;
  priorityColor?: string | null;
  priorityDescription?: string | null;
  severityName: string;
  severityColor?: string | null;
  severityDescription?: string | null;
  kindName: string;
  kindColor?: string | null;
  kindDescription?: string | null;
  resolvedScreenName: string | null;
  onOpenScreen: (screenHash: string) => void;
  onJumpToGraph: (screenHash: string) => void;
}) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const tagColorProps = useTagColorProps();
  const tr = useRunCopy();
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState(statusCode);
  const llm = defect.llm_analysis_json;
  const field=(key:string)=>{
    const value=(llm as Record<string,unknown>|null)?.[key];
    if(typeof value==="string")return value;
    if(Array.isArray(value))return value.filter(v=>typeof v==="string").join("\n");
  };
  const hasLlm = Boolean(
    llm && typeof llm === "object" && Object.keys(llm).length > 0,
  );
  const [shotUrl, setShotUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!defect.screen_id_hash) return;
    const controller = new AbortController();
    let cancelled = false;
    let createdUrl: string | null = null;
    apiClient
      .get(`/api/runs/${runId}/screens/${defect.screen_id_hash}/screenshot`, {
        responseType: "blob",
        signal: controller.signal,
      })
      .then((res) => {
        if (!cancelled) {
          createdUrl = URL.createObjectURL(res.data as Blob);
          setShotUrl(createdUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setShotUrl(null);
      });
    return () => {
      cancelled = true;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [runId, defect.screen_id_hash]);

  return (
    <Card
      size="small"
      title={
        <Space wrap size={6}>
          <Tooltip
            title={priorityDescription || t("defectsPanel.priorityTooltip")}
          >
            <Tag {...tagColorProps(priorityColor || "orange", { margin: 0 })}>
              {t("defectsPanel.priorityPrefix")}: {priorityName}
            </Tag>
          </Tooltip>
          {severityName && (
            <Tooltip
              title={severityDescription || t("defectsPanel.severityTooltip")}
            >
              <Tag
                {...tagColorProps(severityColor || "default", { margin: 0 })}
              >
                {t("defectsPanel.severityPrefix")}: {severityName}
              </Tag>
            </Tooltip>
          )}
          <Tooltip
            title={
              kindDescription ||
              t("defectsPanel.kindTooltip", {
                defaultValue: "Категория обнаруженного дефекта",
              })
            }
          >
            <Tag {...tagColorProps(kindColor, { margin: 0 })}>{kindName}</Tag>
          </Tooltip>
          {defect.screen_id_hash ? (
            <Space size={4} wrap>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t("defectsPanel.screenPrefix")}:
              </Typography.Text>
              <Button
                type="link"
                size="small"
                icon={<EyeOutlined />}
                aria-label={t("defectsPanel.openScreenDrawerAria", {
                  name: resolvedScreenName ?? defect.screen_id_hash.slice(0, 8),
                  defaultValue: `Открыть детали экрана ${resolvedScreenName ?? defect.screen_id_hash.slice(0, 8)}`,
                })}
                onClick={() => onOpenScreen(defect.screen_id_hash!)}
                style={{ padding: "0 2px", height: "auto", fontSize: 12 }}
              >
                {resolvedScreenName ?? defect.screen_id_hash.slice(0, 8)}
              </Button>
              <Button
                type="link"
                size="small"
                icon={<ApartmentOutlined />}
                onClick={() => onJumpToGraph(defect.screen_id_hash!)}
                style={{ padding: "0 2px", height: "auto", fontSize: 12 }}
              >
                {t("defectsPanel.jumpToGraphBtn", { defaultValue: "На графе" })}
              </Button>
            </Space>
          ) : (
            resolvedScreenName && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t("defectsPanel.screenPrefix")}: {resolvedScreenName}
              </Typography.Text>
            )
          )}
          {defect.step_idx != null && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t("defectsPanel.stepNumber", { step: defect.step_idx })}
            </Typography.Text>
          )}
        </Space>
      }
      extra={
        <Space size={6} align="center">
          <Badge color={statusColor || "blue"} />
          <Select
            size="small"
            value={statusCode}
            loading={statusUpdating}
            disabled={statusUpdating}
            aria-label={`${t("defectsPanel.statusLabel", { defaultValue: "Статус" })}: ${defect.title}`}
            onChange={(value) => void onStatusChange(value).catch(() => {})}
            options={statusOptions.map(({ value, label }) => ({
              value,
              label,
            }))}
            style={{ minWidth: 168 }}
          />
        </Space>
      }
    >
      <div
        style={{
          display: "flex",
          gap: 16,
          alignItems: "flex-start",
          flexWrap: "wrap",
        }}
      >
        {shotUrl && (
          <Image
            src={shotUrl}
            alt={defect.screen_name ?? t("defectsPanel.screenshotAlt")}
            width={96}
            height={168}
            style={{
              objectFit: "cover",
              borderRadius: 6,
              border: `1px solid ${token.colorBorderSecondary}`,
              flexShrink: 0,
            }}
            preview
          />
        )}
        <div style={{ flex: 1, minWidth: 220 }}>
          <Typography.Title level={5} style={{ marginTop: 0 }}>
            <button type="button" className="mk-defect-open" onClick={()=>{setDraft(statusCode);setOpen(true)}}>{defect.title}</button>
          </Typography.Title>
          <Drawer rootClassName="mk-defect-detail" title={tr("Карточка дефекта","Defect details")} open={open} size="min(568px,100vw)" onClose={()=>setOpen(false)} footer={
           <Space wrap>
             <Button onClick={()=>setOpen(false)}>{tr("Отмена","Cancel")}</Button>
             <Button type="primary" disabled={draft===statusCode} loading={statusUpdating} onClick={()=>{void onStatusChange(draft).then(()=>setOpen(false)).catch(()=>{})}}>{tr("Сохранить","Save")}</Button>
           </Space>
          }>
           <h3>{defect.title}</h3>
           <p>{defect.description}</p>
           <dl className="mk-step-details-list">
             {resolvedScreenName&&<><dt>{tr("Экран","Screen")}</dt><dd>{resolvedScreenName}</dd></>}
             {field("steps")&&<><dt>{tr("Шаги воспроизведения","Steps to reproduce")}</dt><dd>{field("steps")}</dd></>}
             {field("expected")&&<><dt>{tr("Ожидалось","Expected")}</dt><dd>{field("expected")}</dd></>}
             {field("actual")&&<><dt>{tr("Фактически","Actual")}</dt><dd>{field("actual")}</dd></>}
           </dl>
           <label htmlFor={"mk-status-"+defect.id}>{tr("Статус","Status")}</label>
           <Select id={"mk-status-"+defect.id} options={statusOptions} value={draft} disabled={statusUpdating} onChange={setDraft}/>
          </Drawer>
          <Typography.Paragraph
            style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}
          >
            {defect.description}
          </Typography.Paragraph>
          {defect.external_ticket_id && (
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12, display: "block", marginTop: 6 }}
            >
              {t("defectsPanel.externalTicket", {
                id: defect.external_ticket_id,
              })}
            </Typography.Text>
          )}

          {hasLlm && (
            <Collapse
              ghost
              size="small"
              style={{ marginTop: 8 }}
              items={[
                {
                  key: "llm",
                  label: (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {t("defectsPanel.llmDetails")}
                    </Typography.Text>
                  ),
                  children: <LlmAnalysisView data={llm!} />,
                },
              ]}
            />
          )}
        </div>
      </div>
    </Card>
  );
}

function LlmAnalysisView({ data }: { data: Record<string, unknown> }) {
  const { t } = useTranslation();
  const { getActionName, formatAction } = useActionLabel();
  const entries = Object.entries(data).filter(
    ([, v]) => v != null && String(v).trim() !== "",
  );
  if (entries.length === 0) return null;
  return (
    <Descriptions
      size="small"
      column={1}
      bordered
      items={entries.map(([k, v]) => {
        let content: React.ReactNode;
        if (k === "action" && typeof v === "string") {
          content = getActionName(v);
        } else if (k === "element" && typeof v === "string") {
          content = formatAction(
            typeof data.action === "string" ? data.action : undefined,
            v,
          );
        } else if (typeof v === "object") {
          content = (
            <pre
              style={{
                margin: 0,
                fontSize: 11,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {JSON.stringify(v, null, 2)}
            </pre>
          );
        } else {
          content = (
            <span style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
              {String(v)}
            </span>
          );
        }
        return {
          key: k,
          label: t(`defectsPanel.fields.${k}`, { defaultValue: k }),
          children: content,
        };
      })}
    />
  );
}
