import { tracedFetch } from "@/observability/http";
import {
  ApiOutlined,
  BarChartOutlined,
  ApartmentOutlined,
  ArrowRightOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  ExportOutlined,
  MessageOutlined,
  ReloadOutlined,
  SettingOutlined,
  TagOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Switch,
  Tabs,
  theme as antdTheme,
  Typography,
  Upload,
} from "antd";
import type React from "react";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

import {
  brandingAssetUrl,
  deleteBrandingFavicon,
  deleteBrandingLogo,
  deleteBrandingLogoBack,
  getBranding,
  patchBrandingNames,
  patchBrandingTokens,
  resetBranding,
  uploadBrandingFavicon,
  uploadBrandingLogo,
  uploadBrandingLogoBack,
} from "@/api/branding";
import { resolveApiBaseUrl } from "@/api/client";
import { listActiveModels } from "@/api/models";
import { getMySettings, updateMySettings } from "@/api/settings";
import { MarkovLogo } from "@/components/MarkovLogo";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { ThemeTokensEditor } from "@/components/ThemeTokensEditor";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useThemeStore } from "@/store/theme";
import type {
  AgentSettingsUpdate,
  GraphLibrary,
  Language,
  RunMode,
} from "@/types";
import { useRunCopy } from "@/components/runs/RunDesign";
import "./settings-feedback.css";
import { notify } from "@/utils/notify";

const ProductMetrics = lazy(() => import("@/components/ProductMetrics"));
const LazyAdminSystemPrompts = lazy(() =>
  import("@/pages/AdminSystemPrompts").then((m) => ({
    default: m.AdminSystemPrompts,
  })),
);

const VALID_SETTING_TABS = new Set(["general", "api", "prompts", "brand"]);

