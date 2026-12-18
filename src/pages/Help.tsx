import {
  ApiOutlined,
  AppstoreAddOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BookOutlined,
  BugOutlined,
  BulbOutlined,
  FileTextOutlined,
  FireOutlined,
  PlayCircleOutlined,
  QuestionCircleOutlined,
  RocketOutlined,
  SearchOutlined,
  SendOutlined,
  SettingOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Radio,
  Skeleton,
  Space,
  Typography,
  theme,
} from "antd";
import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import remarkGfm from "remark-gfm";

import {
  getHelpArticle,
  listHelpArticles,
  listHelpSections,
  popularHelpArticles,
  submitFeedback,
} from "@/api/help";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import type {
  FeedbackKind,
  HelpArticleSummary,
  HelpSectionInfo,
} from "@/types";
import { notify } from "@/utils/notify";

/** Map Help section keys (and legacy emojis) to crisp Ant Design vector icons. */
function renderSectionIcon(key?: string | null): React.ReactNode {
  switch (key) {
    case "getting_started":
      return <RocketOutlined />;
    case "runs":
      return <PlayCircleOutlined />;
    case "scenarios":
      return <FileTextOutlined />;
    case "apps":
      return <AppstoreAddOutlined />;
    case "admin":
      return <SettingOutlined />;
    case "api":
      return <ApiOutlined />;
    case "troubleshooting":
      return <ToolOutlined />;
    default:
      return <BookOutlined />;
  }
}

export function HelpPage() {
  const { slug } = useParams<{ slug?: string }>();
  if (slug) return <ArticleView slug={slug} />;
  return <HelpLanding />;
}

