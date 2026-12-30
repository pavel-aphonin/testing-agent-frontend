import {
  AppleOutlined,
  CheckOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  InfoCircleOutlined,
  LaptopOutlined,
  LinkOutlined,
  MobileOutlined,
  PlusOutlined,
  RocketOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Collapse,
  Form,
  Input,
  Modal,
  Row,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";

import { resolveApiBaseUrl } from "@/api/client";
import {
  createRunner,
  deleteRunner,
  isRunnerOnline,
  listRunners,
  updateRunner,
  type RunnerNode,
  type RunnerNodeCreated,
  type RunnerProfileMode,
} from "@/api/runners";
import "./runners.css";
import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import { useAuthStore } from "@/store/auth";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useUrlParam } from "@/hooks/useUrlState";
import { useWorkspaceStore } from "@/store/workspace";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface ConnectMacForm {
  name: string;
}

interface RenameMacForm {
  name: string;
}

function countEntry(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
    return Math.floor(val);
  }
  if (Array.isArray(val)) {
    return val.length;
  }
  return null;
}

function extractDiscoveredDeviceCounts(
  cap: Record<string, unknown> | null,
): { ios: number; android: number } | null {
  if (!cap || typeof cap !== "object") return null;

  const devicesObj =
    cap.devices && typeof cap.devices === "object" && !Array.isArray(cap.devices)
      ? (cap.devices as Record<string, unknown>)
      : null;
  const discoveredObj =
    cap.discovered_devices &&
    typeof cap.discovered_devices === "object" &&
    !Array.isArray(cap.discovered_devices)
      ? (cap.discovered_devices as Record<string, unknown>)
      : null;

  let ios =
    countEntry(cap.ios_count) ??
    countEntry(cap.ios_devices_count) ??
    countEntry(cap.ios_simulators_count) ??
    countEntry(cap.ios) ??
    countEntry(cap.ios_devices) ??
    countEntry(cap.ios_simulators) ??
    countEntry(cap.simulators) ??
    (devicesObj ? countEntry(devicesObj.ios) : null) ??
    (discoveredObj ? countEntry(discoveredObj.ios) : null);

  let android =
    countEntry(cap.android_count) ??
    countEntry(cap.android_devices_count) ??
    countEntry(cap.android_emulators_count) ??
    countEntry(cap.android) ??
    countEntry(cap.android_devices) ??
    countEntry(cap.android_emulators) ??
    countEntry(cap.emulators) ??
    (devicesObj ? countEntry(devicesObj.android) : null) ??
    (discoveredObj ? countEntry(discoveredObj.android) : null);

  const listCandidates = [
    Array.isArray(cap.devices) ? cap.devices : null,
    Array.isArray(cap.discovered_devices) ? cap.discovered_devices : null,
    Array.isArray(cap.device_types) ? cap.device_types : null,
    Array.isArray(cap.available_devices) ? cap.available_devices : null,
  ].find(Boolean);

  if (listCandidates && (ios === null || android === null)) {
    let iosFromList = 0;
    let androidFromList = 0;
    for (const item of listCandidates) {
      if (!item || typeof item !== "object") continue;
      const plat = String((item as Record<string, unknown>).platform ?? "").toLowerCase();
      if (plat === "ios") iosFromList += 1;
      else if (plat === "android") androidFromList += 1;
    }
    if (ios === null) ios = iosFromList;
    if (android === null) android = androidFromList;
  }

  if (ios === null && android === null) {
    return Object.keys(cap).length > 0 ? { ios: 0, android: 0 } : null;
  }

  return {
    ios: ios ?? 0,
    android: android ?? 0,
  };
}