export function Settings() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<AgentSettingsUpdate>();
  const tr=useRunCopy();
  const [saved,setSaved]=useState(false);
  const me = useAuthStore((s) => s.user);
  const isAdmin = Boolean(me && (me.is_superuser || (me.permissions ?? []).includes("users.view")));
  const resolvedTheme = useThemeStore((s) => s.resolved);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialThemeRef = useRef<"light" | "dark">(resolvedTheme);
  const { token } = antdTheme.useToken();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isGeneralDirty, setIsGeneralDirty] = useState(false);
  const [isBrandDirty, setIsBrandDirty] = useState(false);

  const hasUnsavedChanges = isGeneralDirty || isBrandDirty;

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Upgrade legacy #api / #brand / #prompts hashes when ?tab= is absent
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const hashKey = location.hash.replace(/^#/, "").trim();
    if (!tabParam && hashKey && VALID_SETTING_TABS.has(hashKey)) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (hashKey === "general") next.delete("tab");
          else next.set("tab", hashKey);
          return next;
        },
        { replace: true },
      );
    }
  }, [location.hash, searchParams, setSearchParams]);

  const applySwaggerTheme = useCallback(
    (themeMode: "light" | "dark") => {
      const iframe = iframeRef.current;
      if (!iframe) return;
      try {
        iframe.contentWindow?.postMessage(
          { type: "ta-swagger-theme", theme: themeMode },
          "*",
        );
      } catch {
        // Ignore postMessage errors if frame isn't ready
      }
      try {
        const doc = iframe.contentDocument;
        if (!doc || !doc.head) return;
        doc.documentElement.setAttribute("data-ta-theme", themeMode);
        const styleId = "ta-swagger-theme";
        doc.getElementById("ta-swagger-dark")?.remove();
        const existing = doc.getElementById(styleId);
        const brandAccentCss = `
          .swagger-ui .topbar {
            background: ${token.colorBgElevated} !important;
            border-bottom: 1px solid ${token.colorBorderSecondary} !important;
          }
          .swagger-ui .btn.authorize {
            color: ${token.colorPrimary} !important;
            border-color: ${token.colorPrimary} !important;
          }
          .swagger-ui .btn.authorize svg {
            fill: ${token.colorPrimary} !important;
          }
          .swagger-ui .btn.execute {
            background: ${token.colorPrimary} !important;
            border-color: ${token.colorPrimary} !important;
            color: #ffffff !important;
          }
        `;
        const darkCss =
          themeMode === "dark"
            ? `
          html, body, .swagger-ui {
            background: ${token.colorBgContainer} !important;
            color: ${token.colorText} !important;
          }
          .swagger-ui .info .title,
          .swagger-ui .info h1,
          .swagger-ui .info h2,
          .swagger-ui .info h3,
          .swagger-ui .info h4,
          .swagger-ui .info h5,
          .swagger-ui .info p,
          .swagger-ui .info li,
          .swagger-ui .info table,
          .swagger-ui .opblock-tag,
          .swagger-ui .opblock-tag small,
          .swagger-ui .opblock .opblock-summary-path,
          .swagger-ui .opblock .opblock-summary-path__deprecated,
          .swagger-ui .opblock .opblock-summary-operation-id,
          .swagger-ui .opblock .opblock-summary-description,
          .swagger-ui .opblock-description-wrapper p,
          .swagger-ui .opblock-external-docs-wrapper p,
          .swagger-ui .opblock-title_normal p,
          .swagger-ui table thead tr th,
          .swagger-ui table thead tr td,
          .swagger-ui table tbody tr td,
          .swagger-ui .parameter__name,
          .swagger-ui .parameter__type,
          .swagger-ui .parameter__deprecated,
          .swagger-ui .parameter__in,
          .swagger-ui .response-col_status,
          .swagger-ui .response-col_description,
          .swagger-ui .response-col_links,
          .swagger-ui .responses-inner h4,
          .swagger-ui .responses-inner h5,
          .swagger-ui .opblock-section-header h4,
          .swagger-ui .opblock-section-header label,
          .swagger-ui .tab li,
          .swagger-ui .tab li button.tablinks,
          .swagger-ui label,
          .swagger-ui .btn,
          .swagger-ui section.models h4,
          .swagger-ui section.models h5,
          .swagger-ui .model-title,
          .swagger-ui .model,
          .swagger-ui .prop-type,
          .swagger-ui .prop-format {
            color: ${token.colorText} !important;
          }
          .swagger-ui a,
          .swagger-ui .info a {
            color: ${token.colorLink} !important;
          }
          .swagger-ui .opblock-tag {
            border-bottom-color: ${token.colorBorderSecondary} !important;
          }
          .swagger-ui .scheme-container,
          .swagger-ui .opblock .opblock-section-header,
          .swagger-ui .model-box,
          .swagger-ui section.models,
          .swagger-ui section.models .model-container,
          .swagger-ui .opblock-body pre.microlight,
          .swagger-ui .highlight-code > .microlight {
            background: ${token.colorBgElevated} !important;
            color: ${token.colorText} !important;
            box-shadow: none !important;
            border-color: ${token.colorBorderSecondary} !important;
          }
          .swagger-ui .opblock.opblock-get {
            background: rgba(22, 119, 255, 0.12) !important;
            border-color: #1677ff !important;
          }
          .swagger-ui .opblock.opblock-post {
            background: color-mix(in srgb, ${token.colorPrimary} 12%, transparent) !important;
            border-color: ${token.colorPrimary} !important;
          }
          .swagger-ui .opblock.opblock-put,
          .swagger-ui .opblock.opblock-patch {
            background: rgba(250, 140, 22, 0.12) !important;
            border-color: #fa8c16 !important;
          }
          .swagger-ui .opblock.opblock-delete {
            background: rgba(255, 77, 79, 0.12) !important;
            border-color: #ff4d4f !important;
          }
          .swagger-ui input,
          .swagger-ui select,
          .swagger-ui textarea {
            background: ${token.colorBgLayout} !important;
            color: ${token.colorText} !important;
            border-color: ${token.colorBorderSecondary} !important;
          }
          .swagger-ui .btn {
            background: ${token.colorBgElevated} !important;
            border-color: ${token.colorBorderSecondary} !important;
            box-shadow: none !important;
          }
          .swagger-ui .dialog-ux .modal-ux {
            background: ${token.colorBgElevated} !important;
            border-color: ${token.colorBorderSecondary} !important;
            color: ${token.colorText} !important;
          }
          .swagger-ui .dialog-ux .modal-ux-header h3,
          .swagger-ui .dialog-ux .modal-ux-content p,
          .swagger-ui .dialog-ux .modal-ux-content h4 {
            color: ${token.colorText} !important;
          }
          .swagger-ui code,
          .swagger-ui .renderedMarkdown code {
            background: ${token.colorBgElevated} !important;
            color: ${token.colorText} !important;
          }
          .swagger-ui svg {
            fill: ${token.colorTextSecondary};
          }
        `
            : `
          html, body, .swagger-ui {
            background: ${token.colorBgContainer} !important;
          }
        `;
        const css = `${darkCss}\n${brandAccentCss}`;
        if (existing) {
          existing.textContent = css;
        } else {
          const styleEl = doc.createElement("style");
          styleEl.id = styleId;
          styleEl.textContent = css;
          doc.head.appendChild(styleEl);
        }
      } catch {
        // Ignore cross-origin frame access errors when API runs on an external origin
      }
    },
    [
      token.colorBgContainer,
      token.colorBgElevated,
      token.colorBgLayout,
      token.colorBorderSecondary,
      token.colorLink,
      token.colorPrimary,
      token.colorText,
      token.colorTextSecondary,
    ],
  );

  useEffect(() => {
    applySwaggerTheme(resolvedTheme);
  }, [resolvedTheme, searchParams, applySwaggerTheme]);

  const settingsQuery = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
  });

  const modelsQuery = useQuery({
    queryKey: ["public-models"],
    queryFn: listActiveModels,
  });

  const modesDict = useSystemDict("exploration-modes", true);
  const modeOptions: { value: RunMode; label: string }[] =
    modesDict.rows.length > 0
      ? modesDict.rows.map((r) => ({ value: r.code as RunMode, label: r.name }))
      : [
          { value: "ai", label: t("newRunModal.modes.ai") },
          { value: "hybrid", label: t("newRunModal.modes.hybrid") },
          { value: "mc", label: t("newRunModal.modes.mc") },
        ];

  const graphLibOptions: { value: GraphLibrary; label: string }[] = [
    { value: "react-flow", label: t("settings.graphLibraries.react-flow") },
    { value: "cytoscape", label: t("settings.graphLibraries.cytoscape") },
    { value: "vis-network", label: t("settings.graphLibraries.vis-network") },
  ];

  const languageOptions: { value: Language; label: string }[] = [
    { value: "ru", label: t("settings.languages.ru") },
    { value: "en", label: t("settings.languages.en") },
  ];

  const hydrateGeneralForm = useCallback(() => {
    if (settingsQuery.data) {
      form.setFieldsValue({
        default_mode: settingsQuery.data.default_mode,
        default_llm_model_id: settingsQuery.data.default_llm_model_id,
        default_max_steps: settingsQuery.data.default_max_steps,
        c_puct: settingsQuery.data.c_puct,
        rollout_depth: settingsQuery.data.rollout_depth,
        graph_library: settingsQuery.data.graph_library,
        language: settingsQuery.data.language,
        rag_enabled: settingsQuery.data.rag_enabled,
      });
      setIsGeneralDirty(false);
    }
  }, [settingsQuery.data, form]);

  useEffect(() => {
    if(!isGeneralDirty)hydrateGeneralForm();
  }, [hydrateGeneralForm,isGeneralDirty]);

  const handleImmediateLanguageChange = async (nextLang: Language) => {
    try {
      localStorage.setItem("ta-language-explicit", "1");
      localStorage.setItem("ta-language", nextLang);
    } catch {
      // ignore storage errors
    }
    if (nextLang !== i18n.language) {
      await i18n.changeLanguage(nextLang);
    }
    try {
      await updateMySettings({ language: nextLang });
      queryClient.invalidateQueries({ queryKey: ["my-settings"] });
      notify.success(i18n.t("settings.saved", { lng: nextLang }));
    } catch {
      setIsGeneralDirty(true);
    }
  };

  const mutation = useMutation({
    mutationFn: updateMySettings,
    onSuccess: async (saved) => {
      const targetLang = saved.language || i18n.language;
      if (saved.language) {
        try {
          localStorage.setItem("ta-language-explicit", "1");
          localStorage.setItem("ta-language", saved.language);
        } catch {
          // ignore storage errors
        }
        if (saved.language !== i18n.language) {
          await i18n.changeLanguage(saved.language);
        }
      }
      queryClient.setQueryData(["my-settings"],saved);
      setIsGeneralDirty(false);
      setSaved(true);
      queryClient.invalidateQueries({ queryKey: ["my-settings"] });
      notify.success(i18n.t("settings.saved", { lng: targetLang }));
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("settings.saveFailed");
      notify.error(detail);
    },
  });

  const handleResetGeneral = () => {
    if (!settingsQuery.data) return;
    hydrateGeneralForm();
    const savedLang = settingsQuery.data.language;
    if (savedLang && savedLang !== i18n.language) {
      try {
        localStorage.setItem("ta-language-explicit", "1");
        localStorage.setItem("ta-language", savedLang);
      } catch {
        // ignore
      }
      i18n.changeLanguage(savedLang);
    }
  };

  const apiBase = resolveApiBaseUrl().replace(/\/$/, "");
  const swaggerUrl = `${apiBase}/docs?theme=${resolvedTheme}`;
  const swaggerIframeSrc = `${apiBase}/docs?theme=${initialThemeRef.current}`;
  const redocUrl = `${apiBase}/redoc`;
  const openApiJsonUrl = `${apiBase}/openapi.json`;

  const docsCheck=useQuery({
    queryKey:["api-docs-available",swaggerIframeSrc],
    enabled:(searchParams.get("tab")||location.hash.slice(1))==="api",
    staleTime:60_000,
    retry:false,
    queryFn:async({signal})=>{
      // Browsers fire iframe load even on an HTTP error. Check the public
      // documentation response first, without forwarding any user token.
      const response=await tracedFetch(swaggerIframeSrc,{signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),credentials:"omit"});
      await response.body?.cancel();
      if(!response.ok || !response.headers.get("content-type")?.includes("text/html"))throw new Error("Documentation unavailable");
      return true;
    }
  });
  const generalTab = settingsQuery.isLoading ? <section className="mk-settings-loading" aria-busy="true">
    {Array.from({length:6},(_,i)=><Skeleton key={i} active title={false} paragraph={{rows:6,width:"88%"}}/>)}
  </section>: settingsQuery.isError&&!settingsQuery.data?<section className="mk-settings-error" role="alert">
    <SettingOutlined/><h2>{tr("Настройки недоступны","Settings unavailable")}</h2>
    <p>{tr("Проверьте соединение и повторите попытку.","Check your connection and try again.")}</p>
    <Button type="primary" loading={settingsQuery.isFetching} onClick={()=>void settingsQuery.refetch()}>{tr("Повторить","Retry")}</Button>
  </section>:(
    <>
      <QueryErrorAlert error={settingsQuery.error} onRetry={()=>settingsQuery.refetch()}/>
      {modelsQuery.data && modelsQuery.data.length === 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title={t("settings.noModelsWarning")}
          description={t("settings.noModelsDescription")}
        />
      )}

      <Card className="mk-default-settings" loading={settingsQuery.isLoading}>
        <aside>
          <h3>{i18n.language.startsWith("en")?"How it works":"Как это работает"}</h3>
          <p>{t("settings.generalIntroDesc")}</p>
          {!isAdmin&&<Alert className="mk-settings-readonly" type="warning" showIcon title={tr("Для изменения системных параметров нужны права администратора.","Administrator access is required to change system settings.")}/>}
          <Button onClick={()=>navigate("/help")}>{i18n.language.startsWith("en")?"Open help":"Открыть справку"}</Button>
        </aside>
        <Form
          form={form}
          disabled={mutation.isPending}
          layout="vertical"
          onValuesChange={(changed) => {
            setSaved(false);
            const keys = Object.keys(changed);
            if (keys.length === 1 && keys[0] === "language") return;
            setIsGeneralDirty(true);
          }}
          onFinish={(values) => mutation.mutate(values)}
        >
          <Form.Item name="default_mode" label={t("settings.defaultMode")}>
            <Select options={modeOptions} />
          </Form.Item>

          <Form.Item
            name="default_llm_model_id"
            label={t("settings.defaultModel")}
            extra={t("settings.defaultModelHelp")}
          >
            <Select
              allowClear
              loading={modelsQuery.isLoading}
              options={(modelsQuery.data ?? []).map((m) => ({
                value: m.id,
                label: `${m.name} · ${m.family} · ${m.quantization}`,
              }))}
              placeholder={t("settings.defaultModelPlaceholder")}
            />
          </Form.Item>

          {/* Crisp informational card explaining the 13-role multi-agent architecture */}
          <div
            style={{
              padding: "14px 16px",
              borderRadius: token.borderRadiusLG,
              border: `1px solid ${token.colorBorderSecondary}`,
              background: token.colorFillQuaternary,
              marginBottom: 20,
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <Space size={8} style={{ marginBottom: 4 }}>
                <ApartmentOutlined style={{ color: token.colorPrimary }} />
                <Typography.Text strong>
                  {t("settings.multiAgentTitle")}
                </Typography.Text>
              </Space>
              <Typography.Paragraph
                type="secondary"
                style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}
              >
                {t("settings.multiAgentDesc")}
              </Typography.Paragraph>
            </div>
            <Button
              icon={<ArrowRightOutlined />}
              iconPlacement="end"
              onClick={() => navigate("/admin/module-assignments")}
            >
              {t("settings.configureRoleModels")}
            </Button>
          </div>

          <Form.Item
            name="default_max_steps"
            label={t("settings.defaultMaxSteps")}
          >
            <InputNumber min={1} max={10000} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="c_puct"
            label={t("settings.cPuct")}
            tooltip={t("settings.cPuctTooltip")}
            extra={t("settings.cPuctHelp")}
          >
            <InputNumber
              min={0}
              max={10}
              step={0.1}
              style={{ width: "100%" }}
            />
          </Form.Item>

          <Form.Item
            name="rollout_depth"
            label={t("settings.rolloutDepth")}
            extra={t("settings.rolloutDepthHelp")}
          >
            <InputNumber min={0} max={100} style={{ width: "100%" }} />
          </Form.Item>

          <Form.Item
            name="graph_library"
            label={t("settings.graphLibrary")}
            extra={t("settings.graphLibraryHelp")}
          >
            <Select options={graphLibOptions} />
          </Form.Item>

          <Form.Item
            name="rag_enabled"
            label={t("settings.ragEnabled")}
            extra={t("settings.ragEnabledHelp")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Divider />

          <Form.Item
            name="language"
            label={t("settings.language")}
            extra={t("settings.languageHelp")}
          >
            <Select
              options={languageOptions}
              onChange={(val) => handleImmediateLanguageChange(val as Language)}
            />
          </Form.Item>

          <Space wrap>
            <Button
              type="primary"
              htmlType="submit"
              loading={mutation.isPending}
              disabled={!isGeneralDirty}
            >
              {saved&&!isGeneralDirty?tr("Сохранено","Saved"):t("common.save")}
            </Button>
            <Button
              disabled={!isGeneralDirty}
              onClick={handleResetGeneral}
            >
              {t("common.reset")}
            </Button>
          </Space>
        </Form>
      </Card>

      {isGeneralDirty && (
        <StickySaveBar
          label={t("settings.unsavedChanges")}
          saving={mutation.isPending}
          saveText={t("common.save")}
          resetText={t("common.reset")}
          onSave={() => form.submit()}
          onReset={handleResetGeneral}
        />
      )}
    </>
  );

  const apiTab = (
    <Card>
      <Space orientation="vertical" size={12} style={{ width: "100%" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>
              {t("settings.apiTitle")}
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0, marginTop: 4 }}>
              {t("settings.apiDescPrefix")}{" "}
              <Typography.Text code>POST /auth/jwt/login</Typography.Text>.
            </Typography.Paragraph>
          </div>
          <Space wrap>
            <Button
              type="primary"
              icon={<ExportOutlined />}
              href={swaggerUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("settings.openSwagger")}
            </Button>
            <Button
              icon={<ApiOutlined />}
              href={redocUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("settings.openRedoc")}
            </Button>
            <Button
              icon={<DownloadOutlined />}
              href={openApiJsonUrl}
              download="openapi.json"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("settings.downloadOpenApi")}
            </Button>
          </Space>
        </div>
        <Divider style={{ margin: "4px 0" }} />
        <div
          style={{
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: token.borderRadius,
            overflow: "hidden",
            background: token.colorBgContainer,
          }}
        >
          {docsCheck.isError?<section className="mk-settings-error mk-docs-error" role="alert">
            <h2>{tr("Не удалось загрузить документацию","Documentation unavailable")}</h2>
            <p>{tr("Проверьте соединение и повторите попытку.","Check your connection and try again.")}</p>
            <Button type="primary" loading={docsCheck.isFetching} onClick={()=>void docsCheck.refetch()}>{tr("Повторить","Retry")}</Button>
          </section>: !docsCheck.data?<Skeleton active paragraph={{rows:10}}/>:<iframe
            ref={iframeRef}
            onLoad={() => applySwaggerTheme(resolvedTheme)}
            src={swaggerIframeSrc}
            title={t("settings.apiIframeTitle")}
            style={{
              width: "100%",
              height: "calc(100vh - 250px)",
              minHeight: 520,
              border: 0,
              display: "block",
              borderRadius: token.borderRadius,
              background: token.colorBgContainer,
            }}
          />}
        </div>
      </Space>
    </Card>
  );

  const tabs: {
    key: string;
    label: React.ReactNode;
    children: React.ReactNode;
  }[] = [
    {
      key: "general",
      label: (
        <span>
          <SettingOutlined /> {t("settings.tabs.general")}
        </span>
      ),
      children: generalTab,
    },
    {
      key: "api",
      label: (
        <span>
          <ApiOutlined /> {t("settings.tabs.api")}
        </span>
      ),
      children: apiTab,
    },
  ];

  if (isAdmin) {
    tabs.push({
      key: "prompts",
      label: (
        <span>
          <MessageOutlined /> {t("settings.tabs.prompts")}
        </span>
      ),
      children: (
        <Suspense fallback={<Skeleton active paragraph={{ rows: 6 }} />}>
          <LazyAdminSystemPrompts embedded />
        </Suspense>
      ),
    });
    tabs.push({
      key: "brand",
      label: (
        <span>
          <TagOutlined /> {t("settings.tabs.brand")}
        </span>
      ),
      children: <BrandTab onDirtyChange={setIsBrandDirty} />,
    });
  }

  if (me?.is_superuser) {
    tabs.push({
      key: "metrics",
      label: <span><BarChartOutlined /> {i18n.language.startsWith("en") ? "Product metrics" : "Метрики продукта"}</span>,
      children: <Suspense fallback={<Skeleton active />}><ProductMetrics /></Suspense>,
    });
  }

  const rawTab = searchParams.get("tab") || location.hash.replace(/^#/, "") || "general";
  const activeTabKey = tabs.some((tb) => tb.key === rawTab) ? rawTab : "general";

  const handleTabChange = (key: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (key === "general") next.delete("tab");
      else next.set("tab", key);
      return next;
    });
  };

  return (
    <div className="mk-settings" style={{ minWidth: 0 }}>
      <PageHeader
        title={t("settings.title")}
        subtitle={i18n.language.startsWith("en")?"Exploration preferences and system settings.":"Личные настройки исследования и управление системой."}
        actions={me?.is_superuser && <Button onClick={()=>navigate("/admin/byok")}>{i18n.language.startsWith("en")?"API key access":"Доступ к личным ключам"}</Button>}
      />

      <Tabs
        activeKey={activeTabKey}
        onChange={handleTabChange}
        items={tabs}
      />
    </div>
  );
}

