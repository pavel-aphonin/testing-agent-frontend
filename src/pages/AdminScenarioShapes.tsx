import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import { AdminRecord } from "./AdminRecord";
import "./admin-design.css";
/**
 * Admin page for managing the scenario-shapes dictionary (PER-90).
 */

import {
  DeleteOutlined,
  FilterOutlined,
  SearchOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Button,
  Col,
  ColorPicker,
  Drawer,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  createScenarioShape,
  deleteScenarioShape,
  listScenarioShapes,
  updateScenarioShape,
} from "@/api/scenarioShapes";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { LabelWithHint } from "@/components/LabelWithHint";
import { PageHeader } from "@/components/PageHeader";
import { FALLBACK_ACTIONS } from "@/components/scenario/graph/useScenarioDictionaries";
import { EN_SCENARIO_SHAPES_OVERLAY, useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type {
  ScenarioShapeAttribute,
  ScenarioShapeRead,
} from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const CYRILLIC_RE = /[А-Яа-яЁё]/;

const CATEGORY_CODES = [
  "start",
  "end",
  "action",
  "goal",
  "decision",
  "wait",
  "screen_check",
  "loop_back",
  "sub_scenario",
  "group",
] as const;

const GEOMETRY_CODES = [
  "circle",
  "rect",
  "diamond",
  "pill",
  "trapezoid",
  "hexagon",
  "container",
] as const;

const ATTR_TYPE_CODES = [
  "string",
  "number",
  "boolean",
  "action_verb",
  "scenario_link",
] as const;

export function AdminScenarioShapes({ embedded = false }: { embedded?: boolean } = {}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const qc = useQueryClient();
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const user = useAuthStore((s) => s.user);
  const canEditShapes = Boolean(
    user?.is_superuser || user?.permissions?.includes("dictionaries.edit"),
  );
  const canDeleteShapes = Boolean(
    user?.is_superuser || user?.permissions?.includes("dictionaries.delete") || canEditShapes,
  );
  const sysActions = useSystemDict("action-types", true);
  const allActionsDict = useSystemDict("action-types");

  const categories = useMemo(
    () =>
      CATEGORY_CODES.map((code) => ({
        value: code,
        label: t(`scenarioShapes.categories.${code}`),
      })),
    [t],
  );

  const geometries = useMemo(
    () =>
      GEOMETRY_CODES.map((code) => ({
        value: code,
        label: t(`scenarioShapes.geometries.${code}`),
      })),
    [t],
  );

  const attrTypes = useMemo(
    () =>
      ATTR_TYPE_CODES.map((code) => ({
        value: code,
        label: t(`scenarioShapes.attrTypes.${code}`),
      })),
    [t],
  );

  const actionSelectOptions = useMemo(
    () =>
      sysActions.rows.length > 0
        ? sysActions.rows.map((r) => ({ value: r.code, label: `${r.name} (${r.code})` }))
        : FALLBACK_ACTIONS.map((a) => ({ value: a.value, label: `${a.label} (${a.value})` })),
    [sysActions.rows],
  );
  const actionLabelByCode = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of FALLBACK_ACTIONS) m.set(a.value, a.label);
    for (const r of allActionsDict.rows) {
      if (r.code && r.name) m.set(r.code, r.name);
    }
    return m;
  }, [allActionsDict.rows]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ScenarioShapeRead | null>(null);
  const [form] = Form.useForm();

  const shapesQ = useQuery({
    queryKey: ["scenario-shapes"],
    queryFn: listScenarioShapes,
  });

  const displayShapes = useMemo<ScenarioShapeRead[]>(() => {
    const raw = shapesQ.data ?? [];
    if (!isEn) return raw;
    return raw.map((s) => {
      const tr = EN_SCENARIO_SHAPES_OVERLAY[s.code];
      if (!tr) return s;
      if (!s.is_builtin && !CYRILLIC_RE.test(s.name)) return s;
      return {
        ...s,
        name: tr.name,
        description:
          tr.description &&
          (!s.description || s.is_builtin || CYRILLIC_RE.test(s.description))
            ? tr.description
            : s.description,
      };
    });
  }, [isEn, shapesQ.data]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const needle = search.trim().toLowerCase();
  const matches = displayShapes.filter(shape =>
    (!category || shape.category === category) && (!needle ||
      [shape.name, shape.code, shape.description].some(value => value?.toLowerCase().includes(needle))));
  const resetFilters = () => { setSearch(""); setCategory(""); };

  const createM = useMutation({
    mutationFn: createScenarioShape,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scenario-shapes"] });
      resetFilters();
      notify.success(t("scenarioShapes.createdToast"));
      setDrawerOpen(false);
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("scenarioShapes.createFailedToast")),
  });

  const updateM = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      updateScenarioShape(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scenario-shapes"] });
      notify.success(t("scenarioShapes.savedToast"));
      setDrawerOpen(false);
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("scenarioShapes.saveFailedToast")),
  });

  const deleteM = useMutation({
    mutationFn: deleteScenarioShape,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scenario-shapes"] });
      notify.success(t("scenarioShapes.deletedToast"));
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("scenarioShapes.deleteFailedToast")),
  });

  useEffect(() => {
    if (!drawerOpen) return;
    form.setFieldsValue(
      editing
        ? {
            code: editing.code,
            name: editing.name,
            description: editing.description ?? "",
            category: editing.category,
            geometry: editing.geometry,
            color: editing.color,
            icon: editing.icon ?? "",
            action_code: editing.action_code ?? "",
            attributes: editing.attributes ?? [],
            sort_order: editing.sort_order,
          }
        : {
            code: "",
            name: "",
            description: "",
            category: "action",
            geometry: "rect",
            color: "#1677ff",
            icon: "",
            action_code: "tap",
            attributes: [],
            sort_order: 100,
          },
    );
  }, [drawerOpen, editing, form]);

  const sysBadgeText = t("dictionaries.common.systemShort", {
    defaultValue: isEn ? "Sys" : "Сист.",
  });
  const sysRecordTooltip = t("scenarioShapes.builtinTooltip", {
    defaultValue: isEn
      ? "System shape — code, category, and deletion are protected"
      : "Системная фигура — код, категория и удаление защищены",
  });
  const sysDeleteDisabledTooltip = t("scenarioShapes.builtinDeleteDisabledTooltip", {
    defaultValue: isEn
      ? "System shapes cannot be deleted"
      : "Системную фигуру нельзя удалить",
  });

  const columns: DataTableColumn<ScenarioShapeRead>[] = useMemo(
    () => [
      {
        title: t("scenarioShapes.columns.name"),
        dataIndex: "name",
        key: "name",
        minWidth: 190,
        sorter: (a, b) => a.name.localeCompare(b.name),
        render: (_: unknown, r) => (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "nowrap",
              gap: 6,
              minWidth: 0,
            }}
          >
            <span
              style={{
                display: "inline-block",
                width: 14,
                height: 14,
                borderRadius: r.geometry === "circle" ? "50%" : 3,
                background: r.color,
                border: `1px solid ${token.colorBorder}`,
                flexShrink: 0,
              }}
            />
            <AdminRecord title={r.name} section={t("scenarioShapes.title")} fields={[
              [isEn?"Source":"Источник",r.is_builtin ? (isEn?"System":"Системная") : (isEn?"Custom":"Пользовательская")],
              [t("dictionaries.common.code"),r.code],
              [t("scenarioShapes.columns.category"),categories.find(c=>c.value===r.category)?.label??r.category],
              [isEn?"Geometry":"Геометрия",geometries.find(g=>g.value===r.geometry)?.label??r.geometry],
              [isEn?"Action":"Действие",r.action_code],
              [isEn?"Settings":"Настройки",r.attributes?.length || (isEn?"No fields":"Нет полей")],
            ]}/>
            {r.is_builtin && (
              <Tooltip title={sysRecordTooltip}>
                <Tag
                  {...tagColorProps("orange", {
                    fontSize: 10,
                    lineHeight: "16px",
                    paddingInline: 4,
                    marginRight: 0,
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                  })}
                >
                  {sysBadgeText}
                </Tag>
              </Tooltip>
            )}
          </div>
        ),
      },
      {
        title: t("scenarioShapes.columns.code"),
        dataIndex: "code",
        key: "code",
        width: 120,
        ellipsis: { showTitle: true },
        render: (v: unknown) => {
          const val = String(v ?? "");
          return (
            <Typography.Text
              code
              ellipsis={{ tooltip: val }}
              style={{ display: "block", maxWidth: "100%", fontSize: 11.5, whiteSpace: "nowrap" }}
            >
              {val}
            </Typography.Text>
          );
        },
      },
      {
        title: t("scenarioShapes.columns.category"),
        dataIndex: "category",
        key: "category",
        width: 170,
        ellipsis: { showTitle: true },
        render: (v: unknown) => {
          const code = String(v ?? "");
          const label = categories.find((c) => c.value === code)?.label ?? code;
          return (
            <Typography.Text
              ellipsis={{ tooltip: label }}
              style={{ display: "block", maxWidth: "100%" }}
            >
              {label}
            </Typography.Text>
          );
        },
      },
      {
        title: t("scenarioShapes.columns.geometry"),
        dataIndex: "geometry",
        key: "geometry",
        width: 120,
        ellipsis: { showTitle: true },
        defaultVisible: !embedded,
        render: (v: unknown) => {
          const code = String(v ?? "");
          const label = geometries.find((g) => g.value === code)?.label ?? code;
          return (
            <Typography.Text
              ellipsis={{ tooltip: label }}
              style={{ display: "block", maxWidth: "100%" }}
            >
              {label}
            </Typography.Text>
          );
        },
      },
      {
        title: t("scenarioShapes.columns.action"),
        dataIndex: "action_code",
        key: "action_code",
        width: 132,
        ellipsis: { showTitle: true },
        render: (v: unknown) => {
          if (!v) return <Typography.Text type="secondary">—</Typography.Text>;
          const code = String(v);
          const label = actionLabelByCode.get(code);
          return label ? (
            <Typography.Text
              ellipsis={{ tooltip: label }}
              style={{ display: "block", maxWidth: "100%" }}
            >
              {label}
            </Typography.Text>
          ) : (
            <Typography.Text
              code
              ellipsis={{ tooltip: code }}
              style={{ display: "block", maxWidth: "100%", fontSize: 11.5 }}
            >
              {code}
            </Typography.Text>
          );
        },
      },
      {
        title: t("scenarioShapes.columns.fieldsCount"),
        dataIndex: "attributes",
        key: "attributes_count",
        width: 84,
        defaultVisible: !embedded,
        render: (a: unknown) => (a as ScenarioShapeAttribute[] | undefined)?.length ?? 0,
      },
      {
        title: t("scenarioShapes.columns.order"),
        dataIndex: "sort_order",
        key: "sort_order",
        width: 88,
        defaultVisible: false,
        sorter: (a, b) => a.sort_order - b.sort_order,
      },
      ...(canEditShapes || canDeleteShapes
        ? [
            {
              title: t("scenarioShapes.columns.actions"),
              key: "actions",
              width: 104,
              fixed: "right" as const,
              toggleable: false,
              render: (_: unknown, r: ScenarioShapeRead) => (
                <Space size={4}>
                  {canEditShapes && (
                    <Tooltip title={t("common.edit")}>
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        aria-label={t("dictionaries.common.editAria", { name: r.name })}
                        onClick={() => {
                          const raw = (shapesQ.data ?? []).find((s) => s.id === r.id) ?? r;
                          setEditing(raw);
                          setDrawerOpen(true);
                        }}
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </Tooltip>
                  )}
                  {canDeleteShapes &&
                    (r.is_builtin ? (
                      <Tooltip title={sysDeleteDisabledTooltip}>
                        <span style={{ display: "inline-flex" }}>
                          <Button
                            danger
                            disabled
                            size="small"
                            icon={<DeleteOutlined />}
                            aria-label={t("dictionaries.common.deleteAria", { name: r.name })}
                            style={{ minWidth: 28, minHeight: 28 }}
                          />
                        </span>
                      </Tooltip>
                    ) : (
                      <ConfirmRemoval
                        name={r.name}
                        title={t("scenarioShapes.deleteShapeConfirmTitle")}
                        description={t("scenarioShapes.deleteShapeConfirmDesc")}
                        onConfirm={() => deleteM.mutateAsync(r.id)}
                        okText={t("common.delete")}
                        cancelText={t("common.cancel")}
                      >
                        <Tooltip title={t("common.delete")}>
                          <Button
                            danger
                            size="small"
                            icon={<DeleteOutlined />}
                            aria-label={t("dictionaries.common.deleteAria", { name: r.name })}
                            loading={deleteM.isPending && deleteM.variables === r.id}
                            style={{ minWidth: 28, minHeight: 28 }}
                          />
                        </Tooltip>
                      </ConfirmRemoval>
                    ))}
                </Space>
              ),
            },
          ]
        : []),
    ],
    [
      actionLabelByCode,
      canDeleteShapes,
      canEditShapes,
      categories,
      deleteM,
      embedded,
      geometries,
      shapesQ.data,
      sysBadgeText,
      sysDeleteDisabledTooltip,
      sysRecordTooltip,
      t,
      tagColorProps,
      token.colorBorder,
    ],
  );

  const handleSave = async () => {
    const values = await form.validateFields();
    const colorHex =
      typeof values.color === "string"
        ? values.color
        : values.color?.toHexString?.() ?? "#1677ff";

    const origByKey = new Map<string, ScenarioShapeAttribute>(
      (editing?.attributes ?? []).map((a) => [a.key, a]),
    );
    const mergedAttributes: ScenarioShapeAttribute[] = (
      (values.attributes ?? []) as ScenarioShapeAttribute[]
    ).map((a) => ({
      ...(a?.key ? origByKey.get(a.key) : undefined),
      ...a,
    }));

    const payload = {
      ...values,
      color: colorHex,
      icon: values.icon || null,
      action_code: values.action_code || null,
      description: values.description || null,
      attributes: mergedAttributes,
    };
    if (editing) {
      updateM.mutate({ id: editing.id, payload });
    } else {
      createM.mutate(payload);
    }
  };

  const handleRefresh = () =>
    qc.invalidateQueries({ queryKey: ["scenario-shapes"] });

  const openNewDrawer = () => {
    setEditing(null);
    setDrawerOpen(true);
  };

  return (
    <section className={embedded ? "admin-embedded" : "admin-sheet"}>
      {embedded ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 16,
            flexWrap: "wrap",
          }}
        >
          <Typography.Text type="secondary" style={{ flex: "1 1 280px" }}>
            {t("scenarioShapes.subtitle")}
          </Typography.Text>
          <Space wrap>
            <Tooltip title={t("scenarioShapes.refreshTooltip")}>
              <Button
                icon={<ReloadOutlined />}
                aria-label={t("scenarioShapes.refreshTooltip")}
                onClick={handleRefresh}
                loading={shapesQ.isFetching && !shapesQ.isLoading}
              >
                {t("common.refresh")}
              </Button>
            </Tooltip>
            {canEditShapes && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openNewDrawer}
              >
                {t("scenarioShapes.addShape").replace(/^\+\s*/, "")}
              </Button>
            )}
          </Space>
        </div>
      ) : (
        <PageHeader
          title={t("scenarioShapes.title")}
          subtitle={t("scenarioShapes.subtitle")}
          onRefresh={handleRefresh}
          refreshLoading={shapesQ.isFetching}
          actions={
            canEditShapes ? (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openNewDrawer}
              >
                {t("scenarioShapes.addShape").replace(/^\+\s*/, "")}
              </Button>
            ) : undefined
          }
        />
      )}

      <DataTable<ScenarioShapeRead>
        tableKey={embedded ? "scenario-shapes-dict" : "scenario-shapes"}
        rowKey="id"
        scroll={{ x: "max-content" }}
        loading={shapesQ.isLoading}
        error={shapesQ.error}
        onRetry={() => shapesQ.refetch()}
        dataSource={matches}
        leftToolbar={
          <>
            <Input
              className="admin-list-search"
              type="search"
              prefix={<SearchOutlined />}
              placeholder={isEn ? "Name or code" : "Название или код"}
              aria-label={isEn ? "Name or code" : "Название или код"}
              allowClear
              value={search}
              onChange={event=>setSearch(event.target.value)}
            />
            <Dropdown trigger={["click"]} menu={{
              items: [{key:"all",label:isEn?"All categories":"Все категории"},
                ...categories.map(c=>({key:c.value,label:c.label}))],
              selectedKeys:[category || "all"],
              selectable:true,
              onClick:({key})=>setCategory(key==="all"?"":key),
            }}>
              <Button icon={<FilterOutlined />} aria-haspopup="menu">
                {categories.find(c=>c.value===category)?.label ?? (isEn?"Filters":"Фильтры")}
              </Button>
            </Dropdown>
            {(needle || category) && <Tag color="blue" role="status">
              {isEn ? "Matches" : "Найдено"} · {matches.length}
            </Tag>}
          </>
        }
        columns={columns}
        pagination={false}
        size="small"
        locale={{
          emptyText: shapesQ.isLoading ? undefined : needle || category ? (
            <EmptyState compact title={isEn ? "No matches" : "Нет совпадений"}
              primaryAction={<Button onClick={resetFilters}>{isEn ? "Reset filters" : "Сбросить фильтры"}</Button>} />
          ) : (
            <EmptyState compact title={isEn ? "No shapes" : "Нет фигур"} />
          ),
        }}
      />

      <Drawer
        rootClassName="admin-editor"
        open={drawerOpen}
        title={
          editing
            ? t("dictionaries.common.editTitle", { name: editing.name })
            : t("scenarioShapes.newShapeTitle")
        }
        onClose={() => setDrawerOpen(false)}
        size={620}
        destroyOnHidden
        styles={{ footer: { textAlign: "right" } }}
        footer={
          <Space>
            <Button onClick={() => setDrawerOpen(false)}>{t("common.cancel")}</Button>
            <Button
              type="primary"
              loading={createM.isPending || updateM.isPending}
              onClick={handleSave}
            >
              {t("common.save")}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="code"
            label={
              <LabelWithHint
                label={t("dictionaries.common.code")}
                hint={t("scenarioShapes.codeHint")}
              />
            }
            rules={[
              { required: true, message: t("scenarioShapes.codeRequired") },
              {
                pattern: /^[a-z][a-z0-9_]*$/,
                message: t("scenarioShapes.codePattern"),
              },
            ]}
          >
            <Input
              autoFocus={!editing?.is_builtin}
              disabled={Boolean(editing?.is_builtin)}
              placeholder={t("scenarioShapes.codePlaceholder")}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label={
              <LabelWithHint
                label={t("dictionaries.common.name")}
                hint={t("scenarioShapes.nameHint")}
              />
            }
            rules={[{ required: true, message: t("scenarioShapes.nameRequired") }]}
          >
            <Input
              autoFocus={Boolean(editing?.is_builtin)}
              placeholder={t("scenarioShapes.namePlaceholder")}
            />
          </Form.Item>
          <Form.Item name="description" label={t("dictionaries.common.description")}>
            <Input.TextArea
              rows={2}
              placeholder={t("scenarioShapes.descPlaceholder")}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="category"
                label={
                  <LabelWithHint
                    label={t("scenarioShapes.categoryLabel")}
                    hint={t("scenarioShapes.categoryHint")}
                  />
                }
                rules={[{ required: true }]}
              >
                <Select
                  disabled={Boolean(editing?.is_builtin)}
                  options={categories}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="geometry"
                label={
                  <LabelWithHint
                    label={t("scenarioShapes.geometryLabel")}
                    hint={t("scenarioShapes.geometryHint")}
                  />
                }
                rules={[{ required: true }]}
              >
                <Select
                  disabled={Boolean(editing?.is_builtin)}
                  options={geometries}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={6}>
              <Form.Item name="color" label={t("scenarioShapes.colorLabel")}>
                <ColorPicker />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="icon"
                label={
                  <LabelWithHint
                    label={t("scenarioShapes.iconLabel")}
                    hint={t("scenarioShapes.iconHint")}
                  />
                }
              >
                <Input placeholder={t("scenarioShapes.iconPlaceholder")} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="sort_order" label={t("scenarioShapes.orderLabel")}>
                <InputNumber min={0} max={9999} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            noStyle
            shouldUpdate={(prev, cur) => prev.category !== cur.category}
          >
            {({ getFieldValue }) =>
              getFieldValue("category") === "action" ? (
                <Form.Item
                  name="action_code"
                  label={
                    <LabelWithHint
                      label={t("scenarioShapes.agentActionTypeLabel")}
                      hint={t("scenarioShapes.agentActionTypeHint")}
                    />
                  }
                >
                  <Select
                    options={actionSelectOptions}
                    placeholder={t("scenarioShapes.selectActionPlaceholder")}
                  />
                </Form.Item>
              ) : null
            }
          </Form.Item>

          <Typography.Title level={5} style={{ marginTop: 8 }}>
            {t("scenarioShapes.editorFieldsHeading")}
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
            {t("scenarioShapes.editorFieldsHelpPrefix")} <code>node.data[key]</code>.
          </Typography.Paragraph>
          <Form.List name="attributes">
            {(fields, { add, remove }) => (
              <div>
                {fields.map((field) => (
                  <div
                    key={field.key}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "120px 150px minmax(0, 1fr) auto",
                      gap: 8,
                      alignItems: "start",
                      marginBottom: 8,
                    }}
                  >
                    <Form.Item
                      name={[field.name, "key"]}
                      rules={[
                        {
                          required: true,
                          message: t("scenarioShapes.attrKeyRequired"),
                        },
                      ]}
                      style={{ marginBottom: 0 }}
                    >
                      <Input placeholder={t("scenarioShapes.attrKeyPlaceholder")} />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, "label"]}
                      rules={[
                        {
                          required: true,
                          message: t("scenarioShapes.attrLabelRequired"),
                        },
                      ]}
                      style={{ marginBottom: 0 }}
                    >
                      <Input placeholder={t("scenarioShapes.attrLabelPlaceholder")} />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, "type"]}
                      style={{ marginBottom: 0 }}
                    >
                      <Select
                        options={attrTypes}
                        placeholder={t("scenarioShapes.attrTypePlaceholder")}
                        style={{ width: "100%" }}
                      />
                    </Form.Item>
                    <Popconfirm
                      title={t("scenarioShapes.deleteAttrConfirm")}
                      onConfirm={() => remove(field.name)}
                      okText={t("common.delete")}
                      cancelText={t("common.cancel")}
                      okButtonProps={{ danger: true }}
                    >
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label={t("scenarioShapes.deleteAttrAria")}
                        style={{ minWidth: 32, minHeight: 32 }}
                      />
                    </Popconfirm>
                  </div>
                ))}
                <Button
                  size="small"
                  type="dashed"
                  icon={<PlusOutlined />}
                  onClick={() => add({ type: "string" })}
                >
                  {t("scenarioShapes.addFieldBtn")}
                </Button>
              </div>
            )}
          </Form.List>
        </Form>
      </Drawer>
    </section>
  );
}
