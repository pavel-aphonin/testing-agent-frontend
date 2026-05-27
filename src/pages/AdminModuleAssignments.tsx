// PER-194: per-role LLM model assignment page.
//
// One row per ModuleRole; the picker lists either:
//   * models that declare ``supported_roles`` including this row's role, OR
//   * models with empty ``supported_roles`` (legacy / general-purpose).
// Disabled models are excluded — the backend would reject them anyway,
// but filtering client-side keeps the dropdown clean.
//
// Russian human-readable labels live in ``ROLE_LABELS`` rather than
// going through i18n: 11 strings, only used here, and reading the
// canonical English enum next to its localised description is
// actually useful to operators who'll see the same name in worker
// logs and Sentry tags.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Select, Space, Table, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useTranslation } from "react-i18next";

import {
  listModuleAssignments,
  setModuleAssignment,
} from "@/api/moduleAssignments";
import { listAllModels } from "@/api/models";
import { useAuthStore } from "@/store/auth";
import type {
  LLMModelAdmin,
  ModuleAssignment,
  ModuleRole,
} from "@/types";
import { ALL_MODULE_ROLES } from "@/types";
import { notify } from "@/utils/notify";

const ROLE_LABELS: Record<ModuleRole, { ru: string; hint: string }> = {
  SCREEN_PARSER: {
    ru: "Парсер экрана",
    hint: "Превращает скриншот в список элементов (OmniParser-v2).",
  },
  DYNAMIC_PERCEIVER: {
    ru: "Дельта-детектор",
    hint: "Сравнивает экран до/после действия (SigLIP2 cosine).",
  },
  CONTEXT_IDENTIFIER: {
    ru: "Классификатор контекста",
    hint: "Zero-shot ярлык для текущего экрана (DeBERTa-v3).",
  },
  PLANNER: {
    ru: "Планировщик",
    hint: "Главный мозг — решает что делать дальше (GUI-Owl).",
  },
  GROUNDER: {
    ru: "Граундер",
    hint: "Находит координаты по описанию («кнопка Вперёд»). UI-TARS.",
  },
  GROUNDING_VERIFIER: {
    ru: "Верификатор",
    hint: "Logprobs-калибровка уверенности планировщика (модель опциональна).",
  },
  MEMORY: {
    ru: "Эпизодическая память",
    hint: "Embeddings для retrieval похожих экранов (Qwen3-Embedding).",
  },
  REFLECTION: {
    ru: "Рефлексия",
    hint: "Анализ истории — мультиплексируется с Планировщиком.",
  },
  SAFETY_GUARD: {
    ru: "Safety-фильтр",
    hint: "Проверка действия перед dispatch'ем (Llama-Guard).",
  },
  REWARD_CRITIC: {
    ru: "Critic",
    hint: "Оценка trajectory — мультиплексируется с Планировщиком.",
  },
  AMBIGUITY_RESOLVER: {
    ru: "Разрешитель неоднозначностей",
    hint: "Раз на сценарий — выбирает canonical путь (Qwen3-4B-Instruct).",
  },
};

/** True if ``model`` is eligible for ``role`` per backend rules:
 *  empty supported_roles = legacy/general-purpose (allowed
 *  anywhere), non-empty = must list this role explicitly. */
function isEligible(model: LLMModelAdmin, role: ModuleRole): boolean {
  const declared = model.supported_roles ?? [];
  if (declared.length === 0) return true;
  return declared.includes(role);
}

function formatSize(bytes: number): string {
  if (!bytes) return "—";
  const gb = bytes / 1_000_000_000;
  return `${gb.toFixed(1)} GB`;
}

