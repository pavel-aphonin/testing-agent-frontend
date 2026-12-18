import {
  ApiOutlined,
  AppstoreAddOutlined,
  AppstoreOutlined,
  ArrowRightOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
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
  Space,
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
  installApp,
  listInstallations,
  searchStore,
  uploadBundle,
} from "@/api/apps";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import { useThemeStore } from "@/store/theme";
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
      Object.fromEntries(
        categories.map((c) => [c.code, c.color]),
      ) as Record<string, string | undefined>,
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

  const installM = useMutation({
    mutationFn: (pkgId: string) => {
      if (!ws) {
        return Promise.reject(new Error(tr("appsStore.selectWorkspaceError")));
      }
      return installApp(ws.id, { app_package_id: pkgId });
    },
    onSuccess: () => {
      notify.success(tr("appsStore.installedToast"));
      qc.invalidateQueries({ queryKey: ["ws-apps"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ||
        (e as Error)?.message ||
        tr("appsStore.installFailed");
      notify.error(detail);
    },
  });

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
  const isDark = useThemeStore((s) => s.resolved === "dark");
  const starColor = isDark ? "#faad14" : "#ad6800";

  const data = storeQ.data ?? [];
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
  }, [q, catalogQ.data]);

  const featured = useMemo(
    () => data.filter((p) => p.cover_path).slice(0, 3),
    [data],
  );
  const popular = useMemo(
    () =>
      [...data].sort((a, b) => b.install_count - a.install_count).slice(0, 8),
    [data],
  );
  const fresh = useMemo(
    () =>
      [...data]
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        )
        .slice(0, 8),
    [data],
  );

  return (
    <>
      <style>{`
        .store-page h1.store-hero-title{
          font-size: 30px; font-weight: 600; margin: 0 0 6px;
          letter-spacing: -0.5px; color: ${t.colorText};
        }
        .store-page .hero-subtitle{font-size: 15px; color: ${t.colorTextSecondary}}
        .store-page .section-head{
          display:flex; align-items:baseline; justify-content:space-between;
          margin: 28px 0 12px;
        }
        .store-page .section-title{
          font-size: 20px; font-weight: 600; margin:0;
          letter-spacing: -0.3px; color: ${t.colorText};
        }
        .store-page .section-sub{color:${t.colorTextSecondary}; font-size: 13px; margin-top: 2px}
        .store-page .hero-card{
          position:relative; overflow:hidden; border-radius: ${t.borderRadiusLG}px;
          cursor:pointer; transition: transform .25s, border-color .15s, box-shadow .15s;
          background: ${t.colorBgContainer};
          border: 1px solid ${t.colorBorderSecondary};
        }
        .store-page .hero-card:hover{transform: translateY(-2px); border-color: ${t.colorPrimary}}
        .store-page .hero-card:focus-within:has(.ta-stretched-link:focus-visible),
        .store-page .app-tile:focus-within:has(.ta-stretched-link:focus-visible){
          outline: 2px solid ${t.colorPrimary};
          outline-offset: 2px;
          border-color: ${t.colorPrimary};
        }
        .store-page .ta-stretched-link::after{
          content: "";
          position: absolute;
          inset: 0;
          z-index: 0;
          border-radius: inherit;
        }
        .store-page .ta-stretched-link:focus-visible{
          outline: none;
        }
        .store-page .card-action{
          position: relative;
          z-index: 1;
        }
        .store-page .hero-cover{
          height: 240px; background-size:cover; background-position:center;
        }
        .store-page .hero-body{padding: 18px 22px 20px; color: ${t.colorText}}
        .store-page .hero-app-title{
          font-size: 22px; font-weight: 600; margin: 0 0 2px;
          letter-spacing: -0.3px; color: ${t.colorText};
        }
        .store-page .hero-app-title a, .store-page .app-tile .tile-name a{
          color: inherit; text-decoration: none;
        }
        .store-page .hero-app-title a:hover, .store-page .app-tile .tile-name a:hover{
          color: ${t.colorPrimary};
        }
        .store-page .hero-app-sub{font-size: 13px; color: ${t.colorTextSecondary}}
        .store-page .app-tile{
          position: relative;
          border-radius: ${t.borderRadiusLG}px; padding: 18px;
          background: ${t.colorBgContainer};
          border: 1px solid ${t.colorBorderSecondary};
          cursor:pointer; transition: all .2s; height: 100%;
          display:flex; flex-direction:column; gap: 10px;
          color: ${t.colorText};
        }
        .store-page .app-tile:hover{
          border-color: ${t.colorPrimary};
          box-shadow: 0 4px 16px color-mix(in srgb, ${t.colorPrimary} 15%, transparent);
          transform: translateY(-2px);
        }
        .store-page .app-tile .tile-head{display:flex; gap: 12px; align-items:flex-start}
        .store-page .app-tile .tile-body{flex:1; min-width: 0}
        .store-page .app-tile .tile-name{
          font-size: 15px; font-weight: 600; margin: 0 0 2px;
          white-space: nowrap; overflow:hidden; text-overflow: ellipsis;
          color: ${t.colorText};
        }
        .store-page .app-tile .tile-desc{
          font-size: 12.5px; color: ${t.colorTextSecondary}; line-height: 1.45;
          min-height: 54px;
        }
        .store-page .app-tile .tile-foot{
          display:flex; justify-content:space-between; align-items:center;
          font-size: 12px; color: ${t.colorTextSecondary}; margin-top:auto;
          gap: 8px;
        }
        .store-page .app-tile .tile-rating{
          display:inline-flex; gap: 4px; align-items:center;
          color: ${starColor}; font-weight: 500;
        }
        .store-page .cat-chips{display:flex; gap: 8px; flex-wrap:wrap}
        .store-page .cat-chip{
          padding: 6px 14px; border-radius: 999px; font-size: 13px;
          font-family: inherit; line-height: 1.35;
          background: ${t.colorFillTertiary};
          color: ${t.colorText};
          cursor:pointer; transition: background .15s, border-color .15s, color .15s;
          border: 1px solid ${t.colorBorderSecondary};
          display:inline-flex; align-items:center; gap: 6px;
        }
        .store-page .cat-chip:hover{
          background: ${t.colorFillSecondary};
          border-color: ${t.colorBorder};
        }
        .store-page .cat-chip:focus-visible{
          outline: 2px solid ${t.colorPrimary};
          outline-offset: 2px;
        }
        .store-page .cat-chip.active{
          background: ${t.colorPrimary};
          color: #FFFFFF;
          border-color: ${t.colorPrimary};
          font-weight: 500;
        }
        .store-page .row-grid{
          display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 14px;
        }
        @media (min-width: 1400px){
          .store-page .row-grid{grid-template-columns: repeat(4, 1fr);}
        }
      `}</style>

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
            <div className="hero-subtitle">{tr("appsStore.subtitle")}</div>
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
            prefix={<SearchOutlined style={{ color: t.colorTextSecondary }} />}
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
          style={{ marginTop: 14, marginBottom: 8 }}
        >
          <button
            type="button"
            className={`cat-chip ${!category ? "active" : ""}`}
            aria-pressed={!category}
            onClick={() => setCategory(undefined)}
          >
            <AppstoreOutlined />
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
                {renderCategoryIcon(c.code, c.icon)}
                <span>{resolveCategoryName(c.code, c.name)}</span>
              </button>
            );
          })}
        </div>

        {/* ═══ Content ═══ */}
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
        ) : searching ? (
          <div style={{ marginTop: 24 }}>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {tr("appsStore.foundCount", { count: data.length })}
            </Typography.Text>
            <div className="row-grid" style={{ marginTop: 12 }}>
              {data.map((pkg) => (
                <AppTile
                  key={pkg.id}
                  pkg={pkg}
                  to={detailPath(pkg.id)}
                  installed={installedIds.has(pkg.id)}
                  onInstall={() => installM.mutate(pkg.id)}
                  installing={
                    installM.isPending && installM.variables === pkg.id
                  }
                  categoryLabel={categoryLabel}
                  categoryColor={categoryColor}
                />
              ))}
            </div>
          </div>
        ) : (
          <>
            {featured.length > 0 && (
              <section>
                <div className="section-head">
                  <div>
                    <h2 className="section-title">
                      {tr("appsStore.featuredTitle")}
                    </h2>
                    <div className="section-sub">
                      {tr("appsStore.featuredSub")}
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      featured.length === 1
                        ? "1fr"
                        : "repeat(auto-fit, minmax(320px, 1fr))",
                    gap: 16,
                  }}
                >
                  {featured.map((pkg) => (
                    <HeroCard
                      key={pkg.id}
                      pkg={pkg}
                      to={detailPath(pkg.id)}
                      installed={installedIds.has(pkg.id)}
                      onOpen={() => nav(detailPath(pkg.id))}
                      onInstall={() => installM.mutate(pkg.id)}
                      installing={
                        installM.isPending && installM.variables === pkg.id
                      }
                      categoryLabel={categoryLabel}
                      categoryColor={categoryColor}
                    />
                  ))}
                </div>
              </section>
            )}

            {popular.length > 0 && (
              <section>
                <div className="section-head">
                  <div>
                    <h2 className="section-title">
                      <ThunderboltOutlined
                        style={{ color: starColor, marginRight: 8 }}
                      />
                      {tr("appsStore.popularTitle")}
                    </h2>
                    <div className="section-sub">
                      {tr("appsStore.popularSub")}
                    </div>
                  </div>
                </div>
                <div className="row-grid">
                  {popular.map((pkg) => (
                    <AppTile
                      key={pkg.id}
                      pkg={pkg}
                      to={detailPath(pkg.id)}
                      installed={installedIds.has(pkg.id)}
                      onInstall={() => installM.mutate(pkg.id)}
                      installing={
                        installM.isPending && installM.variables === pkg.id
                      }
                      categoryLabel={categoryLabel}
                      categoryColor={categoryColor}
                    />
                  ))}
                </div>
              </section>
            )}

            {fresh.length > 0 && (
              <section style={{ marginBottom: 32 }}>
                <div className="section-head">
                  <div>
                    <h2 className="section-title">
                      {tr("appsStore.freshTitle")}
                    </h2>
                    <div className="section-sub">
                      {tr("appsStore.freshSub")}
                    </div>
                  </div>
                </div>
                <div className="row-grid">
                  {fresh.map((pkg) => (
                    <AppTile
                      key={pkg.id}
                      pkg={pkg}
                      to={detailPath(pkg.id)}
                      installed={installedIds.has(pkg.id)}
                      onInstall={() => installM.mutate(pkg.id)}
                      installing={
                        installM.isPending && installM.variables === pkg.id
                      }
                      categoryLabel={categoryLabel}
                      categoryColor={categoryColor}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

/* ── Branded avatar with graceful fallback when logo_path 404s ──────── */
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
function HeroCard({
  pkg,
  to,
  installed,
  onOpen,
  onInstall,
  installing,
  categoryLabel,
  categoryColor,
}: {
  pkg: AppPackageRead;
  to: string;
  installed: boolean;
  onOpen: () => void;
  onInstall: () => void;
  installing: boolean;
  categoryLabel: Record<string, string>;
  categoryColor?: Record<string, string | undefined>;
}) {
  const { t: tr } = useTranslation();
  const cover = bundleAssetUrl(pkg.cover_path);
  const logo = bundleAssetUrl(pkg.logo_path);
  const [coverFailed, setCoverFailed] = useState(false);
  const { token: t } = antdTheme.useToken();
  const isDark = useThemeStore((s) => s.resolved === "dark");
  const starColor = isDark ? "#faad14" : "#ad6800";
  const tagColorProps = useTagColorProps();
  const showCoverImg = Boolean(cover && !coverFailed);

  return (
    <article className="hero-card">
      <div
        className="hero-cover"
        style={{
          position: "relative",
          overflow: "hidden",
          background: `linear-gradient(135deg, color-mix(in srgb, ${t.colorPrimary} 15%, transparent) 0%, rgba(114, 46, 209, 0.18) 55%, rgba(19, 194, 194, 0.15) 100%)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {showCoverImg ? (
          <img
            src={cover!}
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
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              opacity: 0.85,
              userSelect: "none",
            }}
          >
            <AppstoreAddOutlined
              style={{ fontSize: 42, color: t.colorPrimary }}
            />
            <span
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: t.colorTextSecondary,
              }}
            >
              {categoryLabel[pkg.category] ?? pkg.category}
            </span>
          </div>
        )}
      </div>
      <div
        className="hero-body"
        style={{ display: "flex", gap: 14, alignItems: "flex-start" }}
      >
        <AppLogoAvatar
          src={logo}
          name={pkg.name}
          size={56}
          style={{
            marginTop: -32,
            border: `3px solid ${t.colorBgContainer}`,
            boxShadow: t.boxShadowTertiary,
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 className="hero-app-title">
            <Link className="ta-stretched-link" to={to}>
              {pkg.name}
            </Link>
          </h3>
          <div className="hero-app-sub">
            {pkg.author || "—"} ·{" "}
            <Tag
              icon={renderCategoryIcon(pkg.category)}
              {...tagColorProps(categoryColor?.[pkg.category], {
                marginRight: 0,
                borderRadius: t.borderRadius,
                fontSize: 11,
                padding: "0 8px",
                lineHeight: "18px",
              })}
            >
              {categoryLabel[pkg.category] ?? pkg.category}
            </Tag>
            {pkg.review_count > 0 && (
              <span style={{ marginLeft: 10, color: starColor, fontWeight: 500 }}>
                <StarFilled /> {pkg.avg_rating?.toFixed(1)}
              </span>
            )}
          </div>
          <Typography.Paragraph
            style={{
              margin: "10px 0 14px",
              color: t.colorTextSecondary,
              fontSize: 13,
              lineHeight: 1.5,
            }}
            ellipsis={{ rows: 3, tooltip: true }}
          >
            {pkg.description || tr("appsStore.noDescription")}
          </Typography.Paragraph>
          <Space className="card-action">
            {installed ? (
              <Tag
                icon={<CheckCircleOutlined />}
                {...tagColorProps("green", {
                  borderRadius: t.borderRadiusLG,
                  padding: "3px 10px",
                  marginRight: 0,
                })}
              >
                {tr("appsStore.installedTag")}
              </Tag>
            ) : (
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                loading={installing}
                aria-label={`${tr("appsStore.installBtn")}: ${pkg.name}`}
                style={{ position: "relative", zIndex: 1 }}
                onClick={onInstall}
              >
                {tr("appsStore.installBtn")}
              </Button>
            )}
            <Button
              type="text"
              onClick={onOpen}
              style={{ position: "relative", zIndex: 1 }}
            >
              {tr("appsStore.detailsBtn")} <ArrowRightOutlined />
            </Button>
          </Space>
        </div>
      </div>
    </article>
  );
}

/* ── Compact tile for popular / fresh sections and search results ───── */
function AppTile({
  pkg,
  to,
  installed,
  onInstall,
  installing,
  categoryLabel,
  categoryColor,
}: {
  pkg: AppPackageRead;
  to: string;
  installed: boolean;
  onInstall: () => void;
  installing: boolean;
  categoryLabel: Record<string, string>;
  categoryColor?: Record<string, string | undefined>;
}) {
  const { t: tr } = useTranslation();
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
            loading={installing}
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
