import { CheckOutlined, HistoryOutlined, RocketOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Col,
  Row,
  Space,
  Tag,
  theme as antdTheme,
  Typography,
} from "antd";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router-dom";
import remarkGfm from "remark-gfm";

import {
  dismissAllReleaseNotes,
  dismissReleaseNote,
  getReleaseNote,
  listReleaseNotes,
} from "@/api/releaseNotes";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useTagColorProps } from "@/utils/tagColor";

/**
 * Full version history page (`/whats-new` and `/whatsnew/:version`) with a
 * chronological version sidebar on the left and the selected release's full
 * Markdown changelog on the right.
 */
function formatReleasesBadge(count: number, isEn: boolean): string {
  if (isEn) {
    return `${count} ${count === 1 ? "release" : "releases"}`;
  }
  const m10 = count % 10;
  const m100 = count % 100;
  if (m100 >= 11 && m100 <= 14) return `${count} релизов`;
  if (m10 === 1) return `${count} релиз`;
  if (m10 >= 2 && m10 <= 4) return `${count} релиза`;
  return `${count} релизов`;
}

export function WhatsNewPage() {
  const { t, i18n } = useTranslation();
  const { version } = useParams<{ version?: string }>();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { token } = antdTheme.useToken();
  const tagProps = useTagColorProps();

  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const dateLocale = isEn ? "en-US" : "ru-RU";

  const listQ = useQuery({
    queryKey: ["whats-new-list", "all"],
    queryFn: () => listReleaseNotes(),
    refetchOnMount: "always",
    staleTime: 30_000,
  });

  const notes = Array.isArray(listQ.data) ? listQ.data : [];
  const latestVersion = notes.length > 0 ? notes[0].version : null;
  const effectiveVersion = version ?? latestVersion ?? undefined;

  const q = useQuery({
    queryKey: ["release-note", effectiveVersion],
    queryFn: () => getReleaseNote(effectiveVersion!),
    enabled: Boolean(effectiveVersion),
  });

  const dismissM = useMutation({
    mutationFn: () => dismissReleaseNote(q.data!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["whats-new-unread"] });
      qc.invalidateQueries({ queryKey: ["whats-new-list"] });
      qc.invalidateQueries({ queryKey: ["release-note", effectiveVersion] });
    },
  });

  const dismissAllM = useMutation({
    mutationFn: dismissAllReleaseNotes,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["whats-new-unread"] });
      qc.invalidateQueries({ queryKey: ["whats-new-list"] });
      qc.invalidateQueries({ queryKey: ["release-note"] });
    },
  });

  const headerTitle = (
    <span>
      <HistoryOutlined style={{ marginRight: 8, color: token.colorPrimary }} />
      {t("whatsNew.pageTitle", { defaultValue: "История версий платформы" })}
    </span>
  );

  const headerSubtitle = t("whatsNew.pageSubtitle", {
    defaultValue: "Хронология выпусков, новых возможностей и улучшений",
  });

  if (listQ.isLoading || (Boolean(effectiveVersion) && q.isLoading)) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <PageHeader backTo="/dashboard" title={headerTitle} subtitle={headerSubtitle} />
        <Row gutter={[20, 20]}>
          <Col xs={24} md={8} lg={7}>
            <Card
              size="small"
              loading
              title={t("whatsNew.pageSidebarTitle", { defaultValue: "Выпуски" })}
            />
          </Col>
          <Col xs={24} md={16} lg={17}>
            <Card loading />
          </Col>
        </Row>
      </div>
    );
  }

  if (listQ.isError) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <PageHeader backTo="/dashboard" title={headerTitle} subtitle={headerSubtitle} />
        <QueryErrorAlert
          error={listQ.error}
          onRetry={() => listQ.refetch()}
          title={t("whatsNew.loadErrorTitle", {
            defaultValue: "Не удалось загрузить историю версий",
          })}
        />
      </div>
    );
  }

  if (!effectiveVersion || notes.length === 0) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <PageHeader backTo="/dashboard" title={headerTitle} subtitle={headerSubtitle} />
        <Card>
          <EmptyState
            icon={<RocketOutlined />}
            title={t("whatsNew.pageEmpty", {
              defaultValue: "Заметки о выпусках пока не опубликованы",
            })}
          />
        </Card>
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <PageHeader backTo="/dashboard" title={headerTitle} subtitle={headerSubtitle} />
        <Alert
          type="error"
          showIcon
          title={t("whatsNew.pageNotFoundTitle", { defaultValue: "Версия не найдена" })}
          description={t("whatsNew.pageNotFoundDesc", {
            defaultValue: "Запрошенная версия отсутствует в истории выпусков.",
          })}
          action={
            <Button onClick={() => nav("/whats-new")}>
              {t("whatsNew.pageGoLatest", { defaultValue: "К актуальной версии" })}
            </Button>
          }
        />
      </div>
    );
  }

  const note = q.data;
  const isLatest = latestVersion === null || latestVersion === note.version;

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto" }}>
      <PageHeader
        backTo="/dashboard"
        title={headerTitle}
        subtitle={headerSubtitle}
        badge={
          <Tag color="default" style={{ margin: 0, whiteSpace: "nowrap" }}>
            {formatReleasesBadge(notes.length, isEn)}
          </Tag>
        }
        actions={
          <Button
            icon={<CheckOutlined />}
            loading={dismissAllM.isPending}
            disabled={notes.every((n) => n.dismissed)}
            onClick={() => dismissAllM.mutate()}
          >
            {t("whatsNew.pageMarkAllRead", {
              defaultValue: "Отметить все прочитанными",
            })}
          </Button>
        }
      />

      <Row gutter={[20, 20]}>
        <Col xs={24} md={8} lg={7}>
          <Card
            size="small"
            title={t("whatsNew.pageSidebarTitle", { defaultValue: "Выпуски" })}
            styles={{
              body: { padding: 8, maxHeight: "calc(100vh - 210px)", overflowY: "auto" },
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {notes.map((item) => {
                const selected = item.version === note.version;
                const itemLatest = item.version === latestVersion;
                return (
                  <Link
                    key={item.id}
                    to={`/whatsnew/${encodeURIComponent(item.version)}`}
                    aria-current={selected ? "page" : undefined}
                    style={{
                      display: "block",
                      textDecoration: "none",
                      padding: "10px 12px",
                      borderRadius: 8,
                      border: `1px solid ${
                        selected ? token.colorPrimary : token.colorBorderSecondary
                      }`,
                      background: selected ? token.colorPrimaryBg : token.colorBgContainer,
                      transition: "border-color .15s, background .15s",
                    }}
                  >
                    <Space size={6} wrap style={{ marginBottom: 4 }}>
                      <Tag {...tagProps(itemLatest ? "green" : "blue", { margin: 0 })}>
                        v{item.version}
                      </Tag>
                      {itemLatest && (
                        <Tag {...tagProps("green", { fontSize: 10, margin: 0 })}>
                          {t("whatsNew.tagLatest", { defaultValue: "актуальная" })}
                        </Tag>
                      )}
                      {!item.dismissed && (
                        <Tag {...tagProps("processing", { fontSize: 10, margin: 0 })}>
                          {t("whatsNew.tagNew", { defaultValue: "новое" })}
                        </Tag>
                      )}
                    </Space>
                    <div
                      style={{
                        fontWeight: selected ? 600 : 500,
                        fontSize: 13,
                        color: token.colorText,
                        lineHeight: 1.35,
                      }}
                    >
                      {item.title}
                    </div>
                    <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
                      {new Date(item.released_at).toLocaleDateString(dateLocale, {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })}
                    </Typography.Text>
                  </Link>
                );
              })}
            </div>
          </Card>
        </Col>

        <Col xs={24} md={16} lg={17}>
          <Card>
            <Space align="center" style={{ marginBottom: 8 }} wrap>
              <RocketOutlined style={{ color: token.colorPrimary, fontSize: 18 }} />
              <Tag {...tagProps(isLatest ? "green" : "blue")}>v{note.version}</Tag>
              {isLatest ? (
                <Tag {...tagProps("green", { fontSize: 11 })}>
                  {t("whatsNew.pageTagLatest", { defaultValue: "актуальная версия" })}
                </Tag>
              ) : (
                <Tag {...tagProps("default", { fontSize: 11 })}>
                  {t("whatsNew.pageTagArchive", { defaultValue: "архивный выпуск" })}
                </Tag>
              )}
              <Typography.Text type="secondary">
                {new Date(note.released_at).toLocaleDateString(dateLocale, {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
              </Typography.Text>
              {!note.dismissed && (
                <Button
                  size="small"
                  loading={dismissM.isPending}
                  onClick={() => dismissM.mutate()}
                >
                  {t("whatsNew.dismissTooltip", {
                    defaultValue: "Отметить прочитанным",
                  })}
                </Button>
              )}
            </Space>

            <Typography.Title
              level={2}
              style={{ marginTop: 4, marginBottom: 12, letterSpacing: "-0.4px" }}
            >
              {note.title}
            </Typography.Title>

            {note.excerpt && (
              <Typography.Paragraph
                style={{
                  fontSize: 15,
                  color: token.colorTextSecondary,
                  marginBottom: 18,
                  paddingBottom: 14,
                  borderBottom: `1px solid ${token.colorBorderSecondary}`,
                }}
              >
                {note.excerpt}
              </Typography.Paragraph>
            )}

            <style>{`
              .rn-page-body { line-height: 1.7; font-size: 14.5px; color: ${token.colorText}; }
              .rn-page-body h1, .rn-page-body h2, .rn-page-body h3 {
                font-weight: 600; letter-spacing: -0.2px; margin: 22px 0 8px;
                color: ${token.colorText};
              }
              .rn-page-body h1 { font-size: 22px; }
              .rn-page-body h2 { font-size: 18px; }
              .rn-page-body h3 { font-size: 15px; }
              .rn-page-body p { margin: 10px 0; color: ${token.colorText}; }
              .rn-page-body ul, .rn-page-body ol { padding-left: 24px; }
              .rn-page-body li { margin: 5px 0; color: ${token.colorText}; }
              .rn-page-body code {
                background: ${token.colorFillAlter};
                border: 1px solid ${token.colorBorderSecondary};
                color: ${token.colorText};
                padding: 1px 5px; border-radius: 4px; font-size: 12.5px;
              }
              .rn-page-body pre {
                background: ${token.colorFillAlter};
                border: 1px solid ${token.colorBorderSecondary};
                color: ${token.colorText};
                padding: 12px 14px; border-radius: 6px; overflow-x: auto;
              }
              .rn-page-body pre code {
                background: transparent;
                border: 0;
                padding: 0;
              }
              .rn-page-body a { color: ${token.colorLink}; }
              .rn-page-body blockquote {
                border-left: 3px solid ${token.colorPrimary};
                color: ${token.colorTextSecondary};
                margin: 12px 0; padding: 2px 14px;
              }
              .rn-page-body strong { color: ${token.colorText}; }
            `}</style>
            <div className="rn-page-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.body_md}</ReactMarkdown>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