export function AdminModuleAssignments() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const perms = useAuthStore((s) => s.user?.permissions ?? []);
  const canEdit = perms.includes("models.edit");

  const assignmentsQ = useQuery({
    queryKey: ["module-assignments"],
    queryFn: listModuleAssignments,
  });
  const modelsQ = useQuery({
    queryKey: ["all-llm-models"],
    queryFn: listAllModels,
    staleTime: 60_000,
  });

  const setAssignmentM = useMutation({
    mutationFn: (vars: { role: ModuleRole; llmModelId: string | null }) =>
      setModuleAssignment(vars.role, vars.llmModelId),
    onSuccess: (_data, vars) => {
      notify.success(
        vars.llmModelId
          ? `Назначено: ${ROLE_LABELS[vars.role].ru}`
          : `Снято: ${ROLE_LABELS[vars.role].ru}`,
      );
      queryClient.invalidateQueries({ queryKey: ["module-assignments"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? "Не удалось сохранить назначение";
      notify.error(detail);
    },
  });

  // Index assignments by role for the merge step below.
  const byRole = new Map<ModuleRole, ModuleAssignment>();
  for (const a of assignmentsQ.data ?? []) byRole.set(a.role, a);

  // Render rows in the canonical role order from types.ts, falling
  // back to a placeholder row if the backend somehow skipped one
  // (shouldn't happen — the migration seeds 11).
  const rows = ALL_MODULE_ROLES.map((role) => byRole.get(role) ?? null).filter(
    (a): a is ModuleAssignment => a !== null,
  );

  const allModels = (modelsQ.data ?? []).filter((m) => m.is_active);

  const columns: ColumnsType<ModuleAssignment> = [
    {
      title: "Роль",
      key: "role",
      width: 280,
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>
            {ROLE_LABELS[row.role]?.ru ?? row.role}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {row.role}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {ROLE_LABELS[row.role]?.hint}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Назначенная модель",
      key: "assignment",
      render: (_, row) => {
        const eligible = allModels.filter((m) => isEligible(m, row.role));
        const options = eligible.map((m) => ({
          value: m.id,
          label: `${m.name} · ${formatSize(m.size_bytes)} · ${m.quantization}`,
        }));
        return (
          <Select
            style={{ width: "100%", maxWidth: 480 }}
            placeholder="— Не назначено —"
            allowClear
            disabled={!canEdit || setAssignmentM.isPending}
            value={row.llm_model_id ?? undefined}
            options={options}
            showSearch
            optionFilterProp="label"
            onChange={(value: string | undefined) =>
              setAssignmentM.mutate({
                role: row.role,
                llmModelId: value ?? null,
              })
            }
            notFoundContent={
              eligible.length === 0
                ? "Нет подходящих моделей. Загрузите модель с supported_roles включающим эту роль."
                : undefined
            }
          />
        );
      },
    },
    {
      title: "Поддержка",
      key: "support",
      width: 220,
      render: (_, row) => {
        const m = row.llm_model;
        if (!m) return <Typography.Text type="secondary">—</Typography.Text>;
        return (
          <Space size={4} wrap>
            {m.supports_vision && <Tag color="purple">vision</Tag>}
            <Tag>{m.family}</Tag>
            {(m.supported_roles ?? []).length === 0 && (
              <Tag color="default">general-purpose</Tag>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <Typography.Title level={3} style={{ marginBottom: 8 }}>
        Модули агента
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Назначьте локальную модель на каждую из 11 ролей агентного
        пайплайна. Сменить назначение можно в любой момент — следующий
        запуск воркера подхватит без перезагрузки (TTL кэша
        ~5&nbsp;минут).
      </Typography.Paragraph>

      {!canEdit && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="У вас нет права models.edit — назначения только просмотр."
        />
      )}

      <Table<ModuleAssignment>
        rowKey="role"
        columns={columns}
        dataSource={rows}
        loading={assignmentsQ.isLoading || modelsQ.isLoading}
        pagination={false}
      />

      {/* Keep ``t`` referenced so the i18n hook plays nice with the
          page header in future locales. */}
      <span style={{ display: "none" }}>{t("nav.dashboard")}</span>
    </>
  );
}