function formatMacSpecs(node: RunnerNode, isEn: boolean): string | null {
  const parts: string[] = [];
  if (node.chip_name && node.chip_name.trim()) {
    parts.push(node.chip_name.trim());
  }
  if (typeof node.ram_gb === "number" && node.ram_gb > 0) {
    parts.push(`${node.ram_gb} ${isEn ? "GB" : "ГБ"}`);
  }
  if (node.os_info && node.os_info.trim()) {
    const rawOs = node.os_info.trim();
    const formattedOs = /^macos/i.test(rawOs) ? rawOs : `macOS ${rawOs}`;
    parts.push(formattedOs);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function formatRelativeHeartbeat(
  iso: string | null,
  isEn: boolean,
  justNowText: string,
): string | null {
  if (!iso) return null;
  const ts = dayjs(iso);
  if (!ts.isValid()) return null;
  const diffSec = Math.round((ts.valueOf() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 8) {
    return justNowText;
  }

  try {
    const rtf = new Intl.RelativeTimeFormat(isEn ? "en" : "ru", {
      numeric: "always",
      style: "short",
    });
    if (absSec < 60) {
      return rtf.format(Math.min(diffSec, -1), "second");
    }
    const diffMin = Math.round(diffSec / 60);
    if (Math.abs(diffMin) < 60) {
      return rtf.format(diffMin, "minute");
    }
    const diffHr = Math.round(diffSec / 3600);
    if (Math.abs(diffHr) < 24) {
      return rtf.format(diffHr, "hour");
    }
    const diffDay = Math.round(diffSec / 86400);
    return rtf.format(diffDay, "day");
  } catch {
    return ts.format("DD.MM.YYYY HH:mm");
  }
}

function extractServerUrlFromPairingUri(pairingUri: string | null | undefined): string {
  const fallback = resolveApiBaseUrl();
  if (!pairingUri) return fallback;
  try {
    const parsed = new URL(pairingUri);
    const fromParam =
      parsed.searchParams.get("server") ||
      parsed.searchParams.get("server_url") ||
      parsed.searchParams.get("api_url") ||
      parsed.searchParams.get("url");
    if (fromParam && fromParam.trim()) {
      return fromParam.trim();
    }
  } catch {
    /* ignore malformed custom URI edge cases */
  }
  return fallback;
}

function resolveEffectiveStatus(
  node: RunnerNode,
): "online" | "busy" | "offline" | "disabled" {
  if (!node.is_active || node.status === "disabled") return "disabled";
  if (node.status === "busy") return "busy";
  if (node.status === "online") return "online";
  return "offline";
}

export function RunnersPage() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();
  const queryClient = useQueryClient();
  const workspace = useWorkspaceStore((s) => s.current);

  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQ, setSearchQ] = useUrlParam("q", "");
  const [connectOpen, setConnectOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [createdNode, setCreatedNode] = useState<RunnerNodeCreated | null>(null);
  const [copiedField, setCopiedField] = useState<"server" | "token" | "uri" | null>(null);
  const [renamingNode, setRenamingNode] = useState<RunnerNode | null>(null);
  const [archPanelOpen, setArchPanelOpen] = useState<string[] | null>(null);

  const [connectForm] = Form.useForm<ConnectMacForm>();
  const [renameForm] = Form.useForm<RenameMacForm>();
  const pendingName = Form.useWatch("name", connectForm);
  const editedName = Form.useWatch("name", renameForm);

  const runnersQuery = useQuery({
    queryKey: ["runners", workspace?.id ?? "all"],
    queryFn: () => listRunners(workspace?.id),
    refetchInterval: waiting ? 2500 : 10_000,
    retry: 1,
  });

  const runners = runnersQuery.data ?? [];
  const onlineCount = useMemo(
    () => runners.filter((r) => isRunnerOnline(r)).length,
    [runners],
  );

  const effectiveArchKeys = useMemo(() => {
    if (archPanelOpen !== null) return archPanelOpen;
    return runners.length === 0 ? ["tiers"] : [];
  }, [archPanelOpen, runners.length]);

  useEffect(() => {
    if (renamingNode) {
      renameForm.setFieldsValue({ name: renamingNode.name });
    }
  }, [renamingNode, renameForm]);

  useEffect(() => {
    if (searchParams.get("connect") === "1") {
      setCreatedNode(null);
      setCopiedField(null);
      connectForm.setFieldsValue({
        name: "",
      });
      setConnectOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("connect");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, connectForm, t]);

  const invalidateAllRunners = () => {
    void queryClient.invalidateQueries({ queryKey: ["runners"] });
  };

  const createMutation = useMutation({
    mutationFn: (values: ConnectMacForm) =>
      createRunner({
        name: values.name.trim(),
        workspace_id: workspace?.id,
      }),
    onSuccess: (created) => {
      setCreatedNode(created);
      notify.success(t("runners.connectModal.createdToast"));
      invalidateAllRunners();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("runners.connectModal.createError");
      notify.error(detail);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
      successMsg,
    }: {
      id: string;
      payload: { name?: string; is_active?: boolean };
      successMsg?: string;
    }) => updateRunner(id, payload).then((res) => ({ res, successMsg })),
    onSuccess: ({ successMsg }) => {
      if (successMsg) notify.success(successMsg);
      setRenamingNode(null);
      invalidateAllRunners();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const user = useAuthStore((s) => s.user);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteRunner(id),
    onSuccess: () => {
      setRenamingNode(null);
      notify.success(t("runners.deletedToast"));
      invalidateAllRunners();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const openConnectModal = () => {
    setCreatedNode(null);
    setCopiedField(null);
    connectForm.setFieldsValue({
      name: "",
    });
    setConnectOpen(true);
  };

  const closeConnectModal = () => {
    setWaiting(false);
    setConnectOpen(false);
    setCreatedNode(null);
    setCopiedField(null);
  };

  useEffect(() => {
    if (!waiting || !createdNode) return;
    const node = runners.find((node) => node.id === createdNode.id);
    if (!node || !isRunnerOnline(node)) return;
    closeConnectModal();
    notify.success(node.name + (isEn ? " connected" : " подключён"));
  }, [waiting, createdNode, runners, isEn]);

  const copyToClipboard = async (
    value: string,
    field: "server" | "token" | "uri",
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      notify.success(t("runners.connectModal.copiedToast"));
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } catch {
      notify.error(t("runners.connectModal.copyError"));
    }
  };

  const renderTierTag = (profileMode: RunnerProfileMode) => {
    const colorMap: Record<RunnerProfileMode, string> = {
      core_only: "cyan",
      compact_ai: "geekblue",
      full_ai: "purple",
    };
    const labelMap: Record<RunnerProfileMode, string> = {
      core_only: t("runners.tiers.coreOnlyBadge"),
      compact_ai: t("runners.tiers.compactAiBadge"),
      full_ai: t("runners.tiers.fullAiBadge"),
    };
    const hintMap: Record<RunnerProfileMode, string> = {
      core_only: t("runners.tiers.coreOnlyTooltip"),
      compact_ai: t("runners.tiers.compactAiTooltip"),
      full_ai: t("runners.tiers.fullAiTooltip"),
    };
    const mode: RunnerProfileMode =
      profileMode in labelMap ? profileMode : "core_only";
    return (
      <Tooltip title={hintMap[mode]}>
        <Tag {...tagColorProps(colorMap[mode], { margin: 0 })}>
          {labelMap[mode]}
        </Tag>
      </Tooltip>
    );
  };

  const renderStatusBadge = (node: RunnerNode) => {
    const eff = resolveEffectiveStatus(node);
    if (eff === "online") {
      return (
        <Tag {...tagColorProps("green", { margin: 0 })}>
          <Badge status="processing" color="#52c41a" style={{ marginInlineEnd: 6 }} />
          {t("runners.status.online")}
        </Tag>
      );
    }
    if (eff === "busy") {
      const badgeTag = (
        <Tag {...tagColorProps("blue", { margin: 0 })}>
          <Badge status="processing" color="#1677ff" style={{ marginInlineEnd: 6 }} />
          {t("runners.status.busy")}
          {node.current_run_id ? ` · #${node.current_run_id.slice(0, 8)}` : ""}
        </Tag>
      );
      if (node.current_run_id) {
        return (
          <Tooltip title={t("runners.status.openCurrentRun")}>
            <Link
              to={`/runs/${node.current_run_id}/progress`}
              style={{ display: "inline-flex", textDecoration: "none" }}
            >
              {badgeTag}
            </Link>
          </Tooltip>
        );
      }
      return badgeTag;
    }
    if (eff === "disabled") {
      return (
        <Tag {...tagColorProps("warning", { margin: 0 })}>
          {t("runners.status.disabled")}
        </Tag>
      );
    }
    return (
      <Tag {...tagColorProps("default", { margin: 0 })}>
        {t("runners.status.offline")}
      </Tag>
    );
  };

  const filteredRunners = useMemo(() => {
    const needle = searchQ.trim().toLowerCase();
    if (!needle) return runners;
    return runners.filter((r) => {
      const specs = formatMacSpecs(r, isEn)?.toLowerCase() ?? "";
      return (
        r.name.toLowerCase().includes(needle) ||
        (r.hostname ?? "").toLowerCase().includes(needle) ||
        (r.chip_name ?? "").toLowerCase().includes(needle) ||
        (r.os_info ?? "").toLowerCase().includes(needle) ||
        r.token_prefix.toLowerCase().includes(needle) ||
        specs.includes(needle)
      );
    });
  }, [runners, searchQ, isEn]);

  const columns: DataTableColumn<RunnerNode>[] = [
    {
      key: "name",
      title: t("runners.columns.node"),
      dataIndex: "name",
      minWidth: 220,
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (_, record) => (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <Space size={8} wrap>
            <Typography.Text strong style={{ fontSize: 13.5 }}>
              {record.name}
            </Typography.Text>
          </Space>
          <Space size={8} wrap style={{ fontSize: 12 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }} code>
              {record.token_prefix ? record.token_prefix + "…" : (isEn ? "Shared" : "Общий")}
            </Typography.Text>
            {record.hostname && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {record.hostname}
              </Typography.Text>
            )}
          </Space>
        </div>
      ),
    },
    {
      key: "memory",
      title: isEn ? "Memory" : "Память",
      minWidth: 120,
      render: (_,record)=>memory(record),
    },
    {
      key: "specs",
      defaultVisible: false,
      title: t("runners.columns.specs"),
      minWidth: 220,
      render: (_, record) => {
        const specs = formatMacSpecs(record, isEn);
        if (!specs) {
          return (
            <Tooltip title={t("runners.awaitingFirstConnect")}>
              <Typography.Text type="secondary">—</Typography.Text>
            </Tooltip>
          );
        }
        return (
          <Space size={6}>
            <AppleOutlined style={{ color: token.colorTextSecondary }} />
            <Typography.Text style={{ fontSize: 13 }}>{specs}</Typography.Text>
          </Space>
        );
      },
    },
    {
      key: "tier",
      defaultVisible: false,
      title: t("runners.columns.tier"),
      dataIndex: "profile_mode",
      minWidth: 190,
      render: (_, record) => renderTierTag(record.profile_mode),
    },
    {
      key: "devices",
      title: t("runners.columns.devices"),
      minWidth: 170,
      render: (_, record) => {
        const counts = extractDiscoveredDeviceCounts(record.capabilities_json);
        if (!counts && !record.last_heartbeat_at) {
          return <Typography.Text type="secondary">—</Typography.Text>;
        }
        const iosCount = counts?.ios ?? 0;
        const androidCount = counts?.android ?? 0;
        return (
          <Space size={6}>
            <MobileOutlined style={{ color: token.colorTextSecondary }} />
            <Typography.Text style={{ fontSize: 13 }}>
              {t("runners.devicesSummary", {
                ios: iosCount,
                android: androidCount,
              })}
            </Typography.Text>
          </Space>
        );
      },
    },
    {
      key: "status",
      title: isEn ? "Status" : "Состояние",
      minWidth: 160,
      render: (_,record)=>renderStatusBadge(record),
    },
    {
      key: "heartbeat",
      defaultVisible: false,
      title: t("runners.columns.lastHeartbeat"),
      dataIndex: "last_heartbeat_at",
      minWidth: 150,
      sorter: (a, b) =>
        (a.last_heartbeat_at ?? "").localeCompare(b.last_heartbeat_at ?? ""),
      render: (_, record) => {
        const rel = formatRelativeHeartbeat(
          record.last_heartbeat_at,
          isEn,
          t("runners.justNow"),
        );
        if (!rel || !record.last_heartbeat_at) {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
              {t("runners.neverConnected")}
            </Typography.Text>
          );
        }
        const exact = dayjs(record.last_heartbeat_at).format("DD.MM.YYYY HH:mm:ss");
        return (
          <Tooltip title={exact}>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {rel}
            </Typography.Text>
          </Tooltip>
        );
      },
    },
    {
      key: "actions",
      title: t("common.actions"),
      width: 136,
      fixed: "right",
      align: "right",
      toggleable: false,
      render: (_, record) => {
        const canManage = record.created_by_id != null
          ? record.created_by_id === user?.id
          : Boolean(user?.is_superuser);
        if (!canManage) {
          return <Typography.Text type="secondary">{t("runners.actions.ownerOnly")}</Typography.Text>;
        }
        const busy = Boolean(record.current_run_id);
        const enabled = record.is_active && record.status !== "disabled";
        const isToggling =
          updateMutation.isPending && updateMutation.variables?.id === record.id;
        return (
          <Space size={6} style={{ justifyContent: "flex-end" }}>
            <Tooltip
              title={
                enabled
                  ? t("runners.actions.disableHint")
                  : t("runners.actions.enableHint")
              }
            >
              <Switch
                size="small"
                checked={enabled}
                loading={isToggling}
                aria-label={
                  enabled
                    ? t("runners.actions.disableAria", { name: record.name })
                    : t("runners.actions.enableAria", { name: record.name })
                }
                onChange={(checked) =>
                  updateMutation.mutate({
                    id: record.id,
                    payload: { is_active: checked },
                    successMsg: checked
                      ? t("runners.enabledToast")
                      : t("runners.disabledToast"),
                  })
                }
              />
            </Tooltip>
            <Tooltip title={t("runners.actions.rename")}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label={t("runners.actions.renameAria", { name: record.name })}
                onClick={() => setRenamingNode(record)}
              />
            </Tooltip>
            <ConfirmRemoval
              title={t("runners.actions.deleteConfirmTitle")}
              description={t("runners.actions.deleteConfirmDesc", { name: record.name })}
              okText={t("runners.actions.revokeBtn")}
              cancelText={t("common.cancel")}
              disabled={busy || deleteMutation.isPending}
              onConfirm={() => deleteMutation.mutateAsync(record.id)}
            >
              <Tooltip title={t(busy ? "runners.actions.waitForRun" : "runners.actions.revoke")}>
                <Button
                  type="text"
                  danger
                  size="small"
                  disabled={busy || deleteMutation.isPending}
                  icon={<DeleteOutlined />}
                  aria-label={t(busy ? "runners.actions.waitForRun" : "runners.actions.revokeAria", { name: record.name })}
                  loading={deleteMutation.isPending && deleteMutation.variables === record.id}
                />
              </Tooltip>
            </ConfirmRemoval>
          </Space>
        );
      },
    },
  ];

  const serverUrl = extractServerUrlFromPairingUri(createdNode?.pairing_uri);
  const macDownloadUrl = "/downloads/MarkovAgent-macos-arm64.zip";

  const details = runners.find(n=>n.id === renamingNode?.id) ?? renamingNode;
  const memory = (node:RunnerNode) => node.ram_gb ? node.ram_gb + (isEn ? " GB" : " ГБ") : "—";
  const deviceTotal = (node:RunnerNode) => {
    const counts = extractDiscoveredDeviceCounts(node.capabilities_json);
    if (!counts) return "—";
    const count = counts.ios + counts.android;
    const plural = new Intl.PluralRules(isEn ? "en" : "ru").select(count);
    const unit = isEn ? (plural==="one"?"device":"devices") : (plural==="one"?"устройство":plural==="few"?"устройства":"устройств");
    return count + " " + unit;
  };

  return (
    <div className="mk-runners">
      <section className="mk-mac-summary">
        <h1>{t("runners.title")}</h1>
        <p>{t("runners.subtitle")}</p>
        <h2>{workspace?.name}</h2>
        {runnersQuery.isLoading ? <p role="status">{isEn?"Loading computers…":"Загрузка компьютеров…"}</p>
          : runnersQuery.isError ? <Alert type="error" showIcon title={isEn?"Could not load computers":"Не удалось загрузить компьютеры"}
            action={<Button onClick={()=>void runnersQuery.refetch()}>{isEn?"Retry":"Повторить"}</Button>}/>
          : !runners.length ? <p>{t("runners.empty.title")}</p> :
          runners.map(node=><div className="mk-mac-line" key={node.id}><strong>{node.name}</strong>
            <span>{[memory(node),deviceTotal(node),t("runners.status."+resolveEffectiveStatus(node))].filter(x=>x!=="—").join("　·　")}</span>
          </div>)}
        <div className="mk-mac-links">
          <Link to="/runs?new=1">{t("runs.newRun")}</Link>
          <Link to="/profile/computers">{isEn?"Manage computers":"Управление компьютерами"}</Link>
        </div>
      </section>
      <div className="mk-mac-desktop">
      <PageHeader
        title={t("runners.title")}
        subtitle={t("runners.subtitle")}
        badge={
          runners.length > 0 ? (
            <Tag
              {...tagColorProps(onlineCount > 0 ? "green" : "default", {
                margin: 0,
              })}
            >
              {t("runners.headerOnlineCount", {
                online: onlineCount,
                total: runners.length,
              })}
            </Tag>
          ) : undefined
        }
        onRefresh={() => {
          void runnersQuery.refetch();
        }}
        refreshLoading={runnersQuery.isFetching}
        actions={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openConnectModal}
          >
            {t("runners.connectBtn")}
          </Button>
        }
      />

      {/* Two-tier Architecture Info Banner / Collapsible Cards */}
      <Collapse
        size="small"
        activeKey={effectiveArchKeys}
        onChange={(keys) =>
          setArchPanelOpen(Array.isArray(keys) ? keys : [keys])
        }
        style={{
          marginBottom: 16,
          background: token.colorBgContainer,
          borderColor: token.colorBorderSecondary,
        }}
        items={[
          {
            key: "tiers",
            label: (
              <Space size={8} wrap>
                <InfoCircleOutlined style={{ color: token.colorPrimary }} />
                <Typography.Text strong style={{ fontSize: 13.5 }}>
                  {t("runners.archBanner.heading")}
                </Typography.Text>
                <Tag {...tagColorProps("cyan", { margin: 0, fontSize: 11 })}>
                  {t("runners.tiers.coreOnlyShort")}
                </Tag>
                <Tag {...tagColorProps("purple", { margin: 0, fontSize: 11 })}>
                  {t("runners.tiers.fullAiBadge")}
                </Tag>
              </Space>
            ),
            children: (
              <Row gutter={[12, 12]}>
                <Col xs={24} md={12}>
                  <Card
                    size="small"
                    style={{
                      height: "100%",
                      borderColor: token.colorBorderSecondary,
                      background: token.colorFillQuaternary,
                    }}
                    styles={{ body: { padding: "14px 16px" } }}
                  >
                    <Space
                      orientation="vertical"
                      size={8}
                      style={{ width: "100%" }}
                    >
                      <Space size={8} wrap>
                        <ThunderboltOutlined
                          style={{ color: token.colorInfo, fontSize: 16 }}
                        />
                        <Typography.Text strong style={{ fontSize: 14 }}>
                          {t("runners.archBanner.coreTitle")}
                        </Typography.Text>
                      </Space>
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 13, lineHeight: 1.5 }}
                      >
                        {t("runners.archBanner.coreDesc")}
                      </Typography.Text>
                      <Space size={6} wrap>
                        <Tag {...tagColorProps("cyan", { margin: 0 })}>
                          {t("runners.archBanner.corePillRam")}
                        </Tag>
                        <Tag {...tagColorProps("green", { margin: 0 })}>
                          {t("runners.archBanner.corePillZeroDownload")}
                        </Tag>
                      </Space>
                    </Space>
                  </Card>
                </Col>

                <Col xs={24} md={12}>
                  <Card
                    size="small"
                    style={{
                      height: "100%",
                      borderColor: token.colorBorderSecondary,
                      background: token.colorFillQuaternary,
                    }}
                    styles={{ body: { padding: "14px 16px" } }}
                  >
                    <Space
                      orientation="vertical"
                      size={8}
                      style={{ width: "100%" }}
                    >
                      <Space size={8} wrap>
                        <RocketOutlined
                          style={{ color: token.colorPrimary, fontSize: 16 }}
                        />
                        <Typography.Text strong style={{ fontSize: 14 }}>
                          {t("runners.archBanner.aiTitle")}
                        </Typography.Text>
                      </Space>
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 13, lineHeight: 1.5 }}
                      >
                        {t("runners.archBanner.aiDesc")}
                      </Typography.Text>
                      <Space size={6} wrap>
                        <Tag {...tagColorProps("geekblue", { margin: 0 })}>
                          {t("runners.archBanner.aiPillCompact")}
                        </Tag>
                        <Tag {...tagColorProps("purple", { margin: 0 })}>
                          {t("runners.archBanner.aiPillFull")}
                        </Tag>
                      </Space>
                    </Space>
                  </Card>
                </Col>
              </Row>
            ),
          },
        ]}
      />

      {/* Connected Nodes Table / Empty State */}
      <Card
        styles={{ body: { padding: runners.length === 0 && !runnersQuery.isLoading ? 12 : 16 } }}
      >
        {!runnersQuery.isLoading && !runnersQuery.error && runners.length === 0 ? (
          <EmptyState
            icon={<LaptopOutlined />}
            title={t("runners.empty.title")}
            description={t("runners.empty.description")}
            primaryAction={
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openConnectModal}
              >
                {t("runners.connectBtn")}
              </Button>
            }
          />
        ) : (
          <DataTable<RunnerNode>
            tableKey="runners"
            fitContainer
            rowKey="id"
            columns={columns}
            dataSource={filteredRunners}
            loading={runnersQuery.isLoading}
            error={runnersQuery.error}
            onRetry={() => void runnersQuery.refetch()}
            leftToolbar={
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
                placeholder={t("runners.searchPlaceholder")}
                aria-label={t("runners.searchPlaceholder")}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                style={{ width: "min(300px, 100%)" }}
              />
            }
          />
        )}
      </Card>

      </div>
      {/* «Подключить Mac» 2-Step Pairing Modal */}
      <Modal
        title={
          waiting ? (isEn ? "Waiting for the agent" : "Ожидание агента") : createdNode
            ? t("runners.connectModal.step2Title")
            : t("runners.connectModal.step1Title")
        }
        open={connectOpen}
        className={createdNode && !waiting ? "mk-mac-token" : "mk-record-modal mk-mac-create"}
        centered
        onCancel={() => { if (!createMutation.isPending) closeConnectModal(); }}
        destroyOnHidden
        width="min(612px, calc(100vw - 32px))"
        footer={
          waiting ? <Button onClick={() => setWaiting(false)}>{isEn ? "Back to key" : "Вернуться к ключу"}</Button> : createdNode ? (
            <Space wrap>
            <Button onClick={() => setWaiting(true)}>{isEn ? "Check connection" : "Проверить подключение"}</Button>
            <Button type="primary" onClick={closeConnectModal}>
              {t("runners.connectModal.doneBtn")}
            </Button>
            </Space>
          ) : (
            <Space>
              <Button disabled={createMutation.isPending} onClick={closeConnectModal}>{t("common.cancel")}</Button>
              <Button
                type="primary"
                disabled={!pendingName?.trim()}
                loading={createMutation.isPending}
                onClick={() => connectForm.submit()}
              >
                {t("runners.connectModal.createKeyBtn")}
              </Button>
            </Space>
          )
        }
      >
        {waiting ? (
          <div role="status">
            <p>{isEn ? "Open Markov Agent on your Mac and confirm the connection." : "Откройте «Марков Агент» на своём Mac и подтвердите привязку."}</p>
            <progress style={{width:"100%", accentColor: token.colorPrimary}} aria-label={isEn ? "Waiting for connection" : "Ожидаем подключения"}/>
            {runnersQuery.isError && <p role="alert">{isEn ? "Connection lost. Retrying…" : "Связь потеряна. Повторяем попытку…"}</p>}
          </div>
        ) : !createdNode ? (
          <Form<ConnectMacForm>
            form={connectForm}
            layout="vertical"
            initialValues={{
              name: "",
            }}
            requiredMark={false}
            onFinish={(vals) => { if (!createMutation.isPending && vals.name.trim()) createMutation.mutate(vals); }}
          >
            <Form.Item
              name="name"
              label={t("runners.connectModal.nodeNameLabel")}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: t("runners.connectModal.nodeNameRequired"),
                },
              ]}
            >
              <Input
                placeholder={t("runners.connectModal.defaultNodeName")}
                maxLength={120}
                autoFocus
              />
            </Form.Item>
            <Alert showIcon type="info" title={t("runners.connectModal.safetyHint")}/>
          </Form>
        ) : (
          <Space orientation="vertical" size={16} style={{ width: "100%" }}>
            {/* 1-Click Pairing Primary Action */}
            <div
              style={{
                padding: "16px",
                borderRadius: token.borderRadiusLG,
                border: `1px solid ${token.colorPrimaryBorder}`,
                background: token.colorPrimaryBg,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <Typography.Text strong style={{ fontSize: 14 }}>
                {t("runners.connectModal.oneClickHeading")}
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                {t("runners.connectModal.oneClickDesc")}
              </Typography.Text>
              <Space wrap size={8}>
                <Button
                  type="primary"
                  size="large"
                  icon={<LaptopOutlined />}
                  href={createdNode.pairing_uri}
                >
                  {t("runners.connectModal.openInMacAppBtn")}
                </Button>
                <Button
                  size="large"
                  icon={
                    copiedField === "uri" ? <CheckOutlined /> : <LinkOutlined />
                  }
                  onClick={() =>
                    void copyToClipboard(createdNode.pairing_uri, "uri")
                  }
                >
                  {t("runners.connectModal.copyPairingLinkBtn")}
                </Button>
              </Space>
            </div>

            {/* Download Markov Agent for macOS */}
            <div
              style={{
                padding: "12px 14px",
                borderRadius: token.borderRadius,
                border: `1px solid ${token.colorBorderSecondary}`,
                background: token.colorFillQuaternary,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                <Space size={6}>
                  <AppleOutlined />
                  <Typography.Text strong style={{ fontSize: 13 }}>
                    MarkovAgent-macos-arm64.zip
                  </Typography.Text>
                </Space>
                <div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {t("runners.connectModal.downloadSubtitle")}
                  </Typography.Text>
                </div>
              </div>
              <Button
                icon={<DownloadOutlined />}
                href={macDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("runners.connectModal.downloadBtn")}
              </Button>
            </div>

            {/* One-time secret warning */}
            <Alert
              type="warning"
              showIcon
              title={t("runners.connectModal.oneTimeSecretTitle")}
              description={t("runners.connectModal.oneTimeSecretDesc")}
            />

            {/* Manual Server URL & Node Key */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 12, display: "block", marginBottom: 4 }}
                >
                  {t("runners.connectModal.serverUrlLabel")}
                </Typography.Text>
                <Space.Compact style={{ width: "100%" }}>
                  <Input
                    readOnly
                    value={serverUrl}
                    aria-label={t("runners.connectModal.serverUrlLabel")}
                    style={{ fontFamily: "monospace", fontSize: 12.5 }}
                  />
                  <Button
                    icon={
                      copiedField === "server" ? (
                        <CheckOutlined />
                      ) : (
                        <CopyOutlined />
                      )
                    }
                    aria-label={t("runners.connectModal.copyServerAria")}
                    onClick={() => void copyToClipboard(serverUrl, "server")}
                  >
                    {copiedField === "server"
                      ? t("runners.connectModal.copiedBtn")
                      : t("runners.connectModal.copyBtn")}
                  </Button>
                </Space.Compact>
              </div>

              <div>
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 12, display: "block", marginBottom: 4 }}
                >
                  {t("runners.connectModal.nodeKeyLabel")}
                </Typography.Text>
                <Space.Compact style={{ width: "100%" }}>
                  <Input
                    readOnly
                    value={createdNode.token}
                    aria-label={t("runners.connectModal.nodeKeyLabel")}
                    style={{ fontFamily: "monospace", fontSize: 12.5 }}
                  />
                  <Button
                    icon={
                      copiedField === "token" ? (
                        <CheckOutlined />
                      ) : (
                        <CopyOutlined />
                      )
                    }
                    aria-label={t("runners.connectModal.copyKeyAria")}
                    onClick={() =>
                      void copyToClipboard(createdNode.token, "token")
                    }
                  >
                    {copiedField === "token"
                      ? t("runners.connectModal.copiedBtn")
                      : t("runners.connectModal.copyBtn")}
                  </Button>
                </Space.Compact>
              </div>
            </div>
          </Space>
        )}
      </Modal>

      {/* Rename Node Modal */}
      <Modal
        title={t("runners.renameModal.title")}
        className="mk-record-modal mk-mac-edit"
        centered
        open={Boolean(renamingNode)}
        onCancel={() => setRenamingNode(null)}
        onOk={() => renameForm.submit()}
        okText={t("common.save")}
        cancelText={t("common.cancel")}
        confirmLoading={updateMutation.isPending}
        okButtonProps={{disabled: !editedName?.trim() || deleteMutation.isPending}}
        footer={(_, {OkBtn, CancelBtn}) => (
          <div className="mk-mac-controls">
            {details && (
              <ConfirmRemoval title={t("runners.actions.deleteConfirmTitle")}
                description={t("runners.actions.deleteConfirmDesc", {name:details.name})}
                disabled={Boolean(details.current_run_id) || updateMutation.isPending}
                okText={t("runners.actions.revokeBtn")} cancelText={t("common.cancel")}
                onConfirm={()=>deleteMutation.mutateAsync(details.id)}>
                <Button danger disabled={Boolean(details.current_run_id) || updateMutation.isPending}
                  title={details.current_run_id ? t("runners.actions.waitForRun") : undefined}>{t("runners.actions.revoke")}</Button>
              </ConfirmRemoval>)}
            <CancelBtn/><OkBtn/>
          </div>)}
        destroyOnHidden
        width="min(612px, calc(100vw - 32px))"
      >
        <Form<RenameMacForm>
          form={renameForm}
          requiredMark={false}
          layout="vertical"
          onFinish={(vals) => {
            if (!renamingNode || updateMutation.isPending || deleteMutation.isPending) return;
            updateMutation.mutate({
              id: renamingNode.id,
              payload: { name: vals.name.trim() },
              successMsg: t("runners.renamedToast"),
            });
          }}
        >
          <Form.Item
            name="name"
            label={t("runners.connectModal.nodeNameLabel")}
            rules={[
              {
                required: true,
                whitespace: true,
                message: t("runners.connectModal.nodeNameRequired"),
              },
            ]}
          >
            <Input maxLength={120} autoFocus />
          </Form.Item>
        </Form>
        {details && <dl className="mk-mac-details">
          {[
            [isEn ? "Memory" : "Память", memory(details)],
            [isEn ? "Profile" : "Профиль", details.profile_mode==="core_only" ? (isEn?"Code only":"Только код") : details.profile_mode==="full_ai" ? (isEn?"Full AI":"Полный ИИ") : (isEn?"Compact AI":"Компактный ИИ")],
            [t("runners.columns.devices"),deviceTotal(details)],
            [isEn ? "Last response" : "Последний ответ", formatRelativeHeartbeat(details.last_heartbeat_at,isEn,t("runners.justNow"))||t("runners.neverConnected")],
          ].map(([label,value])=><div key={label}><dt>{label}<small>{isEn?"Read only":"Только чтение"}</small></dt><dd>{value}</dd></div>)}
        </dl>}
      </Modal>
    </div>
  );
}
