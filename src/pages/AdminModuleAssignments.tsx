import "./admin-design.css";
// PER-194: per-role LLM model assignment page.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Modal,
  Select,
  Skeleton,
  Space,
  Tooltip,
} from "antd";
import { ApiOutlined, CloseOutlined, ReloadOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { listAllModels } from "@/api/models";
import {
  listModuleAssignments,
  setModuleAssignment,
} from "@/api/moduleAssignments";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import type {
  LLMModelAdmin,
  ModuleAssignment,
  ModuleRole,
} from "@/types";
import { ALL_MODULE_ROLES } from "@/types";
import { formatBytes } from "@/utils/dictFormat";
import { notify } from "@/utils/notify";


/** True if ``model`` is eligible for ``role`` per backend rules:
 *  empty supported_roles = legacy/general-purpose (allowed
 *  anywhere), non-empty = must list this role explicitly. */
function isEligible(model: LLMModelAdmin, role: ModuleRole): boolean {
  const declared = model.supported_roles ?? [];
  if (declared.length === 0) return true;
  return declared.includes(role);
}

export function AdminModuleAssignments() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const en = i18n.language.startsWith("en");
  const me = useAuthStore((s) => s.user);
  const perms = me?.permissions ?? [];
  const canEdit = Boolean(
    me?.is_superuser || (me?.permissions ? perms.includes("models.edit") : me?.role === "admin"),
  );

  const assignmentsQ = useQuery({
    queryKey: ["module-assignments"],
    queryFn: listModuleAssignments,
  });
  const modelsQ = useQuery({
    queryKey: ["all-llm-models"],
    queryFn: listAllModels,
    staleTime: 60_000,
  });

  const getRoleLabel = (role: ModuleRole) => {
    const names: Record<ModuleRole, [string, string]> = {
      SCREEN_PARSER: ["Разбор экрана", "Screen parsing"],
      DYNAMIC_PERCEIVER: ["Динамика интерфейса", "Interface changes"],
      CONTEXT_IDENTIFIER: ["Определение контекста", "Context identification"],
      PLANNER: ["Планирование", "Planning"],
      GROUNDER: ["Поиск элемента", "Element location"],
      GROUNDING_VERIFIER: ["Проверка элемента", "Element verification"],
      MEMORY: ["Память", "Memory"],
      REFLECTION: ["Рефлексия", "Reflection"],
      SAFETY_GUARD: ["Безопасность", "Safety"],
      REWARD_CRITIC: ["Оценка результата", "Result evaluation"],
      AMBIGUITY_RESOLVER: ["Неоднозначность", "Ambiguity resolution"],
    };
    return names[role]?.[en ? 1 : 0] ?? role;
  };

  const getRoleHint = (role: string) =>
    t(`moduleAssignments.roles.${role}.hint`, { defaultValue: "" });

  const [resetRole, setResetRole] = useState<ModuleRole | null>(null);
  const setAssignmentM = useMutation({
    mutationFn: (vars: { role: ModuleRole; llmModelId: string | null }) =>
      setModuleAssignment(vars.role, vars.llmModelId),
    onSuccess: (_data, vars) => {
      if (!vars.llmModelId) setResetRole(null);
      const roleLabel = getRoleLabel(vars.role);
      notify.success(
        vars.llmModelId
          ? t("moduleAssignments.assignedToast", { role: roleLabel })
          : t("moduleAssignments.unassignedToast", { role: roleLabel }),
      );
      return queryClient.invalidateQueries({ queryKey: ["module-assignments"] });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("moduleAssignments.saveFailedToast");
      notify.error(detail);
    },
  });

  const rows = useMemo(() => {
    const incoming = assignmentsQ.data ?? [];
    const byRole = new Map<string, ModuleAssignment>();
    for (const a of incoming) byRole.set(a.role, a);

    const ordered: ModuleAssignment[] = [];
    const seen = new Set<string>();
    for (const role of ALL_MODULE_ROLES) {
      const found = byRole.get(role);
      if (found) {
        ordered.push(found);
        seen.add(role);
      }
    }
    for (const a of incoming) {
      if (!seen.has(a.role)) {
        ordered.push(a);
        seen.add(a.role);
      }
    }
    return ordered;
  }, [assignmentsQ.data]);

  const allModels = useMemo(
    () => (modelsQ.data ?? []).filter((m) => m.is_active),
    [modelsQ.data],
  );

  const handleRefresh = () => {
    assignmentsQ.refetch();
    modelsQ.refetch();
  };

  const renderAssignment = (row: ModuleAssignment) => {
    const roleLabel = getRoleLabel(row.role);
    const eligible = allModels.filter((m) => isEligible(m, row.role));
    const selected = eligible.find((model) => model.id === row.llm_model_id);
    const model = selected ?? row.llm_model;
    const supported = row.llm_model_id ? !!selected : eligible.length > 0;
    const isSaving = setAssignmentM.isPending && setAssignmentM.variables?.role === row.role;
    const details = model
      ? [model.family, model.supports_vision && t("moduleAssignments.tagVision"),
        !model.supported_roles?.length && t("moduleAssignments.tagUniversal")].filter(Boolean).join(" · ")
      : t("moduleAssignments.noEligibleModels");
    const options = [{ value: "", label: en ? "Default" : "По умолчанию", disabled: !row.llm_model_id }, ...eligible.map((m) => ({
      value: m.id,
      label: m.name,
      title: [m.name, formatBytes(m.size_bytes, i18n.language), m.quantization].filter(Boolean).join(" · "),
    }))];
    const resetLabel = en ? "Use default" : "По умолчанию";
    return (
      <li key={row.role} className="admin-assignment">
        <Tooltip title={getRoleHint(row.role)}>
          <strong>{roleLabel}</strong>
        </Tooltip>
        <span className="admin-role-code">{row.role}</span>
        <Select
          aria-label={t("moduleAssignments.selectModelAria", { role: roleLabel })}
          disabled={!canEdit || setAssignmentM.isPending || modelsQ.isError}
          loading={isSaving}
          placeholder={en ? "Default" : "По умолчанию"}
          value={row.llm_model_id ?? undefined}
          options={eligible.length || row.llm_model_id ? options : []}
          classNames={{ popup: { root: "admin-role-choices" } }}
          labelRender={() => model?.name || (en ? "Unavailable" : "Недоступна")}
          showSearch={{ optionFilterProp: "label" }}
          onChange={(llmModelId) => {
            if (llmModelId === "") setResetRole(row.role);
            else setAssignmentM.mutate({ role: row.role, llmModelId });
          }}
          notFoundContent={!eligible.length ? t("moduleAssignments.noEligibleModels") : undefined}
        />
        <Tooltip title={model || !supported ? details : undefined}>
          <span className={supported ? "admin-pill good" : "admin-pill"}>
            {supported
              ? en ? "Supported" : "Поддерживается"
              : en ? "Unavailable" : "Недоступна"}
          </span>
        </Tooltip>
        <Tooltip title={resetLabel}>
          <Button
            type="text"
            icon={<CloseOutlined />}
            aria-label={resetLabel + " · " + roleLabel}
            disabled={!canEdit || setAssignmentM.isPending || !row.llm_model_id || modelsQ.isError}
            onClick={() => setResetRole(row.role)}
          />
        </Tooltip>
      </li>
    );
  };

  const isLoading = assignmentsQ.isLoading || modelsQ.isLoading;

  return (
    <div className="admin-sheet">
      <PageHeader
        title={en ? "Models by role" : "Модели по ролям"}
        subtitle={en ? "11 roles use models. Two roles run in code." : "11 ролей используют модели. Две роли выполняются кодом."}
        actions={
          <Space wrap>
            <Link className="admin-role-link" to="/profile/keys">
              <SafetyCertificateOutlined />{en ? "Personal keys" : "Личные ключи"}
            </Link>
            <Button
              icon={<ReloadOutlined />}
              aria-label={t("common.refresh")}
              title={t("common.refresh")}
              loading={assignmentsQ.isFetching || modelsQ.isFetching}
              onClick={handleRefresh}
            />
            <Link className="admin-role-link" to="/admin/models">
              <ApiOutlined />{en ? "Model list" : "Список моделей"}
            </Link>
          </Space>
        }
      />

      <QueryErrorAlert
        error={assignmentsQ.error || modelsQ.error}
        onRetry={handleRefresh}
      />

      {!canEdit && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={t("moduleAssignments.readOnlyNotice")}
        />
      )}

      {modelsQ.isSuccess && allModels.length === 0 && (
        <Alert
          type="info"
          showIcon
          title={en ? "No active models" : "Нет активных моделей"}
          description={en
            ? "Add or enable a model in the model list before assigning it to a role."
            : "Добавьте или включите модель в списке моделей, чтобы назначить её на роль."}
        />
      )}
      {isLoading && rows.length === 0 ? (
        <Skeleton active paragraph={{ rows: 11 }} />
      ) : rows.length > 0 ? (
        <ul className="admin-assignments" aria-label={t("moduleAssignments.title")}>
          {rows.map(renderAssignment)}
        </ul>
      ) : !assignmentsQ.error && !modelsQ.error && (
        <EmptyState
          title={t("moduleAssignments.emptyTitle")}
          description={t("moduleAssignments.emptyDescription")}
          primaryAction={<Button onClick={handleRefresh}>{t("common.refresh")}</Button>}
        />
      )}
      <Modal
        centered
        width={528}
        rootClassName="admin-editor admin-confirm-reset"
        open={!!resetRole}
        title={en ? "Remove assignment?" : "Снять назначение?"}
        okText={en ? "Remove" : "Снять"}
        cancelText={t("common.cancel")}
        okButtonProps={{ disabled: !canEdit || !resetRole }}
        confirmLoading={setAssignmentM.isPending}
        onCancel={() => { if (!setAssignmentM.isPending) setResetRole(null); }}
        onOk={() => {
          if (canEdit && resetRole && !setAssignmentM.isPending) {
            setAssignmentM.mutate({ role: resetRole, llmModelId: null });
          }
        }}
      >
        {resetRole && (en
          ? `“${getRoleLabel(resetRole)}” will use the default model again.`
          : `Для роли «${getRoleLabel(resetRole)}» снова будет использоваться модель по умолчанию.`)}
      </Modal>
    </div>
  );
}
