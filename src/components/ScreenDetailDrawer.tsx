import { PlayCircleOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Image,
  Input,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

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
  onStartFromScreen?: (screenHash: string) => void;
  onClose: () => void;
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
  onStartFromScreen,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const canCreateRun = Boolean(
    user?.is_superuser ||
      (user?.permissions ? user.permissions.includes("runs.create") : user?.role === "admin"),
  );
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
      size="min(740px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: { overflowX: "hidden", maxWidth: "100%", boxSizing: "border-box" },
      }}
      destroyOnHidden
      title={
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
            maxWidth: "100%",
            marginRight: 12,
          }}
        >
          <Tooltip title={title}>
            <span
              title={title}
              style={{
                minWidth: 0,
                flex: 1,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontWeight: 600,
              }}
            >
              {title}
            </span>
          </Tooltip>
          {screenHash && (
            <Tooltip title={screenHash}>
              <Tag
                style={{
                  margin: 0,
                  fontSize: 11,
                  fontFamily: "monospace",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {screenHash.slice(0, 8)}
              </Tag>
            </Tooltip>
          )}
        </div>
      }
      extra={
        canCreateRun && onStartFromScreen && screenHash && runId ? (
          <Button
            type="primary"
            icon={<PlayCircleOutlined />}
            style={{ whiteSpace: "nowrap", flexShrink: 0 }}
            onClick={() => {
              const target = screenHash;
              onClose();
              onStartFromScreen(target);
            }}
          >
            {t("screenDrawer.startFromHere")}
          </Button>
        ) : undefined
      }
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

function ScreenBody({
  runId,
  screenHash,
  screenshotPath,
  elements,
  edges,
  screenNames,
}: {
  runId: string;
  screenHash: string;
  screenshotPath: string | null;
  elements: ScreenElement[];
  edges?: RunEdgeSummary[];
  screenNames?: Map<string, string>;
}) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const { formatAction } = useActionLabel();
  const tagColorProps = useTagColorProps();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string | undefined>();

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
  const [screenshotSrc, setScreenshotSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!screenshotApiPath) {
      setScreenshotSrc(null);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    apiClient
      .get(screenshotApiPath, { responseType: "blob" })
      .then((res) => {
        if (!cancelled) {
          createdUrl = URL.createObjectURL(res.data as Blob);
          setScreenshotSrc(createdUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setScreenshotSrc(null);
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [screenshotApiPath]);

  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      {screenshotSrc ? (
        <Image
          src={screenshotSrc}
          alt={screenNames?.get(screenHash) ?? screenHash}
          width="100%"
          style={{
            maxHeight: 360,
            objectFit: "contain",
            background: token.colorFillQuaternary,
            borderRadius: 6,
          }}
          preview
        />
      ) : (
        <div
          style={{
            height: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: token.colorFillQuaternary,
            borderRadius: 6,
            color: token.colorTextSecondary,
            fontSize: 13,
          }}
        >
          {t("screenDrawer.screenshotNotSaved")}
        </div>
      )}

      {outgoingEdges.length > 0 && (
        <div>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12, display: "block", marginBottom: 6 }}
          >
            {t("screenDrawer.executedActions", { count: outgoingEdges.length })}
          </Typography.Text>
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
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          width: "100%",
        }}
      >
        <Input.Search
          placeholder={t("screenDrawer.searchPlaceholder")}
          aria-label={t("screenDrawer.searchAria")}
          allowClear
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: 220 }}
        />
        <Select
          allowClear
          placeholder={t("screenDrawer.allTypes")}
          aria-label={t("screenDrawer.typeFilterAria")}
          style={{ width: 180 }}
          value={typeFilter}
          onChange={setTypeFilter}
          options={types.map((tp) => ({
            value: tp,
            label: cleanElementType(tp),
          }))}
        />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t("screenDrawer.countOfTotal", {
            shown: filtered.length,
            total: elements.length,
          })}
        </Typography.Text>
      </div>

      <Table
        size="small"
        tableLayout="fixed"
        rowKey={(r, i) => `${r.test_id ?? r.identifier ?? r.label ?? "_"}-${i}`}
        dataSource={filtered}
        pagination={filtered.length > 50 ? { pageSize: 50 } : false}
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
            width: "32%",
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
            width: 126,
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
    </Space>
  );
}
