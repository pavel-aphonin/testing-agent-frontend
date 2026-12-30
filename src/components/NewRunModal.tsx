import { measure, track, useView } from "@/observability/product";
import { DeviceStart } from "./runs/DeviceStart";
import { RunConsent } from "@/pages/access/RunConsent";
import { useRunCopy } from "@/components/runs/RunDesign";
import {
  InboxOutlined,
  LaptopOutlined,
  CheckCircleOutlined,
  KeyOutlined,
} from "@ant-design/icons";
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
import { isRunnerOnline, listRunners, runnerSupportsAi } from "@/api/runners";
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
  initialDevice?: string | null;
  initialBundle?: string | null;
  initialRunner?: string | null;
  open: boolean;
  onClose: () => void;
}

export function NewRunModal({
  open,
  onClose,
  initialDevice,
  initialBundle,
  initialRunner,
}: NewRunModalProps) {
  useView("run_form_opened", open);
  const { t, i18n } = useTranslation();
  const tr = useRunCopy();
  const [source, setSource] = useState<"local" | "server">("local");
  const [computer, setComputer] = useState<string>();
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width:1099px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width:1099px)");
    const sync = () => setCompact(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const [showAll, setShowAll] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (!initialDevice || !open || compact) return;
    const sidebar = document.querySelector(".markov-console .ant-layout-sider");
    if (!sidebar) return;
    const measure = () => setInset(Math.round(sidebar.getBoundingClientRect().width));
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, [initialDevice, open, compact]);
  const appliedLink = useRef(false);
  const canSeeDevices = useAuthStore(
    (s) =>
      s.user?.is_superuser || s.user?.permissions?.includes("devices.view"),
  );
  const canReadAttributes = useAuthStore(
    (s) => Boolean(s.user?.is_superuser || s.user?.permissions?.includes("dictionaries.view")),
  );
  const devicePath = canSeeDevices
    ? "/admin/devices"
    : "/dictionaries?tab=simulators";
  const [form] = Form.useForm<RunCreateV2>();
  const [pendingRun, setPendingRun] = useState<RunCreateV2 | null>(null);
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

  const [buildSourceMode, setBuildSourceMode] =
    useState<BuildSourceMode>("new");
  const localMode = source === "local" && buildSourceMode === "new";
  const [coexistingStrategy, setCoexistingStrategy] = useState<
    "side_by_side" | "replace"
  >("side_by_side");
  const [resetAppData, setResetAppData] = useState(false);

  const [demoKeyOpen, setDemoKeyOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const [unsupported, setUnsupported] = useState("");
  const [pickerUnavailable, setPickerUnavailable] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [uploadResult, setUploadResult] = useState<AppUploadResponse | null>(
    null,
  );
  const localBuild =
    buildSourceMode === "new" && uploadResult?.upload_id.startsWith("local:")
      ? (uploadResult as LocalSelection)
      : null;
  const selection = localBuild?.selection;
  useEffect(() => {
    setPendingRun(null);
    setPresetOpen(false);
    setDemoKeyOpen(false);
    setUnsupported("");
    setPickerUnavailable(false);
  }, [open, localBuild?.upload_id, workspace?.id, userId]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [useScenarios, setUseScenarios] = useState(false);
  const [pbtEnabled, setPbtEnabled] = useState(false);
  const [selectedTestDataIds, setSelectedTestDataIds] = useState<string[]>([]);
  const [entrySessionMode, setEntrySessionMode] = useState<
    "fresh" | "auth_profile"
  >("fresh");

  const modesDict = useSystemDict("exploration-modes", true, open);
  const platformsDict = useSystemDict("platforms", false, open);
  const tdCategoriesDict = useSystemDict("test-data-types", false, open);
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
    queryKey: ["run-attributes", userId, workspace?.id, canReadAttributes],
    queryFn: () => listAttributes("run"),
    enabled: open && canReadAttributes,
  });

  const scenariosQuery = useQuery({
    queryKey: ["scenarios", "active", workspace?.id ?? "none"],
    queryFn: () => listScenarios(workspace?.id, { onlyActive: true }),
    enabled: open && (useScenarios || entrySessionMode === "auth_profile" || Boolean(initialDevice && compact)),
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
    staleTime: 0,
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

  const entryId = Form.useWatch("auth_scenario_id", form);
  const watchedMode = Form.useWatch("mode", form);
  const watchedDeviceId = Form.useWatch("device_config_id", form);
  const watchedInstalledBundleId = Form.useWatch("installed_bundle_id", form);
  const watchedTitle = Form.useWatch("title", form);
  const watchedModelId = Form.useWatch("llm_model_id", form);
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

  const selectedInstalled = installedBuildsOnDevice.find(
    (build) => build.bundle_id === watchedInstalledBundleId,
  );
  const installedSummary = selectedInstalled ??
    (installedBuildsOnDevice.length === 1 ? installedBuildsOnDevice[0] : undefined);
  const desktopInstalled = !compact && !initialDevice && buildSourceMode === "installed";

  // Consent to clear data or overwrite a build belongs to one target only.
  useEffect(() => {
    setResetAppData(false);
    setCoexistingStrategy("side_by_side");
  }, [watchedDeviceId, watchedInstalledBundleId, buildSourceMode, uploadResult?.upload_id]);

  const filteredDevices = useMemo(
    () =>
      (devicesQuery.data ?? []).filter(
        (d: DeviceConfigRead) =>
          (!computer || d.runner_node_id === computer) &&
          (buildSourceMode === "installed" ||
            !uploadResult ||
            (d.platform === uploadResult.platform &&
              (!localBuild ||
                !d.runner_node_id ||
                localBuild.upload_id.split(":")[1] === d.runner_node_id))),
      ),
    [devicesQuery.data, buildSourceMode, uploadResult, localBuild, computer],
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
      appliedLink.current = false;
      appliedSettingsRef.current = false;
      appliedCoreDefaultRef.current = false;
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      form.resetFields();
      setSource(initialDevice ? "server" : "local");
      setShowAll(false);
      setAdvancedOpen(false);
      setComputer(undefined);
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
          max_steps: initialDevice ? settingsQuery.data.default_max_steps : 30,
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
        patch.max_steps = localMode ? 30 : settingsQuery.data.default_max_steps;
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

  useEffect(() => {
    if (
      !open ||
      appliedLink.current ||
      (!initialDevice && !initialRunner) ||
      !devicesQuery.data
    )
      return;
    appliedLink.current = true;
    const device = devicesQuery.data.find((d) =>
      initialDevice
        ? d.id === initialDevice
        : d.runner_node_id === initialRunner,
    );
    if (!device) {
      notify.warning(
        tr(
          "Устройство недоступно. Выберите другое.",
          "Device unavailable. Choose another one.",
        ),
      );
      return;
    }
    form.setFieldValue("device_config_id", device.id);
    if (
      initialBundle &&
      device.installed_apps?.some((a) => a.bundle_id === initialBundle)
    ) {
      form.setFieldValue("installed_bundle_id", initialBundle);
      setBuildSourceMode("installed");
    } else if (initialBundle) {
      notify.warning(
        tr(
          "Сборка больше не установлена.",
          "This build is no longer installed.",
        ),
      );
    }
  }, [
    open,
    initialDevice,
    initialRunner,
    initialBundle,
    devicesQuery.data,
    form,
    tr,
  ]);

  const handleDeviceChanged = (devId: string) => {
    const dev = (devicesQuery.data ?? []).find((d) => d.id === devId);
    const apps = dev?.installed_apps ?? [];
    if (
      buildSourceMode === "installed" &&
      !apps.some((a) => a.bundle_id === watchedInstalledBundleId)
    ) {
      form.setFieldValue("installed_bundle_id", undefined);
      if (!apps.length) setBuildSourceMode("new");
    }
    if (dev && uploadResult && dev.platform !== uploadResult.platform) {
      setUploadResult(null);
      setUploadStatus("idle");
    }
  };

  const localPicker = useMutation({
    mutationFn: chooseLocalBuild,
    onMutate: () => setPickerUnavailable(false),
    onSuccess: (selection) => {
      if (!selection || !open) return;
      if (selection.workspace !== workspace?.id) {
        notify.error(t("newRunModal.wrongWorkspace"));
        return;
      }
      setBuildSourceMode("new");
      setComputer(undefined);
      track("local_build_selected");
      setUploadResult(selection);
      setUploadStatus("success");
      if (
        selectedDevice &&
        (selectedDevice.platform !== selection.platform ||
          (selectedDevice.runner_node_id &&
            selectedDevice.runner_node_id !==
              selection.upload_id.split(":")[1]))
      ) {
        form.setFieldValue("device_config_id", undefined);
      }
      form.setFieldsValue({
        mode: preferredDeterministicMode,
        parallel_workers: 1,
        max_steps: form.getFieldValue("max_steps") ?? 30,
      });
    },
    onError: () => setPickerUnavailable(true),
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
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (input: RunCreateV2) => {
      const start = performance.now();
      try { return await createRunV2(input); }
      finally { measure("run_submit_ms", performance.now() - start); }
    },
    onMutate: () => track("run_submitted"),
    onSuccess: async (run) => {
      if (localBuild) {
        try {
          void queryClient.invalidateQueries({
            queryKey: ["demo-quota", userId],
          });
          await wakeLocalAgent(run.id, localBuild.key);
          notify.success(t("newRunModal.started"));
        } catch {
          track("agent_wake_failed");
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
        track("demo_limit_reached");
        void quota.refetch();
        notify.error(t("newRunModal.noDemos"));
      } else {
        notify.error(detail);
      }
    },
  });

  const advancedCustomCount = useMemo(() => {
    let count = 0;
    const defModelId = settingsQuery.data?.default_llm_model_id ?? undefined;
    const defCPuct = settingsQuery.data?.c_puct ?? 2.0;
    const defRollout = settingsQuery.data?.rollout_depth ?? 5;

    if (!compact && watchedTitle && String(watchedTitle).trim()) count += 1;
    if (!localMode && (watchedModelId ?? undefined) !== defModelId) count += 1;
    if (resetAppData) count += 1;
    if (entrySessionMode !== "fresh") count += 1;
    if (useScenarios) count += 1;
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
    compact,
    watchedModelId,
    localMode,
    resetAppData,
    entrySessionMode,
    useScenarios,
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
      ? Boolean(selectedInstalled)
      : uploadStatus === "success" && Boolean(uploadResult);

  // Match the local demo owner and workspace requirements before showing consent.
  const localRunner = localBuild
    ? runnersQuery.data?.find(
        (r) => r.id === localBuild.upload_id.split(":")[1],
      )
    : undefined;
  const unpaired = Boolean(
    localBuild &&
    (!userId ||
      !localRunner?.is_active ||
      localRunner.created_by_id !== userId ||
      localRunner.workspace_id !== workspace?.id),
  );
  const canSubmitRun =
    !unpaired &&
    !(localBuild && (exhausted || pickerUnavailable)) &&
    filteredDevices.some((d) => d.id === watchedDeviceId) &&
    !localPicker.isPending &&
    !uploadMutation.isPending &&
    !submitMutation.isPending &&
    hasValidBuildSelection;

  const quickDevice = compact && initialDevice && selectedDevice && !showAll && !localMode
    ? selectedDevice : undefined;
  const profileLinks = (
    <div className="mk-new-links">
      <Link to="/profile/computers" onClick={onClose}>
        <LaptopOutlined />
        {compact
          ? tr("Компьютеры", "Computers")
          : tr("Другой Mac", "Another Mac")}
      </Link>
      <Link to="/profile/keys" onClick={onClose}>
        <KeyOutlined />
        {compact
          ? tr("Ключ API", "API key")
          : tr("Личные ключи API", "Personal API keys")}
      </Link>
    </div>
  );

  const matchingInstalledBuildsForUpload = useMemo(() => {
    if (!uploadResult || installedBuildsOnDevice.length === 0) return [];
    return installedBuildsOnDevice.filter(
      (b) =>
        b.bundle_id === uploadResult.bundle_id ||
        b.base_bundle_id === uploadResult.bundle_id,
    );
  }, [uploadResult, installedBuildsOnDevice]);

  return (
    <>
      {open &&
        (pendingRun || demoKeyOpen) &&
        localBuild &&
        selection &&
        localBuild.workspace === workspace?.id &&
        (demoKeyOpen || pendingRun?.app_file_id === localBuild.upload_id) && (
          <RunConsent
            build={localBuild}
            device={selectedDevice?.name ?? undefined}
            demoKey={demoKeyOpen}
            computer={localRunner?.name}
            teamMac={localRunner?.is_shared ? localRunner.name : undefined}
            quota={
              quota.data
                ? tr(
                    `Осталось ${quota.data.remaining} из ${quota.data.limit} демозапусков в этом месяце.`,
                    `${quota.data.remaining} of ${quota.data.limit} demo runs left this month.`,
                  )
                : undefined
            }
            busy={submitMutation.isPending}
            close={() => {
              if (!submitMutation.isPending) {
                setPendingRun(null);
                setDemoKeyOpen(false);
              }
            }}
            confirm={(allowed) => {
              if (
                !pendingRun ||
                submitMutation.isPending ||
                unpaired ||
                exhausted
              )
                return;
              submitMutation.mutate(
                allowed
                  ? {
                      ...pendingRun,
                      byok_consent: true,
                      byok_connection: selection.connection,
                      byok_generation: selection.generation,
                      byok_model: selection.model,
                    }
                  : pendingRun,
                { onSettled: () => setPendingRun(null) },
              );
            }}
          />
        )}
      <Modal
        title={
          quickDevice ? tr("Новое исследование", "New exploration") : initialDevice ? <>
            {!compact && <nav className="mk-device-steps" aria-label={tr("Новое исследование", "New exploration")}>
              <strong>{tr("Новое исследование", "New exploration")}</strong>
              <Link to={devicePath} onClick={onClose}>{tr("Устройства", "Devices")}</Link>
              <Link to="/profile/computers" onClick={onClose}>{tr("Компьютеры", "Computers")}</Link>
              <Link to="/profile/keys" onClick={onClose}>{tr("Мои ключи API", "My API keys")}</Link>
              <Link to="/runs" onClick={onClose}>{tr("Запуски", "Runs")}</Link>
              <Link to={devicePath} onClick={onClose}>{tr("К справочнику", "Device catalog")}</Link>
            </nav>}
            <Link className="mk-device-back" to={devicePath} onClick={onClose}>← {tr("Назад", "Back")}</Link>
            {buildSourceMode === "installed" ? tr("Перед запуском", "Before you start") : tr("Новая сборка", "New build")}
            <div className="mk-new-subtitle">{selectedDevice?.name ?? tr("Выберите устройство", "Select a device")}</div>
          </> : compact ? (
            <>
              {t("runs.newRun")}
              <div className="mk-new-subtitle">
                {workspace?.name}
                {quota.data &&
                  localMode &&
                  " · " +
                    tr(
                      "До " + quota.data.limit + " запусков в месяц",
                      "Up to " + quota.data.limit + " runs per month",
                    )}
              </div>
            </>
          ) : (
            tr("Новое исследование", "New exploration")
          )
        }
        closable={!quickDevice}
        footer={quickDevice ? null : undefined}
        rootClassName={quickDevice ? "mk-new-root mk-quick-device" : initialDevice ? "mk-new-root mk-device-flow" : desktopInstalled ? "mk-new-root mk-installed-flow" : "mk-new-root"}
        className="mk-run-modal mk-new-run"
        centered
        open={open && !pendingRun && !demoKeyOpen}
        width="min(684px, calc(100vw - 24px))"
        styles={{
          wrapper: initialDevice && !compact ? { left: inset } : undefined,
          body: {
            maxHeight: "calc(100dvh - 226px)",
            overflowY: "auto",
            paddingRight: 0,
          },
        }}
        onCancel={onClose}
        onOk={() => {
          if (!canSubmitRun) {
            notify.warning(t("newRunModal.selectInstalledOrUploadFirst"));
            return;
          }
          form.submit();
        }}
        okText={
          selection
            ? i18n.language.startsWith("en")
              ? "Continue"
              : "Продолжить"
            : t("newRunModal.start")
        }
        okButtonProps={{ disabled: !canSubmitRun }}
        cancelText={t("common.cancel")}
        confirmLoading={submitMutation.isPending}
        destroyOnHidden={!pendingRun}
      >
        {quickDevice && (
          <div className="access-shell">
            <section className="access-card">
              <DeviceStart
                key={quickDevice.id}
                device={quickDevice}
                installed={buildSourceMode === "installed" ? watchedInstalledBundleId ?? undefined : undefined}
                upload={uploadResult}
                available={(recentUploadsQuery.data ?? []).filter(v => v.platform === quickDevice.platform)}
                reset={resetAppData}
                scenarios={scenariosQuery.data ?? []}
                selected={entrySessionMode === "auth_profile" ? entryId ?? undefined : undefined}
                pending={submitMutation.isPending}
                ready={canSubmitRun}
                replace={coexistingStrategy === "replace"}
                onStrategy={setCoexistingStrategy}
                onReset={() => setResetAppData(v => !v)}
                onSelect={(id) => {
                  form.setFieldValue("auth_scenario_id", id);
                  setEntrySessionMode(id ? "auth_profile" : "fresh");
                }}
                onFile={(v) => {
                  setBuildSourceMode("new");
                  setSource("server");
                  setUploadResult(v);
                  setUploadStatus("success");
                  setCoexistingStrategy("side_by_side");
                }}
                configure={() => setShowAll(true)}
                close={onClose}
                catalog={() => { onClose(); navigate(devicePath); }}
                start={() => form.submit()}
              />
            </section>
          </div>
        )}
        <Form
          form={form}
          layout="vertical"
          onFinishFailed={() => { setShowAll(true); setAdvancedOpen(true); }}
          requiredMark={false}
          onFinish={(values: any) => {
            if (!canSubmitRun) {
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
                  : (raw ?? null);
            }

            const effectiveInstallMode: BuildInstallMode =
              buildSourceMode === "installed"
                ? "use_installed"
                : coexistingStrategy;

            const payload: RunCreateV2 = {
              title: values.title || undefined,
              device_config_id: values.device_config_id,
              install_mode: effectiveInstallMode,
              app_file_id:
                buildSourceMode === "new"
                  ? (uploadResult?.upload_id ?? null)
                  : null,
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
            };
            if (localBuild && localBuild.workspace !== workspace?.id) {
              notify.error(t("newRunModal.wrongWorkspace"));
              return;
            }
            if (selection) setPendingRun(payload);
            else submitMutation.mutate(payload);
          }}
          initialValues={{
            mode: "ai",
            max_steps: initialDevice ? 200 : 30,
            parallel_workers: 1,
            c_puct: 2.0,
            rollout_depth: 5,
          }}
        >
          {compact && (
            <>
              <Form.Item name="title" label={tr("Название", "Name")}>
                <Input
                  allowClear
                  maxLength={200}
                  placeholder={t("newRunModal.runTitlePlaceholder")}
                />
              </Form.Item>
              {Boolean(runnersQuery.data?.length) && (
                <Form.Item label={tr("Компьютер", "Computer")}>
                  <Select
                    allowClear
                    disabled={!!localBuild || localPicker.isPending}
                    value={
                      computer || selectedDevice?.runner_node_id || undefined
                    }
                    placeholder={tr(
                      "Все доступные компьютеры",
                      "All available computers",
                    )}
                    onChange={(id) => {
                      setComputer(id);
                      form.setFieldValue("device_config_id", undefined);
                      form.setFieldValue("installed_bundle_id", undefined);
                      setBuildSourceMode("new");
                      if (id && source === "local") {
                        setSource("server");
                        form.setFieldValue(
                          "max_steps",
                          settingsQuery.data?.default_max_steps ?? 200,
                        );
                      }
                    }}
                    options={runnersQuery.data?.map((r) => ({
                      label:
                        r.name +
                        " · " +
                        (isRunnerOnline(r)
                          ? tr("в сети", "online")
                          : tr("не в сети", "offline")),
                      value: r.id,
                      disabled: !isRunnerOnline(r),
                    }))}
                  />
                </Form.Item>
              )}
            </>
          )}
          <Segmented
            block
            className="mk-source"
            value={buildSourceMode === "installed" ? "installed" : source}
            disabled={
              localPicker.isPending ||
              uploadMutation.isPending ||
              submitMutation.isPending
            }
            onChange={(value) => {
              setUploadStatus("idle");
              setUploadResult(null);
              setPickerUnavailable(false);
              setUnsupported("");
              if (value === "local") setComputer(undefined);
              setBuildSourceMode(value === "installed" ? "installed" : "new");
              if (value !== "installed")
                setSource(value === "local" ? "local" : "server");
              form.setFieldValue(
                "max_steps",
                value === "local"
                  ? 30
                  : (settingsQuery.data?.default_max_steps ?? 200),
              );
            }}
            options={[
              { value: "local", label: tr("На этом Mac", "On this Mac") },
              {
                value: "server",
                label: tr("Загрузить на сервер", "Upload to server"),
              },
              ...(installedBuildsOnDevice.length ||
              buildSourceMode === "installed"
                ? [
                    {
                      value: "installed",
                      label: tr("Установленные", "Installed"),
                    },
                  ]
                : []),
            ]}
          />
          <Link to={devicePath} className="mk-devices-link" onClick={onClose}>
            {tr(
              "Эмуляторы и устройства · Выбрать установленную сборку\u00a0→",
              "Emulators and devices · Select an installed build\u00a0→",
            )}
          </Link>
          <div className="mk-new-build" hidden={buildSourceMode === "installed" && !desktopInstalled}>
            {desktopInstalled && installedBuildsOnDevice.length > 0 && (
              <>
                <div className="mk-local-file mk-installed-summary" aria-live="polite">
                  {selectedInstalled ? <CheckCircleOutlined /> : <LaptopOutlined />}
                  <div>
                    <strong>{installedSummary?.app_name || installedSummary?.bundle_id || selectedDevice?.name}</strong>
                    <span>{installedSummary?.bundle_id || tr("Выберите сборку ниже", "Select a build below")}</span>
                  </div>
                  <label className="mk-installed-reset">
                    {tr("Сброс данных", "Reset data")}
                    <Switch
                      checked={resetAppData}
                      disabled={!selectedInstalled}
                      onChange={setResetAppData}
                      aria-label={t("newRunModal.resetAppDataLabel")}
                    />
                  </label>
                </div>
                <Alert
                  type={resetAppData ? "warning" : "info"}
                  showIcon
                  className="mk-run-hint mk-installed-hint"
                  title={resetAppData
                    ? tr("Перед запуском будут удалены только данные этой сборки.", "Only this build’s data will be cleared before launch.")
                    : tr("Повторно загружать файл приложения не нужно.", "You don’t need to upload the app again.")}
                />
              </>
            )}
            {buildSourceMode === "installed" ? null : localMode ? (
              <>
                {quota.data && (
                  <div
                    className={"mk-run-quota" + (exhausted ? " over" : "")}
                    aria-live="polite"
                  >
                    {t("newRunModal.demoQuota", {
                      left: quota.data.remaining,
                      limit: quota.data.limit,
                      date: renewOn,
                    })}
                  </div>
                )}
                <div className="mk-local-file">
                  {localBuild ? <CheckCircleOutlined /> : <LaptopOutlined />}
                  <div>
                    <strong>
                      {localPicker.isPending
                        ? tr(
                            "Ожидаем выбора на Mac…",
                            "Waiting for file selection on your Mac…",
                          )
                        : localBuild?.app_name ||
                          localBuild?.bundle_id ||
                          tr(
                            "Выберите сборку на Mac",
                            "Choose a build on your Mac",
                          )}
                    </strong>
                    <span>
                      {localBuild
                        ? [
                            localBuild.bundle_id,
                            localBuild.platform === "ios" ? "iOS" : "Android",
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : tr(
                            ".app для симулятора iOS или .apk",
                            ".app for iOS Simulator or .apk",
                          )}
                    </span>
                  </div>
                  <Button
                    htmlType="button"
                    loading={localPicker.isPending}
                    onClick={() => localPicker.mutate()}
                    disabled={exhausted || !workspace?.id}
                  >
                    {localBuild
                      ? tr("Заменить", "Replace")
                      : tr("Выбрать файл", "Choose file")}
                  </Button>
                </div>
                {compact && localBuild && filteredDevices.length === 1 && (
                  <Button
                    type="link"
                    htmlType="button"
                    onClick={() => setPresetOpen(true)}
                  >
                    {tr("Демо на Mac", "Demo on Mac")}
                  </Button>
                )}
                {presetOpen && localBuild && filteredDevices.length === 1 && (
                  <Modal
                    open
                    centered
                    rootClassName="mk-demo-card"
                    width="min(456px,calc(100vw - 32px))"
                    title={tr("Демо на Mac", "Demo on Mac")}
                    onCancel={() => setPresetOpen(false)}
                    footer={
                      <Button
                        type="primary"
                        block
                        onClick={() => setPresetOpen(false)}
                      >
                        {tr("Готово", "Done")}
                      </Button>
                    }
                  >
                    <p>
                      {filteredDevices[0].device_kind === "emulator" && localBuild.platform === "ios"
                        ? tr(
                            "Для этого демо доступны одна сборка и\u00a0один симулятор.",
                            "This demo has one build and one simulator.",
                          )
                        : tr(
                            "Для этого демо доступны одна сборка и\u00a0одно устройство.",
                            "This demo has one build and one device.",
                          )}
                    </p>
                    <div className="mk-local-file">
                      <div>
                        <span>{localBuild.app_name}{localBuild.platform === "ios" && !/\.app$/i.test(localBuild.app_name) ? ".app" : ""}</span>
                        <strong>
                          {filteredDevices[0].name} ·{" "}
                          {localBuild.platform === "ios" ? "iOS" : "Android"}{" "}
                          {filteredDevices[0].os_version}
                        </strong>
                      </div>
                    </div>
                  </Modal>
                )}
                <Alert
                  className="mk-run-hint"
                  type={
                    unpaired ||
                    exhausted ||
                    pickerUnavailable ||
                    (!devicesQuery.isLoading && filteredDevices.length === 0)
                      ? "error"
                      : "info"
                  }
                  showIcon
                  title={
                    unpaired
                      ? tr(
                          "Для локального демо выберите свой Mac в этом рабочем пространстве.",
                          "For a local demo, choose your own Mac in this workspace.",
                        )
                      : exhausted
                        ? tr(
                            "Лимит запусков исчерпан. Обновление — ",
                            "Run limit reached. Resets on ",
                          ) + renewOn
                        : pickerUnavailable
                          ? t("newRunModal.localUnavailable")
                          : !devicesQuery.isLoading &&
                              filteredDevices.length === 0
                            ? tr(
                                "Нет подходящих устройств. Добавьте симулятор в справочнике.",
                                "No compatible devices. Add a simulator to the device directory.",
                              )
                            : selection
                              ? selection.service + " · " + selection.model
                              : tr(
                                  "На этом Mac, без облачной модели. Проверьте сборку и устройство перед запуском.",
                                  "Runs on this Mac without a cloud model. Check the build and device before starting.",
                                )
                  }
                  description={
                    selection && !unpaired ? (
                      <>
                        {tr(
                          "Личный ключ используется только после подтверждения.",
                          "Your personal key requires confirmation for each run.",
                        )}{" "}
                        <Button
                          size="small"
                          type="link"
                          htmlType="button"
                          onClick={() => setDemoKeyOpen(true)}
                        >
                          {tr("Ключ на этом Mac", "Key on this Mac")}
                        </Button>
                      </>
                    ) : undefined
                  }
                />
              </>
            ) : (
              <>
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
                        {platformsDict.byCode.get(uploadResult.platform)
                          ?.name ??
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
                            setCoexistingStrategy(
                              v as "side_by_side" | "replace",
                            )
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
                    <Upload.Dragger
                      onDrop={(e) => {
                        const file = e.dataTransfer.files[0];
                        if (file && !/\.(ipa|zip|apk)$/i.test(file.name))
                          setUnsupported(file.name);
                      }}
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
                          setUnsupported(ext);
                          return Upload.LIST_IGNORE;
                        }
                        setUnsupported("");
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
                    {uploadStatus === "uploading" && (
                      <progress
                        style={{ width: "100%" }}
                        aria-label={t("newRunModal.uploadingApp")}
                        value={uploadProgress ?? undefined}
                        max={100}
                      />
                    )}
                    {(unsupported || uploadStatus === "error") && (
                      <Alert
                        type="error"
                        showIcon
                        className="mk-run-hint"
                        title={
                          unsupported
                            ? t("newRunModal.uploadAppUnsupportedFormat", {
                                ext: unsupported,
                              })
                            : t("newRunModal.uploadFailed")
                        }
                      />
                    )}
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
            {source === "server" &&
              buildSourceMode === "new" &&
              uploadStatus !== "error" &&
              !unsupported && (
                <Alert
                  type="warning"
                  showIcon
                  className="mk-run-hint"
                  title={tr(
                    "Используйте тестовые данные и проверьте, что сборку можно передать на сервер.",
                    "Use test data and make sure you can upload the build to the server.",
                  )}
                />
              )}
          </div>

          {/* ---------- 1. Emulator or Device from Dictionary ---------- */}
          <Form.Item
            name="device_config_id"
            style={{ marginBottom: desktopInstalled ? 28 : 12 }}
            label={
              <LabelWithHint
                label={tr("Устройство", "Device")}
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
              ) : null
            }
          >
            <Select
              disabled={!compact && localMode && !localBuild && !selectedDevice}
              showSearch={{ optionFilterProp: "label" }}
              placeholder={t("newRunModal.selectDevicePlaceholder")}
              loading={devicesQuery.isLoading}
              notFoundContent={noDevicesNode}
              options={groupedDeviceOptions}
              onChange={handleDeviceChanged}
            />
          </Form.Item>

            {buildSourceMode === "installed" && (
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
                  label={tr("Установленная сборка", "Installed build")}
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
                    placeholder={tr("Выберите сборку", "Select a build")}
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
            )}

          <Row className="mk-mode-row" gutter={16}>
            <Col xs={24} sm={12}>
              {localMode ? (
                <Form.Item label={tr("Режим", "Mode")}>
                  <Input
                    prefix={<LaptopOutlined />}
                    readOnly
                    value={tr("Локальное демо", "Local demo")}
                  />
                </Form.Item>
              ) : (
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
                    disabled={localMode}
                    options={modeOptions}
                    loading={modesDict.isLoading}
                  />
                </Form.Item>
              )}
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="max_steps"
                rules={[
                  {
                    required: true,
                    message: tr("Укажите число шагов", "Enter the step budget"),
                  },
                ]}
                style={{ marginBottom: 12 }}
                label={
                  <LabelWithHint
                    label={tr("Бюджет шагов", "Step budget")}
                    hint={t("newRunModal.maxStepsHint")}
                  />
                }
              >
                <InputNumber
                  precision={0}
                  min={1}
                  max={10000}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
          </Row>
          {/* ---------- 7. Collapsible Secondary / Advanced Parameters ---------- */}
          <Collapse
            size="small"
            activeKey={advancedOpen ? ["advanced"] : []}
            onChange={(keys) => setAdvancedOpen(keys.length > 0)}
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
                    {desktopInstalled && profileLinks}
                    {/* ---------- 3. Separate Item: Reset Previous Run Data ---------- */}
                    {!desktopInstalled && (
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
                    )}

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
                          {
                            label: t("newRunModal.entryFresh"),
                            value: "fresh",
                          },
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
                                form.setFieldValue(
                                  "mode",
                                  preferredDeterministicMode,
                                )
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
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 8,
                          }}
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
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {t("newRunModal.scenariosHint")}
                        </Typography.Text>
                        {useScenarios &&
                          !scenariosQuery.isLoading &&
                          (scenariosQuery.data ?? []).filter((s) => s.is_active)
                            .length === 0 && (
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

                    <Row gutter={12}>
                      <Col xs={24} sm={localMode ? 24 : 12}>
                        {!compact && (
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
                        )}
                      </Col>

                      {!localMode && (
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
                      <Col span={24}>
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
                            disabled={localMode}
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
                              style={{
                                padding: 0,
                                height: "auto",
                                fontSize: 12,
                              }}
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
                                  style={{
                                    marginInlineStart: 0,
                                    width: "100%",
                                  }}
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
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12 }}
                      >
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

          {!desktopInstalled && profileLinks}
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
    </>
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
        initialValue={typeof defaultVal === "boolean" ? defaultVal : undefined}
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
