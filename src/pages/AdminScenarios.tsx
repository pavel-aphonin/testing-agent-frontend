import {
  AimOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowUpOutlined,
  BookOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Col,
  Collapse,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { listKnowledgeDocuments } from "@/api/knowledge";
import {
  createScenario,
  deleteScenario,
  listScenarios,
  updateScenario,
} from "@/api/scenarios";
import { listTestData } from "@/api/testData";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { LabelWithHint } from "@/components/LabelWithHint";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import {
  emptyGraph,
  newNodeId,
  normalizeGraph,
  type ActionNodeData,
  type ActionVerb,
  type GoalNodeData,
  type GraphPosition,
  type ScenarioGraphV2,
} from "@/components/scenario/graph/types";
import { validateGraph } from "@/components/scenario/graph/validate";
import { VarAutocompleteInput } from "@/components/VarAutocompleteInput";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { ScenarioCreate, ScenarioRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

// PERF-05: Lazy-load React Flow (@xyflow/react + dagre) and Monaco (@monaco-editor/react)
// so visiting `/scenarios` list never downloads heavy editor bundles!
const LazyGraphEditor = lazy(() =>
  import("@/components/scenario/graph/GraphEditor").then((m) => ({
    default: m.GraphEditor,
  })),
);
const LazyJsonScenarioEditor = lazy(() =>
  import("@/components/JsonScenarioEditor").then((m) => ({
    default: m.JsonScenarioEditor,
  })),
);

// ─────────────────────────── shared types + helpers ───────────────────────

const VarsCtx = createContext<{ key: string; value?: string }[]>([]);

type LinearStepItem =
  | {
      id: string;
      kind: "action";
      screen_name: string;
      action: ActionVerb;
      element_label: string;
      value?: string;
      expected_result?: string;
      position?: GraphPosition;
      extraData?: Record<string, unknown>;
    }
  | {
      id: string;
      kind: "goal";
      label?: string;
      description: string;
      expected_outcome?: string;
      max_steps?: number;
      position?: GraphPosition;
      extraData?: Record<string, unknown>;
    };

function formatDate(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (isEn) {
    return d.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const time = d.toLocaleTimeString("ru-RU", { hour12: false });
  return `${day}.${month}.${year} ${time}`;
}

function isExecutableCategory(cat?: string | null, type?: string | null): boolean {
  const c = cat ?? type ?? "";
  const t = type ?? cat ?? "";
  return (
    c !== "" &&
    c !== "start" &&
    c !== "end" &&
    c !== "group" &&
    t !== "start" &&
    t !== "end" &&
    t !== "group"
  );
}

export function pluralizeSteps(n: number, isEn: boolean = false): string {
  if (isEn) {
    return `${n} ${Math.abs(n) === 1 ? "step" : "steps"}`;
  }
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} шаг`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} шага`;
  return `${n} шагов`;
}

function initialStartEndGraph(): ScenarioGraphV2 {
  return {
    version: 2,
    nodes: [
      { id: "start", type: "start", position: { x: 240, y: 40 }, data: {} },
      { id: "end", type: "end", position: { x: 240, y: 240 }, data: {} },
    ],
    edges: [
      { id: "e_start_end", source: "start", target: "end", data: {} },
    ],
  };
}

// ─────────────────────────── Step Editor (Constructor) ────────────────────

function StepEditor({
  steps,
  onChange,
}: {
  steps: LinearStepItem[];
  onChange: (steps: LinearStepItem[]) => void;
}) {
  const { t } = useTranslation();
  const tdataVars = useContext(VarsCtx);
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const actionsDict = useSystemDict("action-types", true);

  const fallbackActionOptions = useMemo(
    () => [
      { value: "tap", label: t("scenarios.constructor.actions.tap") },
      { value: "input", label: t("scenarios.constructor.actions.input") },
      { value: "swipe", label: t("scenarios.constructor.actions.swipe") },
      { value: "wait", label: t("scenarios.constructor.actions.wait") },
      { value: "assert", label: t("scenarios.constructor.actions.assert") },
      { value: "back", label: t("scenarios.constructor.actions.back") },
    ],
    [t],
  );

  const actionOptions =
    actionsDict.rows.length > 0
      ? actionsDict.rows.map((r) => ({ value: r.code, label: r.name }))
      : fallbackActionOptions;

  const swipeDirections = useMemo(
    () => [
      { value: "up", label: t("scenarios.constructor.swipeDirections.up") },
      { value: "down", label: t("scenarios.constructor.swipeDirections.down") },
      { value: "left", label: t("scenarios.constructor.swipeDirections.left") },
      { value: "right", label: t("scenarios.constructor.swipeDirections.right") },
    ],
    [t],
  );

  const updateItem = (index: number, patch: Partial<LinearStepItem>) => {
    const next = [...steps];
    next[index] = { ...next[index], ...patch } as LinearStepItem;
    onChange(next);
  };

  const switchKind = (index: number, nextKind: "action" | "goal") => {
    const cur = steps[index];
    if (cur.kind === nextKind) return;
    const next = [...steps];
    if (nextKind === "goal") {
      next[index] = {
        id: cur.id,
        kind: "goal",
        description: cur.kind === "action" ? cur.element_label || "" : "",
        expected_outcome: cur.kind === "action" ? cur.expected_result || "" : "",
        max_steps: 15,
        position: cur.position,
      };
    } else {
      next[index] = {
        id: cur.id,
        kind: "action",
        screen_name: "",
        action: "tap",
        element_label: cur.kind === "goal" ? cur.description || "" : "",
        value: "",
        expected_result: cur.kind === "goal" ? cur.expected_outcome || "" : "",
        position: cur.position,
      };
    }
    onChange(next);
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onChange(next);
  };

  const removeStep = (index: number) => onChange(steps.filter((_, i) => i !== index));

  const addActionStep = () =>
    onChange([
      ...steps,
      {
        id: newNodeId("n"),
        kind: "action",
        screen_name: "",
        action: "tap",
        element_label: "",
        value: "",
        expected_result: "",
      },
    ]);

  const addGoalStep = () =>
    onChange([
      ...steps,
      {
        id: newNodeId("goal"),
        kind: "goal",
        description: "",
        expected_outcome: "",
        max_steps: 15,
      },
    ]);

  const fieldLabelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 12,
    fontWeight: 500,
    color: token.colorTextSecondary,
    marginBottom: 4,
    lineHeight: 1.35,
  };

  return (
    <div>
      {steps.map((step, i) => {
        const stepNum = i + 1;
        const baseId = `scenario-step-${step.id || i}`;
        const moveUpLabel = t("scenarios.constructor.moveUp", { index: stepNum });
        const moveDownLabel = t("scenarios.constructor.moveDown", { index: stepNum });
        const deleteLabel = t("scenarios.constructor.deleteStep", { index: stepNum });

        return (
          <div
            key={step.id || i}
            style={{
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
              marginBottom: 10,
              padding: "12px 14px",
              background: token.colorFillQuaternary,
              borderRadius: 8,
              border: `1px solid ${
                step.kind === "goal" ? token.colorPrimaryBorder : token.colorBorderSecondary
              }`,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Tag
                {...tagColorProps(step.kind === "goal" ? "purple" : "blue", {
                  margin: 0,
                  minWidth: 28,
                  textAlign: "center",
                  fontWeight: 600,
                })}
              >
                {stepNum}
              </Tag>
              <Space orientation="vertical" size={2}>
                <Tooltip title={moveUpLabel}>
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowUpOutlined style={{ fontSize: 12 }} />}
                    disabled={i === 0}
                    onClick={() => moveStep(i, -1)}
                    aria-label={moveUpLabel}
                    style={{ minWidth: 28, minHeight: 28, padding: 0 }}
                  />
                </Tooltip>
                <Tooltip title={moveDownLabel}>
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowDownOutlined style={{ fontSize: 12 }} />}
                    disabled={i === steps.length - 1}
                    onClick={() => moveStep(i, 1)}
                    aria-label={moveDownLabel}
                    style={{ minWidth: 28, minHeight: 28, padding: 0 }}
                  />
                </Tooltip>
              </Space>
            </div>

            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Segmented
                  size="small"
                  value={step.kind}
                  onChange={(v) => switchKind(i, v as "action" | "goal")}
                  options={[
                    {
                      value: "action",
                      label: (
                        <span>
                          <ThunderboltOutlined /> {t("scenarios.constructor.kindAction")}
                        </span>
                      ),
                    },
                    {
                      value: "goal",
                      label: (
                        <span>
                          <AimOutlined /> {t("scenarios.constructor.kindGoal")}
                        </span>
                      ),
                    },
                  ]}
                />
                {step.kind === "goal" && (
                  <Space size={6} style={{ marginLeft: "auto" }}>
                    <label
                      htmlFor={`${baseId}-max-steps`}
                      style={{ fontSize: 12, color: token.colorTextSecondary }}
                    >
                      {t("scenarios.constructor.maxStepsLabel")}
                    </label>
                    <InputNumber
                      id={`${baseId}-max-steps`}
                      size="small"
                      min={1}
                      max={50}
                      value={step.max_steps ?? 15}
                      onChange={(v) => updateItem(i, { max_steps: v ?? 15 })}
                      style={{ width: 68 }}
                    />
                  </Space>
                )}
              </div>

              {step.kind === "goal" ? (
                <>
                  <div>
                    <label htmlFor={`${baseId}-goal-desc`} style={fieldLabelStyle}>
                      {t("scenarios.constructor.goalInstructionLabel")}
                    </label>
                    <Input.TextArea
                      id={`${baseId}-goal-desc`}
                      rows={2}
                      size="small"
                      placeholder={t("scenarios.constructor.goalInstructionPlaceholder")}
                      value={step.description}
                      onChange={(e) => updateItem(i, { description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-goal-outcome`} style={fieldLabelStyle}>
                      {t("scenarios.constructor.expectedOutcomeLabel")}
                    </label>
                    <Input
                      id={`${baseId}-goal-outcome`}
                      size="small"
                      placeholder={t("scenarios.constructor.expectedOutcomePlaceholder")}
                      value={step.expected_outcome ?? ""}
                      onChange={(e) => updateItem(i, { expected_outcome: e.target.value })}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ width: 160 }}>
                      <label htmlFor={`${baseId}-screen`} style={fieldLabelStyle}>
                        {t("scenarios.constructor.screenLabel")}
                      </label>
                      <Tooltip title={t("scenarios.constructor.hints.screen_name")} placement="top">
                        <Input
                          id={`${baseId}-screen`}
                          size="small"
                          placeholder={t("scenarios.constructor.screenPlaceholder")}
                          value={step.screen_name}
                          onChange={(e) => updateItem(i, { screen_name: e.target.value })}
                        />
                      </Tooltip>
                    </div>
                    <div style={{ width: 165 }}>
                      <label htmlFor={`${baseId}-action`} style={fieldLabelStyle}>
                        {t("scenarios.constructor.actionLabel")}
                      </label>
                      <Tooltip title={t("scenarios.constructor.hints.action")} placement="top">
                        <Select
                          id={`${baseId}-action`}
                          size="small"
                          value={step.action}
                          onChange={(v) => updateItem(i, { action: v as ActionVerb })}
                          options={actionOptions}
                          style={{ width: "100%" }}
                        />
                      </Tooltip>
                    </div>
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <label htmlFor={`${baseId}-element`} style={fieldLabelStyle}>
                        {t("scenarios.constructor.elementLabel")}
                      </label>
                      <Tooltip title={t("scenarios.constructor.hints.element_label")} placement="top">
                        <Input
                          id={`${baseId}-element`}
                          size="small"
                          placeholder={t("scenarios.constructor.elementPlaceholder")}
                          value={step.element_label}
                          onChange={(e) => updateItem(i, { element_label: e.target.value })}
                        />
                      </Tooltip>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {(step.action === "input" || step.action === "swipe") && (
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <label htmlFor={`${baseId}-val`} style={fieldLabelStyle}>
                          {t("scenarios.constructor.valueLabel")}
                        </label>
                        {step.action === "input" ? (
                          <Tooltip title={t("scenarios.constructor.hints.value")} placement="top">
                            <span>
                              <VarAutocompleteInput
                                size="small"
                                variables={tdataVars}
                                value={step.value ?? ""}
                                onChange={(v) => updateItem(i, { value: v })}
                                placeholder={t("scenarios.constructor.valuePlaceholder")}
                              />
                            </span>
                          </Tooltip>
                        ) : (
                          <Tooltip title={t("scenarios.constructor.hints.value")} placement="top">
                            <Select
                              id={`${baseId}-val`}
                              size="small"
                              allowClear
                              placeholder={t("scenarios.constructor.swipePlaceholder")}
                              value={step.value || undefined}
                              onChange={(v) => updateItem(i, { value: v ?? "" })}
                              options={swipeDirections}
                              style={{ width: "100%" }}
                            />
                          </Tooltip>
                        )}
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <label htmlFor={`${baseId}-expected`} style={fieldLabelStyle}>
                        {t("scenarios.constructor.expectedResultLabel")}
                      </label>
                      <Tooltip title={t("scenarios.constructor.hints.expected_result")} placement="top">
                        <Input
                          id={`${baseId}-expected`}
                          size="small"
                          placeholder={t("scenarios.constructor.expectedResultPlaceholder")}
                          value={step.expected_result ?? ""}
                          onChange={(e) => updateItem(i, { expected_result: e.target.value })}
                        />
                      </Tooltip>
                    </div>
                  </div>
                </>
              )}
            </div>

            <Popconfirm
              title={t("scenarios.constructor.deleteStepConfirm", { index: stepNum })}
              onConfirm={() => removeStep(i)}
              okText={t("common.delete")}
              cancelText={t("common.cancel")}
              okButtonProps={{ danger: true }}
            >
              <Tooltip title={deleteLabel}>
                <Button
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={deleteLabel}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            </Popconfirm>
          </div>
        );
      })}

      <Space style={{ width: "100%", marginTop: 4 }} wrap>
        <Button type="dashed" icon={<PlusOutlined />} onClick={addActionStep} size="small">
          {t("scenarios.constructor.addAction")}
        </Button>
        <Button type="dashed" icon={<AimOutlined />} onClick={addGoalStep} size="small">
          {t("scenarios.constructor.addGoal")}
        </Button>
      </Space>

      <Typography.Text type="secondary" style={{ fontSize: 11, display: "block", marginTop: 8 }}>
        {t("scenarios.constructor.varsHintPrefix")}{" "}
        <Typography.Text code style={{ fontSize: 11 }}>
          {"{{test_data.email}}"}
        </Typography.Text>{" "}
        {t("scenarios.constructor.varsHintSuffix")}
      </Typography.Text>
    </div>
  );
}

// ─────────────────────────── List page (PER-66) ──────────────────────────

export function AdminScenarios() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const workspace = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const hasPerm = (perm: string) =>
    Boolean(
      me?.is_superuser ||
        (me?.permissions ? me.permissions.includes(perm) : me?.role === "admin"),
    );
  const canCreate = hasPerm("scenarios.create");
  const canEdit = hasPerm("scenarios.edit");
  const canDelete = hasPerm("scenarios.delete");
  const tagColorProps = useTagColorProps();
  const { token } = theme.useToken();

  const [searchQuery, setSearchQuery] = useUrlParam("q", "", { replace: true });
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm<{ title: string; description?: string }>();

  const scenariosQuery = useQuery({
    queryKey: ["scenarios", workspace?.id ?? "none"],
    queryFn: () => listScenarios(workspace?.id),
    enabled: Boolean(workspace?.id),
  });

  const createMutation = useMutation({
    mutationFn: (payload: ScenarioCreate) =>
      createScenario({ ...payload, workspace_id: workspace?.id }),
    onSuccess: (created) => {
      notify.success(t("scenarios.created"));
      queryClient.invalidateQueries({ queryKey: ["scenarios"] });
      setCreateOpen(false);
      createForm.resetFields();
      navigate(`/scenarios/${created.id}`);
    },
    onError: (err: unknown) => {
      const raw = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const msg =
        typeof raw === "string"
          ? raw
          : raw && typeof raw === "object" && "message" in raw
            ? String((raw as { message: unknown }).message)
            : t("scenarios.createFailed");
      notify.error(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      updateScenario(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scenarios"] });
    },
    onError: (err: unknown) => {
      const raw = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const msg =
        typeof raw === "string"
          ? raw
          : raw && typeof raw === "object" && "message" in raw
            ? (raw as { message: string }).message
            : t("scenarios.saveFailed");
      notify.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteScenario,
    onSuccess: () => {
      notify.success(t("scenarios.deleted"));
      queryClient.invalidateQueries({ queryKey: ["scenarios"] });
    },
    onError: (err: unknown) => {
      const raw = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const msg =
        typeof raw === "string"
          ? raw
          : raw && typeof raw === "object" && "message" in raw
            ? (raw as { message: string }).message
            : t("scenarios.deleteFailed");
      notify.error(msg);
    },
  });

  const openCreateModal = () => {
    createForm.resetFields();
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    const values = await createForm.validateFields();
    createMutation.mutate({
      title: values.title.trim(),
      description: values.description?.trim() || undefined,
      steps_json: initialStartEndGraph() as unknown as Record<string, unknown>,
    });
  };

  const handleToggleActive = (scenario: ScenarioRead, active: boolean) => {
    updateMutation.mutate({ id: scenario.id, payload: { is_active: active } });
  };

  const stepsCount = (s: ScenarioRead): number => {
    const sj = s.steps_json as
      | {
          nodes?: Array<{ type?: string; category?: string; data?: { _category?: string } }>;
          steps?: unknown[];
        }
      | null
      | undefined;
    if (sj && Array.isArray(sj.nodes)) {
      return sj.nodes.filter((n) =>
        isExecutableCategory(n.category ?? n.data?._category, n.type),
      ).length;
    }
    return Array.isArray(sj?.steps) ? sj.steps.length : 0;
  };

  const filteredScenarios = useMemo(() => {
    const all = scenariosQuery.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.description ?? "").toLowerCase().includes(q),
    );
  }, [scenariosQuery.data, searchQuery]);

  const columns: DataTableColumn<ScenarioRead>[] = [
    {
      title: t("scenarios.columns.title"),
      dataIndex: "title",
      key: "title",
      minWidth: 220,
      sorter: (a, b) => a.title.localeCompare(b.title),
      render: (val: unknown, record) => {
        const title = String(val ?? "");
        return (
          <div>
            <Link to={`/scenarios/${record.id}`}>
              <Typography.Text strong>{title}</Typography.Text>
            </Link>
            {record.description && (
              <Typography.Text
                type="secondary"
                ellipsis={{ tooltip: record.description }}
                style={{ display: "block", fontSize: 12, maxWidth: 460 }}
              >
                {record.description}
              </Typography.Text>
            )}
          </div>
        );
      },
    },
    {
      title: t("scenarios.columns.steps"),
      key: "steps",
      width: 110,
      sorter: (a, b) => stepsCount(a) - stepsCount(b),
      render: (_, record) => <Tag style={{ marginRight: 0 }}>{stepsCount(record)}</Tag>,
    },
    {
      title: t("scenarios.columns.ragDocs"),
      key: "rag",
      width: 140,
      render: (_, record) => {
        const ids = record.rag_document_ids ?? [];
        return ids.length > 0 ? (
          <Tag {...tagColorProps("purple", { marginRight: 0 })}>{ids.length}</Tag>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        );
      },
    },
    {
      title: t("scenarios.columns.created"),
      dataIndex: "created_at",
      key: "created_at",
      width: 180,
      sorter: (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      render: (val: unknown) => (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {formatDate(String(val ?? ""), isEn)}
        </Typography.Text>
      ),
    },
    {
      title: t("scenarios.columns.active"),
      key: "is_active",
      width: 110,
      align: "center",
      render: (_, record) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Switch
            size="small"
            checked={record.is_active}
            disabled={!canEdit}
            loading={
              updateMutation.isPending && updateMutation.variables?.id === record.id
            }
            aria-label={t("scenarios.toggleScenarioAria", { title: record.title })}
            onChange={(active) => handleToggleActive(record, active)}
          />
        </span>
      ),
    },
    {
      title: t("scenarios.columns.actions"),
      key: "actions",
      width: canDelete ? 104 : 64,
      fixed: "right",
      toggleable: false,
      render: (_, record) => (
        <Space size={4} onClick={(e) => e.stopPropagation()}>
          <Tooltip title={canEdit ? t("common.edit") : t("common.open", { defaultValue: isEn ? "Open" : "Открыть" })}>
            <Button
              type="text"
              size="small"
              icon={canEdit ? <EditOutlined /> : <EyeOutlined />}
              aria-label={t("scenarios.editScenarioAria", { title: record.title })}
              onClick={() => navigate(`/scenarios/${record.id}`)}
              style={{ minWidth: 28, minHeight: 28 }}
            />
          </Tooltip>
          {canDelete && (
            <Tooltip
              title={
                record.is_active
                  ? t("scenarios.disableFirst")
                  : t("common.delete")
              }
            >
              <Popconfirm
                title={t("scenarios.deleteConfirm")}
                onConfirm={() => deleteMutation.mutate(record.id)}
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
                okButtonProps={{ danger: true }}
                disabled={record.is_active}
              >
                <Button
                  danger
                  type="text"
                  icon={<DeleteOutlined />}
                  size="small"
                  disabled={record.is_active}
                  loading={
                    deleteMutation.isPending && deleteMutation.variables === record.id
                  }
                  aria-label={t("scenarios.deleteScenarioAria", { title: record.title })}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Popconfirm>
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  const isEmptyWithoutSearch =
    !scenariosQuery.isLoading &&
    filteredScenarios.length === 0 &&
    !searchQuery.trim();

  return (
    <div>
      <PageHeader
        title={t("scenarios.title")}
        subtitle={t("scenarios.subtitle")}
        onRefresh={() => scenariosQuery.refetch()}
        refreshLoading={scenariosQuery.isFetching}
        actions={
          canCreate ? (
            <Button
              type={isEmptyWithoutSearch ? "default" : "primary"}
              icon={<PlusOutlined />}
              onClick={openCreateModal}
            >
              {t("scenarios.createScenario")}
            </Button>
          ) : undefined
        }
      />

      <DataTable<ScenarioRead>
        tableKey="scenarios"
        rowKey="id"
        loading={scenariosQuery.isLoading}
        error={scenariosQuery.error}
        onRetry={() => scenariosQuery.refetch()}
        columns={columns}
        dataSource={filteredScenarios}
        size="middle"
        leftToolbar={
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
            placeholder={t("scenarios.searchPlaceholder")}
            aria-label={t("scenarios.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ maxWidth: 320 }}
          />
        }
        onRow={(record) => ({
          onClick: () => navigate(`/scenarios/${record.id}`),
          style: { cursor: "pointer" },
        })}
        locale={{
          emptyText: scenariosQuery.isLoading ? undefined : (
            <EmptyState
              title={t("scenarios.emptyTitle")}
              description={t("scenarios.emptyDescription")}
              primaryAction={
                canCreate ? (
                  <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
                    {t("scenarios.createScenarioPlus")}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
      />

      <Modal
        title={t("scenarios.newScenarioTitle")}
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={submitCreate}
        confirmLoading={createMutation.isPending}
        okText={t("common.create")}
        cancelText={t("common.cancel")}
        destroyOnHidden
      >
        <Form form={createForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="title"
            label={t("scenarios.titleLabel")}
            rules={[{ required: true, message: t("scenarios.titleRequired") }]}
          >
            <Input
              autoFocus
              placeholder={t("scenarios.titlePlaceholder")}
            />
          </Form.Item>
          <Form.Item name="description" label={t("scenarios.descriptionOptionalLabel")}>
            <Input.TextArea
              rows={3}
              placeholder={t("scenarios.descriptionPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

// ─────────────────────────── Edit page (PER-66 / H5) ─────────────────────

export function AdminScenarioEdit() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const workspace = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const canEdit = Boolean(
    me?.is_superuser ||
      (me?.permissions ? me.permissions.includes("scenarios.edit") : me?.role === "admin"),
  );
  const tagColorProps = useTagColorProps();

  const [graph, setGraph] = useState<ScenarioGraphV2>(() => emptyGraph());
  const [rawMode, setRawMode] = useUrlParam("mode", "flowchart");
  const editorMode =
    rawMode === "constructor" || rawMode === "json" || rawMode === "flowchart"
      ? rawMode
      : "flowchart";
  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(emptyGraph(), null, 2),
  );
  const [jsonParseError, setJsonParseError] = useState<string | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const initialStateRef = useRef<string>("");
  const loadedScenarioIdRef = useRef<string | null>(null);

  const watchedTitle = Form.useWatch("title", form) as string | undefined;
  const watchedRagIds = Form.useWatch("rag_document_ids", form) as string[] | undefined;

  const tdataQ = useQuery({
    queryKey: ["test-data", workspace?.id ?? "none"],
    queryFn: () => listTestData(workspace?.id),
    enabled: Boolean(workspace?.id),
  });
  const tdataVars = (tdataQ.data ?? []).map((d) => ({
    key: `test_data.${d.key}`,
    value: d.value,
  }));

  const scenariosQuery = useQuery({
    queryKey: ["scenarios", workspace?.id ?? "none"],
    queryFn: () => listScenarios(workspace?.id),
    enabled: Boolean(workspace?.id),
  });
  const scenario = scenariosQuery.data?.find((s) => s.id === id) ?? null;

  const knowledgeQ = useQuery({
    queryKey: ["knowledge-documents", workspace?.id ?? "none"],
    queryFn: () => listKnowledgeDocuments(workspace?.id),
    enabled: Boolean(workspace?.id),
    staleTime: 60_000,
  });

  const canonicalizeGraphForDirtyCheck = useCallback((g: ScenarioGraphV2) => {
    return {
      version: g.version,
      nodes: g.nodes.map((n) => {
        const raw = (n.data ?? {}) as Record<string, unknown>;
        const cleanData: Record<string, unknown> = {};
        for (const k of Object.keys(raw).sort()) {
          const v = raw[k];
          if (v === undefined) continue;
          if (k.startsWith("_")) continue;
          if (
            (n.type === "start" || n.type === "end") &&
            k === "label" &&
            (v === "Старт" ||
              v === "Финиш" ||
              v === "Начало" ||
              v === "Конец" ||
              v === "Start" ||
              v === "End" ||
              v === "Finish" ||
              v === "")
          ) {
            continue;
          }
          cleanData[k] = v;
        }
        return {
          id: n.id,
          type: n.type,
          position: {
            x: Math.round((n.position?.x ?? 0) * 100) / 100,
            y: Math.round((n.position?.y ?? 0) * 100) / 100,
          },
          data: cleanData,
          parentId: n.parentId ?? null,
        };
      }),
      edges: g.edges.map((e) => {
        const raw = (e.data ?? {}) as Record<string, unknown>;
        const cleanEdgeData: Record<string, unknown> = {};
        for (const k of Object.keys(raw).sort()) {
          const v = raw[k];
          if (v === undefined || v === "") continue;
          if (k.startsWith("_")) continue;
          cleanEdgeData[k] = v;
        }
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          data: cleanEdgeData,
        };
      }),
    };
  }, []);

  useEffect(() => {
    if (!scenario) return;
    if (loadedScenarioIdRef.current === scenario.id) return;
    loadedScenarioIdRef.current = scenario.id;
    const loadedGraph = normalizeGraph(scenario.steps_json);
    setGraph(loadedGraph);
    setJsonText(JSON.stringify(loadedGraph, null, 2));
    setJsonParseError(null);
    const initial = {
      title: scenario.title,
      description: scenario.description ?? "",
      rag_document_ids: scenario.rag_document_ids ?? [],
    };
    form.setFieldsValue(initial);
    initialStateRef.current = JSON.stringify({
      ...initial,
      graph: canonicalizeGraphForDirtyCheck(loadedGraph),
    });
    setIsDirty(false);
  }, [scenario, form, canonicalizeGraphForDirtyCheck]);

  useEffect(() => {
    loadedScenarioIdRef.current = null;
  }, [id]);

  const computeDirtyAgainstInitial = (nextGraph: ScenarioGraphV2) => {
    if (!initialStateRef.current) return true;
    const vals = form.getFieldsValue(["title", "description", "rag_document_ids"]);
    const currentSnap = JSON.stringify({
      title: vals.title ?? scenario?.title ?? "",
      description: vals.description ?? scenario?.description ?? "",
      rag_document_ids: vals.rag_document_ids ?? scenario?.rag_document_ids ?? [],
      graph: canonicalizeGraphForDirtyCheck(nextGraph),
    });
    return currentSnap !== initialStateRef.current;
  };

  const handleGraphChange = (next: ScenarioGraphV2) => {
    setGraph(next);
    setIsDirty(computeDirtyAgainstInitial(next));
  };
  const handleFormChange = () => setIsDirty(computeDirtyAgainstInitial(graph));

  const graphIssues = useMemo(() => validateGraph(graph, t), [graph, t]);
  const graphErrors = useMemo(
    () => graphIssues.filter((i) => i.severity === "error"),
    [graphIssues],
  );

  const allScenariosMemo = useMemo(
    () =>
      (scenariosQuery.data ?? []).map((s) => ({
        id: s.id,
        title: s.title,
      })),
    [scenariosQuery.data],
  );

  const draftUnconnectedNodeIds = useMemo(() => {
    const connected = new Set<string>();
    for (const e of graph.edges) {
      connected.add(e.source);
      connected.add(e.target);
    }
    return new Set(
      graph.nodes
        .filter((n) => {
          if (n.type === "start" || n.type === "end" || n.type === "group") {
            return false;
          }
          if (connected.has(n.id)) return false;
          const d = (n.data ?? {}) as Record<string, unknown>;
          const lbl = String(d.label ?? "").trim();
          return lbl === "" || lbl === "Новый шаг" || lbl === "New step";
        })
        .map((n) => n.id),
    );
  }, [graph.nodes, graph.edges]);

  const hardGraphErrors = useMemo(() => {
    if (draftUnconnectedNodeIds.size === 0) return graphErrors;
    return graphErrors.filter((iss) => {
      const targetStr = String(iss.target ?? "");
      const isDraftTarget = Array.from(draftUnconnectedNodeIds).some(
        (nid) => targetStr === nid || targetStr.includes(nid),
      );
      if (isDraftTarget) return false;
      if (/Новый шаг|New step/i.test(iss.message)) return false;
      return true;
    });
  }, [graphErrors, draftUnconnectedNodeIds]);

  const onlyDraftUnconnectedErrors =
    graphErrors.length > 0 && hardGraphErrors.length === 0;

  const executableCount = useMemo(
    () =>
      graph.nodes.filter((n) =>
        isExecutableCategory((n.data as { _category?: string } | undefined)?._category, n.type),
      ).length,
    [graph.nodes],
  );

  const linearSteps = useMemo<LinearStepItem[] | null>(() => {
    const execNodes = graph.nodes.filter((n) => n.type !== "group");
    if (execNodes.length === 0) return [];
    const startNodes = execNodes.filter((n) => n.type === "start");
    const endNodes = execNodes.filter((n) => n.type === "end");
    if (startNodes.length !== 1 || endNodes.length !== 1) return null;

    const outgoing = new Map<string, string[]>();
    const incomingCount = new Map<string, number>();
    for (const e of graph.edges) {
      if (e.data?.loop || e.data?.condition) return null;
      const list = outgoing.get(e.source) ?? [];
      list.push(e.target);
      outgoing.set(e.source, list);
      incomingCount.set(e.target, (incomingCount.get(e.target) ?? 0) + 1);
    }

    for (const n of execNodes) {
      if (n.type === "end") {
        if ((outgoing.get(n.id) ?? []).length !== 0) return null;
      } else if ((outgoing.get(n.id) ?? []).length !== 1) {
        return null;
      }
      if (n.type !== "start" && (incomingCount.get(n.id) ?? 0) !== 1) {
        return null;
      }
      if (
        n.type !== "start" &&
        n.type !== "end" &&
        n.type !== "action" &&
        n.type !== "goal"
      ) {
        return null;
      }
    }

    const byId = new Map(execNodes.map((n) => [n.id, n]));
    const result: LinearStepItem[] = [];
    let cur: string | undefined = startNodes[0].id;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const node = byId.get(cur);
      if (!node) return null;
      if (node.type === "end") break;
      if (node.type === "action") {
        const d = (node.data ?? {}) as ActionNodeData;
        const {
          screen_name,
          action,
          element_label,
          value,
          expected_result,
          ...extra
        } = d;
        result.push({
          id: node.id,
          kind: "action",
          screen_name: screen_name ?? "",
          action: action ?? "tap",
          element_label: element_label ?? "",
          value,
          expected_result,
          position: node.position,
          extraData: extra,
        });
      } else if (node.type === "goal") {
        const d = (node.data ?? {}) as GoalNodeData & { label?: string; goal?: string };
        const {
          description,
          expected_outcome,
          max_steps,
          label,
          goal,
          ...extra
        } = d;
        result.push({
          id: node.id,
          kind: "goal",
          label,
          description: description ?? goal ?? "",
          expected_outcome,
          max_steps: typeof max_steps === "number" ? max_steps : 15,
          position: node.position,
          extraData: extra,
        });
      }
      cur = (outgoing.get(node.id) ?? [])[0];
    }

    if (seen.size !== execNodes.length) return null;
    return result;
  }, [graph]);

  const replaceGraphFromLinear = (steps: LinearStepItem[]) => {
    const prevStart = graph.nodes.find((n) => n.type === "start");
    const prevEnd = graph.nodes.find((n) => n.type === "end");
    const groupNodes = graph.nodes.filter((n) => n.type === "group");
    const startId = prevStart?.id ?? "start";
    const endId = prevEnd?.id ?? "end";
    const baseX = prevStart?.position?.x ?? 240;

    const nodes: ScenarioGraphV2["nodes"] = [
      ...groupNodes,
      {
        id: startId,
        type: "start",
        position: prevStart?.position ?? { x: baseX, y: 40 },
        data: prevStart?.data ?? {},
      },
    ];
    const edges: ScenarioGraphV2["edges"] = [];
    let prev = startId;

    steps.forEach((step, idx) => {
      const id = step.id || `n${idx}`;
      const pos = { x: baseX, y: 40 + (idx + 1) * 210 };
      if (step.kind === "goal") {
        nodes.push({
          id,
          type: "goal",
          position: pos,
          data: {
            ...(step.extraData ?? {}),
            ...(step.label ? { label: step.label } : {}),
            description: step.description,
            expected_outcome: step.expected_outcome || undefined,
            max_steps: step.max_steps ?? 15,
          },
        });
      } else {
        nodes.push({
          id,
          type: "action",
          position: pos,
          data: {
            ...(step.extraData ?? {}),
            screen_name: step.screen_name,
            action: step.action,
            element_label: step.element_label,
            value: step.value,
            expected_result: step.expected_result,
          },
        });
      }
      edges.push({
        id: `e_${prev}_${id}`,
        source: prev,
        target: id,
        data: {},
      });
      prev = id;
    });

    nodes.push({
      id: endId,
      type: "end",
      position: { x: baseX, y: 40 + (steps.length + 1) * 210 },
      data: prevEnd?.data ?? {},
    });
    edges.push({
      id: `e_${prev}_${endId}`,
      source: prev,
      target: endId,
      data: {},
    });
    handleGraphChange({ version: 2, nodes, edges });
  };

  const guardNavigate = (to: string) => {
    if (!isDirty) {
      navigate(to);
      return;
    }
    setLeaveTarget(to);
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const updateMutation = useMutation({
    mutationFn: ({ payload }: { payload: Record<string, unknown> }) =>
      updateScenario(id!, payload),
    onSuccess: () => {
      notify.success(t("scenarios.saved"));
      queryClient.invalidateQueries({ queryKey: ["scenarios"] });
      setIsDirty(false);
    },
    onError: (err: unknown) => {
      const raw = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const msg =
        typeof raw === "string"
          ? raw
          : raw && typeof raw === "object" && "message" in raw
            ? (raw as { message: string }).message
            : t("scenarios.saveFailed");
      notify.error(msg);
    },
  });

  const handleEditorModeChange = (nextMode: string) => {
    if (nextMode === editorMode) return;
    if (editorMode === "json" && jsonParseError) {
      notify.error(t("scenarios.fixJsonBeforeSwitch"));
      return;
    }
    if (nextMode === "json") {
      setJsonText(JSON.stringify(graph, null, 2));
      setJsonParseError(null);
    }
    setRawMode(nextMode);
  };

  const handleJsonTextChange = (raw: string) => {
    setJsonText(raw);
    setIsDirty(true);
    try {
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        !Array.isArray(parsed.nodes) ||
        !Array.isArray(parsed.edges)
      ) {
        setJsonParseError(t("scenarios.jsonRootError"));
        return;
      }
      setJsonParseError(null);
      setGraph({
        version: 2,
        nodes: parsed.nodes,
        edges: parsed.edges,
      });
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : t("scenarios.jsonSyntaxError");
      setJsonParseError(detail);
    }
  };

  const handleSave = () => {
    if (!id) return;
    if (jsonParseError) {
      notify.error(t("scenarios.cannotSaveInvalidJson", { error: jsonParseError }));
      return;
    }
    if (graphErrors.length > 0) {
      notify.warning(
        onlyDraftUnconnectedErrors
          ? t("scenarios.connectDraftBeforeSave")
          : t("scenarios.fixSchemaBeforeSave", { count: graphErrors.length }),
      );
      return;
    }
    form.validateFields().then((values) => {
      updateMutation.mutate({
        payload: {
          title: (values.title ?? scenario?.title ?? "").trim(),
          description: values.description || undefined,
          steps_json: graph as unknown as Record<string, unknown>,
          rag_document_ids: (values.rag_document_ids ?? []).length
            ? values.rag_document_ids
            : null,
        },
      });
    });
  };

  const handleToggleActive = (active: boolean) => {
    if (!id) return;
    updateMutation.mutate({ payload: { is_active: active } });
  };

  if (scenariosQuery.error) {
    return <QueryErrorAlert error={scenariosQuery.error} onRetry={() => scenariosQuery.refetch()} />;
  }

  if (workspace?.id && !scenario && !scenariosQuery.isPending) {
    return (
      <EmptyState
        title={t("scenarios.notFound")}
        primaryAction={
          <Link to="/scenarios">
            <Button icon={<ArrowLeftOutlined />}>{t("scenarios.backToList")}</Button>
          </Link>
        }
      />
    );
  }

  const displayTitle = (watchedTitle ?? scenario?.title ?? "").trim() || t("common.loading");
  const ragCount = (watchedRagIds ?? scenario?.rag_document_ids ?? []).length;

  const saveDisabledReason = !canEdit
    ? t("scenarios.noEditPermission", {
        defaultValue: "Недостаточно прав для сохранения сценария",
      })
    : jsonParseError
      ? t("scenarios.fixJsonBeforeSave")
      : onlyDraftUnconnectedErrors
        ? t("scenarios.connectDraftBeforeSave")
        : graphErrors.length > 0
          ? t("scenarios.fixSchemaBeforeSave", { count: graphErrors.length })
          : !isDirty
            ? t("scenarios.noUnsavedChanges")
            : "";
  const isSaveDisabled =
    !canEdit || !isDirty || graphErrors.length > 0 || Boolean(jsonParseError);

  return (
    <VarsCtx.Provider value={tdataVars}>
      {!canEdit && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 10 }}
          title={t("scenarios.readOnlyNotice", {
            defaultValue:
              "Режим просмотра: у вашей роли нет прав на изменение сценария.",
          })}
        />
      )}
      {/* Row 1: Compact above-the-fold toolbar (H5) */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minWidth: 0, flex: "1 1 280px" }}>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => guardNavigate("/scenarios")}
            aria-label={t("scenarios.backToList")}
          >
            {t("scenarios.backShort")}
          </Button>
          <Typography.Title
            level={4}
            style={{ margin: 0, minWidth: 0 }}
            editable={
              scenario && canEdit
                ? {
                    onChange: (nextVal) => {
                      const trimmed = nextVal.trim();
                      if (trimmed && trimmed !== watchedTitle) {
                        form.setFieldValue("title", trimmed);
                        setIsDirty(true);
                      }
                    },
                  }
                : false
            }
          >
            {displayTitle}
          </Typography.Title>
          <Tag style={{ margin: 0 }}>
            {pluralizeSteps(executableCount, isEn)}
          </Tag>
        </div>

        <Space wrap size={8}>
          {scenario && (
            <Tooltip
              title={
                scenario.is_active
                  ? t("scenarios.activeTooltipOn")
                  : t("scenarios.activeTooltipOff")
              }
            >
              <Switch
                checked={scenario.is_active}
                disabled={!canEdit}
                onChange={handleToggleActive}
                checkedChildren={t("scenarios.statusActive")}
                unCheckedChildren={t("scenarios.statusInactive")}
                loading={updateMutation.isPending}
                aria-label={t("scenarios.toggleScenarioAria", { title: scenario.title })}
              />
            </Tooltip>
          )}
          <Segmented
            value={editorMode}
            onChange={(v) => handleEditorModeChange(v as string)}
            options={[
              { value: "constructor", label: t("scenarios.modeConstructor") },
              { value: "flowchart", label: t("scenarios.modeFlowchart") },
              { value: "json", label: t("scenarios.modeJson") },
            ]}
          />
          {canEdit && (
            <Tooltip
              title={saveDisabledReason}
              trigger={["hover", "focus"]}
            >
              <Button
                type="primary"
                loading={updateMutation.isPending}
                aria-disabled={isSaveDisabled}
                aria-label={
                  isSaveDisabled && saveDisabledReason
                    ? `${t("common.save")} — ${saveDisabledReason}`
                    : t("common.save")
                }
                onClick={() => {
                  if (isSaveDisabled) {
                    if (jsonParseError) {
                      notify.error(
                        t("scenarios.cannotSaveInvalidJson", {
                          error: jsonParseError,
                        }),
                      );
                    } else if (graphErrors.length > 0) {
                      notify.warning(
                        onlyDraftUnconnectedErrors
                          ? t("scenarios.connectDraftBeforeSave")
                          : t("scenarios.fixSchemaBeforeSave", {
                              count: graphErrors.length,
                            }),
                      );
                    }
                    return;
                  }
                  handleSave();
                }}
                style={
                  isSaveDisabled
                    ? { opacity: 0.52, cursor: "not-allowed" }
                    : undefined
                }
              >
                {t("common.save")}
              </Button>
            </Tooltip>
          )}
        </Space>
      </div>

      <Form form={form} layout="vertical" onValuesChange={handleFormChange}>
        {/* Collapsible metadata & KB panel — closed by default when editing existing scenario so canvas stays >= 560px above fold */}
        <Collapse
          size="small"
          defaultActiveKey={[]}
          style={{ marginBottom: 10 }}
          items={[
            {
              key: "metadata",
              forceRender: true,
              label: (
                <Space size={8} wrap>
                  <SettingOutlined />
                  <Typography.Text strong style={{ fontSize: 13 }}>
                    {t("scenarios.metadataCollapseTitle")}
                  </Typography.Text>
                  <Tag
                    {...tagColorProps(ragCount > 0 ? "purple" : "default", {
                      margin: 0,
                      fontSize: 11,
                    })}
                  >
                    <BookOutlined style={{ marginRight: 4 }} />
                    {ragCount > 0
                      ? t("scenarios.metadataSummaryRag", { count: ragCount })
                      : t("scenarios.metadataSummaryAllKb")}
                  </Tag>
                  {scenario && (
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      {t("scenarios.createdAt", {
                        date: formatDate(scenario.created_at, isEn),
                      })}
                    </Typography.Text>
                  )}
                </Space>
              ),
              children: (
                <Row gutter={[12, 0]}>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="title"
                      label={
                        <LabelWithHint
                          label={t("scenarios.titleLabel")}
                          hint={t("scenarios.titleHint")}
                        />
                      }
                      rules={[{ required: true, message: t("scenarios.titleRequired") }]}
                      style={{ marginBottom: 12 }}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="rag_document_ids"
                      label={
                        <LabelWithHint
                          label={t("scenarios.ragDocsLabel")}
                          hint={t("scenarios.ragDocsHint")}
                        />
                      }
                      extra={t("scenarios.ragDocsExtra")}
                      style={{ marginBottom: 12 }}
                    >
                      <Select
                        mode="multiple"
                        allowClear
                        placeholder={t("scenarios.ragDocsPlaceholder")}
                        loading={knowledgeQ.isLoading}
                        options={(knowledgeQ.data ?? []).map((d) => ({
                          value: d.id,
                          label: d.title,
                        }))}
                        showSearch={{ optionFilterProp: "label" }}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24}>
                    <Form.Item
                      name="description"
                      label={
                        <LabelWithHint
                          label={t("scenarios.descriptionLabel")}
                          hint={t("scenarios.descriptionHint")}
                        />
                      }
                      style={{ marginBottom: 4 }}
                    >
                      <Input.TextArea rows={2} />
                    </Form.Item>
                  </Col>
                </Row>
              ),
            },
          ]}
        />

        {graphIssues.length > 0 && (
          <Alert
            style={{ marginBottom: 10 }}
            type={
              hardGraphErrors.length > 0
                ? "error"
                : onlyDraftUnconnectedErrors
                  ? "info"
                  : "warning"
            }
            showIcon
            title={
              hardGraphErrors.length > 0
                ? t("scenarios.schemaErrorsTitle", { count: hardGraphErrors.length })
                : onlyDraftUnconnectedErrors
                  ? t("scenarios.schemaDraftInfoTitle")
                  : t("scenarios.schemaWarningsTitle", { count: graphIssues.length })
            }
            description={
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                {graphIssues.map((iss, idx) => (
                  <li key={`${iss.target}-${idx}`}>{iss.message}</li>
                ))}
              </ul>
            }
          />
        )}

        {editorMode === "json" ? (
          <Suspense fallback={<Skeleton active paragraph={{ rows: 10 }} />}>
            <LazyJsonScenarioEditor
              value={jsonText}
              onChange={handleJsonTextChange}
              parseError={jsonParseError}
              variables={tdataVars}
              height={580}
            />
          </Suspense>
        ) : editorMode === "flowchart" ? (
          <div style={{ marginBottom: 16 }}>
            <Suspense fallback={<Skeleton active paragraph={{ rows: 10 }} />}>
              <LazyGraphEditor
                value={graph}
                onChange={handleGraphChange}
                variables={tdataVars}
                allScenarios={allScenariosMemo}
                currentScenarioId={id}
                workspaceId={workspace?.id ?? null}
                height={580}
              />
            </Suspense>
          </div>
        ) : linearSteps === null ? (
          <Alert
            type="warning"
            showIcon
            title={t("scenarios.nonLinearTitle")}
            description={t("scenarios.nonLinearDesc")}
          />
        ) : (
          <StepEditor
            steps={linearSteps}
            onChange={(next) => replaceGraphFromLinear(next)}
          />
        )}
      </Form>

      <Modal
        open={leaveTarget !== null}
        title={t("scenarios.unsavedModalTitle")}
        onCancel={() => setLeaveTarget(null)}
        onOk={() => {
          const target = leaveTarget;
          setLeaveTarget(null);
          if (target) navigate(target);
        }}
        okText={t("scenarios.leaveBtn")}
        okButtonProps={{ danger: true }}
        cancelText={t("scenarios.stayBtn")}
        destroyOnHidden
      >
        <Typography.Text>{t("scenarios.unsavedModalBody")}</Typography.Text>
      </Modal>
    </VarsCtx.Provider>
  );
}
