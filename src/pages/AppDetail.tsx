import "./installed-apps.css";
import { localizedField } from "@/components/AppSettingField";
import { AppRunner } from "@/components/AppRunner";
import { AppInstallDrawer } from "@/components/AppInstallDrawer";
import { localizeBuiltin } from "@/i18n/builtinApps";
import {
  ApiOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  LockOutlined,
  RobotOutlined,
  SettingOutlined,
  StarOutlined,
  ThunderboltOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Button,
  Card,
  Tabs,
  Collapse,
  Descriptions,
  Divider,
  Image,
  Input,
  Modal,
  Popconfirm,
  Rate,
  Result,
  Skeleton,
  Space,
  Tag,
  theme as antdTheme,
  Tooltip,
  Typography,
} from "antd";
import type React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import remarkGfm from "remark-gfm";

import {
  bundleAssetUrl,
  bundleFileUrl,
  deleteReview,
  getPackage,
  listInstallations,
  listReviews,
  listVersions,
  updateInstallation,
  uninstallApp,
  upsertReview,
} from "@/api/apps";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

function renderCategoryIcon(
  code?: string | null,
  rawIcon?: string | null,
): React.ReactNode {
  const cleanCode = (code ?? "").trim().toLowerCase();
  switch (cleanCode) {
    case "integration":
    case "integrations":
      return <ApiOutlined />;
    case "automation":
    case "automations":
      return <ThunderboltOutlined />;
    case "visualization":
    case "visualizations":
    case "analytics":
      return <BarChartOutlined />;
    case "utility":
    case "utilities":
    case "tools":
      return <ToolOutlined />;
    case "ai":
    case "llm":
      return <RobotOutlined />;
    default:
      break;
  }
  const icon = (rawIcon ?? "").trim();
  if (icon.includes("🔌")) return <ApiOutlined />;
  if (icon.includes("⚡")) return <ThunderboltOutlined />;
  if (icon.includes("📊")) return <BarChartOutlined />;
  if (icon.includes("🛠")) return <ToolOutlined />;
  if (icon.includes("🤖")) return <RobotOutlined />;
  if (icon.includes("⚙")) return <SettingOutlined />;
  if (icon.includes("🧩")) return <AppstoreAddOutlined />;
  return <AppstoreOutlined />;
}

