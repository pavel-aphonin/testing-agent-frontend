import {
  DeleteOutlined,
  MobileOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  Popconfirm,
  Row,
  Select,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  createDeviceConfig,
  deleteDeviceConfig,
  getAvailableConfigs,
  listAllDevices,
  toggleDeviceConfig,
} from "@/api/devices";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import type { DeviceConfigRead } from "@/types";
import { humanizeSimMeta } from "@/utils/humanize";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface AddDeviceForm {
  platform: "ios" | "android";
  device: string;
  runtime: string;
}

export function AdminDevices({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<AddDeviceForm>();
  const me = useAuthStore((s) => s.user);
  const hasPerm = (p: string) => Boolean(me?.is_superuser || me?.permissions?.includes(p));
  const canCreate = hasPerm("devices.create");
  const canEdit = hasPerm("devices.edit");
  const canDelete = hasPerm("devices.delete");
  const tagColorProps = useTagColorProps();
  const platformsDict = useSystemDict("platforms");
  const activePlatformsDict = useSystemDict("platforms", true);
  const [searchQ, setSearchQ] = useUrlParam("q", "");

  const devicesQuery = useQuery({
    queryKey: ["admin-devices"],
    queryFn: listAllDevices,
  });

  const availableQuery = useQuery({
    queryKey: ["available-configs"],
    queryFn: getAvailableConfigs,
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: createDeviceConfig,
    onSuccess: () => {
      notify.success(t("adminDevices.added"));
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
      form.resetFields();
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      toggleDeviceConfig(id, active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDeviceConfig,
    onSuccess: () => {
      notify.success(t("adminDevices.deleted"));
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const selectedPlatform = Form.useWatch("platform", form);

  const deviceTypeOptions = useMemo(() => {
    if (!availableQuery.data) return [];
    return availableQuery.data.device_types
      .filter((d) => !selectedPlatform || d.platform === selectedPlatform)
      .map((d) => ({
        value: JSON.stringify({ name: d.name, identifier: d.identifier }),
        label: humanizeSimMeta(d.name) || d.name,
      }));
  }, [availableQuery.data, selectedPlatform]);

  const runtimeOptions = useMemo(() => {
    if (!availableQuery.data) return [];
    return availableQuery.data.runtimes
      .filter((r) => !selectedPlatform || r.platform === selectedPlatform)
      .map((r) => ({
        value: JSON.stringify({ name: r.name, identifier: r.identifier }),
        label: humanizeSimMeta(r.name) || r.name,
      }));
  }, [availableQuery.data, selectedPlatform]);

  const onFinish = (values: AddDeviceForm) => {
    const device = JSON.parse(values.device);
    const runtime = JSON.parse(values.runtime);
    createMutation.mutate({
      platform: values.platform,
      device_type: device.name,
      device_identifier: device.identifier,
      os_version: runtime.name,
      os_identifier: runtime.identifier,
    });
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
    queryClient.invalidateQueries({ queryKey: ["available-configs"] });
  };

  const filteredDevices = useMemo(() => {
    const rows = devicesQuery.data ?? [];
    const needle = searchQ.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) => {
      const dev = humanizeSimMeta(r.device_type).toLowerCase();
      const os = humanizeSimMeta(r.os_version).toLowerCase();
      const plat = (
        platformsDict.byCode.get(r.platform)?.name ?? r.platform
      ).toLowerCase();
      return (
        dev.includes(needle) ||
        r.device_type.toLowerCase().includes(needle) ||
        os.includes(needle) ||
        r.os_version.toLowerCase().includes(needle) ||
        plat.includes(needle) ||
        r.platform.toLowerCase().includes(needle)
      );
    });
  }, [devicesQuery.data, searchQ, platformsDict.byCode]);

  const columns: DataTableColumn<DeviceConfigRead>[] = [
    {
      title: t("adminDevices.columns.platform"),
      dataIndex: "platform",
      key: "platform",
      width: 122,
      filters:
        platformsDict.rows.length > 0
          ? platformsDict.rows.map((r) => ({ text: r.name, value: r.code }))
          : [
              { text: "iOS", value: "ios" },
              { text: "Android", value: "android" },
            ],
      onFilter: (v, r) => r.platform === v,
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
      dataIndex: "device_type",
      key: "device",
      ellipsis: { showTitle: true },
      sorter: (a, b) =>
        humanizeSimMeta(a.device_type).localeCompare(humanizeSimMeta(b.device_type)),
      render: (val: unknown) => {
        const formatted = humanizeSimMeta(String(val ?? "")) || "—";
        return (
          <Typography.Text
            ellipsis={{ tooltip: formatted }}
            style={{ display: "block", maxWidth: "100%" }}
          >
            {formatted}
          </Typography.Text>
        );
      },
    },
    {
      title: t("adminDevices.columns.osVersion"),
      dataIndex: "os_version",
      key: "os",
      width: 122,
      ellipsis: { showTitle: true },
      sorter: (a, b) =>
        humanizeSimMeta(a.os_version).localeCompare(humanizeSimMeta(b.os_version)),
      render: (val: unknown) => {
        const formatted = humanizeSimMeta(String(val ?? "")) || "—";
        return (
          <Typography.Text
            ellipsis={{ tooltip: formatted }}
            style={{ display: "block", maxWidth: "100%" }}
          >
            {formatted}
          </Typography.Text>
        );
      },
    },
    {
      title: t("adminDevices.columns.active"),
      dataIndex: "is_active",
      key: "active",
      width: 92,
      filters: [
        { text: t("common.yes"), value: true as any },
        { text: t("common.no"), value: false as any },
      ],
      onFilter: (v, r) => r.is_active === v,
      render: (active: unknown, record) => (
        <Switch
          checked={active as boolean}
          disabled={!canEdit}
          loading={
            toggleMutation.isPending && toggleMutation.variables?.id === record.id
          }
          aria-label={t("adminDevices.toggleAria", {
            device: humanizeSimMeta(record.device_type) || record.device_type,
            os: humanizeSimMeta(record.os_version) || record.os_version,
          })}
          onChange={(v) =>
            toggleMutation.mutate({ id: record.id, active: v })
          }
          size="small"
        />
      ),
    },
    ...(canDelete
      ? [
          {
            title: t("common.actions"),
            key: "actions",
            width: 88,
            toggleable: false,
            render: (_: unknown, record: DeviceConfigRead) => {
              const delLabel = t("adminDevices.deleteAria", {
                device: humanizeSimMeta(record.device_type) || record.device_type,
                os: humanizeSimMeta(record.os_version) || record.os_version,
              });
              return (
                <Popconfirm
                  title={t("adminDevices.deleteConfirm")}
                  onConfirm={() => deleteMutation.mutate(record.id)}
                  okText={t("common.delete")}
                  cancelText={t("common.cancel")}
                  okButtonProps={{ danger: true }}
                >
                  <Tooltip title={t("common.delete")}>
                    <Button
                      danger
                      type="text"
                      icon={<DeleteOutlined />}
                      size="small"
                      aria-label={delLabel}
                      loading={
                        deleteMutation.isPending && deleteMutation.variables === record.id
                      }
                      style={{ minWidth: 28, minHeight: 28 }}
                    />
                  </Tooltip>
                </Popconfirm>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <>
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
          subtitle={t("adminDevices.subtitle")}
          onRefresh={handleRefresh}
          refreshLoading={devicesQuery.isFetching}
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={embedded ? 24 : 8}>
          <Card title={t("adminDevices.addTitle")} size="small">
            {availableQuery.isError && (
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
              disabled={!availableQuery.data || !canCreate}
            >
              <Row gutter={[12, 4]} align="bottom">
                <Col xs={24} sm={12} xl={embedded ? 12 : 24} xxl={embedded ? 6 : 24}>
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
                      placeholder={t("adminDevices.selectPlatformPlaceholder")}
                      options={
                        activePlatformsDict.rows.length > 0
                          ? activePlatformsDict.rows.map((r) => ({
                              value: r.code,
                              label: r.name,
                            }))
                          : [{ value: "ios", label: "iOS (iPhone / iPad)" }]
                      }
                      onChange={() => {
                        form.setFieldsValue({ device: undefined, runtime: undefined });
                      }}
                    />
                  </Form.Item>
                </Col>

                <Col xs={24} sm={12} xl={embedded ? 12 : 24} xxl={embedded ? 7 : 24}>
                  <Form.Item
                    name="device"
                    label={t("adminDevices.deviceType")}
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

                <Col xs={24} sm={12} xl={embedded ? 12 : 24} xxl={embedded ? 6 : 24}>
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

                <Col xs={24} sm={12} xl={embedded ? 12 : 24} xxl={embedded ? 5 : 24}>
                  <Form.Item label={embedded ? " " : undefined} colon={false}>
                    <Button
                      type="primary"
                      htmlType="submit"
                      icon={<PlusOutlined />}
                      loading={createMutation.isPending}
                      block
                    >
                      {t("adminDevices.addShort")}
                    </Button>
                  </Form.Item>
                </Col>
              </Row>
            </Form>
          </Card>
        </Col>

        <Col xs={24} xl={embedded ? 24 : 16}>
          <Card
            title={`${t("adminDevices.activeTitle")} (${filteredDevices.length})`}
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
            <DataTable<DeviceConfigRead>
              tableKey="devices"
              rowKey="id"
              fitContainer
              columns={columns}
              dataSource={filteredDevices}
              loading={devicesQuery.isLoading}
              error={devicesQuery.error}
              onRetry={() => devicesQuery.refetch()}
              pagination={false}
              size="small"
              locale={{
                emptyText: devicesQuery.isLoading ? undefined : searchQ.trim() ? (
                  <EmptyState
                    compact
                    icon={<MobileOutlined />}
                    title={t("adminDevices.noSearchResults")}
                    primaryAction={
                      <Button size="small" onClick={() => setSearchQ("")}>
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
    </>
  );
}
