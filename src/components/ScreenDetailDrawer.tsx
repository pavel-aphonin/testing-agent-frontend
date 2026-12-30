import { LeftOutlined, RightOutlined, SearchOutlined, PlayCircleOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Modal,
  Input,
  Pagination,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useRunCopy } from "./runs/RunDesign";
import { apiClient } from "@/api/client";
import { getScreenElements, type ScreenElement } from "@/api/runs";
import { useActionLabel } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { RunEdgeSummary } from "@/types";
import { useTagColorProps } from "@/utils/tagColor";

interface Props {
  open: boolean;
  runId: string | undefined;
  screenHash: string | null;
  edges?: RunEdgeSummary[];
  screenNames?: Map<string, string>;
  visits?: number;
  onStartFromScreen?: (screenHash: string) => void;
  onClose: () => void;
  onGraph?:()=>void;
  onMissing?:(hash:string)=>void;
}

function normalizeActionDetail(
  actionType: string,
  details: Record<string, unknown> | null,
): unknown {
  if (!details) return undefined;
  const code = (actionType ?? "").trim().toLowerCase();
  const el =
    (typeof details.label === "string" && details.label.trim()) ||
    (typeof details.element_label === "string" && details.element_label.trim()) ||
    (typeof details.element === "string" && details.element.trim()) ||
    (typeof details.target_label === "string" && details.target_label.trim()) ||
    (typeof details.target_test_id === "string" && details.target_test_id.trim()) ||
    (typeof details.target === "string" && details.target.trim()) ||
    "";
  const val =
    (typeof details.value === "string" && details.value.trim()) ||
    (typeof details.input_text === "string" && details.input_text.trim()) ||
    (typeof details.text === "string" && details.text.trim()) ||
    "";
  if ((code === "input" || code === "type") && val) {
    return { ...details, label: val };
  }
  return { ...details, label: el || val };
}

function cleanElementType(rawType: unknown): string {
  const str = String(rawType ?? "—");
  return str.replace(/^XCUIElementType/, "");
}

export function ScreenDetailDrawer({
  open,
  runId,
  screenHash,
  edges,
  screenNames,
  visits,
  onStartFromScreen,
  onGraph,
  onMissing,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const tr = useRunCopy();
  const user = useAuthStore((s) => s.user);
  const canCreateRun = Boolean(
    user?.is_superuser ||
      (user?.permissions ? user.permissions.includes("runs.create") : user?.role === "admin"),
  );
  const [expanded,setExpanded] = useState(false);
  useEffect(() => { setExpanded(false) }, [runId,screenHash,open]);
  const enabled = open && Boolean(runId) && Boolean(screenHash);
  const elementsQ = useQuery({
    queryKey: ["screen-elements", runId, screenHash],
    queryFn: () => getScreenElements(runId!, screenHash!),
    enabled,
    staleTime: Infinity,
  });

  const title =
    (screenHash && screenNames?.get(screenHash)) ??
    elementsQ.data?.name ??
    (screenHash
      ? t("screenDrawer.screenWithHash", { hash: screenHash.slice(0, 8) })
      : t("screenDrawer.screenFallback"));

  return (
    <Drawer
      open={open}
      onClose={onClose}
      rootClassName={expanded ? "mk-screen-detail mk-screen-hidden" : "mk-screen-detail"}
      keyboard={!expanded}
      size="min(486px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
      }}
      destroyOnHidden
      title={tr("Узел графа","Graph node")}
    >
      {!screenHash || !runId ? (
        <Empty
          description={t("screenDrawer.noScreenSelected")}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : elementsQ.isLoading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : elementsQ.isError ? (
        <Alert
          type="error"
          showIcon
          title={t("screenDrawer.loadFailed")}
          description={String((elementsQ.error as Error)?.message ?? "")}
        />
      ) : (
        <ScreenBody
          key={runId+screenHash}
          visits={visits}
          enlarged={expanded} setEnlarged={setExpanded}
          title={title||screenHash}
          onGraph={onGraph}
          onMissing={onMissing}
          start={canCreateRun && onStartFromScreen ? ()=>{onClose();onStartFromScreen(screenHash)} : undefined}
          runId={runId}
          screenHash={screenHash}
          screenshotPath={elementsQ.data?.screenshot_path ?? null}
          elements={elementsQ.data?.elements ?? []}
          edges={edges}
          screenNames={screenNames}
        />
      )}
    </Drawer>
  );
}

