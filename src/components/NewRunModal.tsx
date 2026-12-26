import { InboxOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Collapse,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  Upload,
  theme,
} from "antd";
import dayjs from "dayjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import { listAttributes } from "@/api/attributes";
import { listDictionaryItems } from "@/api/customDictionaries";
import { listActiveDevices } from "@/api/devices";
import {
  chooseLocalBuild,
  resumePolling,
  wakeLocalAgent,
  type LocalSelection,
} from "@/api/localDemo";
import { listActiveModels } from "@/api/models";
import {
  isRunnerOnline,
  listRunners,
  runnerSupportsAi,
} from "@/api/runners";
import {
  createRunV2,
  getDemoQuota,
  listRecentUploads,
  uploadApp,
} from "@/api/runs";
import { listScenarios } from "@/api/scenarios";
import { getMySettings } from "@/api/settings";
import { listTestData } from "@/api/testData";
import { listMembers } from "@/api/workspaces";
import { LabelWithHint } from "@/components/LabelWithHint";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type {
  AppUploadResponse,
  AttributeRead,
  BuildInstallMode,
  DeviceConfigRead,
  RunCreateV2,
  RunMode,
  TestDataRead,
} from "@/types";
import { humanizeSimMeta } from "@/utils/humanize";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree } from "@/utils/tree";

const MASKED_TEST_DATA_TOKENS = [
  "password",
  "пароль",
  "secret",
  "token",
  "pin",
  "sms",
  "otp",
  "код",
];

function maskVaultValue(entry: TestDataRead): string {
  const hay = `${entry.key} ${entry.description ?? ""}`.toLowerCase();
  if (MASKED_TEST_DATA_TOKENS.some((tok) => hay.includes(tok))) {
    return "••••••";
  }
  const v = entry.value ?? "";
  return v.length > 24 ? `${v.slice(0, 21)}…` : v;
}

type UploadStatus = "idle" | "uploading" | "success" | "error";
type BuildSourceMode = "installed" | "new";

interface NewRunModalProps {
  open: boolean;
  onClose: () => void;
}

