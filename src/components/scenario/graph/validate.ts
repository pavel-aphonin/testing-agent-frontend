/**
 * Frontend graph validator (PER-84).
 *
 * Runs synchronously on each save attempt + lights up error pills in
 * the editor. Bilingual (RU / EN) via `i18next`.
 */

import type { TFunction } from "i18next";

import i18n from "@/i18n";

import type { GraphEdge, GraphNode, ScenarioGraphV2 } from "./types";

export type Severity = "error" | "warning";

export interface ValidationIssue {
  severity: Severity;
  /** ``node:<id>`` or ``edge:<id>`` or ``graph`` for global issues. */
  target: string;
  /** Localized human-friendly message surfaced directly in the UI. */
  message: string;
}

/** Walk the graph from start, return every reachable node id. */
function reachable(nodes: GraphNode[], edges: GraphEdge[]): Set<string> {
  const start = nodes.find((n) => n.type === "start");
  if (!start) return new Set();
  const out = new Map<string, string[]>();
  for (const e of edges) {
    const list = out.get(e.source) ?? [];
    list.push(e.target);
    out.set(e.source, list);
  }
  const seen = new Set<string>([start.id]);
  const queue: string[] = [start.id];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const target of out.get(id) ?? []) {
      if (!seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return seen;
}

/**
 * Detect every directed cycle in the graph that is NOT explicitly marked
 * with ``data.loop = true``.
 */
function findUnmarkedCycleNodes(
  nodes: GraphNode[],
  edges: GraphEdge[],
): Set<string> {
  const ids = nodes.map((n) => n.id);
  const out = new Map<string, string[]>();
  for (const e of edges) {
    if (e.data?.loop) continue;
    const list = out.get(e.source) ?? [];
    list.push(e.target);
    out.set(e.source, list);
  }

  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let counter = 0;
  const offending = new Set<string>();

  const strongconnect = (v: string): void => {
    index.set(v, counter);
    low.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);
    for (const w of out.get(v) ?? []) {
      if (!index.has(w)) {
        strongconnect(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
      }
    }
    if (low.get(v) === index.get(v)) {
      const component: string[] = [];
      let w: string | undefined;
      do {
        w = stack.pop();
        if (w !== undefined) {
          onStack.delete(w);
          component.push(w);
        }
      } while (w !== undefined && w !== v);
      const isCycle =
        component.length > 1 ||
        (component.length === 1 &&
          (out.get(component[0]) ?? []).includes(component[0]));
      if (isCycle) {
        for (const m of component) offending.add(m);
      }
    }
  };

  for (const id of ids) {
    if (!index.has(id)) strongconnect(id);
  }
  return offending;
}

/**
 * Detect strongly-connected components that don't have an exit edge
 * leading to a node outside the component.
 */
function findLoopsWithoutExit(
  nodes: GraphNode[],
  edges: GraphEdge[],
): Set<string> {
  const ids = nodes.map((n) => n.id);
  const out = new Map<string, string[]>();
  for (const e of edges) {
    const list = out.get(e.source) ?? [];
    list.push(e.target);
    out.set(e.source, list);
  }

  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let counter = 0;
  const sccs: string[][] = [];

  const strongconnect = (v: string): void => {
    index.set(v, counter);
    low.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);
    for (const w of out.get(v) ?? []) {
      if (!index.has(w)) {
        strongconnect(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
      }
    }
    if (low.get(v) === index.get(v)) {
      const component: string[] = [];
      let w: string | undefined;
      do {
        w = stack.pop();
        if (w !== undefined) {
          onStack.delete(w);
          component.push(w);
        }
      } while (w !== undefined && w !== v);
      sccs.push(component);
    }
  };

  for (const id of ids) {
    if (!index.has(id)) strongconnect(id);
  }

  const offending = new Set<string>();
  for (const comp of sccs) {
    if (comp.length === 1) {
      const only = comp[0];
      const hasSelfLoop = (out.get(only) ?? []).includes(only);
      if (!hasSelfLoop) continue;
    }
    const set = new Set(comp);
    let hasExit = false;
    for (const member of comp) {
      for (const target of out.get(member) ?? []) {
        if (!set.has(target)) {
          hasExit = true;
          break;
        }
      }
      if (hasExit) break;
    }
    if (!hasExit) {
      for (const m of comp) offending.add(m);
    }
  }
  return offending;
}

/**
 * Run all checks. Accepts an optional `t` translator so React components
 * re-localize automatically when the active UI language changes.
 */
export function validateGraph(
  graph: ScenarioGraphV2,
  t: TFunction = i18n.t.bind(i18n),
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { nodes, edges } = graph;

  const starts = nodes.filter((n) => n.type === "start");
  const ends = nodes.filter((n) => n.type === "end");
  if (starts.length === 0) {
    issues.push({
      severity: "error",
      target: "graph",
      message: t("scenarios.validation.noStart", {
        defaultValue: "В графе нет начального узла («Старт»).",
      }),
    });
  } else if (starts.length > 1) {
    issues.push({
      severity: "error",
      target: "graph",
      message: t("scenarios.validation.multipleStarts", {
        count: starts.length,
        defaultValue: `В графе несколько узлов «Старт» (${starts.length}). Должен быть ровно один.`,
      }),
    });
  }
  if (ends.length === 0) {
    issues.push({
      severity: "error",
      target: "graph",
      message: t("scenarios.validation.noEnd", {
        defaultValue: "В графе нет конечного узла («Финиш»).",
      }),
    });
  } else if (ends.length > 1) {
    issues.push({
      severity: "error",
      target: "graph",
      message: t("scenarios.validation.multipleEnds", {
        count: ends.length,
        defaultValue: `В графе несколько узлов «Финиш» (${ends.length}). Должен быть ровно один.`,
      }),
    });
  }

  const outCount = new Map<string, number>();
  const inCount = new Map<string, number>();
  for (const n of nodes) {
    outCount.set(n.id, 0);
    inCount.set(n.id, 0);
  }
  for (const e of edges) {
    outCount.set(e.source, (outCount.get(e.source) ?? 0) + 1);
    inCount.set(e.target, (inCount.get(e.target) ?? 0) + 1);
  }

  for (const n of nodes) {
    if (n.type === "group") continue;
    if (n.type !== "end" && (outCount.get(n.id) ?? 0) === 0) {
      const lbl = labelFor(n, t);
      issues.push({
        severity: "error",
        target: `node:${n.id}`,
        message: t("scenarios.validation.noOutgoing", {
          label: lbl,
          defaultValue: `Узел «${lbl}» не имеет исходящего перехода.`,
        }),
      });
    }
    if (n.type !== "start" && (inCount.get(n.id) ?? 0) === 0) {
      const lbl = labelFor(n, t);
      issues.push({
        severity: "warning",
        target: `node:${n.id}`,
        message: t("scenarios.validation.noIncoming", {
          label: lbl,
          defaultValue: `Узел «${lbl}» не достижим из «Старт» (нет входящих рёбер).`,
        }),
      });
    }
    if (n.type === "decision" && (outCount.get(n.id) ?? 0) < 2) {
      issues.push({
        severity: "warning",
        target: `node:${n.id}`,
        message: t("scenarios.validation.decisionFewBranches", {
          defaultValue:
            "Узел «Условие» имеет меньше двух исходящих переходов — ветвление работает только при ≥2 рёбрах.",
        }),
      });
    }
    if (n.type === "decision") {
      const outgoing = edges.filter((e) => e.source === n.id);
      const hasDefault = outgoing.some(
        (e) => !((e.data?.condition ?? "") as string).trim(),
      );
      if (outgoing.length > 0 && !hasDefault) {
        issues.push({
          severity: "error",
          target: `node:${n.id}`,
          message: t("scenarios.validation.decisionNoDefault", {
            defaultValue:
              "У узла «Условие» нет ветки «иначе» (хотя бы одно ребро без условия).",
          }),
        });
      }
    }
  }

  const seen = reachable(nodes, edges);
  for (const n of nodes) {
    if (n.type === "group") continue;
    if (!seen.has(n.id) && n.type !== "start") {
      const alreadyFlagged = issues.some(
        (i) => i.target === `node:${n.id}` && i.severity === "warning",
      );
      if (!alreadyFlagged) {
        const lbl = labelFor(n, t);
        issues.push({
          severity: "warning",
          target: `node:${n.id}`,
          message: t("scenarios.validation.unreachable", {
            label: lbl,
            defaultValue: `Узел «${lbl}» не достижим из «Старт».`,
          }),
        });
      }
    }
  }

  const inCycle = findUnmarkedCycleNodes(nodes, edges);
  const flagged = new Set<string>();
  for (const id of inCycle) {
    if (flagged.has(id)) continue;
    flagged.add(id);
    const n = nodes.find((x) => x.id === id);
    const lbl = labelFor(n!, t);
    issues.push({
      severity: "error",
      target: `node:${id}`,
      message: t("scenarios.validation.unmarkedCycle", {
        label: lbl,
        defaultValue: `Узел «${lbl}» участвует в цикле. Если это намеренно — отметьте стрелку как «обратное ребро (цикл)» в настройках перехода.`,
      }),
    });
  }

  const noExit = findLoopsWithoutExit(nodes, edges);
  for (const id of noExit) {
    if (inCycle.has(id)) continue;
    const n = nodes.find((x) => x.id === id);
    const lbl = labelFor(n!, t);
    issues.push({
      severity: "error",
      target: `node:${id}`,
      message: t("scenarios.validation.loopWithoutExit", {
        label: lbl,
        defaultValue: `Узел «${lbl}» в цикле без выхода — добавьте ветку, которая выводит из цикла.`,
      }),
    });
  }

  for (const n of nodes) {
    if (n.type === "sub_scenario") {
      const id = (n.data as { linked_scenario_id?: string })?.linked_scenario_id;
      if (!id) {
        issues.push({
          severity: "error",
          target: `node:${n.id}`,
          message: t("scenarios.validation.subScenarioMissingTarget", {
            defaultValue:
              "У узла «Связанный сценарий» не выбран целевой сценарий.",
          }),
        });
      }
    }
    if (n.type === "goal") {
      const desc = ((n.data as { description?: string })?.description ?? "").trim();
      if (!desc) {
        issues.push({
          severity: "error",
          target: `node:${n.id}`,
          message: t("scenarios.validation.goalMissingDescription", {
            defaultValue: "У узла «Цель» не заполнено описание задачи.",
          }),
        });
      }
    }
  }

  return issues;
}

function labelFor(n: GraphNode, t: TFunction): string {
  if (n.type === "start") {
    return t("scenarios.validation.nodeLabels.start", { defaultValue: "Старт" });
  }
  if (n.type === "end") {
    return t("scenarios.validation.nodeLabels.end", { defaultValue: "Финиш" });
  }
  if (n.type === "group") {
    const d = n.data as { label?: string };
    return d.label
      ? t("scenarios.validation.nodeLabels.groupNamed", {
          name: d.label,
          defaultValue: `Группа: ${d.label}`,
        })
      : t("scenarios.validation.nodeLabels.group", { defaultValue: "Группа" });
  }
  if (n.type === "sub_scenario") {
    const d = n.data as { linked_scenario_title?: string };
    return d.linked_scenario_title
      ? t("scenarios.validation.nodeLabels.subScenarioNamed", {
          name: d.linked_scenario_title,
          defaultValue: `Связанный: ${d.linked_scenario_title}`,
        })
      : t("scenarios.validation.nodeLabels.subScenario", {
          defaultValue: "Связанный сценарий",
        });
  }
  if (n.type === "decision") {
    return t("scenarios.validation.nodeLabels.decision", {
      defaultValue: "Условие",
    });
  }
  if (n.type === "wait") {
    return t("scenarios.validation.nodeLabels.wait", { defaultValue: "Пауза" });
  }
  if (n.type === "screen_check") {
    return t("scenarios.validation.nodeLabels.screenCheck", {
      defaultValue: "Проверка экрана",
    });
  }
  if (n.type === "loop_back") {
    return t("scenarios.validation.nodeLabels.loopBack", {
      defaultValue: "Возврат",
    });
  }
  if (n.type === "goal") {
    const d = n.data as { description?: string };
    const desc = (d.description ?? "").trim();
    if (desc) {
      const shortDesc = `${desc.slice(0, 40)}${desc.length > 40 ? "…" : ""}`;
      return t("scenarios.validation.nodeLabels.goalNamed", {
        desc: shortDesc,
        defaultValue: `Цель: ${shortDesc}`,
      });
    }
    return t("scenarios.validation.nodeLabels.goal", { defaultValue: "Цель" });
  }
  const data = n.data as { element_label?: string; label?: string };
  const rawLabel = (data.element_label || data.label || "").trim();
  if (rawLabel === "Новый шаг" || rawLabel === "New step") {
    return t("scenarios.graph.newStep", { defaultValue: rawLabel });
  }
  return rawLabel || n.id;
}
