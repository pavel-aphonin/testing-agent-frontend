import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Select,
  Input,
  Skeleton,
  Space,
  Statistic,
  Tag,
  Typography,
  theme,
} from "antd";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  getRunDiff,
  getRunResults,
  listRuns,
  type DiffPriorityField,
  type RunDiffPayload,
} from "@/api/runs";
import { useActionLabel, useSystemDict } from "@/hooks/useSystemDictionaries";
import { listRunDefects } from "@/api/defects";
import { useRunCopy } from "./runs/RunDesign";
import type { Run } from "@/types";
import { humanizeAppDisplayName } from "@/utils/humanize";
import { useTagColorProps } from "@/utils/tagColor";


function resolveDiffPriority(
  p: DiffPriorityField,
  byCode: Map<string, { name: string; color?: string | null }>,
  noPriorityLabel: string,
): { label: string; color?: string | null } {
  if (!p) return { label: noPriorityLabel };
  if (typeof p === "object") {
    const dict = p.code ? byCode.get(p.code) : undefined;
    return {
      label: dict?.name || p.name || p.code || noPriorityLabel,
      color: dict?.color ?? p.color,
    };
  }
  const dict = byCode.get(p);
  return {
    label: dict?.name ?? p,
    color: dict?.color,
  };
}

function when(run: Run, locale: string, time = false) {
  return new Date(run.started_at ?? run.created_at).toLocaleString(locale, {
    day:"numeric",month:"long",...(time ? {hour:"2-digit",minute:"2-digit"} : {}),
  });
}

export function RunComparisonPicker({run,workspaceId,against,submit,cancel}:{
  run:Run;
  workspaceId?:string|null;
  against?:string;
  submit:(id:string)=>void;
  cancel:()=>void;
}) {
  const { t, i18n } = useTranslation();
  const tr=useRunCopy();
  const isEn = (i18n.resolvedLanguage || i18n.language).startsWith("en");
  const locale = isEn ? "en-US" : "ru-RU";
  const [draft, setDraft] = useState<string>();
  const statusesDict = useSystemDict("run-statuses");
  const candidatesQ = useQuery({
    queryKey: ["run-diff-candidates", workspaceId ?? "none"],
    queryFn: () => listRuns({ workspaceId: workspaceId ?? undefined, perPage: 50 }),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });
  const allowed = (candidatesQ.data?.items ?? []).filter(r => r.id!==run.id&&["completed","failed","cancelled"].includes(r.status));
  const same = run.bundle_id ? allowed.filter(r=>r.bundle_id===run.bundle_id) : [];
  const label=(r:Run)=>when(r,locale,true)+" · "+(r.title || humanizeAppDisplayName({bundleId:r.bundle_id,appFilePath:r.app_file_path,isEn}).title);
  const options=(same.length?same:allowed).map(r=>({
    value:r.id,
    label:label(r)+" · "+(statusesDict.byCode.get(r.status)?.name ?? t("runStatus."+r.status,{defaultValue:r.status})),
  }));
  const baseline=draft??options.find(o=>o.value===against)?.value??options[0]?.value;
  return (
    <div className="mk-compare-form">
     <label htmlFor="mk-compare-current">{tr("Текущий запуск","Current run")}</label>
     <Input id="mk-compare-current" value={label(run)} readOnly/>
     <label htmlFor="mk-compare-base">{t("runDiff.compareWith")}</label>
     <Select id="mk-compare-base" style={{width:"100%"}} value={baseline} onChange={setDraft}
       showSearch={{optionFilterProp:"label"}} placeholder={t("runDiff.selectPlaceholder")}
       notFoundContent={t("runDiff.noCompletedRuns")} loading={candidatesQ.isLoading} options={options}/>
     {candidatesQ.isError?<Alert type="error" title={tr("Не удалось загрузить запуски","Could not load runs")}
        action={<Button onClick={()=>void candidatesQ.refetch()}>{tr("Повторить","Retry")}</Button>}/>:
        !candidatesQ.isLoading&&!options.length?<p role="status">{t("runDiff.noCompletedRuns")}</p>:null}
     <footer><Button onClick={cancel}>{t("common.cancel")}</Button>
       <Button type="primary" disabled={!baseline||!options.some(o=>o.value===baseline)} onClick={()=>baseline&&submit(baseline)}>
         {t("runDiff.compareBtn")}
       </Button>
     </footer>
    </div>
  );
}

