import {
  ApartmentOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  BellOutlined,
  BookOutlined,
  BuildOutlined,
  BugOutlined,
  ClusterOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  FireOutlined,
  LockOutlined,
  MobileOutlined,
  PlusOutlined,
  TagsOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Form,
  Input,
  Radio,
  Segmented,
  Space,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  createCustomDictionary,
  listCustomDictionaries,
} from "@/api/customDictionaries";
import { DefectRefDictTab } from "@/components/DefectRefDictTab";
import { RefDictTab } from "@/components/RefDictTab";
import { AdminScenarioShapes } from "@/pages/AdminScenarioShapes";
import { CustomDictionaryItemsView } from "@/pages/CustomDictionaryItemsView";
import { WidgetPackagesPage } from "@/pages/WidgetPackagesPage";
import { WidgetTemplatesPage } from "@/pages/WidgetTemplatesPage";
import { DictAttributesTab } from "@/pages/DictAttributesTab";
import { DictNotificationTypesTab } from "@/pages/DictNotificationTypesTab";
import { DictRolesTab } from "@/pages/DictRolesTab";
import { DictWorkspacesTab } from "@/pages/DictWorkspacesTab";
import { useWorkspaceStore } from "@/store/workspace";
import { notify } from "@/utils/notify";

type TabKind = "system" | "user" | "all";

interface TabDef {
  key: string;
  label: React.ReactNode;
  icon: React.ReactNode;
  origin: "system" | "user";
  content: React.ReactNode;
}

