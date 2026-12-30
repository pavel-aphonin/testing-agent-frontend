import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import { EditorDrawer } from "@/components/EditorDrawer";
import { AdminRecord } from "./AdminRecord";
import {
  CloudOutlined,
  DeleteOutlined,
  EditOutlined,
  LaptopOutlined,
  MobileOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  TabletOutlined,
  UsbOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Drawer,
  Form,
  Grid,
  Input,
  Modal,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AdminDeviceCatalog } from "./AdminDeviceCatalog";
import { useTranslation } from "react-i18next";

import {
  createDeviceConfig,
  deleteDeviceConfig,
  getAvailableConfigs,
  listAllDevices,
  toggleDeviceConfig,
  updateDeviceConfig,
} from "@/api/devices";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type {
  DeviceConfigRead,
  DeviceKind,
  DeviceScope,
  DiscoveredDeviceItem,
} from "@/types";
import { humanizeSimMeta } from "@/utils/humanize";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

type CategoryFilter =
  | "all"
  | "cloud_emulator"
  | "local_emulator"
  | "cloud_physical"
  | "local_physical";

type AddMode = "create_new" | "attach_emulator" | "attach_physical";

interface AddDeviceForm {
  scope: DeviceScope;
  is_active: boolean;
  name?: string;
  platform: "ios" | "android";
  device?: string;
  runtime?: string;
  discovered_key?: string;
  target_udid?: string;
  manual_model?: string;
  manual_os?: string;
}

export function AdminDevices({ embedded = false }: { embedded?: boolean } = {}) {
  const [params] = useSearchParams();
  const workspaceId = useWorkspaceStore((s) => s.current?.id);
  if (!embedded && params.get("manage") !== "1") return <AdminDeviceCatalog />;
  return <DeviceManager key={workspaceId} embedded={embedded} />;
}