function HelpThemeStyles() {
  const { token } = theme.useToken();
  return (
    <style>{`
      .help-page { max-width: 1100px; margin: 0 auto; color: ${token.colorText}; }
      .help-hero {
        text-align: center;
        padding: 40px 24px 32px;
        background: linear-gradient(160deg, ${token.colorPrimaryBg} 0%, ${token.colorBgContainer} 85%);
        border-radius: 20px;
        border: 1px solid ${token.colorBorderSecondary};
        margin-bottom: 28px;
      }
      .help-hero h1 {
        font-size: 32px;
        font-weight: 600;
        letter-spacing: -0.6px;
        margin: 0 0 6px;
        color: ${token.colorText};
      }
      .help-hero p {
        color: ${token.colorTextSecondary};
        font-size: 15px;
        margin: 0 0 22px;
      }
      .help-search {
        max-width: 560px;
        margin: 0 auto;
      }
      .help-search .ant-input-affix-wrapper {
        border-radius: 999px !important;
        padding: 10px 18px;
        box-shadow: ${token.boxShadowTertiary};
      }

      .help-section-title {
        font-size: 20px;
        font-weight: 600;
        letter-spacing: -0.3px;
        margin: 32px 0 14px;
        display: flex;
        align-items: center;
        gap: 10px;
        color: ${token.colorText};
      }

      a.help-card {
        display: flex;
        flex-direction: column;
        text-decoration: none;
        border: 1px solid ${token.colorBorderSecondary};
        border-radius: 14px;
        padding: 18px;
        background: ${token.colorBgContainer};
        color: ${token.colorText};
        cursor: pointer;
        transition: border-color .18s ease, transform .18s ease, box-shadow .18s ease;
        height: 100%;
      }
      a.help-card:hover {
        border-color: ${token.colorPrimary};
        transform: translateY(-2px);
        box-shadow: ${token.boxShadowSecondary};
        color: ${token.colorText};
      }
      a.help-card:focus-visible {
        outline: 2px solid ${token.colorPrimary};
        outline-offset: 2px;
        border-color: ${token.colorPrimary};
      }
      .help-card .article-title {
        font-size: 15px;
        font-weight: 600;
        margin: 0 0 6px;
        color: ${token.colorText};
      }
      .help-card .article-excerpt {
        color: ${token.colorTextSecondary};
        font-size: 13px;
        line-height: 1.5;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .help-card .article-meta {
        margin-top: auto;
        padding-top: 10px;
        font-size: 11.5px;
        color: ${token.colorTextTertiary};
      }

      button.help-section-card {
        width: 100%;
        text-align: left;
        font-family: inherit;
        border: 1px solid ${token.colorBorderSecondary};
        border-radius: 14px;
        padding: 22px;
        background: ${token.colorBgContainer};
        color: ${token.colorText};
        cursor: pointer;
        transition: border-color .18s ease, background .18s ease, transform .18s ease;
      }
      button.help-section-card:hover {
        border-color: ${token.colorPrimary};
        background: ${token.colorPrimaryBg};
        transform: translateY(-1px);
      }
      button.help-section-card:focus-visible {
        outline: 2px solid ${token.colorPrimary};
        outline-offset: 2px;
        border-color: ${token.colorPrimary};
      }
      .help-section-card .sec-icon {
        width: 40px;
        height: 40px;
        border-radius: 10px;
        background: ${token.colorPrimaryBg};
        color: ${token.colorPrimary};
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        margin-bottom: 12px;
      }
      .help-section-card .sec-title {
        font-size: 17px;
        font-weight: 600;
        margin: 0 0 4px;
        letter-spacing: -0.2px;
        color: ${token.colorText};
      }
      .help-section-card .sec-count {
        color: ${token.colorTextSecondary};
        font-size: 12.5px;
      }

      .cta-feedback {
        margin-top: 40px;
        padding: 28px 30px;
        background: ${token.colorFillAlter};
        border-radius: 16px;
        border: 1px solid ${token.colorBorderSecondary};
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
        flex-wrap: wrap;
      }
      .cta-feedback h3 {
        font-size: 18px;
        font-weight: 600;
        margin: 0 0 4px;
        color: ${token.colorText};
      }
      .cta-feedback p {
        color: ${token.colorTextSecondary};
        margin: 0;
        font-size: 13px;
      }

      .row-grid-3 { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
      .row-grid-4 { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }

      .help-article { max-width: 760px; margin: 0 auto; padding: 0 4px; color: ${token.colorText}; }
      .help-article h1 {
        font-size: 28px;
        font-weight: 600;
        margin: 12px 0 10px;
        letter-spacing: -0.4px;
        color: ${token.colorText};
      }
      .help-article .article-meta {
        color: ${token.colorTextTertiary};
        font-size: 13px;
        margin-bottom: 24px;
      }
      .help-article .md { color: ${token.colorText}; }
      .help-article .md h1, .help-article .md h2, .help-article .md h3 {
        font-weight: 600;
        letter-spacing: -0.2px;
        margin: 22px 0 8px;
        color: ${token.colorText};
      }
      .help-article .md h1 { font-size: 22px; }
      .help-article .md h2 { font-size: 18px; }
      .help-article .md h3 { font-size: 15px; color: ${token.colorTextSecondary}; }
      .help-article .md p { line-height: 1.7; margin: 10px 0; color: ${token.colorText}; }
      .help-article .md ul, .help-article .md ol { line-height: 1.7; padding-left: 24px; color: ${token.colorText}; }
      .help-article .md li { margin: 4px 0; }
      .help-article .md code {
        background: ${token.colorFillAlter};
        border: 1px solid ${token.colorBorderSecondary};
        padding: 1px 6px;
        border-radius: 4px;
        font-size: 12.5px;
        color: ${token.colorPrimary};
      }
      .help-article .md pre {
        background: ${token.colorFillAlter};
        border: 1px solid ${token.colorBorderSecondary};
        color: ${token.colorText};
        padding: 14px 16px;
        border-radius: 8px;
        overflow-x: auto;
        font-size: 12.5px;
        line-height: 1.55;
      }
      .help-article .md pre code {
        background: transparent;
        border: 0;
        padding: 0;
        color: inherit;
      }
      .help-article .md a { color: ${token.colorLink}; }
      .help-article .md blockquote {
        border-left: 3px solid ${token.colorPrimary};
        padding-left: 12px;
        color: ${token.colorTextSecondary};
        margin: 10px 0;
      }
      .help-article .md table {
        width: 100%;
        border-collapse: collapse;
        margin: 14px 0;
      }
      .help-article .md th, .help-article .md td {
        border: 1px solid ${token.colorBorderSecondary};
        padding: 8px 12px;
        text-align: left;
      }
      .help-article .md th {
        background: ${token.colorFillAlter};
      }
    `}</style>
  );
}