export function RunDiff({run,against,counts,screenNames,timeline,close}:{
  run:Run;
  against:string;
  counts:[number,number,number|undefined];
  screenNames:Map<string,string>;
  timeline:React.ReactNode;
  close:()=>void;
}){
 const tr=useRunCopy();
 const {i18n}=useTranslation();
 const locale=(i18n.resolvedLanguage || i18n.language).startsWith("en")?"en-US":"ru-RU";
 const [expanded,setExpanded]=useState(false);
 const prioritiesDict=useSystemDict("defect-priorities");
 // The diff endpoint deduplicates transitions. Totals must use the original
 // run records, including repeated actions, just like the overview.
 const base=useQuery({queryKey:["run-results",against],queryFn:()=>getRunResults(against),retry:1,staleTime:60_000});
 const defects=useQuery({queryKey:["run-defects",against],queryFn:()=>listRunDefects(against),retry:1,staleTime:15_000});
 const diff=useQuery({queryKey:["run-diff-compare",run.id,against],queryFn:()=>getRunDiff(run.id,against),enabled:expanded,staleTime:60_000});
 const captions=[tr("Экраны","Screens"),tr("Действия","Actions"),tr("Дефекты","Defects")];
 const before=[base.data?.screens.length,base.data?.edges.length,defects.data?.length];
 const sameDate=base.data && when(base.data.run,locale)===when(run,locale);
 const baseDate=base.data?when(base.data.run,locale,sameDate):tr("Базовый запуск","Baseline");
 return (
  <div className="mk-comparison">
   <header><h2>{tr("Сравнение с ","Compared with ")}{baseDate}</h2>{timeline}</header>
   {(base.isError||defects.isError)&&<Alert type="error" title={tr("Не удалось получить все показатели","Some metrics are unavailable")}
      action={<Button onClick={()=>{if(base.isError)void base.refetch();if(defects.isError)void defects.refetch()}}>{tr("Повторить","Retry")}</Button>}/>}
   {base.isLoading||defects.isLoading?<Skeleton active/>:
    <table aria-label={tr("Сравнение запусков","Run comparison")}>
     <thead><tr><th>{tr("Метрика","Metric")}</th><th>{baseDate}</th><th>{when(run,locale,sameDate)}</th><th>{tr("Изменение","Change")}</th></tr></thead>
     <tbody>{captions.map((name,i)=>{
        const old=before[i],current=counts[i];
        const delta=old==null||current==null?undefined:current-old;
        return <tr key={name}><th scope="row">{name}</th><td>{old??"—"}</td><td>{current??"—"}</td>
         <td>{delta==null?"—":delta>0?"+"+delta:delta}</td></tr>
     })}</tbody>
    </table>}
   <div className="mk-compare-actions">
    <Button type="link" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
      {expanded?tr("Скрыть подробности","Hide details"):tr("Подробные изменения","Show details")}
    </Button>
    <Button type="text" onClick={close}>{tr("Завершить сравнение","Close comparison")}</Button>
   </div>
   {expanded&&(diff.isError||diff.data?.error?<Alert type="error" title={diff.data?.error||tr("Сравнение недоступно","Comparison unavailable")}
      action={<Button onClick={()=>void diff.refetch()}>{tr("Повторить","Retry")}</Button>}/>:
      diff.data?<DiffView data={diff.data} prioritiesByCode={prioritiesDict.byCode} screenNames={screenNames}/>:<Skeleton active/>)}
  </div>
 );
}

