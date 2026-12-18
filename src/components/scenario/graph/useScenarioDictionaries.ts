/**
 * Pulls scenario-step option lists and shape definitions from:
 *   1. Workspace custom dictionaries (`scenario_actions`, `ui_elements`),
 *   2. System dictionary `action-types` (`useSystemDict("action-types", true)`),
 *   3. System scenario shapes (`/api/scenario-shapes`).
 */

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  listCustomDictionaries,
  listDictionaryItems,
} from "@/api/customDictionaries";
import { listScenarioShapes } from "@/api/scenarioShapes";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import type { ScenarioShapeRead } from "@/types";

export interface DictItem {
  /** Stable id used in the saved scenario payload. */
  value: string;
  /** Human-readable label rendered in the picker / autocomplete. */
  label: string;
}

const ACTIONS_CODE = "scenario_actions";
const ELEMENTS_CODE = "ui_elements";

/** Fallback hard-coded action verbs — must match worker's _dispatch. */
export const FALLBACK_ACTIONS: DictItem[] = [
  { value: "tap", label: "Нажать" },
  { value: "input", label: "Ввести текст" },
  { value: "swipe", label: "Свайп" },
  { value: "wait", label: "Подождать" },
  { value: "assert", label: "Проверить" },
  { value: "back", label: "Назад" },
];

export function useScenarioDictionaries(workspaceId: string | null | undefined) {
  const { t } = useTranslation();
  const sysActions = useSystemDict("action-types", true);

  const shapesQ = useQuery({
    queryKey: ["scenario-shapes"],
    queryFn: listScenarioShapes,
    staleTime: 60_000,
  });

  const dictsQ = useQuery({
    queryKey: ["custom-dicts-for-scenarios", workspaceId ?? "none"],
    queryFn: () => listCustomDictionaries(workspaceId!),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });

  const actionsDict = (dictsQ.data ?? []).find((d) => d.code === ACTIONS_CODE);
  const elementsDict = (dictsQ.data ?? []).find((d) => d.code === ELEMENTS_CODE);

  const actionsItemsQ = useQuery({
    queryKey: ["custom-dict-items", actionsDict?.id],
    queryFn: () => listDictionaryItems(actionsDict!.id),
    enabled: Boolean(actionsDict?.id),
    staleTime: 60_000,
  });
  const elementsItemsQ = useQuery({
    queryKey: ["custom-dict-items", elementsDict?.id],
    queryFn: () => listDictionaryItems(elementsDict!.id),
    enabled: Boolean(elementsDict?.id),
    staleTime: 60_000,
  });

  const fromActions = useMemo(
    () =>
      (actionsItemsQ.data ?? [])
        .filter((it) => !it.is_group)
        .map<DictItem>((it) => ({
          value: it.code ?? it.id,
          label: it.name || it.code || it.id,
        })),
    [actionsItemsQ.data],
  );

  const fromSystemActions = useMemo(
    () =>
      sysActions.rows.map<DictItem>((r) => ({
        value: r.code,
        label: r.name,
      })),
    [sysActions.rows],
  );

  const fromElements = useMemo(
    () =>
      (elementsItemsQ.data ?? [])
        .filter((it) => !it.is_group)
        .map<DictItem>((it) => ({
          value: it.code ?? it.name,
          label: it.name || it.code || "",
        })),
    [elementsItemsQ.data],
  );

  const shapes = useMemo<ScenarioShapeRead[]>(() => shapesQ.data ?? [], [shapesQ.data]);

  const shapesByCode = useMemo(() => {
    const m = new Map<string, ScenarioShapeRead>();
    for (const s of shapes) m.set(s.code, s);
    return m;
  }, [shapes]);

  const shapesByCategory = useMemo(() => {
    const m = new Map<string, ScenarioShapeRead>();
    for (const s of shapes) {
      if (!m.has(s.category) || s.is_builtin) {
        m.set(s.category, s);
      }
    }
    return m;
  }, [shapes]);

  const localizedFallbackActions = useMemo<DictItem[]>(
    () => [
      { value: "tap", label: t("scenarios.constructor.actions.tap", { defaultValue: "Нажать" }) },
      { value: "input", label: t("scenarios.constructor.actions.input", { defaultValue: "Ввести текст" }) },
      { value: "swipe", label: t("scenarios.constructor.actions.swipe", { defaultValue: "Свайп" }) },
      { value: "wait", label: t("scenarios.constructor.actions.wait", { defaultValue: "Подождать" }) },
      { value: "assert", label: t("scenarios.constructor.actions.assert", { defaultValue: "Проверить" }) },
      { value: "back", label: t("scenarios.constructor.actions.back", { defaultValue: "Назад" }) },
    ],
    [t],
  );

  const actions =
    fromActions.length > 0
      ? fromActions
      : fromSystemActions.length > 0
        ? fromSystemActions
        : localizedFallbackActions;

  return {
    actions,
    elements: fromElements,
    shapes,
    shapesByCode,
    shapesByCategory,
    hasActionsDict: fromActions.length > 0,
    hasElementsDict: fromElements.length > 0,
    isLoading:
      dictsQ.isLoading ||
      actionsItemsQ.isLoading ||
      elementsItemsQ.isLoading ||
      sysActions.isLoading ||
      shapesQ.isLoading,
  };
}
