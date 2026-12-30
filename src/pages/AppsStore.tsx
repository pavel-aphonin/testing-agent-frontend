import { CompactCollection } from "@/components/CompactCollection";
import { localizeBuiltin } from "@/i18n/builtinApps";
import {
  ApiOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  ArrowRightOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  CloudUploadOutlined,
  LockOutlined,
  RobotOutlined,
  SearchOutlined,
  SettingOutlined,
  ShopOutlined,
  StarFilled,
  ThunderboltOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AutoComplete,
  Avatar,
  Button,
  Input,
  Skeleton,
  Tag,
  theme as antdTheme,
  Typography,
  Upload,
} from "antd";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import {
  bundleAssetUrl,
  listInstallations,
  searchStore,
  uploadBundle,
} from "@/api/apps";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { AppPackageRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

/** Map category codes or legacy OS emoji icons to crisp Ant Design vector icons. */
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

export function AppsStore() {
  const { t: tr, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const ws = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const nav = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const category = searchParams.get("category") || undefined;

  const setQ = (next: string) => {
    setSearchParams(
      (prev) => {
        const copy = new URLSearchParams(prev);
        if (!next) {
          copy.delete("q");
        } else {
          copy.set("q", next);
        }
        return copy;
      },
      { replace: true },
    );
  };

  const setCategory = (next: string | undefined) => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      if (!next) {
        copy.delete("category");
      } else {
        copy.set("category", next);
      }
      return copy;
    });
  };

  const resetFilters = () => {
    setSearchParams({});
  };

  const categoriesDict = useSystemDict("app-categories", true);
  const appStatusesDict = useSystemDict("app-statuses");
  const categories = categoriesDict.rows;

  const resolveCategoryName = (code: string, dictName?: string): string => {
    const key = `appsStore.categories.${code}`;
    if (isEn && i18n.exists(key)) {
      return tr(key);
    }
    return dictName || tr(key, { defaultValue: code });
  };

  const categoryLabel = useMemo(
    () =>
      Object.fromEntries(
        categories.map((c) => [c.code, resolveCategoryName(c.code, c.name)]),
      ) as Record<string, string>,
    [categories, isEn, tr],
  );
  const categoryColor = useMemo(
    () =>
      Object.fromEntries(categories.map((c) => [c.code, c.color])) as Record<
        string,
        string | undefined
      >,
    [categories],
  );

  const storeQ = useQuery({
    queryKey: ["apps-store", q.trim(), category],
    queryFn: () => searchStore(q.trim() || undefined, category),
  });

  const installedQ = useQuery({
    queryKey: ["ws-apps", ws?.id ?? "none"],
    queryFn: () => (ws ? listInstallations(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const installedIds = useMemo(
    () => new Set((installedQ.data ?? []).map((i) => i.app_package_id)),
    [installedQ.data],
  );

  const uploadM = useMutation({
    mutationFn: (file: File) => uploadBundle(file, { submit_for_review: true }),
    onSuccess: (pkg) => {
      const statusLabel =
        (isEn
          ? tr(`appDetail.statuses.${pkg.approval_status}`, {
              defaultValue: pkg.approval_status,
            })
          : appStatusesDict.byCode.get(pkg.approval_status)?.name) ??
        (pkg.approval_status === "pending"
          ? tr("appsStore.pendingStatusFallback")
          : pkg.approval_status);
      notify.success(
        tr("appsStore.uploadedToast", {
          name: pkg.name,
          status: statusLabel.toLowerCase(),
        }),
      );
      qc.invalidateQueries({ queryKey: ["apps-store"] });
      qc.invalidateQueries({ queryKey: ["apps-store-all"] });
      qc.invalidateQueries({ queryKey: ["apps-mine"] });
      qc.invalidateQueries({ queryKey: ["apps-admin-pending"] });
      qc.invalidateQueries({ queryKey: ["apps-admin-all"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? tr("appsStore.uploadFailed");
      notify.error(detail);
    },
  });

  const canUpload = Boolean(
    me && (me.is_superuser || (me.permissions ?? []).includes("apps.upload")),
  );
  const { token: t } = antdTheme.useToken();
  const data = (storeQ.data ?? []).map((pkg) => localizeBuiltin(pkg, isEn));
  const searching = q.trim().length > 0 || Boolean(category);

  const catalogQ = useQuery({
    queryKey: ["apps-store-all"],
    queryFn: () => searchStore(undefined, undefined),
  });

  const detailPath = (pkgId: string) => `/apps/${pkgId}${location.search}`;

  const suggestions = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle || !catalogQ.data) return [];
    return catalogQ.data
      .map((pkg) => localizeBuiltin(pkg, isEn))
      .filter(
        (p) =>
          p.name.toLowerCase().includes(needle) ||
          (p.description ?? "").toLowerCase().includes(needle),
      )
      .slice(0, 8)
      .map((p) => ({
        value: p.name,
        pkg: p,
        label: (
          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
              padding: "4px 0",
            }}
          >
            <AppLogoAvatar
              src={bundleAssetUrl(p.logo_path)}
              name={p.name}
              size={28}
              style={{ borderRadius: 6 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {p.name}
              </div>
              <Typography.Text
                type="secondary"
                style={{
                  fontSize: 11,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  display: "block",
                }}
              >
                {p.description || "—"}
              </Typography.Text>
            </div>
          </div>
        ),
      }));
  }, [q, catalogQ.data, isEn]);

  return (
    <>
      <CompactCollection
        title={tr("appsStore.title")}
        subtitle={
          isEn
            ? "Testing tools and automation extensions."
            : "Расширения для тестирования и автоматизации."
        }
        target="/workspace/apps"
        action={isEn ? "My apps" : "Мои приложения"}
        filtered={searching}
      >
        <div className="store-page">
          {/* ═══ Hero ═══ */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 16,
              marginBottom: 16,
            }}
          >
            <div>
              <h1 className="store-hero-title">{tr("appsStore.title")}</h1>
              <div className="hero-subtitle">
                {isEn
                  ? "Testing tools and automation extensions."
                  : "Расширения для тестирования и автоматизации."}
              </div>
            </div>
            {canUpload && (
              <Upload
                accept=".zip"
                showUploadList={false}
                beforeUpload={(file) => {
                  uploadM.mutate(file);
                  return false;
                }}
              >
                <Button
                  icon={<CloudUploadOutlined />}
                  loading={uploadM.isPending}
                  size="large"
                >
                  {tr("appsStore.uploadApp")}
                </Button>
              </Upload>
            )}
          </div>

          <div className="mk-store-tools">
            <AutoComplete
              popupMatchSelectWidth
              aria-label={tr("appsStore.searchAriaLabel")}
              options={suggestions as never}
              value={q}
              onChange={(val) => setQ(val)}
              onSelect={(_, opt: { pkg?: AppPackageRead }) => {
                if (opt?.pkg?.id) nav(detailPath(opt.pkg.id));
              }}
              style={{ width: "100%" }}
            >
              <Input
                size="large"
                prefix={
                  <SearchOutlined style={{ color: t.colorTextSecondary }} />
                }
                placeholder={tr("appsStore.searchPlaceholder")}
                aria-label={tr("appsStore.searchAriaLabel")}
                style={{ borderRadius: t.borderRadiusLG }}
                allowClear
              />
            </AutoComplete>

            <div
              className="cat-chips"
              role="group"
              aria-label={tr("adminApps.columns.category")}
            >
              <button
                type="button"
                className={`cat-chip ${!category ? "active" : ""}`}
                aria-pressed={!category}
                onClick={() => setCategory(undefined)}
              >
                <span>{tr("appsStore.allCategories")}</span>
              </button>
              {categories.map((c) => {
                const isActive = category === c.code;
                return (
                  <button
                    type="button"
                    key={c.code}
                    className={`cat-chip ${isActive ? "active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => setCategory(isActive ? undefined : c.code)}
                  >
                    <span>{resolveCategoryName(c.code, c.name)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {storeQ.isLoading ? (
            <div style={{ marginTop: 24 }}>
              <Skeleton active paragraph={{ rows: 6 }} />
            </div>
          ) : storeQ.isError ? (
            <div style={{ marginTop: 20 }}>
              <QueryErrorAlert
                error={storeQ.error}
                onRetry={() => storeQ.refetch()}
              />
            </div>
          ) : data.length === 0 ? (
            <div style={{ marginTop: 32 }}>
              <EmptyState
                icon={<ShopOutlined />}
                title={tr("appsStore.emptyTitle")}
                description={
                  searching
                    ? tr("appsStore.emptyFilteredDesc")
                    : tr("appsStore.emptyCatalogDesc")
                }
                primaryAction={
                  searching ? (
                    <Button onClick={resetFilters}>
                      {tr("appsStore.resetFilters")}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="row-grid">
              {data.map((pkg) => (
                <AppTile
                  key={pkg.id}
                  pkg={pkg}
                  to={detailPath(pkg.id)}
                  installed={installedIds.has(pkg.id)}
                  onInstall={() => nav(detailPath(pkg.id), {state:{install:true}})}
                  categoryLabel={categoryLabel}
                  categoryColor={categoryColor}
                />
              ))}
            </div>
          )}
        </div>
      </CompactCollection>
    </>
  );
}

function AppLogoAvatar({
  src,
  name,
  size,
  style,
}: {
  src: string | null | undefined;
  name: string;
  size: number;
  style?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  const { token: t } = antdTheme.useToken();
  const initial = (name || "A").trim().charAt(0).toUpperCase();

  if (!src || failed) {
    return (
      <Avatar
        shape="square"
        size={size}
        style={{
          background: `linear-gradient(135deg, ${t.colorPrimary} 0%, #722ed1 100%)`,
          color: "#fff",
          fontWeight: 700,
          fontSize: Math.round(size * 0.42),
          flexShrink: 0,
          borderRadius: size >= 50 ? t.borderRadiusLG : t.borderRadius,
          ...style,
        }}
      >
        {initial}
      </Avatar>
    );
  }

  return (
    <Avatar
      shape="square"
      size={size}
      src={src}
      onError={() => {
        setFailed(true);
        return false;
      }}
      icon={<AppstoreAddOutlined />}
      style={{
        background: t.colorFillQuaternary,
        color: t.colorTextSecondary,
        flexShrink: 0,
        borderRadius: size >= 50 ? t.borderRadiusLG : t.borderRadius,
        ...style,
      }}
    />
  );
}

/* ── Hero card: wide banner with cover + strong CTA ─────────────────── */
function AppTile({
  pkg,
  to,
  installed,
  onInstall,
  categoryLabel,
  categoryColor,
}: {
  pkg: AppPackageRead;
  to: string;
  installed: boolean;
  onInstall: () => void;
  categoryLabel: Record<string, string>;
  categoryColor?: Record<string, string | undefined>;
}) {
  const { t: tr, i18n } = useTranslation();
  const logo = bundleAssetUrl(pkg.logo_path);
  const { token: t } = antdTheme.useToken();
  const tagColorProps = useTagColorProps();

  return (
    <article className="app-tile">
      <div className="tile-head">
        <AppLogoAvatar src={logo} name={pkg.name} size={48} />
        <div className="tile-body">
          <h3 className="tile-name">
            <Link className="ta-stretched-link" to={to}>
              {pkg.name}
            </Link>
          </h3>
          <div style={{ fontSize: 12, color: t.colorTextSecondary }}>
            {pkg.author || "—"}
            {!pkg.is_public && (
              <Tag
                icon={<LockOutlined />}
                {...tagColorProps("gold", {
                  marginLeft: 6,
                  marginRight: 0,
                  borderRadius: t.borderRadius,
                  fontSize: 10,
                  lineHeight: "16px",
                  padding: "0 6px",
                })}
              >
                {tr("appsStore.privateTag")}
              </Tag>
            )}
          </div>
        </div>
      </div>
      <Typography.Paragraph
        className="tile-desc"
        style={{ margin: 0 }}
        ellipsis={{ rows: 3, tooltip: true }}
      >
        {pkg.description || tr("appsStore.noDescription")}
      </Typography.Paragraph>
      <div className="tile-foot">
        <Link
          to={to}
          className="mk-details"
          aria-label={
            pkg.name +
            " · " +
            (i18n.language.startsWith("en") ? "Details" : "Подробнее")
          }
        >
          {i18n.language.startsWith("en") ? "Details" : "Подробнее"}{" "}
          <ArrowRightOutlined />
        </Link>
        <span>
          <Tag
            icon={renderCategoryIcon(pkg.category)}
            {...tagColorProps(categoryColor?.[pkg.category], {
              marginRight: 4,
              borderRadius: t.borderRadius,
              fontSize: 11,
              padding: "0 8px",
              lineHeight: "18px",
            })}
          >
            {categoryLabel[pkg.category] ?? pkg.category}
          </Tag>
          {pkg.review_count > 0 && (
            <span className="tile-rating">
              <StarFilled style={{ fontSize: 11 }} />{" "}
              {pkg.avg_rating?.toFixed(1)}
            </span>
          )}
        </span>
        {installed ? (
          <Tag
            icon={<CheckCircleOutlined />}
            {...tagColorProps("green", {
              marginRight: 0,
              borderRadius: t.borderRadius,
              fontSize: 11,
              padding: "0 8px",
              lineHeight: "18px",
            })}
          >
            {tr("appsStore.installedTag")}
          </Tag>
        ) : (
          <Button
            size="small"
            type="primary"
            ghost
            className="card-action"
            aria-label={`${tr("appsStore.installBtn")}: ${pkg.name}`}
            onClick={onInstall}
            style={{
              borderRadius: t.borderRadius,
              position: "relative",
              zIndex: 1,
            }}
          >
            {tr("appsStore.installBtn")}
          </Button>
        )}
      </div>
    </article>
  );
}