// ═══ Landing ═══════════════════════════════════════════════════════════════

function HelpLanding() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedSectionKey = searchParams.get("section");
  const q = searchParams.get("q") ?? "";
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const { token } = theme.useToken();

  const setQ = (next: string) => {
    setSearchParams(
      (prev) => {
        const copy = new URLSearchParams(prev);
        if (!next) copy.delete("q");
        else copy.set("q", next);
        return copy;
      },
      { replace: true },
    );
  };

  const setSection = (secKey: string | null) => {
    setSearchParams((prev) => {
      const copy = new URLSearchParams(prev);
      if (!secKey) copy.delete("section");
      else copy.set("section", secKey);
      return copy;
    });
  };

  const sectionsQ = useQuery({
    queryKey: ["help-sections"],
    queryFn: listHelpSections,
    staleTime: 10 * 60 * 1000,
  });
  const articlesQ = useQuery({
    queryKey: ["help-articles", "all"],
    queryFn: () => listHelpArticles(),
    staleTime: 5 * 60 * 1000,
  });
  const popularQ = useQuery({
    queryKey: ["help-popular"],
    queryFn: () => popularHelpArticles(6),
    staleTime: 5 * 60 * 1000,
  });

  const resolveSectionLabel = (key: string, fallback?: string) => {
    const i18nKey = `help.sections.${key}`;
    if (isEn && i18n.exists(i18nKey)) return t(i18nKey);
    return fallback || t(i18nKey, { defaultValue: key });
  };

  const formatArticlesCount = (count: number) =>
    isEn
      ? `${count} ${count === 1 ? "article" : "articles"}`
      : `${count} ${pluralRu(count, ["статья", "статьи", "статей"])}`;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return (articlesQ.data ?? []).filter((a) => {
      if (selectedSectionKey && a.section !== selectedSectionKey) return false;
      return (
        a.title.toLowerCase().includes(needle) ||
        (a.excerpt ?? "").toLowerCase().includes(needle)
      );
    });
  }, [q, articlesQ.data, selectedSectionKey]);

  const bySection = useMemo(() => {
    const m = new Map<string, HelpArticleSummary[]>();
    for (const a of articlesQ.data ?? []) {
      if (!m.has(a.section)) m.set(a.section, []);
      m.get(a.section)!.push(a);
    }
    return m;
  }, [articlesQ.data]);

  const selectedSectionInfo = useMemo(
    () =>
      (sectionsQ.data ?? []).find((s) => s.key === selectedSectionKey) ?? null,
    [sectionsQ.data, selectedSectionKey],
  );
  const selectedSectionArticles = selectedSectionKey
    ? (bySection.get(selectedSectionKey) ?? [])
    : [];

  const isLoading = articlesQ.isLoading || sectionsQ.isLoading;
  const loadError = articlesQ.error || sectionsQ.error;

  const selectedSectionLabel = selectedSectionKey
    ? resolveSectionLabel(selectedSectionKey, selectedSectionInfo?.label)
    : null;

  return (
    <>
      <HelpThemeStyles />

      <div className="help-page">
        <div className="help-hero">
          <h1>{t("help.heroTitle")}</h1>
          <p>{t("help.heroSubtitle")}</p>
          <div className="help-search">
            <Input
              size="large"
              prefix={
                <SearchOutlined style={{ color: token.colorTextTertiary }} />
              }
              aria-label={t("help.searchAriaLabel")}
              placeholder={
                selectedSectionLabel
                  ? t("help.searchInSectionPlaceholder", {
                      section: selectedSectionLabel,
                    })
                  : t("help.searchPlaceholder")
              }
              value={q}
              onChange={(e) => setQ(e.target.value)}
              allowClear
            />
          </div>
        </div>

        {selectedSectionKey && (
          <div style={{ marginBottom: 16 }}>
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => setSection(null)}
            >
              {t("help.allSections")}
            </Button>
          </div>
        )}

        {/* Articles container ABOVE .cta-feedback — eliminates 600px CLS jump! */}
        <div style={{ minHeight: isLoading ? 360 : undefined }}>
          {isLoading ? (
            <div>
              <Skeleton
                active
                title={{ width: 220 }}
                paragraph={{ rows: 1 }}
                style={{ marginBottom: 16 }}
              />
              <div className="row-grid-3">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <Card key={idx} loading size="small" />
                ))}
              </div>
            </div>
          ) : loadError ? (
            <QueryErrorAlert
              error={loadError}
              onRetry={() => {
                void articlesQ.refetch();
                void sectionsQ.refetch();
                void popularQ.refetch();
              }}
            />
          ) : q.trim() ? (
            <SearchResults
              articles={filtered}
              query={q}
              onClearSearch={() => setQ("")}
              onOpenFeedback={() => setFeedbackOpen(true)}
            />
          ) : selectedSectionKey ? (
            <section>
              <h2 className="help-section-title" style={{ marginTop: 8 }}>
                <span style={{ color: token.colorPrimary }}>
                  {renderSectionIcon(selectedSectionKey)}
                </span>
                <span>{selectedSectionLabel}</span>
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 14, fontWeight: 400 }}
                >
                  ({formatArticlesCount(selectedSectionArticles.length)})
                </Typography.Text>
              </h2>
              {selectedSectionArticles.length === 0 ? (
                <EmptyState
                  icon={renderSectionIcon(selectedSectionKey)}
                  title={t("help.noArticlesInSection")}
                />
              ) : (
                <div className="row-grid-3">
                  {selectedSectionArticles.map((a) => (
                    <ArticleCard key={a.id} article={a} />
                  ))}
                </div>
              )}
            </section>
          ) : (
            <>
              {(popularQ.data?.length ?? 0) > 0 && (
                <section>
                  <h2 className="help-section-title">
                    <FireOutlined style={{ color: token.colorPrimary }} />{" "}
                    {t("help.popularTitle")}
                  </h2>
                  <div className="row-grid-3">
                    {(popularQ.data ?? []).map((a) => (
                      <ArticleCard key={a.id} article={a} />
                    ))}
                  </div>
                </section>
              )}

              {(sectionsQ.data?.length ?? 0) > 0 && (
                <section>
                  <h2 className="help-section-title">
                    {t("help.sectionsTitle")}
                  </h2>
                  <div className="row-grid-4">
                    {(sectionsQ.data ?? []).map((s: HelpSectionInfo) => {
                      const count = bySection.get(s.key)?.length ?? 0;
                      const secLabel = resolveSectionLabel(s.key, s.label);
                      return (
                        <button
                          type="button"
                          key={s.key}
                          className="help-section-card"
                          onClick={() => setSection(s.key)}
                        >
                          <div className="sec-icon" aria-hidden="true">
                            {renderSectionIcon(s.key)}
                          </div>
                          <h3 className="sec-title">{secLabel}</h3>
                          <div className="sec-count">
                            {count > 0
                              ? formatArticlesCount(count)
                              : t("help.noArticlesCount")}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {(sectionsQ.data ?? []).map((s: HelpSectionInfo) => {
                const list = bySection.get(s.key) ?? [];
                if (list.length === 0) return null;
                const secLabel = resolveSectionLabel(s.key, s.label);
                return (
                  <section key={s.key}>
                    <h2 className="help-section-title">
                      <span style={{ color: token.colorPrimary }}>
                        {renderSectionIcon(s.key)}
                      </span>
                      <span>{secLabel}</span>
                    </h2>
                    <div className="row-grid-3">
                      {list.map((a) => (
                        <ArticleCard key={a.id} article={a} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </>
          )}
        </div>

        <div className="cta-feedback">
          <div>
            <h3>
              <BulbOutlined
                style={{ color: token.colorPrimary, marginRight: 8 }}
              />
              {t("help.ctaTitle")}
            </h3>
            <p>{t("help.ctaDesc")}</p>
          </div>
          <Space>
            <Button
              type="primary"
              icon={<SendOutlined />}
              size="large"
              onClick={() => setFeedbackOpen(true)}
            >
              {t("help.ctaButton")}
            </Button>
          </Space>
        </div>
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />
    </>
  );
}

function SearchResults({
  articles,
  query,
  onClearSearch,
  onOpenFeedback,
}: {
  articles: HelpArticleSummary[];
  query: string;
  onClearSearch: () => void;
  onOpenFeedback: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const foundCountLabel = isEn
    ? `(${articles.length} ${articles.length === 1 ? "article" : "articles"})`
    : `(${articles.length} ${pluralRu(articles.length, ["статья", "статьи", "статей"])})`;

  if (articles.length === 0) {
    return (
      <EmptyState
        icon={<SearchOutlined />}
        title={t("help.searchEmptyTitle", { query })}
        description={t("help.searchEmptyDesc")}
        primaryAction={
          <Button onClick={onClearSearch}>{t("help.resetSearch")}</Button>
        }
        secondaryAction={
          <Button
            type="primary"
            ghost
            icon={<SendOutlined />}
            onClick={onOpenFeedback}
          >
            {t("help.ctaButton")}
          </Button>
        }
      />
    );
  }
  return (
    <section>
      <h2 className="help-section-title">
        {t("help.searchResultsTitle")}{" "}
        <Typography.Text
          type="secondary"
          style={{ fontSize: 14, fontWeight: 400 }}
        >
          {foundCountLabel}
        </Typography.Text>
      </h2>
      <div className="row-grid-3">
        {articles.map((a) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </section>
  );
}

function ArticleCard({ article }: { article: HelpArticleSummary }) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const { token } = theme.useToken();

  const viewsWord = (n: number) =>
    isEn
      ? n === 1
        ? "view"
        : "views"
      : pluralRu(n, ["просмотр", "просмотра", "просмотров"]);

  return (
    <Link to={`/help/${article.slug}`} className="help-card">
      <h4 className="article-title">{article.title}</h4>
      <div className="article-excerpt">{article.excerpt ?? ""}</div>
      <div className="article-meta">
        {article.views_28d > 0 && (
          <span>
            <FireOutlined style={{ color: token.colorPrimary }} />{" "}
            {article.views_28d} {viewsWord(article.views_28d)}{" "}
            {t("help.viewsMonth")}
          </span>
        )}
      </div>
    </Link>
  );
}

// ═══ Single article ════════════════════════════════════════════════════════

function ArticleView({ slug }: { slug: string }) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const dateLocale = isEn ? "en-US" : "ru-RU";
  const nav = useNavigate();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const { token } = theme.useToken();

  const articleQ = useQuery({
    queryKey: ["help-article", slug],
    queryFn: () => getHelpArticle(slug),
  });
  const sectionsQ = useQuery({
    queryKey: ["help-sections"],
    queryFn: listHelpSections,
    staleTime: 10 * 60 * 1000,
  });

  if (articleQ.isLoading) {
    return (
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <Card loading style={{ minHeight: 360 }} />
      </div>
    );
  }
  if (articleQ.isError || !articleQ.data) {
    return (
      <Alert
        type="error"
        showIcon
        title={t("help.articleNotFoundTitle")}
        description={t("help.articleNotFoundDesc")}
        action={
          <Button icon={<ArrowLeftOutlined />} onClick={() => nav("/help")}>
            {t("help.backToHelp")}
          </Button>
        }
      />
    );
  }

  const a = articleQ.data;
  const sectionInfo = (sectionsQ.data ?? []).find((s) => s.key === a.section);
  const sectionKey = `help.sections.${a.section}`;
  const sectionLabel =
    isEn && i18n.exists(sectionKey)
      ? t(sectionKey)
      : sectionInfo?.label || t(sectionKey, { defaultValue: t("nav.help") });

  const viewsWord = (n: number) =>
    isEn
      ? n === 1
        ? "view"
        : "views"
      : pluralRu(n, ["просмотр", "просмотра", "просмотров"]);

  return (
    <>
      <HelpThemeStyles />

      <div className="help-article">
        <Space style={{ marginBottom: 12 }} wrap>
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={() => nav("/help")}
            style={{ padding: "4px 8px" }}
          >
            {t("help.allSections")}
          </Button>
          {a.section && (
            <Button
              type="link"
              size="small"
              icon={renderSectionIcon(a.section)}
              onClick={() =>
                nav(`/help?section=${encodeURIComponent(a.section)}`)
              }
            >
              {sectionLabel}
            </Button>
          )}
        </Space>
        <h1>{a.title}</h1>
        <div className="article-meta">
          {a.views_28d > 0 && (
            <>
              <FireOutlined style={{ color: token.colorPrimary }} />{" "}
              {a.views_28d} {viewsWord(a.views_28d)} {t("help.viewsMonth")} ·{" "}
            </>
          )}
          {t("help.updatedOn", {
            date: new Date(a.updated_at ?? a.created_at).toLocaleDateString(
              dateLocale,
            ),
          })}
        </div>
        <div className="md">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{a.body_md}</ReactMarkdown>
        </div>

        <div className="cta-feedback" style={{ marginTop: 48 }}>
          <div>
            <h3>
              <QuestionCircleOutlined
                style={{ color: token.colorPrimary, marginRight: 8 }}
              />
              {t("help.articleHelpfulTitle")}
            </h3>
            <p>{t("help.articleHelpfulDesc")}</p>
          </div>
          <Space wrap>
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={() => setFeedbackOpen(true)}
            >
              {t("help.ctaButton")}
            </Button>
            <Button onClick={() => nav("/help")}>
              {t("help.otherArticlesBtn")} <ArrowRightOutlined />
            </Button>
          </Space>
        </div>
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        context={{ article_slug: slug, url: window.location.pathname }}
      />
    </>
  );
}

// ═══ Feedback modal ════════════════════════════════════════════════════════

function FeedbackModal({
  open,
  onClose,
  context,
}: {
  open: boolean;
  onClose: () => void;
  context?: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<{
    kind: FeedbackKind;
    subject: string;
    body: string;
  }>();
  const qc = useQueryClient();
  const { token } = theme.useToken();

  const m = useMutation({
    mutationFn: (values: {
      kind: FeedbackKind;
      subject: string;
      body: string;
    }) => submitFeedback({ ...values, context }),
    onSuccess: () => {
      notify.success(t("help.feedbackSentToast"));
      form.resetFields();
      onClose();
      qc.invalidateQueries({ queryKey: ["feedback-inbox"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("help.feedbackSendFailed");
      notify.error(detail);
    },
  });

  return (
    <Modal
      title={
        <>
          <BugOutlined style={{ color: token.colorPrimary, marginRight: 8 }} />
          {t("help.feedbackModalTitle")}
        </>
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t("common.submit")}
      cancelText={t("common.cancel")}
      confirmLoading={m.isPending}
      width={560}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ kind: "question" }}
        onFinish={(v) => m.mutate(v)}
      >
        <Form.Item name="kind" label={t("help.feedbackKindLabel")}>
          <Radio.Group>
            <Radio.Button value="bug">
              {t("help.feedbackKinds.bug")}
            </Radio.Button>
            <Radio.Button value="question">
              {t("help.feedbackKinds.question")}
            </Radio.Button>
            <Radio.Button value="proposal">
              {t("help.feedbackKinds.proposal")}
            </Radio.Button>
            <Radio.Button value="other">
              {t("help.feedbackKinds.other")}
            </Radio.Button>
          </Radio.Group>
        </Form.Item>
        <Form.Item
          name="subject"
          label={t("help.feedbackSubjectLabel")}
          rules={[
            { required: true, message: t("help.feedbackSubjectRequired") },
            { min: 3, max: 300, message: t("help.feedbackSubjectRequired") },
          ]}
        >
          <Input
            autoFocus
            placeholder={t("help.feedbackSubjectPlaceholder")}
          />
        </Form.Item>
        <Form.Item
          name="body"
          label={t("help.feedbackBodyLabel")}
          rules={[
            { required: true, message: t("help.feedbackBodyRequired") },
            { min: 5, message: t("help.feedbackBodyRequired") },
          ]}
        >
          <Input.TextArea
            rows={6}
            placeholder={t("help.feedbackBodyPlaceholder")}
          />
        </Form.Item>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t("help.feedbackNote")}
        </Typography.Text>
      </Form>
    </Modal>
  );
}

// ═══ Helpers ═══════════════════════════════════════════════════════════════

function pluralRu(n: number, forms: [string, string, string]): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m100 >= 11 && m100 <= 14) return forms[2];
  if (m10 === 1) return forms[0];
  if (m10 >= 2 && m10 <= 4) return forms[1];
  return forms[2];
}