export function Dictionaries() {
  const [searchParams, setSearchParams] = useSearchParams();
  const ws = useWorkspaceStore((s) => s.current);
  const activeTab = searchParams.get("tab") ?? "roles";
  const [origin, setOrigin] = useState<TabKind>("all");
  const [newDictOpen, setNewDictOpen] = useState(false);
  const [newDictForm] = Form.useForm();
  const qc = useQueryClient();

  // Fetch the workspace's per-workspace dictionaries so each becomes
  // its own tab in the left sidebar. The previous version lumped them
  // all into a single "custom" tab that opened a second split-pane —
  // PER-124 unifies the layout so the sidebar is the only navigation.
  const customDictsQ = useQuery({
    queryKey: ["custom-dicts", ws?.id ?? "none"],
    queryFn: () => (ws ? listCustomDictionaries(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const createDictM = useMutation({
    mutationFn: createCustomDictionary,
    onSuccess: (d) => {
      notify.success("Справочник создан");
      qc.invalidateQueries({ queryKey: ["custom-dicts"] });
      setNewDictOpen(false);
      newDictForm.resetFields();
      // Jump to the freshly created tab so the user can immediately
      // start adding items.
      setSearchParams({ tab: `custom-${d.id}` });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? "Ошибка"),
  });

  const allTabs: TabDef[] = useMemo(() => {
    const systemTabs: TabDef[] = [
      {
        key: "roles",
        label: "Роли",
        icon: <TeamOutlined />,
        origin: "system",
        content: <DictRolesTab />,
      },
      {
        key: "workspaces",
        label: "Рабочие пространства",
        icon: <AppstoreOutlined />,
        origin: "system",
        content: <DictWorkspacesTab />,
      },
      {
        key: "attributes",
        label: "Атрибуты",
        icon: <TagsOutlined />,
        origin: "system",
        content: <DictAttributesTab />,
      },
      {
        key: "notification-types",
        label: "Типы уведомлений",
        icon: <BellOutlined />,
        origin: "system",
        content: <DictNotificationTypesTab />,
      },
      {
        key: "platforms",
        label: "Платформы",
        icon: <ClusterOutlined />,
        origin: "system",
        content: (
          <RefDictTab
            kind="platforms"
            tableKey="ref.platforms"
            createLabel="Создать платформу"
            fields={[{ name: "sort_order", label: "Порядок", type: "number" }]}
          />
        ),
      },
      {
        key: "os-versions",
        label: "Версии ОС",
        icon: <ApartmentOutlined />,
        origin: "system",
        content: (
          <RefDictTab
            kind="os-versions"
            tableKey="ref.os-versions"
            createLabel="Создать версию ОС"
            fields={[
              {
                name: "platform_code",
                label: "Платформа",
                type: "select",
                required: true,
                options: [
                  { value: "ios", label: "iOS" },
                  { value: "android", label: "Android" },
                  { value: "desktop", label: "Desktop" },
                  { value: "web", label: "Web" },
                ],
              },
            ]}
            extraColumns={[
              {
                key: "platform_code",
                title: "Платформа",
                dataIndex: "platform_code",
                width: 120,
                filters: [
                  { text: "iOS", value: "ios" },
                  { text: "Android", value: "android" },
                  { text: "Desktop", value: "desktop" },
                  { text: "Web", value: "web" },
                ],
                onFilter: (v, r) => r.platform_code === v,
              },
            ]}
          />
        ),
      },
      {
        key: "device-types",
        label: "Типы устройств",
        icon: <MobileOutlined />,
        origin: "system",
        content: (
          <RefDictTab
            kind="device-types"
            tableKey="ref.device-types"
            createLabel="Создать устройство"
            fields={[
              {
                name: "platform_code",
                label: "Платформа",
                type: "select",
                required: true,
                options: [
                  { value: "ios", label: "iOS" },
                  { value: "android", label: "Android" },
                  { value: "desktop", label: "Desktop" },
                  { value: "web", label: "Web" },
                ],
              },
            ]}
            extraColumns={[
              {
                key: "platform_code",
                title: "Платформа",
                dataIndex: "platform_code",
                width: 120,
                filters: [
                  { text: "iOS", value: "ios" },
                  { text: "Android", value: "android" },
                  { text: "Desktop", value: "desktop" },
                  { text: "Web", value: "web" },
                ],
                onFilter: (v, r) => r.platform_code === v,
              },
            ]}
          />
        ),
      },
      {
        key: "action-types",
        label: "Типы действий",
        icon: <ThunderboltOutlined />,
        origin: "system",
        content: (
          <RefDictTab
            kind="action-types"
            tableKey="ref.action-types"
            createLabel="Создать действие"
            fields={[
              { name: "description", label: "Описание" },
              {
                name: "platform_scope",
                label: "Где доступно",
                type: "select",
                required: true,
                defaultValue: "universal",
                options: [
                  { value: "universal", label: "Везде" },
                  { value: "ios", label: "Только iOS" },
                  { value: "android", label: "Только Android" },
                  { value: "desktop", label: "Только Desktop" },
                  { value: "web", label: "Только Web" },
                ],
              },
            ]}
            extraColumns={[
              {
                key: "platform_scope",
                title: "Где",
                dataIndex: "platform_scope",
                width: 130,
                filters: [
                  { text: "Везде", value: "universal" },
                  { text: "iOS", value: "ios" },
                  { text: "Android", value: "android" },
                  { text: "Desktop", value: "desktop" },
                  { text: "Web", value: "web" },
                ],
                onFilter: (v, r) => r.platform_scope === v,
              },
            ]}
          />
        ),
      },
      {
        key: "test-data-types",
        label: "Типы тестовых данных",
        icon: <DatabaseOutlined />,
        origin: "system",
        content: (
          <RefDictTab
            kind="test-data-types"
            tableKey="ref.test-data-types"
            createLabel="Создать тип"
            fields={[]}
          />
        ),
      },
      {
        key: "app-categories",
        label: "Категории приложений",
        icon: <AppstoreAddOutlined />,
        origin: "system",
        content: (
          <RefDictTab
            kind="app-categories"
            tableKey="ref.app-categories"
            createLabel="Создать категорию"
            allowDeleteSystem
            fields={[
              { name: "icon", label: "Иконка", type: "emoji" },
              { name: "sort_order", label: "Порядок", type: "number" },
            ]}
            extraColumns={[
              {
                key: "icon",
                title: "Иконка",
                dataIndex: "icon",
                width: 80,
                render: (v: unknown) => (typeof v === "string" ? v : ""),
              },
              {
                key: "sort_order",
                title: "Порядок",
                dataIndex: "sort_order",
                width: 100,
                sorter: (a: { sort_order?: number }, b: { sort_order?: number }) =>
                  (a.sort_order ?? 0) - (b.sort_order ?? 0),
              },
            ]}
          />
        ),
      },
      {
        key: "defect-priorities",
        label: "Приоритеты дефектов",
        icon: <FireOutlined />,
        origin: "system",
        content: (
          <DefectRefDictTab
            kind="defect-priorities"
            itemNoun="приоритет"
            hint="Насколько срочно чинить дефект. Перетащите строки, чтобы изменить порядок (сверху — наивысший приоритет)."
          />
        ),
      },
      {
        key: "defect-severities",
        label: "Серьёзности дефектов",
        icon: <BugOutlined />,
        origin: "system",
        content: (
          <DefectRefDictTab
            kind="defect-severities"
            itemNoun="серьёзность"
            hint="Насколько критичен сам дефект. Перетащите строки, чтобы изменить порядок (сверху — самые тяжёлые)."
          />
        ),
      },
      {
        key: "scenario-shapes",
        label: "Фигуры сценариев",
        icon: <DeploymentUnitOutlined />,
        origin: "system",
        content: <AdminScenarioShapes embedded />,
      },
    ];

    // PER-121: workspace-scoped tabs — widgets live in the user
    // section because their content depends on the current workspace.
    const widgetTabs: TabDef[] = ws
      ? [
          {
            key: "widget-templates",
            label: (
              <Space size={6}>
                Шаблоны виджетов
                <Tag color="default" style={{ marginRight: 0 }}>
                  пользовательский
                </Tag>
              </Space>
            ),
            icon: <AppstoreAddOutlined />,
            origin: "user",
            content: <WidgetTemplatesPage embedded />,
          },
          {
            key: "widget-packages",
            label: (
              <Space size={6}>
                Пакеты виджетов
                <Tag color="default" style={{ marginRight: 0 }}>
                  пользовательский
                </Tag>
              </Space>
            ),
            icon: <BuildOutlined />,
            origin: "user",
            content: <WidgetPackagesPage embedded />,
          },
        ]
      : [];

    // PER-124: every per-workspace dictionary becomes its own sidebar
    // entry. Bookmark icon + small "пользовательский" tag so the user
    // can tell them apart from system dictionaries at a glance.
    const customTabs: TabDef[] = (customDictsQ.data ?? []).map((d) => ({
      key: `custom-${d.id}`,
      label: (
        <Space size={6}>
          {d.name}
          <Tag color="default" style={{ marginRight: 0 }}>
            пользовательский
          </Tag>
        </Space>
      ),
      icon: <BookOutlined />,
      origin: "user",
      content: (
        <CustomDictionaryItemsView
          dict={d}
          onDictDeleted={() => {
            // After deletion, go back to a known-safe tab.
            setSearchParams({ tab: "roles" });
          }}
        />
      ),
    }));

    return [...systemTabs, ...widgetTabs, ...customTabs];
  }, [customDictsQ.data, setSearchParams, ws]);

  const visibleTabs = useMemo(
    () => (origin === "all" ? allTabs : allTabs.filter((t) => t.origin === origin)),
    [origin, allTabs],
  );

  function openCreateCustomDict() {
    if (!ws) {
      notify.error("Выберите рабочее пространство");
      return;
    }
    newDictForm.resetFields();
    newDictForm.setFieldsValue({ kind: "linear", is_restricted: false });
    setNewDictOpen(true);
  }

  function submitNewDict(values: any) {
    if (!ws) return;
    createDictM.mutate({
      workspace_id: ws.id,
      code: values.code,
      name: values.name,
      description: values.description || undefined,
      kind: values.kind,
      is_restricted: values.is_restricted,
    });
  }

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <Typography.Title level={3} style={{ margin: 0 }}>
          Справочники
        </Typography.Title>
        <Space size="middle">
          <Segmented
            value={origin}
            onChange={(v) => setOrigin(v as TabKind)}
            options={[
              { label: "Все", value: "all" },
              { label: "Системные", value: "system" },
              { label: "Пользовательские", value: "user" },
            ]}
          />
          {/* "+ Новый" always visible — only enabled when a workspace
              is selected, because per-workspace dictionaries don't
              exist outside one. The button is intentionally placed
              next to the origin filter so it reads as a top-level
              action, not a per-tab one. */}
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateCustomDict}
            disabled={!ws}
          >
            Новый
          </Button>
        </Space>
      </div>

      {!ws && (
        <Alert
          style={{ marginBottom: 12 }}
          type="info"
          showIcon
          message="Выберите рабочее пространство в переключателе сверху, чтобы видеть и создавать пользовательские справочники"
        />
      )}

      {/* Vertical tabs — there are too many to scan horizontally.
          ``tabPosition="left"`` puts them as a sidebar inside the page
          so the user can pick one without scrolling. Both system and
          per-workspace dictionaries share this single list. */}
      <Tabs
        tabPosition="left"
        style={{ minHeight: 500 }}
        activeKey={activeTab}
        onChange={(key) => setSearchParams({ tab: key })}
        items={visibleTabs.map((t) => ({
          key: t.key,
          label: (
            <span>
              {t.icon} {t.label}
            </span>
          ),
          children: t.content,
        }))}
      />

      {/* Drawer for creating a new per-workspace dictionary. Mirrors
          the Drawer from WorkspaceDictionaries.tsx so admins coming
          from the old page see the same form. */}
      <Drawer
        title="Новый справочник"
        open={newDictOpen}
        onClose={() => setNewDictOpen(false)}
        width={480}
        extra={
          <Button
            type="primary"
            loading={createDictM.isPending}
            onClick={() => newDictForm.submit()}
          >
            Создать
          </Button>
        }
      >
        <Form form={newDictForm} layout="vertical" onFinish={submitNewDict}>
          <Form.Item
            name="code"
            label="Код"
            rules={[
              { required: true, message: "Обязательно" },
              {
                pattern: /^[a-z][a-z0-9_]*$/,
                message: "Только a-z, 0-9, _",
              },
            ]}
          >
            <Input placeholder="cities" />
          </Form.Item>
          <Form.Item name="name" label="Название" rules={[{ required: true }]}>
            <Input placeholder="Города" />
          </Form.Item>
          <Form.Item name="description" label="Описание">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="kind"
            label="Тип справочника"
            rules={[{ required: true }]}
          >
            <Radio.Group>
              <Radio value="linear">
                <UnorderedListOutlined /> Линейный (плоский список)
              </Radio>
              <Radio value="hierarchical">
                <ApartmentOutlined /> Иерархический (с группами)
              </Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item
            name="is_restricted"
            valuePropName="checked"
            extra="Когда включено — доступ только тем, кому явно выдан"
          >
            <Checkbox>
              <LockOutlined /> Ограничить доступ (персональные права)
            </Checkbox>
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