function ScreenshotViewer({ src, title }: { src: string; title: string }) {
  const tr = useRunCopy();
  const [nativeSize, setNativeSize] = useState(false);
  const label = nativeSize
    ? tr("Вписать снимок в окно", "Fit screenshot to window")
    : tr("Показать в исходном размере", "View at original size");

  return (
    <div className={nativeSize ? "mk-shot-viewport is-native" : "mk-shot-viewport"}>
      <button
        type="button"
        title={label}
        aria-label={label}
        onClick={() => setNativeSize((value) => !value)}
      >
        <img src={src} alt={title} />
      </button>
    </div>
  );
}

function ScreenBody({
  title, start, runId, onGraph, onMissing, visits, enlarged, setEnlarged,
  screenHash,
  screenshotPath,
  elements,
  edges,
  screenNames,
}: {
  visits?: number; enlarged: boolean; setEnlarged: (show:boolean)=>void;
  title: string; start?:()=>void;onGraph?:()=>void;onMissing?:(hash:string)=>void;
  runId: string;
  screenHash: string;
  screenshotPath: string | null;
  elements: ScreenElement[];
  edges?: RunEdgeSummary[];
  screenNames?: Map<string, string>;
}) {
  const { t } = useTranslation();
  const { formatAction } = useActionLabel();
  const tagColorProps = useTagColorProps();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string | undefined>();

  const [page, setPage] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const [atStart,setAtStart] = useState(true);
  const [atEnd,setAtEnd] = useState(false);
  function measure() {
    const el = viewport.current;
    if (!el) return;
    setAtStart(el.scrollLeft < 1);
    setAtEnd(el.scrollWidth - el.scrollLeft <= el.clientWidth + 1);
  }
  function scrollColumns(direction: number) {
    const el = viewport.current;
    if (el) el.scrollBy({left: direction * el.clientWidth * 0.8});
  }
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  const types = useMemo(() => {
    const s = new Set<string>();
    for (const el of elements) if (el.type) s.add(String(el.type));
    return Array.from(s).sort();
  }, [elements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return elements.filter((el) => {
      if (typeFilter && el.type !== typeFilter) return false;
      if (q) {
        const haystack = [
          el.label,
          el.value,
          el.test_id,
          el.identifier,
          el.type,
        ]
          .filter((x) => x != null)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [elements, search, typeFilter]);

  const outgoingEdges = useMemo(() => {
    if (!edges) return [];
    return edges
      .filter((e) => e.source_screen_hash === screenHash)
      .slice(0, 8);
  }, [edges, screenHash]);

  const screenshotApiPath =
    screenshotPath && runId && screenHash
      ? `/api/runs/${runId}/screens/${screenHash}/screenshot`
      : null;
  const tr=useRunCopy()

  const [loading,setLoading]=useState(!!screenshotApiPath)
  const [retry,reload]=useState(0)
  const [screenshotSrc, setScreenshotSrc] = useState<string | null>(null);
  useEffect(() => {
    setLoading(!!screenshotApiPath);setScreenshotSrc(null);
    if (!screenshotApiPath) {
      setScreenshotSrc(null);
      return;
    }
    const abort=new AbortController();
    let cancelled = false;
    let createdUrl: string | null = null;
    apiClient
      .get(screenshotApiPath, { responseType: "blob",signal:abort.signal })
      .then((res) => {
        if (!cancelled) {
          if(!res.data?.size){onMissing?.(screenHash);return}
          createdUrl = URL.createObjectURL(res.data as Blob);
          setScreenshotSrc(createdUrl);
        }
      })
      .catch(() => {
        if (!cancelled){setScreenshotSrc(null);onMissing?.(screenHash)}
      }).finally(()=>{if(!cancelled)setLoading(false)});
    return () => {
      cancelled = true;abort.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [screenshotApiPath,retry,onMissing,screenHash]);

  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      {screenshotSrc ? (
        <button type="button" className="mk-detail-shot" onClick={()=>setEnlarged(true)}>
          <img src={screenshotSrc} alt={title} onError={()=>{setEnlarged(false);setScreenshotSrc(null);onMissing?.(screenHash)}}/>
        </button>
      ) : loading ? <Skeleton active/> : (
        <section className="mk-shot-missing" role="status">
          <h3>{tr("Снимок недоступен","Screenshot unavailable")}</h3>
          {screenshotApiPath?<Button onClick={()=>reload(n=>n+1)}>{tr("Повторить","Retry")}</Button>:t("screenDrawer.screenshotNotSaved")}
        </section>
      )}
      <Typography.Title level={4}>{title}</Typography.Title>
      <Typography.Text type="secondary">{visits != null && <>{tr("Посещения","Visits")} · {visits}　/　</>}{tr("Исходящие переходы","Outgoing transitions")} · {outgoingEdges.length}</Typography.Text>
      {screenshotSrc&&<Button block onClick={()=>setEnlarged(true)}>{tr("Открыть снимок","Open screenshot")}</Button>}
      {start&&<Button block type="primary" icon={<PlayCircleOutlined/>} onClick={start}>{tr("Начать отсюда","Start here")}</Button>}
      <Modal title={title} open={enlarged} width={610} centered className="mk-shot-viewer" rootClassName="mk-shot-overlay" destroyOnHidden onCancel={()=>setEnlarged(false)}
        footer={<Button onClick={()=>{setEnlarged(false);onGraph?.()}}>{onGraph?tr("К графу","View graph"):tr("Действия","Actions")}</Button>}>
        {screenshotSrc && <ScreenshotViewer src={screenshotSrc} title={title} />}
      </Modal>
      {outgoingEdges.length > 0 && (
        <details>
          <summary style={{cursor:"pointer",paddingBlock:8}}>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 13 }}
          >
            {t("screenDrawer.executedActions", { count: outgoingEdges.length })}
          </Typography.Text></summary>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {outgoingEdges.map((edge) => {
              const actionDesc = formatAction(
                edge.action_type,
                normalizeActionDetail(edge.action_type, edge.action_details_json),
              );
              const targetName =
                edge.target_screen_hash !== screenHash
                  ? screenNames?.get(edge.target_screen_hash) ??
                    edge.target_screen_hash.slice(0, 8)
                  : null;
              const label = targetName
                ? `${actionDesc} → ${targetName}`
                : actionDesc;
              return (
                <Tooltip
                  key={edge.id}
                  title={t("screenDrawer.stepTooltip", {
                    step: edge.step_idx,
                    label,
                  })}
                >
                  <Tag
                    {...tagColorProps(edge.success ? "blue" : "red", {
                      margin: 0,
                      display: "inline-block",
                      maxWidth: "100%",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      verticalAlign: "bottom",
                    })}
                  >
                    #{edge.step_idx} · {label}
                  </Tag>
                </Tooltip>
              );
            })}
          </div>
        </details>
      )}

      <div className="mk-element-filters">
        <Input
          prefix={<SearchOutlined aria-hidden />}
          placeholder={tr("Поиск элементов", "Search elements")}
          aria-label={t("screenDrawer.searchAria")}
          allowClear
          value={search}
          onChange={(e) => {setSearch(e.target.value);setPage(1)}}
        />
        <Select
          allowClear
          placeholder={t("screenDrawer.allTypes")}
          aria-label={t("screenDrawer.typeFilterAria")}
          value={typeFilter}
          onChange={v=>{setTypeFilter(v);setPage(1)}}
          options={types.map((tp) => ({
            value: tp,
            label: cleanElementType(tp),
          }))}
        />
      </div>
      <div className="mk-element-navigation">
        <Typography.Text type="secondary" role="status">
          {t("screenDrawer.countOfTotal", {
            shown: filtered.length,
            total: elements.length,
          })}
        </Typography.Text>
        <Space size={8}>
          <Button aria-label={tr("Прокрутить таблицу влево","Scroll table left")} icon={<LeftOutlined/>}
            disabled={atStart} onClick={()=>scrollColumns(-1)}/>
          <Button aria-label={tr("Прокрутить таблицу вправо","Scroll table right")} icon={<RightOutlined/>}
            disabled={atEnd} onClick={()=>scrollColumns(1)}/>
        </Space>
      </div>
      <div className="mk-element-scroll" role="region" tabIndex={0} ref={viewport}
        aria-label={tr("Элементы экрана","Screen elements")} onScroll={measure}
        onKeyDown={e=>{
          if(e.target!==e.currentTarget || !["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
          e.preventDefault();
          if(e.key==="Home"||e.key==="End")e.currentTarget.scrollLeft=e.key==="Home"?0:e.currentTarget.scrollWidth;
          else scrollColumns(e.key==="ArrowLeft"?-1:1);
        }}>
      <Table
        size="small"
        tableLayout="fixed"
        rowKey={(r, i) => `${r.test_id ?? r.identifier ?? r.label ?? "_"}-${i}`}
        dataSource={filtered.slice((page-1)*50,page*50)}
        pagination={false}
        columns={[
          {
            title: t("screenDrawer.cols.type"),
            dataIndex: "type",
            width: 140,
            ellipsis: { showTitle: true },
            render: (v) => {
              const raw = String(v ?? "—");
              const short = cleanElementType(raw);
              return (
                <Tooltip title={raw}>
                  <Tag
                    style={{
                      margin: 0,
                      maxWidth: "100%",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      verticalAlign: "bottom",
                    }}
                  >
                    {short}
                  </Tag>
                </Tooltip>
              );
            },
          },
          {
            title: t("screenDrawer.cols.label"),
            dataIndex: "label",
            width: 232,
            ellipsis: { showTitle: true },
            render: (v) =>
              v ? (
                <Typography.Text
                  ellipsis={{ tooltip: String(v) }}
                  style={{
                    display: "block",
                    maxWidth: "100%",
                  }}
                >
                  {String(v)}
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              ),
          },
          {
            title: t("screenDrawer.cols.value"),
            dataIndex: "value",
            width: 164,
            ellipsis: { showTitle: true },
            render: (v) =>
              v ? (
                <Tooltip title={String(v)}>
                  <Tag
                    style={{
                      margin: 0,
                      maxWidth: "100%",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontFamily: "monospace",
                      fontSize: 11,
                      verticalAlign: "bottom",
                    }}
                  >
                    {String(v)}
                  </Tag>
                </Tooltip>
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              ),
          },
          {
            title: t("screenDrawer.cols.elementId"),
            key: "element_id",
            width: 248,
            ellipsis: { showTitle: true },
            render: (_, r) => {
              const id = r.test_id ?? r.identifier;
              const val = id ? String(id) : "";
              return val ? (
                <Typography.Text
                  code
                  ellipsis={{ tooltip: val }}
                  style={{
                    maxWidth: "100%",
                    display: "block",
                  }}
                >
                  {val}
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              );
            },
          },
        ]}
      />
      </div>
      {filtered.length > 50 && <Pagination simple current={page} onChange={setPage}
        pageSize={50} showSizeChanger={false} total={filtered.length}/>}
    </Space>
  );
}