function disambiguateScreenItems(
  items: { hash: string; name: string }[],
  untitledFallback: string,
): { hash: string; label: string }[] {
  const counts = new Map<string, number>();
  for (const sc of items) {
    const base = (sc.name || untitledFallback).trim();
    counts.set(base, (counts.get(base) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return items.map((sc) => {
    const base = (sc.name || untitledFallback).trim();
    if ((counts.get(base) ?? 0) > 1) {
      const idx = (seen.get(base) ?? 0) + 1;
      seen.set(base, idx);
      return {
        hash: sc.hash,
        label: `${base} · #${idx} [${sc.hash.slice(0, 6)}]`,
      };
    }
    return { hash: sc.hash, label: base };
  });
}

function DiffView({
  data,
  prioritiesByCode,
  screenNames,
}: {
  data: RunDiffPayload;
  prioritiesByCode: Map<string, { name: string; color?: string | null }>;
  screenNames?: Map<string, string>;
}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const { token } = theme.useToken();
  const { getActionName } = useActionLabel();
  const tagColorProps = useTagColorProps();
  const [screenFilter, setScreenFilter] = useState<string | undefined>();
  const s = data.summary;
  const untitled = t("runProgress.untitledScreen");

  const addedDisambiguated = useMemo(
    () => disambiguateScreenItems(data.screens_added, untitled),
    [data.screens_added, untitled],
  );
  const removedDisambiguated = useMemo(
    () => disambiguateScreenItems(data.screens_removed, untitled),
    [data.screens_removed, untitled],
  );

  const combinedScreenMap = useMemo(() => {
    const m = new Map<string, string>();
    if (screenNames) {
      for (const [h, name] of screenNames) {
        m.set(h, name);
      }
    }
    for (const item of addedDisambiguated) {
      if (!m.has(item.hash)) m.set(item.hash, item.label);
    }
    for (const item of removedDisambiguated) {
      if (!m.has(item.hash)) m.set(item.hash, item.label);
    }
    return m;
  }, [screenNames, addedDisambiguated, removedDisambiguated]);

  const screenDropdownOptions = useMemo(() => {
    const entries = new Map<string, string>();
    for (const item of addedDisambiguated) entries.set(item.hash, item.label);
    for (const item of removedDisambiguated)
      entries.set(item.hash, item.label);
    for (const e of data.edges_changed) {
      if (!entries.has(e.source_hash)) {
        entries.set(
          e.source_hash,
          combinedScreenMap.get(e.source_hash) ?? shortHash(e.source_hash),
        );
      }
      if (!entries.has(e.target_hash)) {
        entries.set(
          e.target_hash,
          combinedScreenMap.get(e.target_hash) ?? shortHash(e.target_hash),
        );
      }
    }
    const rawList = Array.from(entries.entries()).map(([hash, name]) => ({
      hash,
      name,
    }));
    return disambiguateScreenItems(rawList, untitled)
      .map((it) => ({ value: it.hash, label: it.label }))
      .sort((a, b) => a.label.localeCompare(b.label, isEn ? "en" : "ru"));
  }, [
    addedDisambiguated,
    removedDisambiguated,
    data.edges_changed,
    combinedScreenMap,
    untitled,
    isEn,
  ]);

  const formatScreen = (hash: string) =>
    combinedScreenMap.get(hash) ?? shortHash(hash);

  const renderDefectRow = (d: {
    priority: DiffPriorityField;
    title: string;
  }) => {
    const p = resolveDiffPriority(
      d.priority,
      prioritiesByCode,
      t("runDiff.noPriority"),
    );
    return (
      <Space size={6} wrap>
        <Tag {...tagColorProps(p.color ?? "default", { margin: 0 })}>
          {p.label}
        </Tag>
        <span>{d.title}</span>
      </Space>
    );
  };

  const visibleAdded = screenFilter
    ? addedDisambiguated.filter((sc) => sc.hash === screenFilter)
    : addedDisambiguated;
  const visibleRemoved = screenFilter
    ? removedDisambiguated.filter((sc) => sc.hash === screenFilter)
    : removedDisambiguated;
  const visibleRegressions = data.edges_changed
    .filter((e) => e.old_success && !e.new_success)
    .filter(
      (e) =>
        !screenFilter ||
        e.source_hash === screenFilter ||
        e.target_hash === screenFilter,
    );

  return (
    <Space orientation="vertical" style={{ width: "100%" }} size="middle">
      <Card size="small">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: "12px 16px",
          }}
        >
          <Statistic
            title={t("runDiff.stats.screensAdded")}
            value={s.screens_added}
            styles={{ content: { color: token.colorSuccess } }}
          />
          <Statistic
            title={t("runDiff.stats.screensRemoved")}
            value={s.screens_removed}
            styles={{ content: { color: token.colorError } }}
          />
          <Statistic
            title={t("runDiff.stats.edgesAdded")}
            value={s.edges_added}
            styles={{ content: { color: token.colorSuccess } }}
          />
          <Statistic
            title={t("runDiff.stats.edgesRemoved")}
            value={s.edges_removed}
            styles={{ content: { color: token.colorError } }}
          />
          <Statistic
            title={t("runDiff.stats.regressions")}
            value={s.edges_changed}
            styles={{ content: { color: token.colorWarning } }}
          />
          <Statistic
            title={t("runDiff.stats.defectsNew")}
            value={s.defects_new}
            styles={{ content: { color: token.colorError } }}
          />
          <Statistic
            title={t("runDiff.stats.defectsResolved")}
            value={s.defects_resolved}
            styles={{ content: { color: token.colorSuccess } }}
          />
          <Statistic
            title={t("runDiff.stats.defectsPersisted")}
            value={s.defects_persisted}
          />
        </div>
      </Card>

      {screenDropdownOptions.length > 1 && (
        <Space wrap>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t("runDiff.filterByScreen")}
          </Typography.Text>
          <Select
            allowClear
            size="small"
            style={{ minWidth: 260 }}
            aria-label={t("runDiff.filterByScreen")}
            placeholder={t("runDiff.allAffectedScreens")}
            value={screenFilter}
            onChange={setScreenFilter}
            options={screenDropdownOptions}
            showSearch={{ optionFilterProp: "label" }}
          />
        </Space>
      )}

      <DiffSection
        title={t("runDiff.sections.screensAdded")}
        tone="green"
        items={visibleAdded.map((sc) => sc.label)}
      />
      <DiffSection
        title={t("runDiff.sections.screensRemoved")}
        tone="red"
        items={visibleRemoved.map((sc) => sc.label)}
      />
      {visibleRegressions.length > 0 && (
        <DiffSection
          title={t("runDiff.sections.edgeRegressions")}
          tone="orange"
          items={visibleRegressions.map(
            (e) =>
              `${formatScreen(e.source_hash)} → ${formatScreen(e.target_hash)} (${getActionName(e.action_type)})`,
          )}
        />
      )}
      <DiffSection
        title={t("runDiff.sections.defectsNew")}
        tone="red"
        items={data.defects_new.map(renderDefectRow)}
      />
      <DiffSection
        title={t("runDiff.sections.defectsResolved")}
        tone="green"
        items={data.defects_resolved.map(renderDefectRow)}
      />
      {data.defects_persisted.length > 0 && (
        <DiffSection
          title={t("runDiff.sections.defectsPersisted")}
          tone="default"
          items={data.defects_persisted.map(renderDefectRow)}
        />
      )}
    </Space>
  );
}

function DiffSection({
  title,
  tone,
  items,
}: {
  title: string;
  tone: "green" | "red" | "orange" | "default";
  items: React.ReactNode[];
}) {
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  if (items.length === 0) return null;
  const toneColor = tone === "default" ? undefined : tone;
  return (
    <Card
      size="small"
      title={
        <Space>
          <Tag {...tagColorProps(toneColor, { margin: 0 })}>{items.length}</Tag>
          {title}
        </Space>
      }
      styles={{ body: { padding: "4px 12px" } }}
    >
      <div role="list" aria-label={title}>
        {items.map((item, idx) => (
          <div
            key={idx}
            role="listitem"
            style={{
              padding: "8px 0",
              fontSize: 13,
              borderBottom:
                idx < items.length - 1
                  ? `1px solid ${token.colorSplit}`
                  : undefined,
            }}
          >
            {item}
          </div>
        ))}
      </div>
    </Card>
  );
}

function shortHash(h: string): string {
  return h.slice(0, 8);
}
