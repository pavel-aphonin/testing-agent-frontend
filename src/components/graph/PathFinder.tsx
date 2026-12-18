import {
  ArrowRightOutlined,
  NodeIndexOutlined,
  PlayCircleOutlined,
} from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  theme,
} from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { replayPath } from "@/api/runs";
import { EmptyState } from "@/components/EmptyState";
import { useActionLabel } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { RunEdgeSummary, RunScreenSummary } from "@/types";
import { notify } from "@/utils/notify";

import {
  buildDisambiguatedScreenNames,
  normalizeGraphActionDetail,
} from "./GraphReactFlow";

interface Props {
  screens: RunScreenSummary[];
  edges: RunEdgeSummary[];
  /** PER-40: when provided and user has `runs.create`, enables the "Replay" button. */
  runId?: string;
}

function normHash(raw: string | null | undefined): string {
  return (raw ?? "").trim();
}

function formatTransitionsCount(n: number, isEn: boolean): string {
  const abs = Math.abs(n);
  if (isEn) {
    return `${n} ${abs === 1 ? "transition" : "transitions"}:`;
  }
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} переход:`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${n} перехода:`;
  }
  return `${n} переходов:`;
}

export function PathFinder({ screens, edges, runId }: Props) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const untitledFallback = t("runProgress.untitledScreen", {
    defaultValue: isEn ? "Untitled" : "Без названия",
  });

  const user = useAuthStore((s) => s.user);
  const canCreateRun = Boolean(
    user?.is_superuser ||
      (user?.permissions ? user.permissions.includes("runs.create") : user?.role === "admin"),
  );

  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [replayModalOpen, setReplayModalOpen] = useState(false);
  const [continueAfter, setContinueAfter] = useState(false);
  const nav = useNavigate();
  const qc = useQueryClient();
  const { token } = theme.useToken();

  const normBaseName = (raw: string | null | undefined): string =>
    (raw || untitledFallback).trim() || untitledFallback;

  const replayM = useMutation({
    mutationFn: ({
      edgeIds,
      continueAfterReplay,
    }: {
      edgeIds: number[];
      continueAfterReplay: boolean;
    }) =>
      replayPath(runId!, {
        edge_ids: edgeIds,
        continue_after_replay: continueAfterReplay,
      }),
    onSuccess: (created) => {
      notify.success(t("pathFinder.replayCreated"));
      qc.invalidateQueries({ queryKey: ["runs"] });
      setReplayModalOpen(false);
      nav(`/runs/${created.id}/progress`);
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const screenByHash = useMemo(() => {
    const m = new Map<string, RunScreenSummary>();
    for (const s of screens) {
      m.set(normHash(s.screen_id_hash), s);
    }
    return m;
  }, [screens]);

  const hashesByBaseName = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of screens) {
      const key = (s.name || untitledFallback).trim() || untitledFallback;
      const h = normHash(s.screen_id_hash);
      if (!h) continue;
      const arr = m.get(key) ?? [];
      arr.push(h);
      m.set(key, arr);
    }
    return m;
  }, [screens, untitledFallback]);

  const adjacency = useMemo(() => {
    const tier1 = new Map<string, { target: string; edge: RunEdgeSummary }[]>();
    const tier2 = new Map<string, { target: string; edge: RunEdgeSummary }[]>();
    const tier3 = new Map<string, { target: string; edge: RunEdgeSummary }[]>();

    const push = (
      bucket: Map<string, { target: string; edge: RunEdgeSummary }[]>,
      src: string,
      tgt: string,
      edge: RunEdgeSummary,
    ) => {
      if (!src || !tgt || src === tgt) return;
      const list = bucket.get(src) ?? [];
      if (!list.some((item) => item.target === tgt)) {
        list.push({ target: tgt, edge });
        bucket.set(src, list);
      }
    };

    const sortedEdges = [...edges].sort(
      (a, b) => a.step_idx - b.step_idx || a.id - b.id,
    );

    for (const e of sortedEdges) {
      const src = normHash(
        e.source_screen_hash ??
          (e as unknown as { from_fingerprint?: string }).from_fingerprint,
      );
      const tgt = normHash(
        e.target_screen_hash ??
          (e as unknown as { to_fingerprint?: string }).to_fingerprint,
      );
      if (!src || !tgt || src === tgt) continue;
      if (e.success) {
        push(tier1, src, tgt, e);
      } else {
        push(tier2, src, tgt, e);
      }
    }

    for (let i = 0; i < sortedEdges.length - 1; i++) {
      const cur = sortedEdges[i]!;
      const next = sortedEdges[i + 1]!;
      const curSrc = normHash(cur.source_screen_hash);
      const curTgt = normHash(cur.target_screen_hash) || curSrc;
      const nextSrc = normHash(next.source_screen_hash);
      if (nextSrc && curTgt && nextSrc !== curTgt) {
        push(tier3, curTgt, nextSrc, cur);
      }
      if (nextSrc && curSrc && nextSrc !== curSrc) {
        push(tier3, curSrc, nextSrc, cur);
      }
    }

    const combined = new Map<string, { target: string; edge: RunEdgeSummary }[]>();
    for (const bucket of [tier1, tier2, tier3]) {
      for (const [src, items] of bucket) {
        const list = combined.get(src) ?? [];
        for (const it of items) {
          if (!list.some((existing) => existing.target === it.target)) {
            list.push(it);
          }
        }
        combined.set(src, list);
      }
    }
    return combined;
  }, [edges]);

  const path = useMemo(() => {
    if (!from || !to || from === to) return null;
    const exact = bfs([from], new Set([to]), adjacency);
    if (exact !== null) return exact;

    const fromScreen = screenByHash.get(from);
    const toScreen = screenByHash.get(to);
    const fromKey = fromScreen
      ? (fromScreen.name || untitledFallback).trim() || untitledFallback
      : "";
    const toKey = toScreen
      ? (toScreen.name || untitledFallback).trim() || untitledFallback
      : "";
    const startCandidates = fromScreen
      ? [
          from,
          ...(hashesByBaseName.get(fromKey) ?? []).filter((h) => h !== from),
        ]
      : [from];
    const endCandidates = new Set<string>(
      toScreen ? [to, ...(hashesByBaseName.get(toKey) ?? [])] : [to],
    );
    return bfs(startCandidates, endCandidates, adjacency);
  }, [from, to, adjacency, screenByHash, hashesByBaseName, untitledFallback]);

  const displayNames = useMemo(
    () =>
      buildDisambiguatedScreenNames(screens, {
        untitledFallback,
        variantPrefix: t("runProgress.variantPrefix", { defaultValue: "#" }),
      }),
    [screens, untitledFallback, t],
  );

  const screenOptions = useMemo(
    () =>
      [...screens]
        .map((s) => {
          const h = normHash(s.screen_id_hash);
          const base = normBaseName(s.name);
          const hasDups = (hashesByBaseName.get(base)?.length ?? 0) > 1;
          const disambig = displayNames.get(h) ?? base;
          return {
            value: h,
            label: hasDups ? `${disambig} [${h.slice(0, 6)}]` : disambig,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label, isEn ? "en" : "ru")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screens, displayNames, hashesByBaseName, isEn, untitledFallback],
  );

  const fromDisplayName = from
    ? displayNames.get(from) ?? screenByHash.get(from)?.name ?? from.slice(0, 8)
    : "";
  const toDisplayName = to
    ? displayNames.get(to) ?? screenByHash.get(to)?.name ?? to.slice(0, 8)
    : "";

  return (
    <Card
      size="small"
      title={
        <Space size={6}>
          <NodeIndexOutlined />
          <span>{t("pathFinder.title")}</span>
        </Space>
      }
    >
      <Space style={{ marginBottom: 12, width: "100%" }} wrap>
        <Select
          placeholder={t("pathFinder.fromPlaceholder")}
          aria-label={t("pathFinder.fromAria")}
          value={from}
          onChange={setFrom}
          options={screenOptions}
          style={{ minWidth: 220 }}
          showSearch={{ optionFilterProp: "label" }}
          allowClear
        />
        <ArrowRightOutlined style={{ color: token.colorTextTertiary }} />
        <Select
          placeholder={t("pathFinder.toPlaceholder")}
          aria-label={t("pathFinder.toAria")}
          value={to}
          onChange={setTo}
          options={screenOptions}
          style={{ minWidth: 220 }}
          showSearch={{ optionFilterProp: "label" }}
          allowClear
        />
        {(from || to) && (
          <Button
            onClick={() => {
              setFrom(undefined);
              setTo(undefined);
            }}
          >
            {t("pathFinder.resetBtn")}
          </Button>
        )}
      </Space>

      {!from || !to ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t("pathFinder.selectHint")}
        </Typography.Text>
      ) : from === to ? (
        <Alert type="info" showIcon title={t("pathFinder.sameScreenAlert")} />
      ) : path === null || path.length === 0 ? (
        <EmptyState
          compact
          title={t("pathFinder.noPathTitle")}
          description={t("pathFinder.noPathDesc", {
            from: fromDisplayName,
            to: toDisplayName,
          })}
        />
      ) : (
        <>
          <PathView
            path={path}
            isEn={isEn}
            screenByHash={screenByHash}
            displayNames={displayNames}
          />
          {runId && canCreateRun && path.length > 0 && (
            <div style={{ marginTop: 12, textAlign: "right" }}>
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={() => setReplayModalOpen(true)}
                loading={replayM.isPending}
              >
                {t("pathFinder.replayBtn")}
              </Button>
            </div>
          )}
        </>
      )}

      <Modal
        open={replayModalOpen}
        title={t("pathFinder.modalTitle")}
        width="min(520px, calc(100vw - 24px))"
        onCancel={() => setReplayModalOpen(false)}
        onOk={() => {
          if (!path) return;
          replayM.mutate({
            edgeIds: path.map((p) => p.edge.id),
            continueAfterReplay: continueAfter,
          });
        }}
        okText={t("pathFinder.modalStartBtn")}
        cancelText={t("common.cancel")}
        confirmLoading={replayM.isPending}
        destroyOnHidden
      >
        <Typography.Paragraph>
          {t("pathFinder.modalBody", { count: path?.length ?? 0 })}
        </Typography.Paragraph>
        <Checkbox
          checked={continueAfter}
          onChange={(e) => setContinueAfter(e.target.checked)}
        >
          {t("pathFinder.continueAfterCheckbox")}
        </Checkbox>
        <Typography.Paragraph
          type="secondary"
          style={{ fontSize: 12, marginTop: 8 }}
        >
          {t("pathFinder.continueAfterHint")}
        </Typography.Paragraph>
      </Modal>
    </Card>
  );
}