function StickySaveBar({
  label,
  saving,
  saveText,
  resetText,
  onSave,
  onReset,
}: {
  label: string;
  saving: boolean;
  saveText: string;
  resetText: string;
  onSave: () => void;
  onReset: () => void;
}) {
  const { token } = antdTheme.useToken();
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "sticky",
        bottom: 12,
        zIndex: 20,
        marginTop: 16,
        padding: "10px 16px",
        borderRadius: token.borderRadiusLG,
        background: token.colorBgElevated,
        border: `1px solid ${token.colorPrimaryBorder}`,
        boxShadow: token.boxShadowSecondary,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <Typography.Text strong>{label}</Typography.Text>
      <Space size={8}>
        <Button onClick={onReset} disabled={saving}>
          {resetText}
        </Button>
        <Button type="primary" loading={saving} onClick={onSave}>
          {saveText}
        </Button>
      </Space>
    </div>
  );
}

function BrandTab({
  onDirtyChange,
}: {
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const qc = useQueryClient();
  const [resetOpen,setResetOpen]=useState(false);
  const [nameForm] = Form.useForm<{ product_name: string; short_name: string }>();
  const [isBrandNameDirty, setIsBrandNameDirty] = useState(false);
  const [isBrandPaletteDirty, setIsBrandPaletteDirty] = useState(false);

  useEffect(() => {
    onDirtyChange?.(isBrandNameDirty || isBrandPaletteDirty);
  }, [isBrandNameDirty, isBrandPaletteDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const brandingQ = useQuery({
    queryKey: ["system-branding"],
    queryFn: getBranding,
  });

  const hydrateNames = useCallback(() => {
    if (brandingQ.data) {
      nameForm.setFieldsValue({
        product_name: brandingQ.data.product_name ?? "",
        short_name: brandingQ.data.short_name ?? "",
      });
      setIsBrandNameDirty(false);
    }
  }, [brandingQ.data, nameForm]);

  useEffect(() => {
    if(!isBrandNameDirty)hydrateNames();
  }, [hydrateNames,isBrandNameDirty]);

  const saveNames = useMutation({
    mutationFn: patchBrandingNames,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.saved"));
      setIsBrandNameDirty(false);
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const uploadFront = useMutation({
    mutationFn: uploadBrandingLogo,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.logoUploaded"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });
  const uploadBack = useMutation({
    mutationFn: uploadBrandingLogoBack,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.logoBackUploaded"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });
  const delFront = useMutation({
    mutationFn: deleteBrandingLogo,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.logoDeleted"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("settings.brand.toasts.logoDeleteFailed")),
  });
  const delBack = useMutation({
    mutationFn: deleteBrandingLogoBack,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.deleted"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("settings.brand.toasts.logoDeleteFailed")),
  });
  const saveTokens = useMutation({
    mutationFn: patchBrandingTokens,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.paletteSaved"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });

  const uploadFav = useMutation({
    mutationFn: uploadBrandingFavicon,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.faviconUploaded"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.detail ?? t("common.error")),
  });
  const delFav = useMutation({
    mutationFn: deleteBrandingFavicon,
    onSuccess: () => {
      notify.success(t("settings.brand.toasts.faviconDeleted"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("settings.brand.toasts.faviconDeleteFailed")),
  });
  const resetAll = useMutation({
    mutationFn: resetBranding,
    onSuccess: () => {
      setResetOpen(false);
      setIsBrandNameDirty(false);
      notify.success(t("settings.brand.toasts.brandReset"));
      qc.invalidateQueries({ queryKey: ["system-branding"] });
    },
    onError: (e: any) =>
      notify.error(e?.response?.data?.detail ?? t("settings.brand.toasts.brandResetFailed")),
  });

  const data = brandingQ.data;
  const frontUrl = brandingAssetUrl(data?.logo_path ?? null);
  const backUrl = brandingAssetUrl(data?.logo_back_path ?? null);
  const faviconUrl = brandingAssetUrl(data?.favicon_path ?? null);

  return (
    <>
      <QueryErrorAlert
        error={brandingQ.error}
        onRetry={() => brandingQ.refetch()}
      />
      <Card loading={brandingQ.isLoading}>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20 }}
          title={t("settings.brand.infoTitle")}
          description={t("settings.brand.infoDesc")}
        />

        <PreviewWell>
          <MarkovLogo size={48} logoUrl={frontUrl} logoBackUrl={backUrl} />
          <div>
            <Typography.Text strong style={{ fontSize: 18 }}>
              {data?.product_name?.trim() || t("auth.loginTitle")}
            </Typography.Text>
            <div style={{ fontSize: 12, color: token.colorTextSecondary }}>
              {t("settings.brand.previewCaption")}
            </div>
          </div>
        </PreviewWell>

        <Typography.Title level={5} style={{ marginTop: 0 }}>
          {t("settings.brand.nameHeading")}
        </Typography.Title>
        <Form
          form={nameForm}
          layout="vertical"
          onValuesChange={() => setIsBrandNameDirty(true)}
          onFinish={(v) =>
            saveNames.mutate({
              product_name: v.product_name || null,
              short_name: v.short_name || null,
            })
          }
        >
          <Form.Item
            name="product_name"
            label={t("settings.brand.productNameLabel")}
            extra={t("settings.brand.productNameExtra")}
          >
            <Input placeholder={t("settings.brand.productNamePlaceholder")} allowClear />
          </Form.Item>
          <Form.Item
            name="short_name"
            label={t("settings.brand.shortNameLabel")}
            extra={t("settings.brand.shortNameExtra")}
          >
            <Input placeholder={t("settings.brand.shortNamePlaceholder")} allowClear />
          </Form.Item>
          <Space wrap>
            <Button
              type="primary"
              htmlType="submit"
              loading={saveNames.isPending}
              disabled={!isBrandNameDirty}
            >
              {t("settings.brand.saveNamesBtn")}
            </Button>
            <Button disabled={!isBrandNameDirty} onClick={hydrateNames}>
              {t("common.reset")}
            </Button>
          </Space>
        </Form>

        <Divider />

        <Typography.Title level={5}>{t("settings.brand.logosHeading")}</Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
          {t("settings.brand.logosHelp")}
        </Typography.Paragraph>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 16,
            marginBottom: 16,
          }}
        >
          <LogoSlot
            title={t("settings.brand.frontLogoTitle")}
            description={t("settings.brand.frontLogoDesc")}
            url={frontUrl}
            uploading={uploadFront.isPending}
            onUpload={(f) => uploadFront.mutateAsync(f)}
            onDelete={() => delFront.mutate()}
            deleting={delFront.isPending}
          />
          <LogoSlot
            title={t("settings.brand.backLogoTitle")}
            description={t("settings.brand.backLogoDesc")}
            url={backUrl}
            uploading={uploadBack.isPending}
            onUpload={(f) => uploadBack.mutateAsync(f)}
            onDelete={() => delBack.mutate()}
            deleting={delBack.isPending}
            disabled={!frontUrl}
            disabledHint={t("settings.brand.backLogoDisabledHint")}
          />
          <LogoSlot
            title={t("settings.brand.faviconTitle")}
            description={t("settings.brand.faviconDesc")}
            url={faviconUrl}
            uploading={uploadFav.isPending}
            onUpload={(f) => uploadFav.mutateAsync(f)}
            onDelete={() => delFav.mutate()}
            deleting={delFav.isPending}
            accept=".ico,.png,.svg,.webp"
          />
        </div>

        <Divider />

        <ThemePaletteSection
          tokens={data?.theme_tokens ?? null}
          saving={saveTokens.isPending}
          onSave={(v) => saveTokens.mutate(v)}
          onDirtyChange={setIsBrandPaletteDirty}
        />

        <Divider />

        <Button className="mk-reset-brand" danger icon={<ReloadOutlined />} onClick={()=>setResetOpen(true)}>{t("settings.brand.resetBrandBtn")}</Button>
        <Modal className="mk-run-modal mk-confirm-brand" centered open={resetOpen} title={t("settings.brand.resetBrandConfirmTitle")}
          confirmLoading={resetAll.isPending} onCancel={()=>!resetAll.isPending&&setResetOpen(false)} onOk={()=>resetAll.mutate()}
          cancelButtonProps={{disabled:resetAll.isPending}} okText={t("common.reset")} cancelText={t("common.cancel")} okButtonProps={{danger:true}}>
          {t("settings.brand.resetBrandConfirmDesc")}
        </Modal>
      </Card>

      {isBrandNameDirty && (
        <StickySaveBar
          label={t("settings.unsavedChanges")}
          saving={saveNames.isPending}
          saveText={t("settings.brand.saveNamesBtn")}
          resetText={t("common.reset")}
          onSave={() => nameForm.submit()}
          onReset={hydrateNames}
        />
      )}
    </>
  );
}

function LogoSlot({
  title,
  description,
  url,
  uploading,
  onUpload,
  onDelete,
  deleting,
  disabled = false,
  disabledHint,
  accept = ".png,.jpg,.jpeg,.webp,.svg,.gif",
}: {
  title: string;
  description: string;
  url: string | null;
  uploading: boolean;
  onUpload: (file: File) => Promise<unknown>;
  onDelete: () => void;
  deleting: boolean;
  disabled?: boolean;
  disabledHint?: string;
  accept?: string;
}) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const tr=useRunCopy();
  const [draft,setDraft]=useState<File>();
  const [preview,setPreview]=useState("");
  const [verified,setVerified]=useState(false);
  const [ready,setReady]=useState(false);
  const previewRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (verified) previewRef.current?.focus();
  }, [verified]);
  const [invalid,setInvalid]=useState(false);
  useEffect(()=>{
    if(!draft)return;
    const src=URL.createObjectURL(draft);
    setPreview(src);
    return ()=>URL.revokeObjectURL(src)
  },[draft]);
  const close=()=>{setDraft(undefined);setPreview("");setVerified(false);setInvalid(false);setReady(false)};
  const limit=accept.includes(".ico")?512*1024:2*1024*1024;
  return (
    <div className="mk-logo-slot"
      style={{
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
        padding: 16,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Typography.Text strong>{title}</Typography.Text>
      <div style={{ fontSize: 12, margin: "4px 0 12px", color: token.colorTextSecondary }}>
        {description}
      </div>
      <div
        style={{
          height: 120,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: url ? token.colorBgContainer : token.colorFillQuaternary,
          border: `1px dashed ${token.colorBorder}`,
          borderRadius: 8,
          marginBottom: 12,
        }}
      >
        {url ? (
          <img
            src={url}
            alt={title}
            style={{ maxHeight: 96, maxWidth: "80%", objectFit: "contain" }}
          />
        ) : (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {disabled ? disabledHint : t("settings.brand.noFileUploaded")}
          </Typography.Text>
        )}
      </div>
      <Space wrap>
        <Upload
          accept={accept}
          showUploadList={false}
          disabled={disabled||uploading}
          beforeUpload={(f) => {
            if(!f.size || f.size>limit || !accept.split(",").some(ext=>f.name.toLowerCase().endsWith(ext))){
              notify.error(tr("Проверьте формат и размер файла. Максимум ","Check the file format and size. Limit ")+(limit/1024)+tr(" КБ."," KB."));
              return false
            }
            setReady(false);setInvalid(false);setPreview("");setVerified(false);setDraft(f);
            return false;
          }}
        >
          <Button
            icon={<CloudUploadOutlined />}
            loading={uploading}
            disabled={disabled}
          >
            {url ? t("settings.brand.replaceBtn") : t("settings.brand.uploadBtn")}
          </Button>
        </Upload>
        <Modal centered className="mk-run-modal mk-brand-upload" title={tr("Загрузка логотипа","Upload logo")}
          open={!!draft && !verified} onCancel={close}
          okText={tr("Проверить","Check")} cancelText={t("common.cancel")}
          okButtonProps={{disabled:invalid||!preview}} onOk={()=>setVerified(true)}>
          <dl className="mk-file-details">
            <dt>{tr("Файл","File")}</dt><dd>{draft?.name}</dd>
            <dt>{tr("Назначение","Purpose")}</dt><dd>{title}</dd>
            <dt>{tr("Вариант","Appearance")}</dt><dd>{tr("Для обеих тем","Both themes")}</dd>
          </dl>
        </Modal>
      </Space>
      {verified && preview && draft && <div className="mk-inline-preview" ref={previewRef} tabIndex={-1}>
        <Typography.Title level={5}>{tr("Предпросмотр","Preview")}</Typography.Title>
        <div className="mk-logo-preview">
          {[false,true].map(dark=><div key={String(dark)} style={{background:dark?"#16181f":"#fff"}}>
            <img src={preview} alt={dark?tr("Тёмная тема","Dark theme"):tr("Светлая тема","Light theme")}
              onLoad={()=>setReady(true)} onError={()=>setInvalid(true)}/>
          </div>)}
        </div>
        {invalid && <Alert type="error" title={tr("Не удалось открыть изображение. Выберите другой файл.","Could not open this image. Choose another file.")}/>}
        <Space wrap>
          <Button onClick={close} disabled={uploading}>{t("common.cancel")}</Button>
          <Button type="primary" disabled={invalid || !ready || disabled} loading={uploading} onClick={async()=>{
            if (uploading) return;
            try { await onUpload(draft); close(); } catch { /* The mutation shows the error. Keep the draft. */ }
          }}>{t("common.save")}</Button>
        </Space>
      </div>}
      <Space wrap>
        {url && (
          <Popconfirm
            title={t("settings.brand.deleteFileConfirm")}
            onConfirm={onDelete}
            okText={t("common.delete")}
            cancelText={t("common.cancel")}
            okButtonProps={{ danger: true }}
          >
            <Button danger loading={deleting}>
              {t("common.delete")}
            </Button>
          </Popconfirm>
        )}
      </Space>
    </div>
  );
}

function PreviewWell({ children }: { children: React.ReactNode }) {
  const { token } = antdTheme.useToken();
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        alignItems: "center",
        padding: "16px 20px",
        background: token.colorFillTertiary,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
        marginBottom: 24,
        minWidth: 0,
      }}
    >
      {children}
    </div>
  );
}

function ThemePaletteSection({
  tokens,
  saving,
  onSave,
  onDirtyChange,
}: {
  tokens: import("@/types").ThemeTokens | null;
  saving: boolean;
  onSave: (v: import("@/types").ThemeTokens | null) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Typography.Title level={5}>{t("settings.brand.paletteHeading")}</Typography.Title>
      <ThemeTokensEditor
        value={tokens}
        saving={saving}
        onSave={onSave}
        onDirtyChange={onDirtyChange}
        labels={{
          intro: <>{t("settings.brand.paletteIntro")}</>,
          saveLabel: t("settings.brand.savePaletteBtn"),
          resetAllLabel: t("settings.brand.resetPaletteBtn"),
        }}
      />
    </>
  );
}