export function NewRunModal({ open, onClose }: NewRunModalProps) {
  const { t, i18n } = useTranslation();
  const [form] = Form.useForm<RunCreateV2>();
  const queryClient = useQueryClient();
  const workspace = useWorkspaceStore((s) => s.current);
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.id);
  const quota = useQuery({
    queryKey: ["demo-quota", userId],
    queryFn: getDemoQuota,
    enabled: open && Boolean(userId),
    staleTime: 0,
    retry: 1,
  });
  const exhausted =
    quota.data?.remaining === 0 && Date.parse(quota.data.reset_at) > Date.now();
  const renewOn =
    quota.data &&
    new Date(quota.data.reset_at).toLocaleDateString(i18n.language, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

  const [buildSourceMode, setBuildSourceMode] = useState<BuildSourceMode>("new");
  const [coexistingStrategy, setCoexistingStrategy] = useState<
    "side_by_side" | "replace"
  >("side_by_side");
  const [resetAppData, setResetAppData] = useState(false);

  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [uploadResult, setUploadResult] = useState<AppUploadResponse | null>(
    null,
  );
  const localBuild = uploadResult?.upload_id.startsWith("local:")
    ? (uploadResult as LocalSelection)
    : null;
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [useScenarios, setUseScenarios] = useState(false);
  const [pbtEnabled, setPbtEnabled] = useState(false);
  const [selectedTestDataIds, setSelectedTestDataIds] = useState<string[]>([]);
  const [entrySessionMode, setEntrySessionMode] = useState<
    "fresh" | "auth_profile"
  >("fresh");

  const modesDict = useSystemDict("exploration-modes", true);
  const platformsDict = useSystemDict("platforms");
  const tdCategoriesDict = useSystemDict("test-data-types");
  const tagColorProps = useTagColorProps();
  const wasOpenRef = useRef(false);
  const appliedSettingsRef = useRef(false);
  const appliedCoreDefaultRef = useRef(false);

  const modeOptions: { value: RunMode; label: string }[] =
    modesDict.rows.length > 0
      ? modesDict.rows.map((r) => ({ value: r.code as RunMode, label: r.name }))
      : [
          { value: "ai", label: t("newRunModal.modes.ai") },
          { value: "hybrid", label: t("newRunModal.modes.hybrid") },
          { value: "mc", label: t("newRunModal.modes.mc") },
        ];

  const settingsQuery = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
    enabled: open,
  });

  const devicesQuery = useQuery({
    queryKey: ["active-devices", workspace?.id ?? "none"],
    queryFn: () => listActiveDevices(workspace?.id),
    enabled: open,
  });

  const recentUploadsQuery = useQuery({
    queryKey: ["recent-app-uploads"],
    queryFn: listRecentUploads,
    enabled: open,
  });

  const modelsQuery = useQuery({
    queryKey: ["active-llm-models"],
    queryFn: listActiveModels,
    enabled: open,
    staleTime: 30_000,
  });

  const runAttrsQ = useQuery({
    queryKey: ["run-attributes"],
    queryFn: () => listAttributes("run"),
    enabled: open,
  });

  const scenariosQuery = useQuery({
    queryKey: ["scenarios", "active", workspace?.id ?? "none"],
    queryFn: () => listScenarios(workspace?.id, { onlyActive: true }),
    enabled: open && (useScenarios || entrySessionMode === "auth_profile"),
  });

  const testDataQuery = useQuery({
    queryKey: ["test-data", workspace?.id ?? "none"],
    queryFn: () => listTestData(workspace?.id),
    enabled: open,
  });

  const runnersQuery = useQuery({
    queryKey: ["runners", workspace?.id ?? "all"],
    queryFn: () => listRunners(workspace?.id),
    enabled: open,
    staleTime: 5_000,
  });

  const onlineRunners = useMemo(
    () => (runnersQuery.data ?? []).filter((n) => isRunnerOnline(n)),
    [runnersQuery.data],
  );

  const onlyCoreOnlyOnline = useMemo(
    () =>
      onlineRunners.length > 0 &&
      onlineRunners.every((n) => !runnerSupportsAi(n)),
    [onlineRunners],
  );

  const preferredDeterministicMode: RunMode = useMemo(() => {
    if (modeOptions.some((o) => o.value === "deterministic")) {
      return "deterministic";
    }
    if (modeOptions.some((o) => o.value === "mc")) {
      return "mc";
    }
    return "deterministic";
  }, [modeOptions]);

  const watchedMode = Form.useWatch("mode", form);
  const watchedDeviceId = Form.useWatch("device_config_id", form);
  const watchedInstalledBundleId = Form.useWatch("installed_bundle_id", form);
  const watchedTitle = Form.useWatch("title", form);
  const watchedModelId = Form.useWatch("llm_model_id", form);
  const watchedMaxSteps = Form.useWatch("max_steps", form);
  const watchedWorkers = Form.useWatch("parallel_workers", form);
  const watchedCPuct = Form.useWatch("c_puct", form);
  const watchedRollout = Form.useWatch("rollout_depth", form);

  const selectedDevice = useMemo(
    () =>
      (devicesQuery.data ?? []).find(
        (d: DeviceConfigRead) => d.id === watchedDeviceId,
      ) ?? null,
    [devicesQuery.data, watchedDeviceId],
  );

  const installedBuildsOnDevice = useMemo(
    () => selectedDevice?.installed_apps ?? [],
    [selectedDevice],
  );

  const filteredDevices = useMemo(
    () =>
      (devicesQuery.data ?? []).filter(
        (d: DeviceConfigRead) =>
          buildSourceMode === "installed" ||
          !uploadResult ||
          d.platform === uploadResult.platform,
      ),
    [devicesQuery.data, buildSourceMode, uploadResult],
  );

  const groupedDeviceOptions = useMemo(() => {
    const formatDevLabel = (d: DeviceConfigRead) => {
      const platName =
        platformsDict.byCode.get(d.platform)?.name ??
        (d.platform === "ios" ? "iOS" : "Android");
      const meta = [
        d.name,
        platName,
        humanizeSimMeta(d.device_type) || d.device_type,
        humanizeSimMeta(d.os_version) || d.os_version,
      ]
        .filter(Boolean)
        .filter((v, idx, arr) => idx === 0 || !arr[0].includes(v))
        .join(" · ");
      const buildCount = (d.installed_apps ?? []).length;
      return buildCount > 0
        ? `${meta} (${t("adminDevices.installedBuildsCount", { count: buildCount })})`
        : meta;
    };

    const groups: {
      label: string;
      options: { value: string; label: string }[];
    }[] = [
      {
        label: t("newRunModal.groupCloudEmulators"),
        options: filteredDevices
          .filter((d) => d.scope !== "local" && d.device_kind !== "physical")
          .map((d) => ({ value: d.id, label: formatDevLabel(d) })),
      },
      {
        label: t("newRunModal.groupLocalEmulators"),
        options: filteredDevices
          .filter((d) => d.scope === "local" && d.device_kind !== "physical")
          .map((d) => ({ value: d.id, label: formatDevLabel(d) })),
      },
      {
        label: t("newRunModal.groupCloudPhysical"),
        options: filteredDevices
          .filter((d) => d.scope !== "local" && d.device_kind === "physical")
          .map((d) => ({ value: d.id, label: formatDevLabel(d) })),
      },
      {
        label: t("newRunModal.groupLocalPhysical"),
        options: filteredDevices
          .filter((d) => d.scope === "local" && d.device_kind === "physical")
          .map((d) => ({ value: d.id, label: formatDevLabel(d) })),
      },
    ];
    return groups.filter((g) => g.options.length > 0);
  }, [filteredDevices, platformsDict.byCode, t]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      appliedSettingsRef.current = false;
      appliedCoreDefaultRef.current = false;
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      form.resetFields();
      setBuildSourceMode("new");
      setCoexistingStrategy("side_by_side");
      setResetAppData(false);
      setUploadStatus("idle");
      setUploadResult(null);
      setUploadProgress(null);
      setUseScenarios(false);
      setPbtEnabled(false);
      setSelectedTestDataIds([]);
      setEntrySessionMode("fresh");
      if (settingsQuery.data) {
        appliedSettingsRef.current = true;
        const initialMode = onlyCoreOnlyOnline
          ? preferredDeterministicMode
          : settingsQuery.data.default_mode;
        if (onlyCoreOnlyOnline && !modesDict.isLoading) {
          appliedCoreDefaultRef.current = true;
        }
        form.setFieldsValue({
          mode: initialMode,
          max_steps: settingsQuery.data.default_max_steps,
          parallel_workers: 1,
          c_puct: settingsQuery.data.c_puct,
          rollout_depth: settingsQuery.data.rollout_depth,
          llm_model_id: settingsQuery.data.default_llm_model_id ?? undefined,
        });
      } else if (onlyCoreOnlyOnline) {
        if (!modesDict.isLoading) {
          appliedCoreDefaultRef.current = true;
        }
        form.setFieldValue("mode", preferredDeterministicMode);
      }
      return;
    }

    if (settingsQuery.data && !appliedSettingsRef.current) {
      appliedSettingsRef.current = true;
      const patch: Partial<RunCreateV2> = {};
      if (!form.isFieldTouched("mode")) {
        patch.mode = onlyCoreOnlyOnline
          ? preferredDeterministicMode
          : settingsQuery.data.default_mode;
        if (onlyCoreOnlyOnline && !modesDict.isLoading) {
          appliedCoreDefaultRef.current = true;
        }
      }
      if (!form.isFieldTouched("max_steps")) {
        patch.max_steps = settingsQuery.data.default_max_steps;
      }
      if (!form.isFieldTouched("c_puct")) {
        patch.c_puct = settingsQuery.data.c_puct;
      }
      if (!form.isFieldTouched("rollout_depth")) {
        patch.rollout_depth = settingsQuery.data.rollout_depth;
      }
      if (
        !form.isFieldTouched("llm_model_id") &&
        !form.getFieldValue("llm_model_id")
      ) {
        patch.llm_model_id =
          settingsQuery.data.default_llm_model_id ?? undefined;
      }
      if (Object.keys(patch).length > 0) {
        form.setFieldsValue(patch);
      }
    }

    if (
      onlyCoreOnlyOnline &&
      !appliedCoreDefaultRef.current &&
      !modesDict.isLoading &&
      !form.isFieldTouched("mode")
    ) {
      appliedCoreDefaultRef.current = true;
      form.setFieldValue("mode", preferredDeterministicMode);
    }
  }, [
    open,
    form,
    settingsQuery.data,
    onlyCoreOnlyOnline,
    preferredDeterministicMode,
    modesDict.isLoading,
  ]);

  const handleDeviceChanged = (devId: string) => {
    const dev = (devicesQuery.data ?? []).find((d) => d.id === devId);
    const apps = dev?.installed_apps ?? [];
    if (apps.length > 0 && !uploadResult) {
      setBuildSourceMode("installed");
      form.setFieldValue("installed_bundle_id", apps[0].bundle_id);
    } else if (apps.length === 0 && buildSourceMode === "installed") {
      setBuildSourceMode("new");
      form.setFieldValue("installed_bundle_id", undefined);
    } else if (
      apps.length > 0 &&
      watchedInstalledBundleId &&
      !apps.some((a) => a.bundle_id === watchedInstalledBundleId)
    ) {
      form.setFieldValue("installed_bundle_id", apps[0].bundle_id);
    }
    if (dev && uploadResult && dev.platform !== uploadResult.platform) {
      setUploadResult(null);
      setUploadStatus("idle");
    }
  };

  const localPicker = useMutation({
    mutationFn: chooseLocalBuild,
    onSuccess: (selection) => {
      if (!selection || !open) return;
      if (selection.workspace !== workspace?.id) {
        notify.error(t("newRunModal.wrongWorkspace"));
        return;
      }
      setBuildSourceMode("new");
      setUploadResult(selection);
      setUploadStatus("success");
      if (selectedDevice && selectedDevice.platform !== selection.platform) {
        form.setFieldValue("device_config_id", undefined);
      }
      form.setFieldsValue({
        mode: preferredDeterministicMode,
        parallel_workers: 1,
        max_steps: 30,
      });
    },
    onError: () => notify.error(t("newRunModal.localUnavailable")),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadApp(file, (p) => setUploadProgress(p)),
    onSuccess: (data: AppUploadResponse) => {
      setBuildSourceMode("new");
      setUploadStatus("success");
      setUploadResult(data);
      setUploadProgress(null);
      if (selectedDevice && selectedDevice.platform !== data.platform) {
        form.setFieldValue("device_config_id", undefined);
      }
    },
    onError: () => {
      setUploadStatus("error");
      setUploadProgress(null);
      notify.error(t("newRunModal.uploadFailed"));
    },
  });

  const submitMutation = useMutation({
    mutationFn: createRunV2,
    onSuccess: async (run) => {
      if (localBuild) {
        try {
          void queryClient.invalidateQueries({
            queryKey: ["demo-quota", userId],
          });
          await wakeLocalAgent(run.id, localBuild.key);
          notify.success(t("newRunModal.started"));
        } catch {
          notify.error(t("newRunModal.wakeFailed"));
        }
      } else {
        resumePolling();
        notify.success(t("newRunModal.started"));
      }
      queryClient.invalidateQueries({ queryKey: ["runs"] });
      queryClient.invalidateQueries({ queryKey: ["active-devices"] });
      queryClient.invalidateQueries({ queryKey: ["admin-devices"] });
      onClose();
      navigate(`/runs/${run.id}/progress`);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("newRunModal.startFailed");
      if (
        detail === "demo_monthly_limit" ||
        (localBuild &&
          (err as { response?: { status?: number } })?.response?.status === 429)
      ) {
        void quota.refetch();
        notify.error(t("newRunModal.noDemos"));
      } else {
        notify.error(detail);
      }
    },
  });

  const advancedCustomCount = useMemo(() => {
    let count = 0;
    const defMaxSteps = settingsQuery.data?.default_max_steps ?? 200;
    const defModelId = settingsQuery.data?.default_llm_model_id ?? undefined;
    const defCPuct = settingsQuery.data?.c_puct ?? 2.0;
    const defRollout = settingsQuery.data?.rollout_depth ?? 5;

    if (watchedTitle && String(watchedTitle).trim()) count += 1;
    if ((watchedModelId ?? undefined) !== defModelId) count += 1;
    if (watchedMaxSteps !== undefined && watchedMaxSteps !== defMaxSteps)
      count += 1;
    if (watchedWorkers !== undefined && Number(watchedWorkers) > 1) count += 1;
    if (selectedTestDataIds.length > 0) count += 1;
    if (pbtEnabled) count += 1;
    if (watchedCPuct !== undefined && Number(watchedCPuct) !== defCPuct)
      count += 1;
    if (watchedRollout !== undefined && Number(watchedRollout) !== defRollout)
      count += 1;
    return count;
  }, [
    watchedTitle,
    watchedModelId,
    watchedMaxSteps,
    watchedWorkers,
    watchedCPuct,
    watchedRollout,
    selectedTestDataIds.length,
    pbtEnabled,
    settingsQuery.data,
  ]);

  const noDevicesNode = (
    <Space size={6} wrap style={{ padding: "4px 0", fontSize: 12 }}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {t("newRunModal.noDevicesHint")}
      </Typography.Text>
      <Link to="/dictionaries?tab=simulators" onClick={onClose}>
        {t("newRunModal.manageDevicesLink")}
      </Link>
    </Space>
  );

  const noScenariosNode = (
    <Space size={6} wrap style={{ padding: "4px 0", fontSize: 12 }}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {t("newRunModal.noScenariosHint")}
      </Typography.Text>
      <Link to="/scenarios" onClick={onClose}>
        {t("newRunModal.manageScenariosLink")}
      </Link>
    </Space>
  );

  const hasValidBuildSelection =
    buildSourceMode === "installed"
      ? Boolean(watchedInstalledBundleId)
      : uploadStatus === "success" && Boolean(uploadResult);

  const canSubmitRun =
    !(localBuild && exhausted) &&
    Boolean(watchedDeviceId) &&
    hasValidBuildSelection;

  const matchingInstalledBuildsForUpload = useMemo(() => {
    if (!uploadResult || installedBuildsOnDevice.length === 0) return [];
    return installedBuildsOnDevice.filter(
      (b) =>
        b.bundle_id === uploadResult.bundle_id ||
        b.base_bundle_id === uploadResult.bundle_id,
    );
  }, [uploadResult, installedBuildsOnDevice]);

  return (
    <Modal
      title={t("newRunModal.title")}
      open={open}
      width="min(680px, calc(100vw - 24px))"
      styles={{
        body: {
          maxHeight: "calc(100vh - 190px)",
          overflowY: "auto",
          paddingRight: 8,
        },
      }}
      onCancel={onClose}
      onOk={() => {
        if (!hasValidBuildSelection) {
          notify.warning(t("newRunModal.selectInstalledOrUploadFirst"));
          return;
        }
        form.submit();
      }}
      okText={t("newRunModal.start")}
      okButtonProps={{ disabled: !canSubmitRun }}
      cancelText={t("common.cancel")}
      confirmLoading={submitMutation.isPending}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={(values: any) => {
          if (!hasValidBuildSelection) {
            notify.warning(t("newRunModal.selectInstalledOrUploadFirst"));
            return;
          }
          const attrValues: Record<string, unknown> = {};
          for (const attr of runAttrsQ.data ?? []) {
            if (attr.is_group) continue;
            const raw = values[`attr_${attr.id}`];
            attrValues[attr.id] =
              attr.data_type === "date" &&
              raw &&
              typeof raw === "object" &&
              "toISOString" in raw
                ? (raw as dayjs.Dayjs).toISOString()
                : raw ?? null;
          }

          const effectiveInstallMode: BuildInstallMode =
            buildSourceMode === "installed"
              ? "use_installed"
              : coexistingStrategy;

          submitMutation.mutate({
            title: values.title || undefined,
            device_config_id: values.device_config_id,
            install_mode: effectiveInstallMode,
            app_file_id:
              buildSourceMode === "new" ? uploadResult?.upload_id ?? null : null,
            installed_bundle_id:
              buildSourceMode === "installed"
                ? values.installed_bundle_id || null
                : null,
            reset_app_data: resetAppData,
            local_bundle_id: localBuild?.bundle_id,
            local_platform: localBuild?.platform,
            mode: localBuild ? "mc" : values.mode,
            llm_model_id: localBuild
              ? undefined
              : values.llm_model_id || undefined,
            max_steps: values.max_steps,
            parallel_workers: localBuild
              ? 1
              : Number(values.parallel_workers) || 1,
            c_puct: values.c_puct,
            rollout_depth: values.rollout_depth,
            scenario_ids: useScenarios ? (values.scenario_ids ?? []) : [],
            auth_scenario_id:
              entrySessionMode === "auth_profile"
                ? values.auth_scenario_id || null
                : null,
            test_data_ids: selectedTestDataIds,
            pbt_enabled: pbtEnabled,
            workspace_id: workspace?.id,
            attribute_values:
              Object.keys(attrValues).length > 0 ? attrValues : undefined,
          });
        }}
        initialValues={{
          mode: "ai",
          max_steps: 200,
          parallel_workers: 1,
          c_puct: 2.0,
          rollout_depth: 5,
        }}
      >
        {/* ---------- 1. Emulator or Device from Dictionary ---------- */}
        <Form.Item
          name="device_config_id"
          style={{ marginBottom: 12 }}
          label={
            <LabelWithHint
              label={t("newRunModal.selectDevice")}
              hint={t("newRunModal.selectDeviceHint")}
            />
          }
          rules={[
            {
              required: true,
              message: t("newRunModal.selectDevicePlaceholder"),
            },
          ]}
          extra={
            !devicesQuery.isLoading &&
            (devicesQuery.data ?? []).length === 0 ? (
              <div style={{ marginTop: 2 }}>{noDevicesNode}</div>
            ) : (
              <div style={{ marginTop: 2, fontSize: 12 }}>
                <Link to="/dictionaries?tab=simulators" onClick={onClose}>
                  {t("newRunModal.manageDevicesLink")}
                </Link>
              </div>
            )
          }
        >
          <Select
            showSearch={{ optionFilterProp: "label" }}
            placeholder={t("newRunModal.selectDevicePlaceholder")}
            loading={devicesQuery.isLoading}
            notFoundContent={noDevicesNode}
            options={groupedDeviceOptions}
            onChange={handleDeviceChanged}
          />
        </Form.Item>

        {/* ---------- 2. Application Build on Device (Installed vs New Side-by-Side/Replace) ---------- */}
        <Form.Item
          required
          style={{ marginBottom: 12 }}
          label={
            <LabelWithHint
              label={t("newRunModal.buildSourceLabel")}
              hint={t("newRunModal.buildSourceHint")}
            />
          }
        >
          <Segmented
            block
            style={{ marginBottom: 10 }}
            value={buildSourceMode}
            onChange={(val) => {
              const next = val as BuildSourceMode;
              setBuildSourceMode(next);
              if (next === "installed" && installedBuildsOnDevice.length > 0) {
                if (!form.getFieldValue("installed_bundle_id")) {
                  form.setFieldValue(
                    "installed_bundle_id",
                    installedBuildsOnDevice[0].bundle_id,
                  );
                }
              }
            }}
            options={[
              {
                label: `${t("newRunModal.buildSourceInstalled")}${
                  installedBuildsOnDevice.length > 0
                    ? ` (${installedBuildsOnDevice.length})`
                    : ""
                }`,
                value: "installed",
              },
              {
                label: t("newRunModal.buildSourceNew"),
                value: "new",
              },
            ]}
          />

          {buildSourceMode === "installed" ? (
            installedBuildsOnDevice.length === 0 ? (
              <Alert
                type="info"
                showIcon
                title={t("newRunModal.noInstalledBuildsAlert")}
                action={
                  <Button
                    size="small"
                    type="link"
                    onClick={() => setBuildSourceMode("new")}
                  >
                    {t("newRunModal.buildSourceNew")}
                  </Button>
                }
              />
            ) : (
              <Form.Item
                name="installed_bundle_id"
                noStyle
                rules={[
                  {
                    required: true,
                    message: t("newRunModal.installedBuildSelectPlaceholder"),
                  },
                ]}
              >
                <Select
                  style={{ width: "100%" }}
                  showSearch={{ optionFilterProp: "label" }}
                  placeholder={t("newRunModal.installedBuildSelectPlaceholder")}
                  options={installedBuildsOnDevice.map((b) => ({
                    value: b.bundle_id,
                    label: [
                      b.app_name || b.bundle_id,
                      b.version ? `v${b.version}` : null,
                      b.bundle_id,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  }))}
                />
              </Form.Item>
            )
          ) : (
            <>
              {quota.data && (
                <Typography.Paragraph
                  type={exhausted ? "danger" : "secondary"}
                  aria-live="polite"
                >
                  {t("newRunModal.demoQuota", {
                    left: quota.data.remaining,
                    limit: quota.data.limit,
                    date: renewOn,
                  })}
                </Typography.Paragraph>
              )}
              {localBuild && (
                <Alert
                  style={{ marginBottom: 10 }}
                  type="info"
                  showIcon
                  title={t("newRunModal.localHint")}
                  description={t(
                    localBuild.byok
                      ? "newRunModal.paidDemo"
                      : "newRunModal.freeDemo",
                  )}
                />
              )}
              {uploadStatus === "success" && uploadResult ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <Tag
                      {...tagColorProps("green", {
                        margin: 0,
                        paddingBlock: 3,
                      })}
                    >
                      {"\u2713"}{" "}
                      {uploadResult.app_name
                        ? `${uploadResult.app_name} · `
                        : ""}
                      {uploadResult.bundle_id} (
                      {platformsDict.byCode.get(uploadResult.platform)?.name ??
                        (uploadResult.platform === "ios" ? "iOS" : "Android")}
                      )
                    </Tag>
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0, fontSize: 12 }}
                      onClick={() => {
                        setUploadStatus("idle");
                        if (localBuild)
                          form.setFieldValue(
                            "max_steps",
                            settingsQuery.data?.default_max_steps ?? 200,
                          );
                        setUploadResult(null);
                      }}
                    >
                      {t("newRunModal.chooseAnotherBuild")}
                    </Button>
                  </div>

                  {!localBuild && installedBuildsOnDevice.length > 0 && (
                    <div>
                      <Typography.Text
                        style={{
                          display: "block",
                          fontSize: 12,
                          fontWeight: 500,
                          marginBottom: 6,
                        }}
                      >
                        {t("newRunModal.coexistingInstallLabel")}
                      </Typography.Text>
                      <Segmented
                        block
                        value={coexistingStrategy}
                        onChange={(v) =>
                          setCoexistingStrategy(v as "side_by_side" | "replace")
                        }
                        options={[
                          {
                            label: t("newRunModal.coexistingSideBySide"),
                            value: "side_by_side",
                          },
                          {
                            label: t("newRunModal.coexistingReplace"),
                            value: "replace",
                          },
                        ]}
                      />
                      {coexistingStrategy === "side_by_side" &&
                        matchingInstalledBuildsForUpload.length > 0 && (
                          <Typography.Text
                            type="secondary"
                            style={{
                              display: "block",
                              fontSize: 11.5,
                              marginTop: 4,
                            }}
                          >
                            {t("newRunModal.coexistingSideBySideHint")}
                          </Typography.Text>
                        )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <Button
                    block
                    htmlType="button"
                    style={{ marginBottom: 8 }}
                    onClick={() => localPicker.mutate()}
                    loading={localPicker.isPending}
                    disabled={
                      exhausted ||
                      !workspace?.id ||
                      uploadStatus === "uploading"
                    }
                  >
                    {t("newRunModal.selectLocal")}
                  </Button>
                  <div style={{ marginBottom: 8 }}>
                    {t("newRunModal.localFormats")}
                  </div>
                  <Upload.Dragger
                    accept=".zip,.ipa,.apk,application/zip,application/vnd.android.package-archive,application/octet-stream"
                    showUploadList={false}
                    style={{ padding: "8px 12px" }}
                    beforeUpload={(file) => {
                      const name = file.name.toLowerCase();
                      const ok =
                        name.endsWith(".zip") ||
                        name.endsWith(".ipa") ||
                        name.endsWith(".apk");
                      if (!ok) {
                        const ext = name.includes(".")
                          ? name.slice(name.lastIndexOf("."))
                          : name;
                        notify.error(
                          t("newRunModal.uploadAppUnsupportedFormat", { ext }),
                        );
                        return Upload.LIST_IGNORE;
                      }
                      setUploadStatus("uploading");
                      setUploadResult(null);
                      uploadMutation.mutate(file);
                      return false;
                    }}
                    disabled={
                      localPicker.isPending || uploadStatus === "uploading"
                    }
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 10,
                      }}
                    >
                      <InboxOutlined style={{ fontSize: 22 }} />
                      <div style={{ textAlign: "left" }}>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>
                          {uploadStatus === "uploading"
                            ? uploadProgress !== null
                              ? t("newRunModal.uploadingAppPercent", {
                                  percent: uploadProgress,
                                })
                              : t("newRunModal.uploadingApp")
                            : t("newRunModal.uploadAppHelp")}
                        </div>
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 11.5 }}
                        >
                          {t("newRunModal.uploadAppFormatsHint")}
                        </Typography.Text>
                      </div>
                    </div>
                  </Upload.Dragger>
                  {(recentUploadsQuery.data ?? []).length > 0 && (
                    <Select
                      style={{ width: "100%", marginTop: 8 }}
                      placeholder={t("newRunModal.recentUploadsPlaceholder")}
                      loading={recentUploadsQuery.isLoading}
                      options={(recentUploadsQuery.data ?? [])
                        .filter(
                          (u) =>
                            !selectedDevice ||
                            u.platform === selectedDevice.platform,
                        )
                        .map((u) => {
                          const platName =
                            platformsDict.byCode.get(u.platform)?.name ??
                            (u.platform === "ios"
                              ? "iOS"
                              : u.platform === "android"
                                ? "Android"
                                : u.platform);
                          return {
                            value: u.upload_id,
                            label: `${u.app_name ? `${u.app_name} · ` : ""}${u.bundle_id} (${platName})`,
                          };
                        })}
                      onChange={(uid) => {
                        const picked = (recentUploadsQuery.data ?? []).find(
                          (u) => u.upload_id === uid,
                        );
                        if (picked) {
                          setUploadResult(picked);
                          setUploadStatus("success");
                        }
                      }}
                    />
                  )}
                </>
              )}
            </>
          )}
        </Form.Item>

        {/* ---------- 3. Separate Item: Reset Previous Run Data ---------- */}
        <Form.Item style={{ marginBottom: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "8px 12px",
              borderRadius: 8,
              border:
                "1px solid var(--ant-color-border-secondary, rgba(128,128,128,0.22))",
            }}
          >
            <LabelWithHint
              label={t("newRunModal.resetAppDataLabel")}
              hint={t("newRunModal.resetAppDataHint")}
            />
            <Switch
              size="small"
              checked={resetAppData}
              onChange={setResetAppData}
              aria-label={t("newRunModal.resetAppDataLabel")}
            />
          </div>
        </Form.Item>

        {/* ---------- 4. Entry Login Scenario (standard scenario, zero snapshot crutches) ---------- */}
        <Form.Item
          style={{ marginBottom: 12 }}
          label={
            <LabelWithHint
              label={t("newRunModal.entrySessionLabel")}
              hint={t("newRunModal.entrySessionHint")}
            />
          }
        >
          <Segmented
            block
            value={entrySessionMode}
            onChange={(val) =>
              setEntrySessionMode(val as "fresh" | "auth_profile")
            }
            options={[
              { label: t("newRunModal.entryFresh"), value: "fresh" },
              {
                label: t("newRunModal.entryAuthProfile"),
                value: "auth_profile",
              },
            ]}
          />
        </Form.Item>

        {entrySessionMode === "auth_profile" && (
          <Form.Item
            name="auth_scenario_id"
            style={{ marginBottom: 12 }}
            label={t("newRunModal.authScenarioLabel")}
            rules={[
              {
                required: true,
                message: t("newRunModal.authScenarioRequired"),
              },
            ]}
          >
            <Select
              placeholder={t("newRunModal.authScenarioPlaceholder")}
              loading={scenariosQuery.isLoading}
              options={(scenariosQuery.data ?? [])
                .filter((s) => s.is_active)
                .map((s) => ({ value: s.id, label: s.title }))}
              notFoundContent={noScenariosNode}
            />
          </Form.Item>
        )}

        {/* ---------- 5. Exploration Mode ---------- */}
        <Form.Item
          name="mode"
          style={{ marginBottom: 12 }}
          label={
            <LabelWithHint
              label={t("newRunModal.mode")}
              hint={t("newRunModal.modeHint")}
            />
          }
        >
          <Select
            disabled={!!localBuild}
            options={modeOptions}
            loading={modesDict.isLoading}
          />
        </Form.Item>

        {onlyCoreOnlyOnline &&
          (watchedMode === "llm_only" ||
            watchedMode === "ai" ||
            watchedMode === "hybrid") && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              title={t("newRunModal.coreOnlyNodeHint")}
              action={
                <Button
                  size="small"
                  type="link"
                  style={{ padding: 0 }}
                  onClick={() =>
                    form.setFieldValue("mode", preferredDeterministicMode)
                  }
                >
                  {t("newRunModal.switchToCodeOnlyBtn")}
                </Button>
              }
            />
          )}

        {/* ---------- 6. Scenarios ---------- */}
        <Form.Item
          style={{ marginBottom: useScenarios ? 8 : 12 }}
          label={
            <span
              style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <span>{t("newRunModal.scenariosLabel")}</span>
              <Switch
                size="small"
                checked={useScenarios}
                onChange={setUseScenarios}
                aria-label={t("newRunModal.scenariosSwitchLabel")}
              />
            </span>
          }
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t("newRunModal.scenariosHint")}
            </Typography.Text>
            {useScenarios &&
              !scenariosQuery.isLoading &&
              (scenariosQuery.data ?? []).filter((s) => s.is_active).length ===
                0 && (
                <Link
                  to="/scenarios"
                  onClick={onClose}
                  style={{ fontSize: 12 }}
                >
                  {t("newRunModal.manageScenariosLink")}
                </Link>
              )}
          </div>
        </Form.Item>

        {useScenarios && (
          <Form.Item
            name="scenario_ids"
            style={{ marginBottom: 12 }}
            rules={[
              {
                required: true,
                message: t("newRunModal.scenariosRequired"),
              },
            ]}
          >
            <Select
              mode="multiple"
              placeholder={t("newRunModal.scenariosPlaceholder")}
              loading={scenariosQuery.isLoading}
              options={(scenariosQuery.data ?? [])
                .filter((s) => s.is_active)
                .map((s) => ({ value: s.id, label: s.title }))}
              notFoundContent={noScenariosNode}
            />
          </Form.Item>
        )}

        {/* ---------- 7. Collapsible Secondary / Advanced Parameters ---------- */}
        <Collapse
          size="small"
          items={[
            {
              key: "advanced",
              forceRender: true,
              label: (
                <Space size={8}>
                  <span>{t("newRunModal.advancedSettings")}</span>
                  {advancedCustomCount > 0 && (
                    <Tag
                      {...tagColorProps("blue", { margin: 0, fontSize: 11 })}
                    >
                      {t("newRunModal.advancedModifiedBadge", {
                        count: advancedCustomCount,
                      })}
                    </Tag>
                  )}
                </Space>
              ),
              children: (
                <div style={{ paddingTop: 4 }}>
                  <Row gutter={12}>
                    <Col xs={24} sm={localBuild ? 24 : 12}>
                      <Form.Item
                        name="title"
                        style={{ marginBottom: 12 }}
                        label={
                          <LabelWithHint
                            label={t("newRunModal.runTitleLabel")}
                            hint={t("newRunModal.runTitleHint")}
                          />
                        }
                      >
                        <Input
                          placeholder={t("newRunModal.runTitlePlaceholder")}
                          maxLength={200}
                          allowClear
                        />
                      </Form.Item>
                    </Col>

                    {!localBuild && (
                      <Col xs={24} sm={12}>
                        <Form.Item
                          name="llm_model_id"
                          style={{ marginBottom: 12 }}
                          label={
                            <LabelWithHint
                              label={t("newRunModal.modelLabel")}
                              hint={t("newRunModal.modelHint")}
                            />
                          }
                        >
                          <Select
                            allowClear={!modelsQuery.isLoading}
                            loading={modelsQuery.isLoading}
                            placeholder={
                              modelsQuery.isLoading
                                ? t("newRunModal.loadingModels")
                                : t("newRunModal.defaultFromSettings")
                            }
                            options={(modelsQuery.data ?? []).map((m) => ({
                              value: m.id,
                              label: `${m.name} · ${m.quantization}`,
                            }))}
                            notFoundContent={
                              modelsQuery.isLoading
                                ? t("newRunModal.loadingModels")
                                : t("newRunModal.noModelsAvailable")
                            }
                          />
                        </Form.Item>
                      </Col>
                    )}
                  </Row>

                  <Row gutter={12}>
                    <Col xs={24} sm={8}>
                      <Form.Item
                        name="max_steps"
                        style={{ marginBottom: 12 }}
                        label={
                          <LabelWithHint
                            label={t("newRunModal.maxSteps")}
                            hint={t("newRunModal.maxStepsHint")}
                          />
                        }
                      >
                        <InputNumber
                          min={1}
                          max={10000}
                          style={{ width: "100%" }}
                        />
                      </Form.Item>
                    </Col>

                    <Col xs={24} sm={16}>
                      <Form.Item
                        name="parallel_workers"
                        style={{ marginBottom: 12 }}
                        label={
                          <LabelWithHint
                            label={t("newRunModal.parallelWorkersLabel")}
                            hint={t("newRunModal.parallelWorkersHint")}
                          />
                        }
                      >
                        <Segmented
                          disabled={!!localBuild}
                          block
                          options={[
                            {
                              label: t("newRunModal.simulatorsCount_1"),
                              value: 1,
                            },
                            {
                              label: t("newRunModal.simulatorsCount_2"),
                              value: 2,
                            },
                            {
                              label: t("newRunModal.simulatorsCount_3"),
                              value: 3,
                            },
                            {
                              label: t("newRunModal.simulatorsCount_4"),
                              value: 4,
                            },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  {/* Vault Test Data selection */}
                  <Form.Item
                    style={{ marginBottom: 12 }}
                    label={
                      <LabelWithHint
                        label={t("newRunModal.testDataLabel")}
                        hint={t("newRunModal.testDataHint")}
                      />
                    }
                    extra={
                      (testDataQuery.data ?? []).length > 0 ? (
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {selectedTestDataIds.length > 0
                            ? t("newRunModal.testDataSelectedExtra", {
                                selected: selectedTestDataIds.length,
                                total: (testDataQuery.data ?? []).length,
                              })
                            : t("newRunModal.testDataEmptyExtra")}
                        </Typography.Text>
                      ) : undefined
                    }
                  >
                    {(testDataQuery.data ?? []).length === 0 ? (
                      <Space size={6} wrap style={{ fontSize: 12 }}>
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {testDataQuery.isLoading
                            ? t("newRunModal.testDataLoading")
                            : t("newRunModal.noTestDataHint")}
                        </Typography.Text>
                        {!testDataQuery.isLoading && (
                          <Link to="/test-data" onClick={onClose}>
                            {t("newRunModal.manageTestDataLink")}
                          </Link>
                        )}
                      </Space>
                    ) : (
                      <>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            gap: 8,
                            marginBottom: 6,
                            fontSize: 12,
                          }}
                        >
                          <Button
                            type="link"
                            size="small"
                            style={{ padding: 0, height: "auto", fontSize: 12 }}
                            onClick={() =>
                              setSelectedTestDataIds(
                                (testDataQuery.data ?? []).map(
                                  (item) => item.id,
                                ),
                              )
                            }
                          >
                            {t("newRunModal.selectAllCount", {
                              count: (testDataQuery.data ?? []).length,
                            })}
                          </Button>
                          {selectedTestDataIds.length > 0 && (
                            <>
                              <Typography.Text type="secondary">
                                ·
                              </Typography.Text>
                              <Button
                                type="link"
                                size="small"
                                style={{
                                  padding: 0,
                                  height: "auto",
                                  fontSize: 12,
                                }}
                                onClick={() => setSelectedTestDataIds([])}
                              >
                                {t("newRunModal.clearSelection")}
                              </Button>
                            </>
                          )}
                        </div>
                        <Checkbox.Group
                          value={selectedTestDataIds}
                          onChange={(vals) =>
                            setSelectedTestDataIds(vals as string[])
                          }
                          style={{
                            width: "100%",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            maxHeight: 150,
                            overflowY: "auto",
                            padding: "8px 10px",
                            border:
                              "1px solid var(--ant-color-border-secondary, rgba(128,128,128,0.25))",
                            borderRadius: 8,
                          }}
                        >
                          {(testDataQuery.data ?? []).map((entry) => {
                            const catRow = tdCategoriesDict.byCode.get(
                              entry.category,
                            );
                            const catLabel =
                              catRow?.name ??
                              t(`testData.categories.${entry.category}`, {
                                defaultValue: entry.category,
                              });
                            return (
                              <Checkbox
                                key={entry.id}
                                value={entry.id}
                                style={{ marginInlineStart: 0, width: "100%" }}
                              >
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 6,
                                    flexWrap: "wrap",
                                  }}
                                >
                                  <Typography.Text code style={{ margin: 0 }}>
                                    {entry.key}
                                  </Typography.Text>
                                  <Tag
                                    {...tagColorProps(
                                      catRow?.color ?? "blue",
                                      {
                                        margin: 0,
                                        fontSize: 11,
                                      },
                                    )}
                                  >
                                    {catLabel}
                                  </Tag>
                                  {entry.description && (
                                    <Typography.Text style={{ fontSize: 13 }}>
                                      {entry.description}
                                    </Typography.Text>
                                  )}
                                  <Typography.Text
                                    type="secondary"
                                    style={{ fontSize: 12 }}
                                  >
                                    ({maskVaultValue(entry)})
                                  </Typography.Text>
                                </span>
                              </Checkbox>
                            );
                          })}
                        </Checkbox.Group>
                      </>
                    )}
                  </Form.Item>

                  {/* PBT toggle */}
                  <Form.Item
                    style={{ marginBottom: 12 }}
                    label={
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <LabelWithHint
                          label={t("newRunModal.pbtLabel")}
                          hint={t("newRunModal.pbtHint")}
                        />
                        <Switch
                          size="small"
                          checked={pbtEnabled}
                          onChange={setPbtEnabled}
                        />
                      </span>
                    }
                  >
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {pbtEnabled
                        ? t("newRunModal.pbtActiveDesc")
                        : t("newRunModal.pbtInactiveDesc")}
                    </Typography.Text>
                  </Form.Item>

                  {/* Exploration search balance & lookahead parameters */}
                  <Row gutter={12}>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="c_puct"
                        style={{ marginBottom: 4 }}
                        label={
                          <LabelWithHint
                            label={t("newRunModal.cPuct")}
                            hint={t("newRunModal.cPuctHint")}
                          />
                        }
                      >
                        <InputNumber
                          min={0}
                          max={10}
                          step={0.1}
                          style={{ width: "100%" }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="rollout_depth"
                        style={{ marginBottom: 4 }}
                        label={
                          <LabelWithHint
                            label={t("newRunModal.rolloutDepth")}
                            hint={t("newRunModal.rolloutDepthHint")}
                          />
                        }
                      >
                        <InputNumber
                          min={0}
                          max={100}
                          style={{ width: "100%" }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </div>
              ),
            },
          ]}
        />

        {/* Run-scoped attributes (if any configured) */}
        {(runAttrsQ.data ?? []).filter((a) => !a.is_group).length > 0 && (
          <>
            <Divider titlePlacement="left">
              {t("newRunModal.runAttributesDivider")}
            </Divider>
            {(runAttrsQ.data ?? [])
              .filter((a) => !a.is_group)
              .map((attr) => (
                <RunAttrField
                  key={attr.id}
                  attr={attr}
                  workspaceId={workspace?.id ?? null}
                />
              ))}
          </>
        )}
      </Form>
    </Modal>
  );
}