function DeviceManager({ embedded }: { embedded: boolean }) {
  const {t, i18n} = useTranslation();
  const isEn = i18n.language.startsWith("en");
  const queryClient = useQueryClient();
  const [form] = Form.useForm<AddDeviceForm>();
  const me = useAuthStore((s) => s.user);
  const ws = useWorkspaceStore((s) => s.current);
  const hasPerm = (p: string) =>
    Boolean(
      me?.is_superuser ||
        me?.permissions?.includes(p) ||
        me?.permissions?.includes("dictionaries.edit") ||
        me?.role === "admin",
    );
  const canCreateCloud = hasPerm("devices.create");
  const canEditCloud = hasPerm("devices.edit");
  const canDeleteCloud = hasPerm("devices.delete");

  const tagColorProps = useTagColorProps();
  const platformsDict = useSystemDict("platforms");
  const activePlatformsDict = useSystemDict("platforms", true);
  const [searchQ, setSearchQ] = useUrlParam(embedded ? "deviceQuery" : "q", "");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [addMode, setAddMode] = useState<AddMode>("create_new");
  const [destroyOnHostById, setDestroyOnHostById] = useState<Record<string, boolean>>({});

  const devicesQuery = useQuery({
    queryKey: ["admin-devices", ws?.id ?? "none"],
    queryFn: () => listAllDevices(ws?.id),
  });

  const availableQuery = useQuery({
    queryKey: ["available-configs", ws?.id ?? "none"],
    queryFn: () => getAvailableConfigs(ws?.id),
    retry: false,
  });

  useEffect(() => {
    const curScope = form.getFieldValue("scope");
    if (!curScope) {
      form.setFieldsValue({
        scope: canCreateCloud ? "cloud" : "local",
        platform: "ios",
      });
    } else if (!canCreateCloud && curScope === "cloud") {
      form.setFieldValue("scope", "local");
    }
  }, [canCreateCloud, form]);

  const compactDeviceForm = !Grid.useBreakpoint().sm;
  const [adding, setAdding] = useState(false);
  const createMutation = useMutation({
    mutationFn: createDeviceConfig,
    onSuccess: () => {
      notify.success(t("adminDevices.added"));
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
      const prevScope = form.getFieldValue("scope") ?? (canCreateCloud ? "cloud" : "local");
      const prevPlatform = form.getFieldValue("platform") ?? "ios";
      setAdding(false);
      form.resetFields();
      form.setFieldsValue({ scope: prevScope, platform: prevPlatform });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const [editing, setEditing] = useState<DeviceConfigRead | null>(null);
  const [editName, setEditName] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editScope, setEditScope] = useState<DeviceScope>("local");
  const editMutation = useMutation({
    mutationFn: (device: DeviceConfigRead) =>
      updateDeviceConfig(device.id, {
        name: editName.trim(),
        ...(device.is_active !== editActive ? { is_active: editActive } : {}),
        ...(device.scope !== editScope ? { scope: editScope } : {}),
      }),
    onSuccess: () => {
      setEditing(null);
      notify.success(isEn ? "Device updated" : "Настройки сохранены");
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
    },
    onError: () => notify.error(isEn
      ? "Could not update the device. Check access to the connected computer."
      : "Не удалось обновить устройство. Проверьте доступ к подключённому компьютеру."),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      toggleDeviceConfig(id, active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, destroyOnHost }: { id: string; destroyOnHost: boolean }) =>
      deleteDeviceConfig(id, destroyOnHost),
    onSuccess: () => {
      notify.success(t("adminDevices.deleted"));
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const selectedPlatform = Form.useWatch("platform", form);

  const registeredUdids = useMemo(() => {
    const s = new Set<string>();
    for (const d of devicesQuery.data ?? []) {
      if (d.target_udid) s.add(d.target_udid);
    }
    return s;
  }, [devicesQuery.data]);

  const discoveredForMode = useMemo(() => {
    const wantKind: DeviceKind =
      addMode === "attach_physical" ? "physical" : "emulator";
    return (availableQuery.data?.discovered_devices ?? []).filter(
      (d) =>
        d.device_kind === wantKind &&
        (!selectedPlatform || d.platform === selectedPlatform) &&
        !registeredUdids.has(d.target_udid),
    );
  }, [availableQuery.data?.discovered_devices, addMode, selectedPlatform, registeredUdids]);

  const deviceTypeOptions = useMemo(() => {
    if (!availableQuery.data) return [];
    return (availableQuery.data.device_types ?? [])
      .filter((d) => !selectedPlatform || d.platform === selectedPlatform)
      .map((d) => ({
        value: JSON.stringify({ name: d.name, identifier: d.identifier }),
        label: humanizeSimMeta(d.name) || d.name,
      }));
  }, [availableQuery.data, selectedPlatform]);

  const runtimeOptions = useMemo(() => {
    if (!availableQuery.data) return [];
    return (availableQuery.data.runtimes ?? [])
      .filter((r) => !selectedPlatform || r.platform === selectedPlatform)
      .map((r) => ({
        value: JSON.stringify({ name: r.name, identifier: r.identifier }),
        label: humanizeSimMeta(r.name) || r.name,
      }));
  }, [availableQuery.data, selectedPlatform]);

  const handleDiscoveredPick = (udid: string) => {
    const found = (availableQuery.data?.discovered_devices ?? []).find(
      (x: DiscoveredDeviceItem) => x.target_udid === udid,
    );
    if (!found) return;
    form.setFieldsValue({
      platform: found.platform,
      name: found.name,
      target_udid: found.target_udid,
      manual_model: humanizeSimMeta(found.device_type) || found.device_type,
      manual_os: humanizeSimMeta(found.os_version) || found.os_version,
    });
  };

  const onFinish = (values: AddDeviceForm) => {
    if (createMutation.isPending) return;
    const scope: DeviceScope = values.scope || (canCreateCloud ? "cloud" : "local");
    if (addMode === "create_new") {
      if (!values.device || !values.runtime) return;
      const device = JSON.parse(values.device);
      const runtime = JSON.parse(values.runtime);
      createMutation.mutate({
        is_active: values.is_active,
        name: (values.name || "").trim() || undefined,
        device_kind: "emulator",
        scope,
        platform: values.platform,
        device_type: device.name,
        device_identifier: device.identifier,
        os_version: runtime.name,
        os_identifier: runtime.identifier,
        workspace_id: ws?.id ?? null,
      });
      return;
    }

    const deviceKind: DeviceKind =
      addMode === "attach_physical" ? "physical" : "emulator";
    const found = (availableQuery.data?.discovered_devices ?? []).find(
      (x) => x.target_udid === (values.target_udid || "").trim(),
    );
    const devType =
      (values.manual_model || "").trim() ||
      found?.device_type ||
      (values.platform === "ios" ? "iPhone" : "Android Device");
    const osVer =
      (values.manual_os || "").trim() ||
      found?.os_version ||
      (values.platform === "ios" ? "iOS" : "Android");

    createMutation.mutate({
      is_active: values.is_active,
      name: (values.name || "").trim() || found?.name || `${devType} · ${osVer}`,
      device_kind: deviceKind,
      scope,
      platform: values.platform,
      device_type: devType,
      device_identifier: found?.device_identifier || devType,
      os_version: osVer,
      os_identifier: found?.os_identifier || osVer,
      target_udid: (values.target_udid || "").trim(),
      runner_node_id: found?.runner_node_id ?? null,
      workspace_id: ws?.id ?? null,
    });
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
    queryClient.invalidateQueries({ queryKey: ["active-devices"] });
    queryClient.invalidateQueries({ queryKey: ["available-configs"] });
  };

  const categoryCounts = useMemo(() => {
    const all = devicesQuery.data ?? [];
    return {
      all: all.length,
      cloud_emulator: all.filter(
        (d) => d.scope === "cloud" && d.device_kind === "emulator",
      ).length,
      local_emulator: all.filter(
        (d) => d.scope === "local" && d.device_kind === "emulator",
      ).length,
      cloud_physical: all.filter(
        (d) => d.scope === "cloud" && d.device_kind === "physical",
      ).length,
      local_physical: all.filter(
        (d) => d.scope === "local" && d.device_kind === "physical",
      ).length,
    };
  }, [devicesQuery.data]);

  const filteredDevices = useMemo(() => {
    const rows = devicesQuery.data ?? [];
    const needle = searchQ.trim().toLowerCase();
    return rows.filter((r) => {
      if (categoryFilter === "cloud_emulator" && !(r.scope === "cloud" && r.device_kind === "emulator")) {
        return false;
      }
      if (categoryFilter === "local_emulator" && !(r.scope === "local" && r.device_kind === "emulator")) {
        return false;
      }
      if (categoryFilter === "cloud_physical" && !(r.scope === "cloud" && r.device_kind === "physical")) {
        return false;
      }
      if (categoryFilter === "local_physical" && !(r.scope === "local" && r.device_kind === "physical")) {
        return false;
      }
      if (!needle) return true;
      const dev = humanizeSimMeta(r.device_type).toLowerCase();
      const os = humanizeSimMeta(r.os_version).toLowerCase();
      const nm = (r.name || "").toLowerCase();
      const udid = (r.target_udid || "").toLowerCase();
      const plat = (
        platformsDict.byCode.get(r.platform)?.name ?? r.platform
      ).toLowerCase();
      return (
        nm.includes(needle) ||
        udid.includes(needle) ||
        r.device_identifier?.toLowerCase().includes(needle) ||
        dev.includes(needle) ||
        r.device_type.toLowerCase().includes(needle) ||
        os.includes(needle) ||
        r.os_version.toLowerCase().includes(needle) ||
        plat.includes(needle)
      );
    });
  }, [devicesQuery.data, categoryFilter, searchQ, platformsDict.byCode]);

  const canManageRow = (r: DeviceConfigRead, action: "edit" | "delete") => {
    if (r.scope === "local") {
      return Boolean(me?.id && r.owner_user_id === me.id);
    }
    return action === "edit" ? canEditCloud : canDeleteCloud;
  };

  const renderStateBadge = (r: DeviceConfigRead) => {
    const prov = r.provisioning_state || "ready";
    const st = (r.status_detail || "").toLowerCase();
    if (prov === "provisioning") {
      return (
        <Tag {...tagColorProps("processing", { margin: 0, fontSize: 11 })}>
          {t("adminDevices.stateProvisioning")}
        </Tag>
      );
    }
    if (prov === "error") {
      return (
        <Tooltip title={r.status_detail}>
          <Tag {...tagColorProps("red", { margin: 0, fontSize: 11 })}>
            {t("adminDevices.stateError")}
          </Tag>
        </Tooltip>
      );
    }
    if (st === "booted") {
      return (
        <Tag {...tagColorProps("green", { margin: 0, fontSize: 11 })}>
          {t("adminDevices.stateBooted")}
        </Tag>
      );
    }
    if (st === "connected") {
      return (
        <Tag {...tagColorProps("green", { margin: 0, fontSize: 11 })}>
          {t("adminDevices.stateConnected")}
        </Tag>
      );
    }
    return (
      <Tag {...tagColorProps("default", { margin: 0, fontSize: 11 })}>
        {t("adminDevices.stateShutdown")}
      </Tag>
    );
  };

  const columns: DataTableColumn<DeviceConfigRead>[] = [
    {
      title: t("adminDevices.columns.name"),
      dataIndex: "name",
      key: "name",
      minWidth: 210,
      sorter: (a, b) => (a.name || "").localeCompare(b.name || ""),
      render: (_: unknown, record) => {
        const displayName =
          record.name ||
          [humanizeSimMeta(record.device_type), humanizeSimMeta(record.os_version)]
            .filter(Boolean)
            .join(" · ");
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Space size={6} wrap>
              <AdminRecord title={displayName} section={isEn?"Devices":"Устройства"} fields={[
                [isEn?"Platform":"Платформа",record.platform === "ios" ? "iOS" : "Android"],
                [isEn?"Operating system":"Версия ОС",humanizeSimMeta(record.os_version)],
                [isEn?"Status":"Активность",record.is_active ? (isEn?"Active":"Активно") : (isEn?"Inactive":"Неактивно")],
              ]}/>
              {renderStateBadge(record)}
            </Space>
            {record.target_udid && (
              <Typography.Text
                type="secondary"
                code
                style={{ fontSize: 11, width: "fit-content" }}
              >
                {record.target_udid.length > 24
                  ? `${record.target_udid.slice(0, 8)}…${record.target_udid.slice(-6)}`
                  : record.target_udid}
              </Typography.Text>
            )}
          </div>
        );
      },
    },
    {
      title: t("adminDevices.columns.category"),
      key: "category",
      width: 195,
      render: (_: unknown, r) => (
        <Space size={4} wrap>
          <Tag
            icon={r.scope === "cloud" ? <CloudOutlined /> : <LaptopOutlined />}
            {...tagColorProps(r.scope === "cloud" ? "blue" : "purple", {
              margin: 0,
              fontSize: 11,
            })}
          >
            {r.scope === "cloud"
              ? t("adminDevices.scopeCloudTag")
              : t("adminDevices.scopeLocalTag")}
          </Tag>
          <Tag
            icon={
              r.device_kind === "physical" ? <UsbOutlined /> : <TabletOutlined />
            }
            {...tagColorProps(r.device_kind === "physical" ? "gold" : "cyan", {
              margin: 0,
              fontSize: 11,
            })}
          >
            {r.device_kind === "physical"
              ? t("adminDevices.kindPhysicalTag")
              : t("adminDevices.kindEmulatorTag")}
          </Tag>
        </Space>
      ),
    },
    {
      title: t("adminDevices.columns.platform"),
      dataIndex: "platform",
      key: "platform",
      width: 108,
      render: (p: unknown) => {
        const code = String(p ?? "");
        const ref = platformsDict.byCode.get(code);
        return (
          <Tag
            {...tagColorProps(
              ref?.color ?? (code === "ios" ? "blue" : "green"),
              { marginRight: 0 },
            )}
          >
            {ref?.name ?? (code === "ios" ? "iOS" : "Android")}
          </Tag>
        );
      },
    },
    {
      title: t("adminDevices.columns.device"),
      key: "model_os",
      minWidth: 170,
      render: (_: unknown, r) => {
        const label = [
          humanizeSimMeta(r.device_type) || r.device_type,
          humanizeSimMeta(r.os_version) || r.os_version,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Typography.Text ellipsis={{ tooltip: label }} style={{ display: "block" }}>
            {label || "—"}
          </Typography.Text>
        );
      },
    },
    {
      title: t("adminDevices.columns.builds"),
      key: "builds",
      minWidth: 180,
      render: (_: unknown, r) => {
        const apps = r.installed_apps ?? [];
        if (apps.length === 0) {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t("adminDevices.installedBuildsEmpty")}
            </Typography.Text>
          );
        }
        const summary = apps
          .map(
            (a) =>
              `${a.app_name || a.bundle_id}${a.version ? ` v${a.version}` : ""} (${a.bundle_id})`,
          )
          .join("\n");
        return (
          <Tooltip
            title={<pre style={{ margin: 0, fontSize: 11, whiteSpace: "pre-wrap" }}>{summary}</pre>}
          >
            <Space size={4} wrap>
              {r.is_active && hasPerm("devices.view") ? (
                <Link to={"/admin/devices?" + new URLSearchParams({ device: r.id })}>
                  {t("adminDevices.installedBuildsCount", { count: apps.length })}
                </Link>
              ) : (
                <Tag {...tagColorProps("geekblue", { margin: 0, fontSize: 11 })}>
                  {t("adminDevices.installedBuildsCount", { count: apps.length })}
                </Tag>
              )}
              {apps.slice(0, 2).map((a) => (
                <Tag key={a.bundle_id} style={{ margin: 0, fontSize: 11 }}>
                  {a.app_name || a.bundle_id}
                </Tag>
              ))}
            </Space>
          </Tooltip>
        );
      },
    },
    {
      title: t("adminDevices.columns.active"),
      dataIndex: "is_active",
      key: "active",
      width: 88,
      render: (active: unknown, record) => (
        <Switch
          checked={active as boolean}
          disabled={!canManageRow(record, "edit")}
          loading={
            toggleMutation.isPending && toggleMutation.variables?.id === record.id
          }
          aria-label={t("adminDevices.toggleAria", {
            device: record.name || humanizeSimMeta(record.device_type),
            os: humanizeSimMeta(record.os_version) || record.os_version,
          })}
          onChange={(v) => toggleMutation.mutate({ id: record.id, active: v })}
          size="small"
        />
      ),
    },
    {
      title: t("common.actions"),
      key: "actions",
      width: 132,
      toggleable: false,
      render: (_: unknown, record: DeviceConfigRead) => {
        const canDelete = canManageRow(record, "delete");
        const canEdit = canManageRow(record, "edit");
        if (!canDelete && !canEdit) return null;
        const canDestroyDisk =
          record.device_kind === "emulator" && Boolean(record.target_udid);
        const destroyChecked = Boolean(destroyOnHostById[record.id]);
        const delLabel = t("adminDevices.deleteAria", {
          device: record.name || humanizeSimMeta(record.device_type),
          os: humanizeSimMeta(record.os_version) || record.os_version,
        });
        return (
          <Space size={4}>
            {canEdit && (
              <Button
                type="text"
                icon={<EditOutlined />}
                title={t("common.edit")}
                aria-label={t("common.edit") + " · " + (record.name || record.device_type)}
                onClick={() => {
                  setEditing(record);
                  setEditName(record.name || humanizeSimMeta(record.device_type, isEn));
                  setEditScope(record.scope);
                  setEditActive(record.is_active);
                }}
              />
            )}
            {canDelete && (
              <ConfirmRemoval
                name={record.name || record.device_type}
                title={t("adminDevices.deleteConfirm")}
                description={
                  canDestroyDisk ? (
                    <Checkbox
                      checked={destroyChecked}
                      onChange={(e) =>
                        setDestroyOnHostById((prev) => ({
                          ...prev,
                          [record.id]: e.target.checked,
                        }))
                      }
                    >
                      {t("adminDevices.destroyOnHostCheckbox")}
                    </Checkbox>
                  ) : undefined
                }
                onCancel={() => setDestroyOnHostById((prev) => ({ ...prev, [record.id]: false }))}
                onConfirm={() =>
                  deleteMutation.mutateAsync({
                    id: record.id,
                    destroyOnHost: canDestroyDisk && destroyChecked,
                  })
                }
                okText={t("common.delete")}
                cancelText={t("common.cancel")}
              >
                <Tooltip title={t("common.delete")}>
                  <Button
                    danger
                    type="text"
                    icon={<DeleteOutlined />}
                    size="small"
                    aria-label={delLabel}
                    loading={
                      deleteMutation.isPending &&
                      deleteMutation.variables?.id === record.id
                    }
                    style={{ minWidth: 28, minHeight: 28 }}
                  />
                </Tooltip>
              </ConfirmRemoval>
            )}
          </Space>
        );
      },
    },
  ];

  const platformOpts =
    activePlatformsDict.rows.length > 0
      ? activePlatformsDict.rows
          .filter((r) => r.code === "ios" || r.code === "android")
          .map((r) => ({ value: r.code, label: r.name }))
      : [
          { value: "ios", label: "iOS" },
          { value: "android", label: "Android" },
        ];

  const catalogLink = <Link to="/admin/devices" className="admin-catalog-link">
    <LaptopOutlined />{isEn ? "Devices and builds" : "Устройства и сборки"}
  </Link>;
  const addButton = <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
    {t("adminDevices.addShort")}
  </Button>;
  const addDisabled = addMode === "create_new" && !availableQuery.data;
  const cancelAdding = () => {
    if (!createMutation.isPending) setAdding(false);
  };
  const editDisabled = !editing || !editName.trim() || !canManageRow(editing, "edit");
  const editorProps = {
    open: !!editing,
    okText: t("common.save"),
    cancelText: t("common.cancel"),
    confirmLoading: editMutation.isPending,
    onCancel: () => { if (!editMutation.isPending) setEditing(null); },
    onOk: () => {
      if (editing && !editDisabled && !editMutation.isPending) editMutation.mutate(editing);
    },
  };
  const activityField = (
    <Form.Item label={isEn ? "Status" : "Активность"} htmlFor="device-edit-active">
      <Select
        id="device-edit-active"
        value={editActive ? "active" : "inactive"}
        onChange={(value) => setEditActive(value === "active")}
        options={[
          { value: "active", label: isEn ? "Enabled" : "Включено" },
          { value: "inactive", label: isEn ? "Disabled" : "Выключено" },
        ]}
      />
    </Form.Item>
  );
  const editForm = editing && (
    <Form
      layout="vertical"
      className="admin-device-fields"
      disabled={editMutation.isPending}
      requiredMark={false}
      onFinish={editorProps.onOk}
    >
      <Form.Item
        label={embedded ? t("dictionaries.common.name") : isEn ? "Model name" : "Название модели"}
        htmlFor="device-edit-name"
        required
        validateStatus={editName.trim() ? undefined : "error"}
        help={editName.trim() ? undefined : t("dictionaries.common.requiredMsg")}
      >
        <Input
          id="device-edit-name"
          autoFocus
          required
          value={editName}
          maxLength={200}
          onChange={(e) => setEditName(e.target.value)}
        />
      </Form.Item>
      <Form.Item
        label={embedded ? t("dictionaries.common.code") : t("adminDevices.platform")}
        htmlFor="device-edit-code"
      >
        <Input
          id="device-edit-code"
          readOnly
          value={embedded ? editing.device_identifier : editing.platform === "ios" ? "iOS" : "Android"}
        />
      </Form.Item>
      <Form.Item label={t("adminDevices.osVersion")} htmlFor="device-edit-os">
        <Input id="device-edit-os" readOnly value={humanizeSimMeta(editing.os_version, isEn) || editing.os_version} />
      </Form.Item>
      {embedded ? (
        <Form.Item label={isEn ? "Device" : "Устройство"} htmlFor="device-edit-model">
          <Input id="device-edit-model" readOnly value={humanizeSimMeta(editing.device_type, isEn) || editing.device_type} />
        </Form.Item>
      ) : activityField}
      <details className="admin-device-options">
        <summary>
          {embedded ? (isEn ? "Access and status" : "Доступность и активность") : t("adminDevices.scopeLabel")}
          {" · "}{editScope === "cloud" ? t("adminDevices.scopeCloud") : t("adminDevices.scopeLocal")}
        </summary>
        {embedded && activityField}
        <Form.Item label={t("adminDevices.scopeLabel")}>
          <Segmented
            block
            aria-label={t("adminDevices.scopeLabel")}
            value={editScope}
            onChange={(value) => setEditScope(value as DeviceScope)}
            options={[
              { label: t("adminDevices.scopeCloud"), value: "cloud", disabled: !canEditCloud },
              { label: t("adminDevices.scopeLocal"), value: "local" },
            ]}
          />
        </Form.Item>
      </details>
      {editing.scope !== editScope && (
        <Alert
          type="warning"
          showIcon
          title={editScope === "cloud"
            ? isEn ? "The device and its installed builds will be visible to the workspace." : "Устройство и установленные сборки станут видны всему рабочему пространству."
            : isEn ? "Other workspace members will lose access to this device." : "Остальные участники пространства потеряют доступ к этому устройству."}
        />
      )}
      <button hidden type="submit" disabled={editDisabled} />
    </Form>
  );
  const deviceForm = (
    <>
        {availableQuery.isError && addMode === "create_new" && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            title={t("adminDevices.noWorker")}
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{
            is_active: true,
            scope: canCreateCloud ? "cloud" : "local",
            platform: "ios",
          }}
        >
          {addMode === "create_new" ? (
            <Row gutter={[12, 4]} align="bottom">
              <Col xs={24} sm={12}>
                <Form.Item
                  name="device"
                  label={isEn ? "Model" : "Модель"}
                  rules={[
                    {
                      required: true,
                      message: t("adminDevices.selectDeviceRequired"),
                    },
                  ]}
                >
                  <Select
                    showSearch={{ optionFilterProp: "label" }}
                    options={deviceTypeOptions}
                    placeholder={t("adminDevices.selectDevice")}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="platform"
                  label={t("adminDevices.platform")}
                  rules={[
                    {
                      required: true,
                      message: t("adminDevices.selectPlatformRequired"),
                    },
                  ]}
                >
                  <Select
                    options={platformOpts}
                    onChange={() =>
                      form.setFieldsValue({
                        device: undefined,
                        runtime: undefined,
                      })
                    }
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="runtime"
                  label={t("adminDevices.osVersion")}
                  rules={[
                    {
                      required: true,
                      message: t("adminDevices.selectOsRequired"),
                    },
                  ]}
                >
                  <Select
                    showSearch={{ optionFilterProp: "label" }}
                    options={runtimeOptions}
                    placeholder={t("adminDevices.selectOs")}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="name"
                  label={t("adminDevices.nameLabel")}
                >
                  <Input
                    allowClear
                    maxLength={200}
                    placeholder={t("adminDevices.namePlaceholder")}
                  />
                </Form.Item>
              </Col>
            </Row>
          ) : (
            <>
              <Row gutter={[12, 4]}>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="platform"
                    label={t("adminDevices.platform")}
                    rules={[
                      {
                        required: true,
                        message: t("adminDevices.selectPlatformRequired"),
                      },
                    ]}
                  >
                    <Select
                      options={platformOpts}
                      onChange={() =>
                        form.setFieldsValue({
                          discovered_key: undefined,
                          target_udid: undefined,
                        })
                      }
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={16}>
                  <Form.Item
                    name="discovered_key"
                    label={t("adminDevices.discoveredSelectLabel")}
                    extra={
                      discoveredForMode.length === 0
                        ? t("adminDevices.noDiscoveredHint")
                        : undefined
                    }
                  >
                    <Select
                      allowClear
                      showSearch={{ optionFilterProp: "label" }}
                      placeholder={t("adminDevices.discoveredSelectPlaceholder")}
                      options={discoveredForMode.map((d) => ({
                        value: d.target_udid,
                        label: `${d.name} · ${humanizeSimMeta(d.os_version) || d.os_version}${
                          d.installed_apps.length > 0
                            ? ` (${t("adminDevices.installedBuildsCount", {
                                count: d.installed_apps.length,
                              })})`
                            : ""
                        }`,
                      }))}
                      onChange={(val) => {
                        if (val) handleDiscoveredPick(val);
                      }}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="target_udid"
                    label={t("adminDevices.targetUdidLabel")}
                    rules={[
                      {
                        required: true,
                        message: t("adminDevices.targetUdidRequired"),
                      },
                    ]}
                  >
                    <Input
                      allowClear
                      placeholder={t("adminDevices.targetUdidPlaceholder")}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="name"
                    label={t("adminDevices.nameLabel")}
                  >
                    <Input
                      allowClear
                      maxLength={200}
                      placeholder={t("adminDevices.namePlaceholder")}
                    />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={[12, 4]} align="bottom">
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="manual_model"
                    label={t("adminDevices.manualModelLabel")}
                    style={{ marginBottom: 4 }}
                  >
                    <Input
                      allowClear
                      placeholder={t("adminDevices.manualModelPlaceholder")}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="manual_os"
                    label={t("adminDevices.manualOsLabel")}
                    style={{ marginBottom: 4 }}
                  >
                    <Input
                      allowClear
                      placeholder={t("adminDevices.manualOsPlaceholder")}
                    />
                  </Form.Item>
                </Col>
              </Row>
            </>
          )}
          <Form.Item
            name="is_active"
            label={isEn ? "Status" : "Активность"}
            getValueProps={(active: boolean) => ({ value: active ? "active" : "inactive" })}
            normalize={(value: string) => value === "active"}
          >
            <Select options={[
              { value: "active", label: isEn ? "Enabled" : "Включено" },
              { value: "inactive", label: isEn ? "Disabled" : "Выключено" },
            ]} />
          </Form.Item>
          <Row gutter={[12, 8]}>
            <Col xs={24}>
              <Form.Item
                name="scope"
                label={t("adminDevices.scopeLabel")}
                style={{ marginBottom: 8 }}
              >
                <Segmented
                  block
                  options={[
                    {
                      label: t("adminDevices.scopeCloud"),
                      value: "cloud",
                      disabled: !canCreateCloud,
                    },
                    {
                      label: t("adminDevices.scopeLocal"),
                      value: "local",
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item
                label={t("adminDevices.addModeLabel")}
                style={{ marginBottom: 8 }}
              >
                <Segmented
                  block
                  vertical={compactDeviceForm}
                  value={addMode}
                  onChange={(val) => {
                    setAddMode(val as AddMode);
                    form.setFieldsValue({
                      discovered_key: undefined,
                      target_udid: undefined,
                    });
                  }}
                  options={[
                    {
                      label: t("adminDevices.addModeCreateNew"),
                      value: "create_new",
                    },
                    {
                      label: t("adminDevices.addModeAttachEmulator"),
                      value: "attach_emulator",
                    },
                    {
                      label: t("adminDevices.addModeAttachPhysical"),
                      value: "attach_physical",
                    },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <button type="submit" hidden tabIndex={-1} disabled={addDisabled} />
        </Form>
    </>
  );
  return (
    <section className={embedded ? "admin-device-manager" : "admin-device-manager admin-sheet"}>
      {embedded ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 12,
            flexWrap: "wrap",
          }}
        >
          {catalogLink}
          {addButton}
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            {t("adminDevices.subtitle")}
          </Typography.Paragraph>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={handleRefresh}
            loading={devicesQuery.isFetching}
            aria-label={t("common.refresh")}
          >
            {t("common.refresh")}
          </Button>
        </div>
      ) : (
        <PageHeader
          title={t("adminDevices.title")}
          actions={<Space wrap>{catalogLink}{addButton}</Space>}
          subtitle={t("adminDevices.subtitle")}
          onRefresh={handleRefresh}
          refreshLoading={devicesQuery.isFetching}
        />
      )}

      {embedded ? (
        <EditorDrawer
          {...editorProps}
          title={isEn ? "Edit record" : "Изменить запись"}
          disabled={editDisabled}
        >
          {editForm}
        </EditorDrawer>
      ) : (
        <Modal
          {...editorProps}
          centered
          width="min(612px, calc(100vw - 24px))"
          className="mk-record-modal"
          rootClassName="admin-editor admin-device-editor"
          title={isEn ? "Edit device" : "Редактирование устройства"}
          okButtonProps={{ disabled: editDisabled }}
          cancelButtonProps={{ disabled: editMutation.isPending }}
          closable={!editMutation.isPending}
          destroyOnHidden
        >
          {editForm}
        </Modal>
      )}

      {embedded ? (
        <Drawer
          rootClassName="mk-editor admin-editor admin-device-editor"
          title={t("adminDevices.addTitle")}
          open={adding}
          closable={!createMutation.isPending}
          onClose={cancelAdding}
          forceRender
          size="min(530px, 100vw)"
          footer={
            <Space wrap>
              <Button onClick={cancelAdding} disabled={createMutation.isPending}>{t("common.cancel")}</Button>
              <Button type="primary" loading={createMutation.isPending} disabled={addDisabled} onClick={() => form.submit()}>
                {t("adminDevices.addShort")}
              </Button>
            </Space>
          }
        >
          {deviceForm}
        </Drawer>
      ) : (
        <Modal
          centered
          className="mk-record-modal"
          rootClassName="admin-editor admin-device-editor"
          title={t("adminDevices.addTitle")}
          open={adding}
          width="min(612px, calc(100vw - 24px))"
          onCancel={cancelAdding}
          closable={!createMutation.isPending}
          confirmLoading={createMutation.isPending}
          cancelButtonProps={{ disabled: createMutation.isPending }}
          okButtonProps={{ disabled: addDisabled }}
          okText={t("adminDevices.addShort")}
          cancelText={t("common.cancel")}
          onOk={() => form.submit()}
          forceRender
        >
          {deviceForm}
        </Modal>
      )}

      <Row>
        <Col xs={24}>
          <Card
            title={
              <Space size={10} wrap>
                <span>
                  {t("adminDevices.activeTitle")} ({filteredDevices.length})
                </span>
              </Space>
            }
            extra={
              <Input
                allowClear
                size="small"
                prefix={<SearchOutlined />}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t("adminDevices.searchPlaceholder")}
                aria-label={t("adminDevices.searchPlaceholder")}
                style={{ width: 240, maxWidth: "100%" }}
              />
            }
            size="small"
          >
            <div className="admin-device-categories">
              <Segmented
                value={categoryFilter}
                onChange={(v) => setCategoryFilter(v as CategoryFilter)}
                options={[
                  {
                    label: `${t("adminDevices.filterAll")} (${categoryCounts.all})`,
                    value: "all",
                  },
                  {
                    label: `${t("adminDevices.filterCloudEmulators")} (${categoryCounts.cloud_emulator})`,
                    value: "cloud_emulator",
                  },
                  {
                    label: `${t("adminDevices.filterLocalEmulators")} (${categoryCounts.local_emulator})`,
                    value: "local_emulator",
                  },
                  {
                    label: `${t("adminDevices.filterCloudPhysical")} (${categoryCounts.cloud_physical})`,
                    value: "cloud_physical",
                  },
                  {
                    label: `${t("adminDevices.filterLocalPhysical")} (${categoryCounts.local_physical})`,
                    value: "local_physical",
                  },
                ]}
              />
            </div>

            <DataTable<DeviceConfigRead>
              tableKey="devices-v017"
              rowKey="id"
              scroll={{ x: 948 }}
              columns={columns}
              dataSource={filteredDevices}
              loading={devicesQuery.isLoading}
              error={devicesQuery.error}
              onRetry={() => devicesQuery.refetch()}
              pagination={false}
              size="small"
              locale={{
                emptyText: devicesQuery.isLoading ? undefined : searchQ.trim() ||
                  categoryFilter !== "all" ? (
                  <EmptyState
                    compact
                    icon={<MobileOutlined />}
                    title={t("adminDevices.noSearchResults")}
                    primaryAction={
                      <Button
                        size="small"
                        onClick={() => {
                          setSearchQ("");
                          setCategoryFilter("all");
                        }}
                      >
                        {t("common.reset")}
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    compact
                    icon={<MobileOutlined />}
                    title={t("adminDevices.noDevices")}
                  />
                ),
              }}
            />
          </Card>
        </Col>
      </Row>
    </section>
  );
}