interface PathStep {
  source_hash: string;
  target_hash: string;
  edge: RunEdgeSummary;
}

function PathView({
  path,
  isEn,
  screenByHash,
  displayNames,
}: {
  path: PathStep[];
  isEn: boolean;
  screenByHash: Map<string, RunScreenSummary>;
  displayNames: Map<string, string>;
}) {
  const { formatAction } = useActionLabel();
  return (
    <div>
      <Typography.Text
        type="secondary"
        style={{ fontSize: 12, display: "block", marginBottom: 8 }}
      >
        {formatTransitionsCount(path.length, isEn)}
      </Typography.Text>
      <ol style={{ paddingLeft: 24, margin: 0 }}>
        {path.map((step, i) => {
          const srcName =
            displayNames.get(step.source_hash) ??
            screenByHash.get(step.source_hash)?.name ??
            step.source_hash.slice(0, 8);
          const tgtName =
            displayNames.get(step.target_hash) ??
            screenByHash.get(step.target_hash)?.name ??
            step.target_hash.slice(0, 8);
          const formattedAction = formatAction(
            step.edge.action_type,
            normalizeGraphActionDetail(step.edge),
          );
          return (
            <li key={i} style={{ marginBottom: 6, fontSize: 13 }}>
              <Typography.Text strong>{srcName}</Typography.Text>{" "}
              <Tag style={{ margin: "0 4px" }}>{formattedAction}</Tag>
              {" → "}
              <Typography.Text>{tgtName}</Typography.Text>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function bfs(
  starts: string[],
  ends: ReadonlySet<string>,
  adjacency: Map<string, { target: string; edge: RunEdgeSummary }[]>,
): PathStep[] | null {
  const visited = new Set<string>();
  const queue: { node: string; path: PathStep[] }[] = [];

  for (const s of starts) {
    if (!s || visited.has(s)) continue;
    visited.add(s);
    queue.push({ node: s, path: [] });
  }

  while (queue.length > 0) {
    const { node, path } = queue.shift()!;
    const outEdges = adjacency.get(node) ?? [];
    for (const { target, edge } of outEdges) {
      if (visited.has(target)) continue;
      const nextPath = [
        ...path,
        { source_hash: node, target_hash: target, edge },
      ];
      if (ends.has(target)) return nextPath;
      visited.add(target);
      queue.push({ node: target, path: nextPath });
    }
  }

  return null;
}