function RunAttrField({
  attr,
  workspaceId,
}: {
  attr: AttributeRead;
  workspaceId: string | null;
}) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const dictId = attr.data_type === "enum" ? attr.source_dictionary_id : null;
  const dictItemsQ = useQuery({
    queryKey: ["custom-dict-items", dictId],
    queryFn: () => listDictionaryItems(dictId!),
    enabled: Boolean(dictId),
  });

  const membersQ = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listMembers(workspaceId!),
    enabled: attr.data_type === "member" && Boolean(workspaceId),
  });

  const dictOptions = useMemo(() => {
    if (!dictItemsQ.data) return [];
    const hierarchical = dictItemsQ.data.some((it) => it.parent_id);
    if (!hierarchical) {
      return dictItemsQ.data
        .filter((it) => !it.is_group)
        .map((it) => ({ value: it.id, label: it.name }));
    }
    const tree = buildTree(dictItemsQ.data);
    const opts: { value: string; label: string; disabled?: boolean }[] = [];
    function walk(nodes: any[], depth: number) {
      for (const n of nodes) {
        opts.push({
          value: n.item.id,
          label:
            depth > 0 ? `${"—".repeat(depth)} ${n.item.name}` : n.item.name,
          disabled: n.item.is_group,
        });
        if (n.children) walk(n.children, depth + 1);
      }
    }
    walk(tree, 0);
    return opts;
  }, [dictItemsQ.data]);

  const label = (
    <span>
      {attr.name}
      {attr.is_required && <span style={{ color: token.colorError }}> *</span>}
    </span>
  );
  const baseRules = attr.is_required
    ? [{ required: true, message: t("newRunModal.requiredField") }]
    : [];
  const name = `attr_${attr.id}`;
  const defaultVal =
    attr.default_value !== null && attr.default_value !== undefined
      ? attr.data_type === "date" && typeof attr.default_value === "string"
        ? dayjs(attr.default_value)
        : attr.default_value
      : undefined;

  if (attr.data_type === "boolean") {
    return (
      <Form.Item
        name={name}
        label={label}
        valuePropName="checked"
        rules={baseRules}
        initialValue={
          typeof defaultVal === "boolean" ? defaultVal : undefined
        }
      >
        <Switch />
      </Form.Item>
    );
  }
  if (attr.data_type === "number") {
    return (
      <Form.Item
        name={name}
        label={label}
        rules={baseRules}
        initialValue={typeof defaultVal === "number" ? defaultVal : undefined}
      >
        <InputNumber
          style={{ width: "100%" }}
          placeholder={attr.description ?? undefined}
        />
      </Form.Item>
    );
  }
  if (attr.data_type === "date") {
    return (
      <Form.Item
        name={name}
        label={label}
        rules={baseRules}
        initialValue={defaultVal}
      >
        <DatePicker style={{ width: "100%" }} showTime />
      </Form.Item>
    );
  }
  if (attr.data_type === "enum") {
    const opts = dictId
      ? dictOptions
      : (attr.enum_values ?? []).map((v) => ({ value: v, label: v }));
    return (
      <Form.Item
        name={name}
        label={label}
        rules={baseRules}
        initialValue={defaultVal}
      >
        <Select
          allowClear
          loading={dictId ? dictItemsQ.isLoading : false}
          options={opts}
          showSearch={{ optionFilterProp: "label" }}
          placeholder={
            attr.description || t("newRunModal.selectValuePlaceholder")
          }
        />
      </Form.Item>
    );
  }
  if (attr.data_type === "member") {
    const memberOpts = (membersQ.data ?? []).map((m) => ({
      value: m.user_id,
      label: m.user_email,
    }));
    return (
      <Form.Item
        name={name}
        label={label}
        rules={baseRules}
        initialValue={defaultVal}
      >
        <Select
          allowClear
          loading={membersQ.isLoading}
          options={memberOpts}
          showSearch={{ optionFilterProp: "label" }}
          placeholder={
            attr.description || t("newRunModal.selectMemberPlaceholder")
          }
        />
      </Form.Item>
    );
  }
  if (attr.data_type === "link") {
    return (
      <Form.Item
        name={name}
        label={label}
        initialValue={defaultVal}
        rules={[
          ...baseRules,
          {
            pattern: /^https?:\/\/.+/i,
            message: t("newRunModal.urlPatternError"),
          },
        ]}
      >
        <Input
          type="url"
          placeholder={attr.description || "https://..."}
          allowClear
        />
      </Form.Item>
    );
  }
  return (
    <Form.Item
      name={name}
      label={label}
      rules={baseRules}
      initialValue={defaultVal}
    >
      <Input placeholder={attr.description ?? ""} allowClear />
    </Form.Item>
  );
}