export function AppDetail() {
  const { id } = useParams<{ id: string }>();
  const { t: tr, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const dateLocale = isEn ? "en-US" : "ru-RU";
  const ws = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const nav = useNavigate();
  const location = useLocation();
  const { token: t } = antdTheme.useToken();

  const backToStoreUrl = `/apps/store${location.search}`;

  const pkgQ = useQuery({
    queryKey: ["app-pkg", id],
    queryFn: () => (id ? getPackage(id) : Promise.reject()),
    enabled: Boolean(id),
  });
  const versionsQ = useQuery({
    queryKey: ["app-versions", id],
    queryFn: () => (id ? listVersions(id) : Promise.resolve([])),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
  const reviewsQ = useQuery({
    queryKey: ["app-reviews", id],
    queryFn: () => (id ? listReviews(id) : Promise.resolve([])),
    enabled: Boolean(id),
  });
  const installedQ = useQuery({
    queryKey: ["ws-apps", ws?.id ?? "none"],
    queryFn: () => (ws ? listInstallations(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });
  const installed = installedQ.data?.find((i) => i.app_package_id === id);

  const myReview = reviewsQ.data?.find((r) => r.user_id === me?.id);
  const [draftRating, setDraftRating] = useState(0);
  const [draftText, setDraftText] = useState("");
  const [editing, setEditing] = useState(false);

  const startEdit = () => {
    if (myReview) {
      setDraftRating(myReview.rating);
      setDraftText(myReview.text ?? "");
    }
    setEditing(true);
  };
  const cancelEdit = () => {
    setEditing(false);
    setDraftRating(0);
    setDraftText("");
  };

  const [installOpen, setInstallOpen] = useState(
    Boolean(location.state?.install),
  );
  const [view, setView] = useState("about");
  const [activeApp, setActiveApp] = useState<string>();
  const [confirmation, setConfirmation] = useState<{
    action: "remove" | "update";
    installationId: string;
    versionId?: string;
  }>();
  const manage = useMutation({
    mutationFn: async (change: NonNullable<typeof confirmation>) => {
      if (!ws || !installed || installed.id !== change.installationId) throw new Error();
      if (change.action === "remove") return uninstallApp(ws.id, installed.id);
      if (!change.versionId) throw new Error();
      await updateInstallation(ws.id, installed.id, { version_id: change.versionId });
    },
    onSuccess: (_, { action }) => {
      setConfirmation(undefined);
      setActiveApp(undefined);
      notify.success(tr(action === "remove" ? "workspaceApps.uninstalled" : "workspaceApps.updatedToast"));
      void qc.invalidateQueries({ queryKey: ["ws-apps"] });
      void qc.invalidateQueries({ queryKey: ["ws-apps-history"] });
      void qc.invalidateQueries({ queryKey: ["app-pkg", id] });
    },
    onError: () => notify.error(isEn
      ? "Could not change this app. Check your workspace permissions and try again."
      : "Не удалось изменить приложение. Проверьте права в рабочем пространстве и повторите попытку."),
  });
  const reviewM = useMutation({
    mutationFn: () => {
      if (!id) return Promise.reject();
      return upsertReview(id, {
        rating: draftRating,
        text: draftText || undefined,
      });
    },
    onSuccess: () => {
      notify.success(tr("appDetail.reviewSaved"));
      setDraftRating(0);
      setDraftText("");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["app-reviews", id] });
      qc.invalidateQueries({ queryKey: ["app-pkg", id] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? tr("appDetail.reviewSaveFailed");
      notify.error(detail);
    },
  });

  const delReviewM = useMutation({
    mutationFn: () => (id ? deleteReview(id) : Promise.reject()),
    onSuccess: () => {
      notify.success(tr("appDetail.reviewDeleted"));
      setEditing(true);
      setDraftRating(0);
      setDraftText("");
      qc.invalidateQueries({ queryKey: ["app-reviews", id] });
      qc.invalidateQueries({ queryKey: ["app-pkg", id] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? tr("appDetail.reviewDeleteFailed");
      notify.error(detail);
    },
  });

  const categoriesDict = useSystemDict("app-categories");
  const appStatusesDict = useSystemDict("app-statuses");
  const tagColorProps = useTagColorProps();
  const [logoFailed, setLogoFailed] = useState(false);

  if (pkgQ.isLoading) {
    return (
      <Card>
        <Skeleton
          active
          avatar={{ shape: "square", size: 80 }}
          paragraph={{ rows: 6 }}
        />
      </Card>
    );
  }
  if (pkgQ.isError || !pkgQ.data) {
    const status = (pkgQ.error as { response?: { status?: number } })?.response
      ?.status;
    if (status && status >= 500) {
      return (
        <>
          <PageHeader
            backTo={backToStoreUrl}
            backLabel={tr("appDetail.backToStore")}
            title={tr("appsStore.title")}
          />
          <QueryErrorAlert error={pkgQ.error} onRetry={() => pkgQ.refetch()} />
        </>
      );
    }
    return (
      <Result
        status="404"
        title={tr("appDetail.notFoundTitle")}
        subTitle={tr("appDetail.notFoundSub")}
        extra={
          <Button type="primary" onClick={() => nav(backToStoreUrl)}>
            {tr("appDetail.toStoreBtn")}
          </Button>
        }
      />
    );
  }

  const pkg = localizeBuiltin(pkgQ.data, isEn);
  const version = versionsQ.data?.find((v) => v.version === pkg.latest_version);
  const slot = installed?.is_enabled && installed.version?.manifest?.ui_slots?.find(
    (item) => ["sidebar", "top_bar", "corner"].includes(item.slot),
  );
  const running = !!installed && activeApp === installed.id && !!slot;
  const updating = confirmation?.action === "update";
  const closeSetup = () => {
    setInstallOpen(false);
    if (location.state?.install)
      nav(location.pathname + location.search, { replace: true, state: null });
  };
  const logoUrl = bundleAssetUrl(pkg.logo_path);

  const STATUS_COLOR: Record<string, string> = {
    draft: "default",
    pending: "blue",
    approved: "green",
    rejected: "red",
  };

  const statusRef = appStatusesDict.byCode.get(pkg.approval_status);
  const categoryRef = categoriesDict.byCode.get(pkg.category);
  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale);

  const categoryName =
    isEn && i18n.exists(`appsStore.categories.${pkg.category}`)
      ? tr(`appsStore.categories.${pkg.category}`)
      : (categoryRef?.name ??
        tr(`appsStore.categories.${pkg.category}`, {
          defaultValue: pkg.category,
        }));

  const statusLabel = isEn
    ? tr(`appDetail.statuses.${pkg.approval_status}`, {
        defaultValue: statusRef?.name ?? pkg.approval_status,
      })
    : (statusRef?.name ??
      tr(`appDetail.statuses.${pkg.approval_status}`, {
        defaultValue: pkg.approval_status,
      }));

  return (
    <>
      <style>{`
        .markdown-body { color: ${t.colorText}; }
        .markdown-body h1, .markdown-body h2, .markdown-body h3 {
          margin: 12px 0 6px; font-size: 14px; font-weight: 600;
          color: ${t.colorText};
        }
        .markdown-body h1 { font-size: 16px; }
        .markdown-body p { margin: 4px 0; }
        .markdown-body ul, .markdown-body ol { margin: 4px 0; padding-left: 20px; }
        .markdown-body li { margin: 2px 0; }
        .markdown-body code {
          background: ${t.colorFillTertiary}; padding: 1px 4px; border-radius: 3px;
          font-size: 12px; color: ${t.colorText};
        }
        .markdown-body pre {
          background: ${t.colorFillQuaternary}; padding: 8px 10px; border-radius: 4px;
          overflow-x: auto; font-size: 12px; color: ${t.colorText};
        }
        .markdown-body a { color: ${t.colorLink}; }
        .markdown-body blockquote {
          border-left: 3px solid ${t.colorPrimary}; padding-left: 10px;
          color: ${t.colorTextSecondary}; margin: 6px 0;
        }
      `}</style>

      <section className="mk-app-info">
        <PageHeader
          title={pkg.name}
          subtitle={
            <>
              <Link to={backToStoreUrl}>{tr("appDetail.backToStore")}</Link>
              　/　{categoryName}　/　v{pkg.latest_version || "—"}
            </>
          }
        />
        <div className="mk-app-intro">
          {logoUrl && !logoFailed ? (
            <Avatar
              shape="square"
              size={44}
              src={logoUrl}
              onError={() => {
                setLogoFailed(true);
                return false;
              }}
              icon={<AppstoreAddOutlined />}
              style={{
                background: t.colorFillQuaternary,
                color: t.colorTextSecondary,
                flexShrink: 0,
              }}
            />
          ) : (
            <Avatar
              shape="square"
              size={44}
              style={{
                background: `linear-gradient(135deg, ${t.colorPrimary} 0%, #722ed1 100%)`,
                color: "#fff",
                fontWeight: 700,
                fontSize: 38,
                flexShrink: 0,
              }}
            >
              {(pkg.name || "A").trim().charAt(0).toUpperCase()}
            </Avatar>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Typography.Title
              level={4}
              style={{ marginTop: 0, marginBottom: 4 }}
            >
              {pkg.name}
            </Typography.Title>
            <Typography.Text type="secondary">
              {pkg.author || "—"} · v{pkg.latest_version ?? "—"} ·{" "}
              {tr("appDetail.installsCount", { count: pkg.install_count })}
            </Typography.Text>
          </div>
          <div style={{ marginTop: 16 }}>
            {installed ? (
              <Space className="mk-app-controls" wrap>
                <Tag icon={<CheckCircleOutlined />} {...tagColorProps("green", { marginRight: 0 })}>
                  {tr("appDetail.installedInWorkspace")}
                </Tag>
                {slot && (
                  <Button type="primary" onClick={() => {
                    setView("about");
                    setActiveApp(running ? undefined : installed.id);
                  }}>
                    {running ? tr("common.close") : isEn ? "Open" : "Открыть"}
                  </Button>
                )}
                {version && version.id !== installed.version_id && !version.is_deprecated && (
                  <Button onClick={() => setConfirmation({
                    action: "update", installationId: installed.id, versionId: version.id,
                  })}>
                    {tr("workspaceApps.updateBtn")}
                  </Button>
                )}
                <Button danger onClick={() => setConfirmation({ action: "remove", installationId: installed.id })}>
                  {tr("common.delete")}
                </Button>
              </Space>
            ) : (
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                loading={versionsQ.isLoading}
                onClick={() => setInstallOpen(true)}
                disabled={
                  !ws || !version || installedQ.isLoading || installedQ.isError
                }
              >
                {ws
                  ? tr("appDetail.installInWorkspace", {
                      name: ws.name,
                    })
                  : tr("appDetail.installNoWorkspace")}
              </Button>
            )}
          </div>
        </div>

        {confirmation && installed && confirmation.installationId === installed.id && (
          <Modal
            centered
            width={520}
            open
            title={updating ? (isEn ? "Update app?" : "Обновить приложение?") : (isEn ? "Remove integration?" : "Удалить интеграцию?")}
            okText={updating ? tr("workspaceApps.updateBtn") : tr("common.delete")}
            okButtonProps={{ danger: !updating, disabled: updating && confirmation.versionId !== version?.id }}
            cancelText={tr("common.cancel")}
            cancelButtonProps={{ disabled: manage.isPending }}
            confirmLoading={manage.isPending}
            closable={!manage.isPending}
            onCancel={() => { if (!manage.isPending) setConfirmation(undefined); }}
            onOk={() => { if (!manage.isPending) manage.mutate(confirmation); }}
          >
            {updating
              ? isEn
                ? `Update ${pkg.name} from ${installed.version?.version} to ${version?.version} for everyone in ${ws?.name}?`
                : `Обновить ${pkg.name} с версии ${installed.version?.version} до ${version?.version} для всех участников пространства «${ws?.name}»?`
              : isEn
                ? `${pkg.name} will no longer be available to anyone in ${ws?.name}.`
                : `${pkg.name} станет недоступно всем участникам пространства «${ws?.name}».`}
          </Modal>
        )}
        {installOpen &&
          ws &&
          version &&
          !installed &&
          !installedQ.isLoading &&
          !installedQ.isError && (
            <AppInstallDrawer
              key={ws.id + version.id}
              workspace={ws}
              version={version}
              onCancel={closeSetup}
              onDone={() => {
                closeSetup();
                notify.success(tr("appsStore.installedToast"));
                qc.invalidateQueries({ queryKey: ["ws-apps"] });
                qc.invalidateQueries({ queryKey: ["app-pkg", id] });
              }}
            />
          )}
        <QueryErrorAlert
          error={installedQ.error || versionsQ.error}
          onRetry={() => {
            void installedQ.refetch();
            void versionsQ.refetch();
          }}
        />
        <Tabs
          activeKey={view}
          onChange={setView}
          items={[
            { key: "about", label: isEn ? "Overview" : "Описание" },
            { key: "gallery", label: isEn ? "Gallery" : "Галерея" },
            { key: "versions", label: isEn ? "Versions" : "Версии" },
            { key: "reviews", label: tr("appDetail.reviewsTitle") },
          ]}
        />
        <section hidden={view !== "gallery"} className="mk-app-section">
          {!version?.manifest.screenshots?.length && !pkg.cover_path && (
            <p>{isEn ? "No screenshots yet." : "Снимков пока нет."}</p>
          )}
          {pkg.cover_path && (
            <Image
              src={bundleAssetUrl(pkg.cover_path) || undefined}
              alt={pkg.name}
              style={{ maxHeight: 260, objectFit: "contain" }}
            />
          )}
          {/* Screenshots gallery */}
          {pkg.latest_version &&
            (versionsQ.data?.[0]?.manifest?.screenshots ?? []).length > 0 && (
              <>
                <Typography.Title level={5}>
                  {tr("appDetail.screenshotsTitle")}
                </Typography.Title>
                <Image.PreviewGroup>
                  <Space wrap>
                    {(versionsQ.data![0].manifest.screenshots ?? []).map(
                      (s) => (
                        <Image
                          key={s.path}
                          width={160}
                          height={120}
                          style={{ objectFit: "cover", borderRadius: 6 }}
                          src={bundleFileUrl(
                            pkg.code,
                            versionsQ.data![0].version,
                            s.path,
                          )}
                          alt={s.caption ?? s.path}
                        />
                      ),
                    )}
                  </Space>
                </Image.PreviewGroup>
                <Divider />
              </>
            )}
        </section>
        {running && slot && installed && (
          <section hidden={view !== "about"} className="mk-app-section mk-installed-runner">
            <AppRunner
              inline
              key={installed.version_id}
              installation={installed}
              slotPath={slot.path || "frontend/index.html"}
              onClose={() => setActiveApp(undefined)}
            />
          </section>
        )}
        <section hidden={view !== "about" || running} className="mk-app-section">
          <Typography.Title level={5}>
            {tr("appDetail.descriptionTitle")}
          </Typography.Title>
          <Typography.Paragraph style={{ whiteSpace: "pre-wrap" }}>
            {pkg.description || tr("appDetail.noDescription")}
          </Typography.Paragraph>

          {version?.manifest.settings_schema?.length ? (
            <>
              <h3>{isEn ? "What you need" : "Что потребуется"}</h3>
              <p>
                {version.manifest.settings_schema
                  .filter((f) => f.required)
                  .map((f) => localizedField(f, isEn, pkg.code).name)
                  .join(", ") ||
                  (isEn
                    ? "No required settings."
                    : "Обязательных настроек нет.")}
              </p>
            </>
          ) : null}
          <h3>{isEn ? "Data access" : "Доступ к данным"}</h3>
          <p>
            {(version?.manifest.permissions_required ?? [])
              .map((k) =>
                k === "runs.view"
                  ? isEn
                    ? "View runs"
                    : "Просмотр запусков"
                  : k === "defects.view"
                    ? isEn
                      ? "View defects"
                      : "Просмотр дефектов"
                    : k,
              )
              .join(" · ") || "—"}
          </p>
          <Divider />
          <div style={{ marginTop: 6 }}>
            <Space size={8}>
              <Rate
                disabled
                allowHalf
                value={pkg.avg_rating ?? 0}
                style={{ fontSize: 14 }}
              />
              {pkg.review_count > 0 ? (
                <Typography.Text strong>
                  {pkg.avg_rating?.toFixed(1)}
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              )}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {pkg.review_count > 0
                  ? `(${tr("appDetail.reviewsCount", { count: pkg.review_count })})`
                  : tr("appDetail.noReviews")}
              </Typography.Text>
            </Space>
          </div>
          <div style={{ marginTop: 8 }}>
            <Space size={6} wrap>
              {!pkg.is_public && (
                <Tag
                  {...tagColorProps("gold", { marginRight: 0 })}
                  icon={<LockOutlined />}
                >
                  {tr("appDetail.privateTag")}
                </Tag>
              )}
              <Tag
                icon={renderCategoryIcon(pkg.category, categoryRef?.icon)}
                {...tagColorProps(categoryRef?.color, {
                  marginRight: 0,
                })}
              >
                {categoryName}
              </Tag>
            </Space>
          </div>
        </section>
        <section hidden={view !== "reviews"} className="mk-app-section">
          <Typography.Title level={5}>
            {tr("appDetail.reviewsTitle")}
          </Typography.Title>

          <QueryErrorAlert
            error={reviewsQ.error}
            onRetry={() => reviewsQ.refetch()}
          />

          {myReview && !editing ? (
            <div
              style={{
                marginBottom: 16,
                padding: "12px 14px",
                background: t.colorFillQuaternary,
                borderRadius: t.borderRadiusLG,
                border: `1px solid ${t.colorBorderSecondary}`,
              }}
            >
              <Space
                align="start"
                style={{ justifyContent: "space-between", width: "100%" }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {tr("appDetail.yourReview")}
                  </Typography.Text>
                  <div style={{ margin: "2px 0 4px" }}>
                    <Rate
                      disabled
                      value={myReview.rating}
                      style={{ fontSize: 14 }}
                    />
                  </div>
                  {myReview.text && (
                    <Typography.Paragraph
                      style={{ margin: 0, whiteSpace: "pre-wrap" }}
                    >
                      {myReview.text}
                    </Typography.Paragraph>
                  )}
                </div>
                <Space size={2}>
                  <Tooltip title={tr("appDetail.editReview")}>
                    <Button
                      size="small"
                      type="text"
                      icon={<EditOutlined />}
                      aria-label={tr("appDetail.editReview")}
                      style={{ minWidth: 28, minHeight: 28 }}
                      onClick={startEdit}
                    />
                  </Tooltip>
                  <Popconfirm
                    title={tr("appDetail.deleteReviewConfirm")}
                    okText={tr("common.delete")}
                    cancelText={tr("common.cancel")}
                    okButtonProps={{ danger: true }}
                    onConfirm={() => delReviewM.mutateAsync()}
                  >
                    <Tooltip title={tr("appDetail.deleteReview")}>
                      <Button
                        size="small"
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        loading={delReviewM.isPending}
                        aria-label={tr("appDetail.deleteReview")}
                        style={{ minWidth: 28, minHeight: 28 }}
                      />
                    </Tooltip>
                  </Popconfirm>
                </Space>
              </Space>
            </div>
          ) : (
            <div style={{ marginBottom: 16 }}>
              <Space orientation="vertical" style={{ width: "100%" }}>
                <Space>
                  <span>{tr("appDetail.yourRating")}</span>
                  <Rate value={draftRating} onChange={setDraftRating} />
                </Space>
                <Input.TextArea
                  rows={3}
                  placeholder={tr("appDetail.reviewPlaceholder")}
                  aria-label={tr("appDetail.reviewsTitle")}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                />
                <Space>
                  <Button
                    type="primary"
                    size="small"
                    disabled={!draftRating}
                    loading={reviewM.isPending}
                    onClick={() => reviewM.mutate()}
                  >
                    {myReview
                      ? tr("appDetail.saveReviewChanges")
                      : tr("appDetail.publishReview")}
                  </Button>
                  {editing && (
                    <Button size="small" onClick={cancelEdit}>
                      {tr("common.cancel")}
                    </Button>
                  )}
                </Space>
              </Space>
            </div>
          )}

          {(() => {
            if (reviewsQ.isLoading) {
              return <Skeleton active paragraph={{ rows: 2 }} />;
            }
            const others = (reviewsQ.data ?? []).filter(
              (r) => r.user_id !== me?.id,
            );
            if (others.length === 0) {
              return (
                <EmptyState
                  compact
                  icon={<StarOutlined />}
                  title={tr("appDetail.noOtherReviews")}
                />
              );
            }
            return (
              <div role="list" aria-label={tr("appDetail.reviewsTitle")}>
                {others.map((r, idx) => (
                  <div
                    key={r.id}
                    role="listitem"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: "12px 0",
                      borderTop:
                        idx === 0
                          ? `1px solid ${t.colorBorderSecondary}`
                          : undefined,
                      borderBottom: `1px solid ${t.colorBorderSecondary}`,
                    }}
                  >
                    <Avatar
                      size={32}
                      icon={<StarOutlined />}
                      style={{
                        background: t.colorFillTertiary,
                        color: t.colorTextSecondary,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Space size={8} wrap>
                        <Typography.Text strong>{r.user_email}</Typography.Text>
                        <Rate
                          disabled
                          value={r.rating}
                          style={{ fontSize: 12 }}
                        />
                      </Space>
                      {r.text && (
                        <div
                          style={{
                            marginTop: 4,
                            fontSize: 13,
                            color: t.colorText,
                            whiteSpace: "pre-wrap",
                          }}
                        >
                          {r.text}
                        </div>
                      )}
                      <Typography.Text
                        type="secondary"
                        style={{
                          fontSize: 11,
                          display: "block",
                          marginTop: 4,
                        }}
                      >
                        {new Date(r.created_at).toLocaleString(dateLocale)}
                      </Typography.Text>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>
        <section hidden={view !== "versions"}>
          <Card title={tr("appDetail.infoCardTitle")} size="small">
            <Descriptions
              column={1}
              size="small"
              items={[
                {
                  key: "code",
                  label: tr("appDetail.codeLabel"),
                  children: <Typography.Text code>{pkg.code}</Typography.Text>,
                },
                {
                  key: "status",
                  label: tr("appDetail.statusLabel"),
                  children: (
                    <Tag
                      {...tagColorProps(
                        statusRef?.color ??
                          STATUS_COLOR[pkg.approval_status] ??
                          "default",
                        { marginRight: 0 },
                      )}
                    >
                      {statusLabel}
                    </Tag>
                  ),
                },
                {
                  key: "created_at",
                  label: tr("appDetail.createdLabel"),
                  children: formatShortDate(pkg.created_at),
                },
              ]}
            />
          </Card>

          <Card
            title={tr("appDetail.whatsNewTitle", {
              count: versionsQ.data?.length ?? 0,
            })}
            size="small"
            style={{ marginTop: 16 }}
          >
            {versionsQ.isLoading ? (
              <Skeleton active paragraph={{ rows: 2 }} />
            ) : versionsQ.isError ? (
              <QueryErrorAlert
                error={versionsQ.error}
                onRetry={() => versionsQ.refetch()}
              />
            ) : (versionsQ.data?.length ?? 0) === 0 ? (
              <EmptyState
                compact
                icon={<AppstoreOutlined />}
                title={tr("appDetail.noVersions")}
              />
            ) : (
              <Collapse
                size="small"
                accordion={false}
                defaultActiveKey={[versionsQ.data![0]!.id]}
                items={versionsQ.data!.map((v, idx) => {
                  const isLatest = idx === 0 && !v.is_deprecated;
                  const tagColor: string = v.is_deprecated
                    ? "red"
                    : isLatest
                      ? "green"
                      : "default";
                  return {
                    key: v.id,
                    label: (
                      <Space wrap size={4}>
                        <Tag {...tagColorProps(tagColor, { marginRight: 0 })}>
                          v{v.version}
                        </Tag>
                        {isLatest && (
                          <Tag
                            {...tagColorProps("green", {
                              fontSize: 10,
                              marginRight: 0,
                            })}
                          >
                            {tr("appDetail.latestVersionTag")}
                          </Tag>
                        )}
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 11 }}
                        >
                          {formatShortDate(v.created_at)}
                        </Typography.Text>
                        {v.is_deprecated && (
                          <Tag {...tagColorProps("red", { marginRight: 0 })}>
                            {tr("appDetail.deprecatedTag")}
                          </Tag>
                        )}
                      </Space>
                    ),
                    children: v.changelog ? (
                      <div className="markdown-body" style={{ fontSize: 13 }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {v.changelog}
                        </ReactMarkdown>
                      </div>
                    ) : (
                      <Typography.Text type="secondary" italic>
                        {tr("appDetail.noChangelog")}
                      </Typography.Text>
                    ),
                  };
                })}
              />
            )}
          </Card>

          {pkg.approval_status === "rejected" && pkg.rejection_reason && (
            <Alert
              type="error"
              title={tr("appDetail.rejectedTitle")}
              description={pkg.rejection_reason}
              showIcon
              style={{ marginTop: 16 }}
            />
          )}
        </section>
      </section>
    </>
  );
}
