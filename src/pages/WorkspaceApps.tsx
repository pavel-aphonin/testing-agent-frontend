import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import "./installed-apps.css";
import { SettingField } from "@/components/AppSettingField";
import {
  AppstoreOutlined,
  CheckCircleOutlined,
  CloudDownloadOutlined,
  DeleteOutlined,
  DisconnectOutlined,
  EyeInvisibleOutlined,
  HistoryOutlined,
  PoweroffOutlined,
  SettingOutlined,
  ShopOutlined,
} from "@ant-design/icons";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  Popconfirm,
  Row,
  Skeleton,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import {
  bundleAssetUrl,
  listAppsHistory,
  listInstallations,
  listVersions,
  uninstallApp,
  updateInstallation,
  updateMyInstallationPrefs,
} from "@/api/apps";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useUrlParam } from "@/hooks/useUrlState";
import { useWorkspaceStore } from "@/store/workspace";
import type {
  AppAuditAction,
  AppInstallationAuditRead,
  AppInstallationRead,
  AppManifestSetting,
  AppPackageVersionRead,
} from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

function InstalledAppAvatar({
  logoPath,
  name,
  size = 28,
}: {
  logoPath?: string | null;
  name?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const { token } = theme.useToken();
  const url = bundleAssetUrl(logoPath);
  if (!url || failed) {
    return (
      <Avatar
        shape="square"
        size={size}
        style={{
          background: `linear-gradient(135deg, ${token.colorPrimary} 0%, #722ed1 100%)`,
          color: "#fff",
          fontWeight: 700,
          fontSize: Math.round(size * 0.45),
          flexShrink: 0,
        }}
      >
        {(name || "A").trim().charAt(0).toUpperCase()}
      </Avatar>
    );
  }
  return (
    <Avatar
      shape="square"
      size={size}
      src={url}
      onError={() => {
        setFailed(true);
        return false;
      }}
      icon={<AppstoreOutlined />}
      style={{ background: token.colorFillQuaternary, flexShrink: 0 }}
    />
  );
}

export function WorkspaceApps() {
  const { token } = theme.useToken();
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const dateLocale = isEn ? "en-US" : "ru-RU";
  const tagColorProps = useTagColorProps();
  const ws = useWorkspaceStore((s) => s.current);
  const qc = useQueryClient();

  const [appSearch, setAppSearch] = useUrlParam("q", "", { replace:true });
  const [rawTab, setTab] = useUrlParam("tab", "installed");
  const tab =
    rawTab === "updates" || rawTab === "history" ? rawTab : "installed";

  const [settingsFor, setSettingsFor] = useState<AppInstallationRead | null>(
    null,
  );
  const [form] = Form.useForm();

  const installedQ = useQuery({
    queryKey: ["ws-apps", ws?.id ?? "none"],
    queryFn: () => (ws ? listInstallations(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const historyQ = useQuery({
    queryKey: ["ws-apps-history", ws?.id ?? "none"],
    queryFn: () => (ws ? listAppsHistory(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const uninstallM = useMutation({
    mutationFn: (instId: string) =>
      ws ? uninstallApp(ws.id, instId) : Promise.reject(),
    onSuccess: () => {
      notify.success(t("workspaceApps.uninstalled"));
      qc.invalidateQueries({ queryKey: ["ws-apps"] });
      qc.invalidateQueries({ queryKey: ["ws-apps-history"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const updateM = useMutation({
    mutationFn: ({
      instId,
      payload,
    }: {
      instId: string;
      payload: Record<string, unknown>;
      toastKey?: string;
    }) =>
      ws ? updateInstallation(ws.id, instId, payload) : Promise.reject(),
    onSuccess: (_res, vars) => {
      notify.success(t(vars.toastKey || "workspaceApps.saved"));
      qc.invalidateQueries({ queryKey: ["ws-apps"] });
      qc.invalidateQueries({ queryKey: ["ws-apps-history"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const prefsM = useMutation({
    mutationFn: ({
      instId,
      prefs,
    }: {
      instId: string;
      prefs: Record<string, unknown>;
    }) =>
      ws ? updateMyInstallationPrefs(ws.id, instId, prefs) : Promise.reject(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ws-apps"] });
      qc.invalidateQueries({ queryKey: ["ws-apps-history"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  useEffect(() => {
    if (settingsFor) {
      form.resetFields();
      form.setFieldsValue(settingsFor.settings ?? {});
    }
  }, [settingsFor, form]);

  // Deduplicate app_package_ids and cache version lookups for 5 minutes
  const uniquePackageIds = useMemo(
    () =>
      Array.from(
        new Set((installedQ.data ?? []).map((inst) => inst.app_package_id)),
      ),
    [installedQ.data],
  );

  const versionQueries = useQueries({
    queries: uniquePackageIds.map((pkgId) => ({
      queryKey: ["app-versions", pkgId],
      queryFn: () => listVersions(pkgId),
      enabled: Boolean(ws),
      staleTime: 5 * 60_000,
    })),
  });

  const versionsByPkgId = useMemo(() => {
    const map = new Map<string, AppPackageVersionRead[]>();
    uniquePackageIds.forEach((pkgId, idx) => {
      map.set(pkgId, versionQueries[idx]?.data ?? []);
    });
    return map;
  }, [uniquePackageIds, versionQueries]);

  const updatesAvailable = useMemo(() => {
    const out: {
      inst: AppInstallationRead;
      latestId: string;
      latestVersion: string;
    }[] = [];
    (installedQ.data ?? []).forEach((inst) => {
      const versions = versionsByPkgId.get(inst.app_package_id) ?? [];
      const latest = versions
        .filter((v) => !v.is_deprecated)
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        )[0];
      if (latest && latest.id !== inst.version_id) {
        out.push({
          inst,
          latestId: latest.id,
          latestVersion: latest.version,
        });
      }
    });
    return out;
  }, [installedQ.data, versionsByPkgId]);

  if (!ws) {
    return (
      <Alert
        type="info"
        title={t("workspaceApps.selectWorkspaceTitle")}
        description={t("workspaceApps.selectWorkspaceDesc")}
        showIcon
      />
    );
  }

  const term = appSearch.trim().toLocaleLowerCase();
  const installedList = (installedQ.data ?? []).filter(({package: pkg,version})=>
    !term || [pkg?.name,pkg?.author,version?.version].some(v=>v?.toLocaleLowerCase().includes(term))
  );

  return (
    <>
      <PageHeader
        title={isEn ? "My apps" : "Мои приложения"}
        subtitle={t("workspaceApps.subtitle", { name: ws.name })}
        onRefresh={() => {
          qc.invalidateQueries({ queryKey: ["ws-apps", ws.id] });
          qc.invalidateQueries({ queryKey: ["ws-apps-history", ws.id] });
          qc.invalidateQueries({ queryKey: ["app-versions"] });
        }}
        refreshLoading={
          (installedQ.isFetching && !installedQ.isLoading) ||
          (historyQ.isFetching && !historyQ.isLoading)
        }
        actions={
          <Link to="/apps/store">
            <Button type="primary" icon={<ShopOutlined />}>
              {t("workspaceApps.openStore")}
            </Button>
          </Link>
        }
      />

      <Tabs
        className={
          tab === "installed" && installedList.length && !installedQ.isError
            ? "mk-installed has-columns"
            : "mk-installed"
        }
        tabBarExtraContent={tab==="installed" && (
          <Input allowClear value={appSearch} onChange={event=>setAppSearch(event.target.value)}
            placeholder={isEn?"Name, author or version":"Название, автор или версия"}
            aria-label={isEn?"Search installed apps":"Поиск установленных приложений"}/>
        )}
        activeKey={tab}
        onChange={(next) => setTab(next)}
        items={[
          {
            key: "installed",
            label: t("workspaceApps.tabs.installed", {
              count: installedList.length,
            }),
            children: installedQ.isLoading ? (
              <Row gutter={[16, 16]}>
                {[0, 1, 2].map((idx) => (
                  <Col key={idx} xs={24} md={12} lg={8}>
                    <Card loading size="small" />
                  </Col>
                ))}
              </Row>
            ) : installedQ.isError ? (
              <QueryErrorAlert
                error={installedQ.error}
                onRetry={() => installedQ.refetch()}
              />
            ) : term && installedList.length === 0 ? (
              <EmptyState icon={<AppstoreOutlined />} title={isEn?"No matching apps":"Приложения не найдены"}
                primaryAction={<Button onClick={()=>setAppSearch("")}>{isEn?"Clear search":"Сбросить поиск"}</Button>}/>
            ) : installedList.length === 0 ? (
              <EmptyState
                icon={<AppstoreOutlined />}
                title={t("workspaceApps.emptyInstalledTitle")}
                description={t("workspaceApps.emptyInstalledDesc")}
                primaryAction={
                  <Link to="/apps/store">
                    <Button type="primary" icon={<ShopOutlined />}>
                      {t("workspaceApps.openStore")}
                    </Button>
                  </Link>
                }
              />
            ) : (
              <DataTable<AppInstallationRead>
                tableKey="installed"
                rowKey="id"
                dataSource={installedList}
                pagination={{ defaultPageSize: 20 }}
                scroll={{ x: 745 }}
                columns={[
                  {
                    key: "name", title: isEn ? "App" : "Приложение", toggleable: false,
                    render: (_, inst) => (
                      <Tooltip title={inst.package?.description}>
                        <Link to={`/apps/${inst.app_package_id}`}>{inst.package?.name ?? "—"}</Link>
                      </Tooltip>
                    ),
                    sorter: (a, b) => (a.package?.name ?? "").localeCompare(b.package?.name ?? ""),
                  },
                  { key: "version", title: isEn ? "Version" : "Версия", width: 110, render: (_, inst) => inst.version?.version ?? "—" },
                  { key: "author", title: isEn ? "Author" : "Автор", width: 150, render: (_, inst) => inst.package?.author ?? "—" },
                  {
                    key: "status", title: isEn ? "Status" : "Состояние", width: 130,
                    render: (_, inst) => inst.is_enabled ? (
                      <Tag {...tagColorProps("green")}>{isEn ? "Active" : "Активно"}</Tag>
                    ) : <Tag>{t("workspaceApps.disabledTag")}</Tag>,
                  },
                  {
                    key: "installedAt", title: isEn ? "Installed on" : "Дата установки", width: 148, defaultVisible: false,
                    render: (_, inst) => new Date(inst.installed_at).toLocaleDateString(dateLocale),
                  },
                  {
                    key: "actions", title: isEn ? "Actions" : "Действия", width: 205, toggleable: false,
                    render: (_, inst) => {
                      const appName = inst.package?.name ?? "?";
                      return (
                        <Space size={2}>
                          <Tooltip title={t("workspaceApps.settingsAction")}>
                            <Button
                              size="small"
                              type="text"
                              icon={<SettingOutlined />}
                              aria-label={`${t("workspaceApps.settingsAction")}: ${appName}`}
                              style={{ minWidth: 28, minHeight: 28 }}
                              onClick={() => setSettingsFor(inst)}
                            />
                          </Tooltip>
                          <Link to={`/apps/${inst.app_package_id}`} aria-label={`${t("workspaceApps.storeDetailsAction")}: ${appName}`}>
                            {isEn ? "Open" : "Открыть"} ›
                          </Link>
                          {inst.is_enabled ? (
                            <Popconfirm
                              title={t("workspaceApps.disableConfirmTitle", {
                                name: appName,
                              })}
                              description={t(
                                "workspaceApps.disableConfirmDesc",
                              )}
                              okText={t("workspaceApps.disableConfirmOk")}
                              cancelText={t("common.cancel")}
                              onConfirm={() =>
                                updateM.mutateAsync({
                                  instId: inst.id,
                                  payload: { is_enabled: false },
                                  toastKey: "workspaceApps.disabledToast",
                                })
                              }
                            >
                              <Tooltip
                                title={t("workspaceApps.disableAction")}
                              >
                                <Button
                                  size="small"
                                  type="text"
                                  icon={<DisconnectOutlined />}
                                  aria-label={`${t("workspaceApps.disableAction")}: ${appName}`}
                                  style={{ minWidth: 28, minHeight: 28 }}
                                />
                              </Tooltip>
                            </Popconfirm>
                          ) : (
                            <Tooltip title={t("workspaceApps.enableAction")}>
                              <Button
                                size="small"
                                type="text"
                                icon={<PoweroffOutlined />}
                                aria-label={`${t("workspaceApps.enableAction")}: ${appName}`}
                                style={{
                                  minWidth: 28,
                                  minHeight: 28,
                                  color: token.colorSuccess,
                                }}
                                loading={
                                  updateM.isPending &&
                                  updateM.variables?.instId === inst.id
                                }
                                onClick={() =>
                                  updateM.mutate({
                                    instId: inst.id,
                                    payload: { is_enabled: true },
                                    toastKey: "workspaceApps.enabledToast",
                                  })
                                }
                              />
                            </Tooltip>
                          )}
                          <ConfirmRemoval
                            title={t("workspaceApps.uninstallConfirm", {
                              name: appName,
                            })}
                            onConfirm={() => uninstallM.mutateAsync(inst.id)}
                            okText={t("common.delete")}
                            cancelText={t("common.cancel")}
                          >
                            <Tooltip
                              title={t("workspaceApps.uninstallAction")}
                            >
                              <Button
                                size="small"
                                type="text"
                                danger
                                icon={<DeleteOutlined />}
                                aria-label={`${t("workspaceApps.uninstallAction")}: ${appName}`}
                                style={{ minWidth: 28, minHeight: 28 }}
                              />
                            </Tooltip>
                          </ConfirmRemoval>
                        </Space>
                      );
                    },
                  },
                ]}
              />
            ),
          },
          {
            key: "updates",
            label: (
              <Badge count={updatesAvailable.length} offset={[8, -4]}>
                <span>{t("workspaceApps.tabs.updates")}</span>
              </Badge>
            ),
            children: installedQ.isLoading ? (
              <Skeleton active paragraph={{ rows: 3 }} />
            ) : installedQ.isError ? (
              <QueryErrorAlert error={installedQ.error} onRetry={()=>installedQ.refetch()}/>
            ) : updatesAvailable.length === 0 ? (
              <EmptyState
                icon={<CheckCircleOutlined />}
                title={t("workspaceApps.emptyUpdatesTitle")}
                description={t("workspaceApps.emptyUpdatesDesc")}
              />
            ) : (
              <div>
                {updatesAvailable.map(({ inst, latestId, latestVersion }) => (
                  <Card key={inst.id} size="small" style={{ marginBottom: 8 }}>
                    <Space
                      style={{ width: "100%", justifyContent: "space-between" }}
                      wrap
                    >
                      <Space>
                        <InstalledAppAvatar
                          logoPath={inst.package?.logo_path}
                          name={inst.package?.name}
                          size={32}
                        />
                        <div>
                          <Typography.Text strong>
                            {inst.package?.name}
                          </Typography.Text>
                          <div
                            style={{
                              fontSize: 12,
                              color: token.colorTextTertiary,
                            }}
                          >
                            v{inst.version?.version} →{" "}
                            <Tag
                              {...tagColorProps("green", { marginRight: 0 })}
                            >
                              v{latestVersion}
                            </Tag>
                          </div>
                        </div>
                      </Space>
                      <Button
                        type="primary"
                        icon={<CloudDownloadOutlined />}
                        loading={
                          updateM.isPending &&
                          updateM.variables?.instId === inst.id
                        }
                        onClick={() =>
                          updateM.mutate({
                            instId: inst.id,
                            payload: { version_id: latestId },
                            toastKey: "workspaceApps.updatedToast",
                          })
                        }
                      >
                        {t("workspaceApps.updateBtn")}
                      </Button>
                    </Space>
                  </Card>
                ))}
              </div>
            ),
          },
          {
            key: "history",
            label: <span>{t("workspaceApps.tabs.history")}</span>,
            children: (
              <HistoryTab
                rows={historyQ.data ?? []}
                loading={historyQ.isLoading}
                error={historyQ.error}
                onRetry={() => historyQ.refetch()}
                dateLocale={dateLocale}
              />
            ),
          },
        ]}
      />

      <Drawer
        title={
          settingsFor
            ? t("workspaceApps.settingsDrawerTitle", {
                name: settingsFor.package?.name ?? "",
              })
            : ""
        }
        open={Boolean(settingsFor)}
        onClose={() => {
          if (!updateM.isPending) {
            setSettingsFor(null);
          }
        }}
        size={530}
        rootClassName="mk-editor admin-editor"
        destroyOnHidden
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button
              onClick={() => setSettingsFor(null)}
              disabled={updateM.isPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="primary"
              loading={updateM.isPending}
              onClick={() => form.submit()}
            >
              {t("common.save")}
            </Button>
          </div>
        }
      >
        {settingsFor && (
          <>
            <PersonalPrefsSection
              inst={settingsFor}
              currentPrefs={
                installedQ.data?.find((i) => i.id === settingsFor.id)
                  ?.user_prefs ?? {}
              }
              onToggle={(prefs) =>
                prefsM.mutate({ instId: settingsFor.id, prefs })
              }
            />
            <Divider>{t("workspaceApps.appSettingsDivider")}</Divider>
            <Form
              form={form}
              layout="vertical"
              onFinish={(values) => {
                if (!settingsFor || updateM.isPending) return;
                updateM.mutate(
                  {
                    instId: settingsFor.id,
                    payload: { settings: values },
                    toastKey: "workspaceApps.saved",
                  },
                  {
                    onSuccess: () => {
                      setSettingsFor(null);
                    },
                  },
                );
              }}
            >
              <GroupedSettings
                fields={settingsFor.version?.manifest?.settings_schema ?? []}
              />
            </Form>
          </>
        )}
      </Drawer>
    </>
  );
}

function GroupedSettings({ fields }: { fields: AppManifestSetting[] }) {
  const { t } = useTranslation();
  if (fields.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={t("workspaceApps.noAppSettings")}
      />
    );
  }

  const buckets = new Map<string, AppManifestSetting[]>();
  const NO_GROUP = "__no_group__";
  for (const f of fields) {
    const key = f.group ?? NO_GROUP;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(f);
  }

  const ungrouped = buckets.get(NO_GROUP) ?? [];
  const groupEntries: [string, AppManifestSetting[]][] = [];
  for (const [k, v] of buckets) {
    if (k !== NO_GROUP) groupEntries.push([k, v]);
  }

  const defaultActive = groupEntries.length ? [groupEntries[0]![0]] : [];

  return (
    <>
      {ungrouped.map((f) => (
        <SettingField key={f.code} field={f} />
      ))}
      {groupEntries.length > 0 && (
        <Collapse
          size="small"
          bordered={false}
          defaultActiveKey={defaultActive}
          style={{
            background: "transparent",
            marginTop: ungrouped.length ? 4 : 0,
          }}
          items={groupEntries.map(([title, items]) => ({
            key: title,
            label: (
              <Typography.Text
                type="secondary"
                strong
                style={{
                  fontSize: 12,
                  letterSpacing: 0.3,
                  textTransform: "uppercase",
                }}
              >
                {title}
              </Typography.Text>
            ),
            children: (
              <div>
                {items.map((f) => (
                  <SettingField key={f.code} field={f} />
                ))}
              </div>
            ),
          }))}
        />
      )}
    </>
  );
}

function PersonalPrefsSection({
  inst,
  currentPrefs,
  onToggle,
}: {
  inst: AppInstallationRead;
  currentPrefs: Record<string, unknown>;
  onToggle: (prefs: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const slots = inst.version?.manifest?.ui_slots ?? [];
  const usedSlotTypes = new Set(slots.map((s) => s.slot));
  const prefs = currentPrefs ?? {};

  const togglable: { key: string; slot: string; label: string }[] = [];
  if (usedSlotTypes.has("sidebar")) {
    togglable.push({
      key: "hidden_from_sidebar",
      slot: "sidebar",
      label: t("workspaceApps.hideSidebar"),
    });
  }
  if (usedSlotTypes.has("top_bar")) {
    togglable.push({
      key: "hidden_from_top_bar",
      slot: "top_bar",
      label: t("workspaceApps.hideTopBar"),
    });
  }
  if (usedSlotTypes.has("corner")) {
    togglable.push({
      key: "hidden_from_corner",
      slot: "corner",
      label: t("workspaceApps.hideCorner"),
    });
  }
  if (togglable.length === 0) return null;

  return (
    <div style={{ marginBottom: 16 }}>
      <Typography.Text strong style={{ display: "block", marginBottom: 8 }}>
        <EyeInvisibleOutlined /> {t("workspaceApps.personalPrefsTitle")}
      </Typography.Text>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        {t("workspaceApps.personalPrefsDesc")}
      </Typography.Paragraph>
      <Space orientation="vertical">
        {togglable.map((item) => (
          <Checkbox
            key={item.key}
            checked={Boolean(prefs[item.key])}
            onChange={(e) => {
              const next = { ...prefs, [item.key]: e.target.checked };
              if (!e.target.checked) delete next[item.key];
              onToggle(next);
            }}
          >
            {item.label}
          </Checkbox>
        ))}
      </Space>
    </div>
  );
}

const AUDIT_ACTION_COLORS: Record<AppAuditAction, string> = {
  installed: "green",
  version_changed: "blue",
  settings_changed: "purple",
  enabled: "green",
  disabled: "default",
  uninstalled: "red",
};

function HistoryTab({
  rows,
  loading,
  error,
  onRetry,
  dateLocale,
}: {
  rows: AppInstallationAuditRead[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  dateLocale: string;
}) {
  const { token } = theme.useToken();
  const { t } = useTranslation();
  const tagColorProps = useTagColorProps();

  if (loading) return <Skeleton active paragraph={{ rows: 4 }} />;
  if (error) return <QueryErrorAlert error={error} onRetry={onRetry} />;
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<HistoryOutlined />}
        title={t("workspaceApps.emptyHistoryTitle")}
        description={t("workspaceApps.emptyHistoryDesc")}
      />
    );
  }
  return (
    <div>
      {rows.map((row) => {
        const color = AUDIT_ACTION_COLORS[row.action] ?? "default";
        const badgeLabel = t(`workspaceApps.audit.${row.action}`, {
          defaultValue: row.action,
        });
        const pkgName = row.package_name ?? "?";
        let summary: string;
        switch (row.action) {
          case "installed":
            summary = t("workspaceApps.audit.summaryInstalled", {
              name: pkgName,
              to: row.to_version ?? "?",
            });
            break;
          case "version_changed":
            summary = t("workspaceApps.audit.summaryVersionChanged", {
              name: pkgName,
              from: row.from_version ?? "?",
              to: row.to_version ?? "?",
            });
            break;
          case "settings_changed": {
            const keys =
              (row.details?.changed_keys as string[] | undefined) ?? [];
            summary = keys.length
              ? t("workspaceApps.audit.summarySettingsKeys", {
                  name: pkgName,
                  keys: `${keys.slice(0, 4).join(", ")}${keys.length > 4 ? "…" : ""}`,
                })
              : t("workspaceApps.audit.summarySettingsGeneric", {
                  name: pkgName,
                });
            break;
          }
          case "enabled":
            summary = t("workspaceApps.audit.summaryEnabled", {
              name: pkgName,
            });
            break;
          case "disabled":
            summary = t("workspaceApps.audit.summaryDisabled", {
              name: pkgName,
            });
            break;
          case "uninstalled":
            summary = row.from_version
              ? t("workspaceApps.audit.summaryUninstalledVer", {
                  name: pkgName,
                  from: row.from_version,
                })
              : t("workspaceApps.audit.summaryUninstalled", {
                  name: pkgName,
                });
            break;
          default:
            summary = row.action;
        }
        const date = new Date(row.created_at);
        return (
          <div
            key={row.id}
            style={{
              display: "grid",
              gridTemplateColumns: "140px 1fr auto",
              alignItems: "center",
              gap: 12,
              padding: "10px 12px",
              borderBottom: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Tag {...tagColorProps(color, { margin: 0 })}>{badgeLabel}</Tag>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13 }}>{summary}</div>
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                {row.user_email ?? "—"}
              </Typography.Text>
            </div>
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12, whiteSpace: "nowrap" }}
            >
              {date.toLocaleDateString(dateLocale)}{" "}
              {date.toLocaleTimeString(dateLocale, {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Typography.Text>
          </div>
        );
      })}
    </div>
  );
}
