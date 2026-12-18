// PER-194: per-role LLM model assignment page.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Card,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useMemo } from "react";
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
import { useTagColorProps } from "@/utils/tagColor";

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
  const tagColorProps = useTagColorProps();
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

  const getRoleLabel = (role: string) =>
    t(`moduleAssignments.roles.${role}.label`, { defaultValue: role });

  const getRoleHint = (role: string) =>
    t(`moduleAssignments.roles.${role}.hint`, { defaultValue: "" });

  const setAssignmentM = useMutation({
    mutationFn: (vars: { role: ModuleRole; llmModelId: string | null }) =>
      setModuleAssignment(vars.role, vars.llmModelId),
    onSuccess: (_data, vars) => {
      const roleLabel = getRoleLabel(vars.role);
      notify.success(
        vars.llmModelId
          ? t("moduleAssignments.assignedToast", { role: roleLabel })
          : t("moduleAssignments.unassignedToast", { role: roleLabel }),
      );
      queryClient.invalidateQueries({ queryKey: ["module-assignments"] });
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

  const columns: ColumnsType<ModuleAssignment> = [
    {
      title: t("moduleAssignments.columns.role"),
      key: "role",
      width: 210,
      render: (_, row) => {
        const label = getRoleLabel(row.role);
        const hint = getRoleHint(row.role);
        return (
          <Space orientation="vertical" size={2} style={{ maxWidth: "100%" }}>
            <Tooltip title={t("moduleAssignments.roleSystemCode", { role: row.role })}>
              <Typography.Text
                strong
                style={{ cursor: "help", wordBreak: "break-word" }}
              >
                {label}
              </Typography.Text>
            </Tooltip>
            {hint && (
              <Typography.Text
                type="secondary"
                style={{ fontSize: 12, lineHeight: 1.35, wordBreak: "break-word" }}
              >
                {hint}
              </Typography.Text>
            )}
          </Space>
        );
      },
    },
    {
      title: t("moduleAssignments.columns.assignment"),
      key: "assignment",
      render: (_, row) => {
        const eligible = allModels.filter((m) => isEligible(m, row.role));
        const options = eligible.map((m) => ({
          value: m.id,
          label: `${m.name} · ${formatBytes(m.size_bytes, i18n.language)} · ${m.quantization}`,
        }));
        const roleLabel = getRoleLabel(row.role);
        return (
          <Select
            style={{ width: "100%", maxWidth: 440 }}
            placeholder={t("moduleAssignments.unassignedPlaceholder")}
            aria-label={t("moduleAssignments.selectModelAria", { role: roleLabel })}
            allowClear
            disabled={!canEdit || setAssignmentM.isPending}
            loading={
              setAssignmentM.isPending && setAssignmentM.variables?.role === row.role
            }
            value={row.llm_model_id ?? undefined}
            options={options}
            showSearch={{ optionFilterProp: "label" }}
            onChange={(value: string | undefined) =>
              setAssignmentM.mutate({
                role: row.role,
                llmModelId: value ?? null,
              })
            }
            notFoundContent={
              eligible.length === 0
                ? t("moduleAssignments.noEligibleModels")
                : undefined
            }
          />
        );
      },
    },
    {
      title: t("moduleAssignments.columns.traits"),
      key: "support",
      width: 170,
      render: (_, row) => {
        const m = row.llm_model;
        if (!m) return <Typography.Text type="secondary">—</Typography.Text>;
        return (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxWidth: "100%" }}>
            {m.supports_vision && (
              <Tag {...tagColorProps("purple", { margin: 0 })}>
                {t("moduleAssignments.tagVision")}
              </Tag>
            )}
            <Tag style={{ margin: 0 }}>{m.family}</Tag>
            {(m.supported_roles ?? []).length === 0 && (
              <Tag style={{ margin: 0 }}>
                {t("moduleAssignments.tagUniversal")}
              </Tag>
            )}
          </div>
        );
      },
    },
  ];

  const isLoading = assignmentsQ.isLoading || modelsQ.isLoading;

  return (
    <div style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}>
      <PageHeader
        title={t("moduleAssignments.title")}
        subtitle={t("moduleAssignments.subtitle")}
        onRefresh={handleRefresh}
        refreshLoading={assignmentsQ.isFetching || modelsQ.isFetching}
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

      {isLoading && rows.length === 0 ? (
        <Card>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      ) : (
        <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflowX: "auto" }}>
          <Table<ModuleAssignment>
            size="small"
            rowKey="role"
            columns={columns}
            dataSource={rows}
            loading={isLoading}
            pagination={false}
            scroll={{ x: 680 }}
            locale={{
              emptyText: isLoading ? undefined : (
                <EmptyState
                  title={t("moduleAssignments.emptyTitle")}
                  description={t("moduleAssignments.emptyDescription")}
                />
              ),
            }}
          />
        </div>
      )}
    </div>
  );
}
