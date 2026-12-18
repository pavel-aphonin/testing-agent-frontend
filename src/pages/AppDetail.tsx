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
  Col,
  Collapse,
  Descriptions,
  Divider,
  Image,
  Input,
  Popconfirm,
  Rate,
  Result,
  Row,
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
import { useLocation, useNavigate, useParams } from "react-router-dom";
import remarkGfm from "remark-gfm";

import {
  bundleAssetUrl,
  bundleFileUrl,
  deleteReview,
  getPackage,
  installApp,
  listInstallations,
  listReviews,
  listVersions,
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

  const installM = useMutation({
    mutationFn: () => {
      if (!ws || !id) return Promise.reject();
      return installApp(ws.id, { app_package_id: id });
    },
    onSuccess: () => {
      notify.success(tr("appsStore.installedToast"));
      qc.invalidateQueries({ queryKey: ["ws-apps"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? tr("appsStore.installFailed");
      notify.error(detail);
    },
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
  const [coverFailed, setCoverFailed] = useState(false);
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
          <QueryErrorAlert
            error={pkgQ.error}
            onRetry={() => pkgQ.refetch()}
          />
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

  const pkg = pkgQ.data;
  const coverUrl = bundleAssetUrl(pkg.cover_path);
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
      : categoryRef?.name ??
        tr(`appsStore.categories.${pkg.category}`, {
          defaultValue: pkg.category,
        });

  const statusLabel = isEn
    ? tr(`appDetail.statuses.${pkg.approval_status}`, {
        defaultValue: statusRef?.name ?? pkg.approval_status,
      })
    : statusRef?.name ??
      tr(`appDetail.statuses.${pkg.approval_status}`, {
        defaultValue: pkg.approval_status,
      });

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

      <PageHeader
        backTo={backToStoreUrl}
        backLabel={tr("appDetail.backToStore")}
        title={pkg.name}
      />

      <Row gutter={[24, 16]}>
        <Col xs={24} lg={16}>
          <Card styles={{ body: { padding: 0 } }}>
            {coverUrl && (
              <div
                style={{
                  width: "100%",
                  height: 180,
                  borderRadius: `${t.borderRadiusLG}px ${t.borderRadiusLG}px 0 0`,
                  overflow: "hidden",
                  background: `linear-gradient(135deg, color-mix(in srgb, ${t.colorPrimary} 15%, transparent) 0%, rgba(114, 46, 209, 0.18) 55%, rgba(19, 194, 194, 0.15) 100%)`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {!coverFailed ? (
                  <img
                    src={coverUrl}
                    alt={pkg.name}
                    onError={() => setCoverFailed(true)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                ) : (
                  <AppstoreAddOutlined
                    style={{
                      fontSize: 44,
                      color: t.colorPrimary,
                      opacity: 0.8,
                    }}
                  />
                )}
              </div>
            )}
            <div style={{ padding: 24 }}>
              <Space align="start" size={24} style={{ width: "100%" }} wrap>
                {logoUrl && !logoFailed ? (
                  <Avatar
                    shape="square"
                    size={96}
                    src={logoUrl}
                    onError={() => {
                      setLogoFailed(true);
                      return false;
                    }}
                    icon={<AppstoreAddOutlined />}
                    style={{
                      background: t.colorFillQuaternary,
                      color: t.colorTextSecondary,
                      marginTop: coverUrl ? -48 : 0,
                      border: coverUrl
                        ? `4px solid ${t.colorBgContainer}`
                        : undefined,
                      boxShadow: coverUrl ? t.boxShadowTertiary : undefined,
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <Avatar
                    shape="square"
                    size={96}
                    style={{
                      background: `linear-gradient(135deg, ${t.colorPrimary} 0%, #722ed1 100%)`,
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: 38,
                      marginTop: coverUrl ? -48 : 0,
                      border: coverUrl
                        ? `4px solid ${t.colorBgContainer}`
                        : undefined,
                      boxShadow: coverUrl ? t.boxShadowTertiary : undefined,
                      flexShrink: 0,
                    }}
                  >
                    {(pkg.name || "A").trim().charAt(0).toUpperCase()}
                  </Avatar>
                )}
                <div style={{ flex: 1, minWidth: 220 }}>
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
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12 }}
                      >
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
                        icon={renderCategoryIcon(
                          pkg.category,
                          categoryRef?.icon,
                        )}
                        {...tagColorProps(categoryRef?.color, {
                          marginRight: 0,
                        })}
                      >
                        {categoryName}
                      </Tag>
                    </Space>
                  </div>
                  <div style={{ marginTop: 16 }}>
                    {installed ? (
                      <Tag
                        icon={<CheckCircleOutlined />}
                        {...tagColorProps("green", { marginRight: 0 })}
                      >
                        {tr("appDetail.installedInWorkspace")}
                      </Tag>
                    ) : (
                      <Button
                        type="primary"
                        icon={<DownloadOutlined />}
                        loading={installM.isPending}
                        onClick={() => installM.mutate()}
                        disabled={!ws}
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
              </Space>

              <Divider />

              {/* Screenshots gallery */}
              {pkg.latest_version &&
                (versionsQ.data?.[0]?.manifest?.screenshots ?? []).length >
                  0 && (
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

              <Typography.Title level={5}>
                {tr("appDetail.descriptionTitle")}
              </Typography.Title>
              <Typography.Paragraph style={{ whiteSpace: "pre-wrap" }}>
                {pkg.description || tr("appDetail.noDescription")}
              </Typography.Paragraph>

              <Divider />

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
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12 }}
                      >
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
                            <Typography.Text strong>
                              {r.user_email}
                            </Typography.Text>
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
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={8}>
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
        </Col>
      </Row>
    </>
  );
}
