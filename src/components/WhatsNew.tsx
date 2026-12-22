import {
  CloseOutlined,
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  FilterOutlined,
  HistoryOutlined,
  PlusOutlined,
  ReloadOutlined,
  RocketOutlined,
  UpOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Skeleton,
  Space,
  Switch,
  Tag,
  theme as antdTheme,
  Tooltip,
  Typography,
} from "antd";
import type { Dayjs } from "dayjs";
import { createContext, useContext, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link, useLocation, useNavigate } from "react-router-dom";
import remarkGfm from "remark-gfm";

import {
  createReleaseNote,
  deleteReleaseNote,
  dismissAllReleaseNotes,
  dismissReleaseNote,
  getUnreadReleaseNotes,
  listReleaseNotes,
  updateReleaseNote,
} from "@/api/releaseNotes";
import { useAuthStore } from "@/store/auth";
import type { ReleaseNoteSummary } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

interface WhatsNewCtx {
  open: () => void;
  modalOpen: boolean;
}
const WhatsNewContext = createContext<WhatsNewCtx | null>(null);

export function useWhatsNew() {
  const ctx = useContext(WhatsNewContext);
  return ctx ?? { open: () => {}, modalOpen: false };
}

export function WhatsNewProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const value = useMemo(
    () => ({
      open: () => {
        setEverOpened(true);
        setOpen(true);
      },
      modalOpen: open,
    }),
    [open],
  );
  return (
    <WhatsNewContext.Provider value={value}>
      {children}
      {everOpened && <WhatsNewModal open={open} onClose={() => setOpen(false)} />}
    </WhatsNewContext.Provider>
  );
}

interface PlaqueProps {
  collapsed: boolean;
}

function formatReleasesCountLabel(count: number, isEn: boolean): string {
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

export function WhatsNewPlaque({ collapsed, quiet }: PlaqueProps & { quiet?: boolean }) {
  const { t } = useTranslation();
  const { open, modalOpen } = useWhatsNew();
  const location = useLocation();
  const { token } = antdTheme.useToken();
  const isAuthed = useAuthStore((s) => Boolean(s.token));
  const unreadQ = useQuery({
    queryKey: ["whats-new-unread"],
    queryFn: getUnreadReleaseNotes,
    enabled: isAuthed,
    staleTime: 30_000,
    refetchInterval: quiet ? false : 5 * 60_000,
  });
  const unread = unreadQ.data?.unread_count ?? 0;
  const isActive = modalOpen || location.pathname.startsWith("/whats");
  const baseBg = isActive
    ? "var(--ta-sidebar-active, #D42416)"
    : "rgba(255,255,255,0.04)";

  const plaqueLabel = t("whatsNew.plaqueLabel", { defaultValue: "Что нового?" });
  const tooltipText = t("whatsNew.plaqueTooltip", {
    defaultValue: "Что нового? (История версий)",
  });
  const ariaLabel =
    unread > 0
      ? t("whatsNew.plaqueAriaUnread", {
          count: unread,
          defaultValue: `Что нового? Непрочитанных версий: ${unread}`,
        })
      : tooltipText;

  return (
    <Tooltip title={collapsed ? tooltipText : ""} placement="right">
      <div style={{ padding: "0 12px 8px" }}>
        <button
          type="button"
          className="ta-shell-btn"
          onClick={open}
          aria-label={ariaLabel}
          aria-current={isActive ? "page" : undefined}
          style={{
            position: "relative",
            width: "100%",
            minHeight: 36,
            minWidth: 36,
            padding: collapsed ? "8px 0" : "8px 12px",
            borderRadius: 8,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "flex-start",
            gap: collapsed ? 0 : 10,
            background: baseBg,
            border: isActive
              ? `1px solid ${token.colorPrimary}`
              : "1px solid rgba(255,255,255,0.1)",
            color: isActive ? "#ffffff" : "#e4e4e7",
            fontWeight: isActive ? 600 : 400,
            fontSize: 13,
            textAlign: "left",
            transition: "background .15s, border-color .15s, color .15s",
          }}
          onMouseEnter={(e) => {
            if (!isActive) {
              e.currentTarget.style.background =
                "var(--ta-sidebar-hover, rgba(255,255,255,0.08))";
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = baseBg;
          }}
        >
          <RocketOutlined
            style={{
              fontSize: 16,
              color: isActive ? "#ffffff" : "#e4e4e7",
              flexShrink: 0,
            }}
          />
          {!collapsed && (
            <span
              style={{
                flex: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {plaqueLabel}
            </span>
          )}
          {unread > 0 &&
            (collapsed ? (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: 2,
                  right: 4,
                  minWidth: 16,
                  height: 16,
                  lineHeight: "16px",
                  padding: "0 4px",
                  borderRadius: 8,
                  fontSize: 10,
                  fontWeight: 700,
                  textAlign: "center",
                  background: isActive ? "#ffffff" : token.colorPrimary,
                  color: isActive ? token.colorPrimary : "#ffffff",
                  boxShadow: "0 0 0 2px var(--ta-sidebar-bg, #0B0B0B)",
                  pointerEvents: "none",
                }}
              >
                {unread > 99 ? "99+" : unread}
              </span>
            ) : (
              <Tag
                style={{
                  margin: 0,
                  fontSize: 11,
                  lineHeight: "18px",
                  padding: "0 7px",
                  borderRadius: 10,
                  flexShrink: 0,
                  background: isActive ? "#ffffff" : token.colorPrimary,
                  color: isActive ? token.colorPrimary : "#ffffff",
                  fontWeight: 700,
                  border: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {unread}
              </Tag>
            ))}
        </button>
      </div>
    </Tooltip>
  );
}

interface ReleaseNoteFormValues {
  version?: string;
  title: string;
  excerpt?: string;
  body_md: string;
  is_published?: boolean;
}

function WhatsNewModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<ReleaseNoteSummary | null>(null);
  const [form] = Form.useForm<ReleaseNoteFormValues>();
  const { token } = antdTheme.useToken();
  const user = useAuthStore((s) => s.user);
  const canManageReleases = Boolean(
    user?.is_superuser || user?.permissions?.includes("users.view"),
  );

  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const dateLocale = isEn ? "en-US" : "ru-RU";

  const params = useMemo(() => {
    const out: { date_from?: string; date_to?: string; include_drafts?: boolean } = {};
    if (canManageReleases) out.include_drafts = true;
    if (range) {
      const [from, to] = range;
      if (from) out.date_from = from.startOf("day").toISOString();
      if (to) out.date_to = to.endOf("day").toISOString();
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }, [range, canManageReleases]);

  const listQ = useQuery({
    queryKey: ["whats-new-list", params ?? "all"],
    queryFn: () => listReleaseNotes(params),
    enabled: open,
    refetchOnMount: "always",
    retry: 2,
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["whats-new-unread"] });
    qc.invalidateQueries({ queryKey: ["whats-new-list"] });
    qc.invalidateQueries({ queryKey: ["release-note"] });
  };

  const dismissM = useMutation({
    mutationFn: dismissReleaseNote,
    onSuccess: invalidateAll,
  });
  const dismissAllM = useMutation({
    mutationFn: dismissAllReleaseNotes,
    onSuccess: invalidateAll,
  });
  const saveM = useMutation({
    mutationFn: async (values: ReleaseNoteFormValues) => {
      if (editingNote) {
        return updateReleaseNote(editingNote.id, {
          title: values.title,
          excerpt: values.excerpt || null,
          body_md: values.body_md,
          is_published: values.is_published ?? true,
        });
      }
      return createReleaseNote({
        version: (values.version ?? "").trim(),
        title: values.title.trim(),
        excerpt: values.excerpt?.trim() || null,
        body_md: values.body_md,
        released_at: new Date().toISOString(),
        is_published: values.is_published ?? true,
      });
    },
    onSuccess: () => {
      notify.success(
        editingNote
          ? t("whatsNew.updatedSuccess", { defaultValue: "Запись версии обновлена" })
          : t("whatsNew.createdSuccess", {
              defaultValue: "Новая версия добавлена в историю",
            }),
      );
      setEditorOpen(false);
      setEditingNote(null);
      form.resetFields();
      invalidateAll();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("whatsNew.saveError", { defaultValue: "Не удалось сохранить версию" });
      notify.error(detail);
    },
  });
  const deleteM = useMutation({
    mutationFn: deleteReleaseNote,
    onSuccess: () => {
      notify.success(
        t("whatsNew.deletedSuccess", { defaultValue: "Запись версии удалена" }),
      );
      invalidateAll();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("whatsNew.deleteError", { defaultValue: "Не удалось удалить запись" });
      notify.error(detail);
    },
  });

  const notes = Array.isArray(listQ.data) ? listQ.data : [];
  const latestId = notes.find((n) => n.is_published)?.id ?? (notes[0]?.id ?? null);

  function openCreateEditor() {
    setEditingNote(null);
    form.resetFields();
    form.setFieldsValue({
      version: "",
      title: "",
      excerpt: "",
      body_md: t("whatsNew.bodyDefault", { defaultValue: "## Что нового\n\n- " }),
      is_published: true,
    });
    setEditorOpen(true);
  }

  function openEditEditor(note: ReleaseNoteSummary) {
    setEditingNote(note);
    form.setFieldsValue({
      version: note.version,
      title: note.title,
      excerpt: note.excerpt ?? "",
      body_md: note.body_md ?? "",
      is_published: note.is_published,
    });
    setEditorOpen(true);
  }

  return (
    <>
      <Modal
        open={open}
        onCancel={onClose}
        destroyOnHidden
        footer={null}
        width="min(1020px, 95vw)"
        style={{ top: 20 }}
        styles={{ body: { padding: 0 } }}
        title={
          <Space size={10} wrap>
            <RocketOutlined style={{ color: token.colorPrimary }} />
            <span>
              {t("whatsNew.modalTitle", {
                defaultValue: "Что нового — История версий",
              })}
            </span>
            {notes.length > 0 && (
              <Tag color="default" style={{ margin: 0, whiteSpace: "nowrap" }}>
                {formatReleasesCountLabel(notes.length, isEn)}
              </Tag>
            )}
          </Space>
        }
      >
        <style>{`
          .rn-body { line-height: 1.65; font-size: 13.5px; color: ${token.colorText}; }
          .rn-body h1, .rn-body h2, .rn-body h3 {
            font-weight: 600; letter-spacing: -0.2px; margin: 14px 0 6px;
            color: ${token.colorText};
          }
          .rn-body h1 { font-size: 17px; }
          .rn-body h2 { font-size: 15.5px; }
          .rn-body h3 { font-size: 14px; }
          .rn-body p { margin: 8px 0; color: ${token.colorText}; }
          .rn-body ul, .rn-body ol { padding-left: 22px; margin: 6px 0; }
          .rn-body li { margin: 4px 0; color: ${token.colorText}; }
          .rn-body code {
            background: ${token.colorFillTertiary};
            color: ${token.colorText};
            padding: 1px 5px; border-radius: 4px; font-size: 12px;
          }
          .rn-body pre {
            background: ${token.colorFillQuaternary};
            color: ${token.colorText};
            padding: 10px 12px; border-radius: 6px; overflow-x: auto;
          }
          .rn-body a { color: ${token.colorLink}; }
          .rn-body blockquote {
            border-left: 3px solid ${token.colorPrimary};
            color: ${token.colorTextSecondary};
            margin: 10px 0; padding: 2px 12px;
          }
          .rn-body strong { color: ${token.colorText}; }
        `}</style>

        <div style={{ padding: "12px 24px 18px", maxHeight: "84vh", overflowY: "auto" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
              marginBottom: 16,
            }}
          >
            <Space size={8} wrap>
              <FilterOutlined style={{ color: token.colorTextTertiary }} />
              <DatePicker.RangePicker
                size="small"
                style={{ minWidth: 260 }}
                value={range}
                onChange={(v) => setRange(v as [Dayjs | null, Dayjs | null] | null)}
                placeholder={[
                  t("whatsNew.dateFrom", { defaultValue: "Дата с" }),
                  t("whatsNew.dateTo", { defaultValue: "Дата по" }),
                ]}
                allowClear
                format="DD.MM.YYYY"
              />
              <Button
                size="small"
                icon={<HistoryOutlined />}
                onClick={() => {
                  onClose();
                  nav("/whats-new");
                }}
              >
                {t("whatsNew.openFullPage", {
                  defaultValue: "Открыть полную страницу истории",
                })}
              </Button>
            </Space>
            <Space size={6} wrap>
              {canManageReleases && (
                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={openCreateEditor}
                >
                  {t("whatsNew.addVersion", { defaultValue: "Добавить версию" })}
                </Button>
              )}
              <Button
                size="small"
                onClick={() => dismissAllM.mutate()}
                loading={dismissAllM.isPending}
                disabled={notes.length === 0 || notes.every((n) => n.dismissed)}
              >
                {t("whatsNew.markAllRead", {
                  defaultValue: "Отметить всё прочитанным",
                })}
              </Button>
            </Space>
          </div>

          {listQ.isLoading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : listQ.isError ? (
            <Alert
              type="error"
              showIcon
              title={t("whatsNew.loadErrorTitle", {
                defaultValue: "Не удалось загрузить историю версий",
              })}
              description={t("whatsNew.loadErrorDesc", {
                defaultValue: "Проверьте соединение с сервером и повторите попытку.",
              })}
              action={
                <Button size="small" icon={<ReloadOutlined />} onClick={() => listQ.refetch()}>
                  {t("whatsNew.retry", { defaultValue: "Повторить" })}
                </Button>
              }
            />
          ) : notes.length === 0 ? (
            <Empty
              description={
                range
                  ? t("whatsNew.emptyRange", {
                      defaultValue: "За выбранный период релизов не найдено",
                    })
                  : t("whatsNew.emptyAll", {
                      defaultValue: "История версий пока пуста",
                    })
              }
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            >
              {range && (
                <Button size="small" onClick={() => setRange(null)}>
                  {t("whatsNew.resetDates", {
                    defaultValue: "Сбросить фильтр по датам",
                  })}
                </Button>
              )}
            </Empty>
          ) : (
            <div>
              {notes.map((note, idx) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  dateLocale={dateLocale}
                  isLatest={note.id === latestId}
                  defaultExpanded={idx < 2}
                  canManage={canManageReleases}
                  onEdit={() => openEditEditor(note)}
                  onDelete={() => deleteM.mutate(note.id)}
                  onDismiss={() => dismissM.mutate(note.id)}
                  dismissing={dismissM.isPending && dismissM.variables === note.id}
                  onNavigate={onClose}
                />
              ))}
              <Alert
                type="info"
                showIcon={false}
                style={{ marginTop: 12, fontSize: 12 }}
                title={t("whatsNew.syncNotice", {
                  defaultValue:
                    "Отметки о прочтении хранятся на сервере и синхронизируются между устройствами.",
                })}
              />
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={editorOpen}
        destroyOnHidden
        onCancel={() => {
          setEditorOpen(false);
          setEditingNote(null);
        }}
        onOk={() => form.submit()}
        confirmLoading={saveM.isPending}
        okText={
          editingNote
            ? t("common.save", { defaultValue: "Сохранить" })
            : t("whatsNew.publish", { defaultValue: "Опубликовать" })
        }
        cancelText={t("common.cancel", { defaultValue: "Отмена" })}
        width={680}
        style={{ top: 20 }}
        styles={{
          body: {
            maxHeight: "calc(100vh - 210px)",
            overflowY: "auto",
            paddingRight: 4,
          },
        }}
        title={
          editingNote
            ? t("whatsNew.editorEditTitle", {
                version: editingNote.version,
                defaultValue: `Редактирование v${editingNote.version}`,
              })
            : t("whatsNew.editorCreateTitle", {
                defaultValue: "Новая запись в истории версий",
              })
        }
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveM.mutate(v)}>
          {!editingNote && (
            <Form.Item
              name="version"
              label={t("whatsNew.versionLabel", { defaultValue: "Номер версии (SemVer)" })}
              rules={[
                {
                  required: true,
                  message: t("whatsNew.versionRequired", {
                    defaultValue: "Укажите версию, например 0.14.0",
                  }),
                },
                {
                  pattern: /^\d+\.\d+\.\d+$/,
                  message: t("whatsNew.versionPattern", {
                    defaultValue: "Формат X.Y.Z (например, 0.14.0)",
                  }),
                },
              ]}
            >
              <Input placeholder="0.14.0" />
            </Form.Item>
          )}
          <Form.Item
            name="title"
            label={t("whatsNew.titleLabel", { defaultValue: "Заголовок релиза" })}
            rules={[
              {
                required: true,
                min: 3,
                message: t("whatsNew.titleRule", {
                  defaultValue: "Введите заголовок (минимум 3 символа)",
                }),
              },
            ]}
          >
            <Input
              placeholder={t("whatsNew.titlePlaceholder", {
                defaultValue: "Краткое название ключевых изменений релиза",
              })}
            />
          </Form.Item>
          <Form.Item
            name="excerpt"
            label={t("whatsNew.excerptLabel", {
              defaultValue: "Краткое резюме (подзаголовок)",
            })}
          >
            <Input.TextArea
              rows={2}
              placeholder={t("whatsNew.excerptPlaceholder", {
                defaultValue: "Одно-два предложения о главных возможностях релиза",
              })}
            />
          </Form.Item>
          <Form.Item
            name="body_md"
            label={t("whatsNew.bodyLabel", {
              defaultValue: "Полное описание изменений (Markdown)",
            })}
            rules={[
              {
                required: true,
                min: 10,
                message: t("whatsNew.bodyRule", {
                  defaultValue: "Опишите изменения релиза",
                }),
              },
            ]}
          >
            <Input.TextArea rows={6} style={{ fontFamily: "monospace", fontSize: 13 }} />
          </Form.Item>
          <Form.Item
            name="is_published"
            label={t("whatsNew.publishedLabel", { defaultValue: "Опубликовано" })}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

function NoteCard({
  note,
  dateLocale,
  isLatest,
  defaultExpanded,
  canManage,
  onEdit,
  onDelete,
  onDismiss,
  dismissing,
  onNavigate,
}: {
  note: ReleaseNoteSummary;
  dateLocale: string;
  isLatest: boolean;
  defaultExpanded: boolean;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onDismiss: () => void;
  dismissing: boolean;
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const tagProps = useTagColorProps();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const tagColor = isLatest ? "green" : "blue";

  const hasActions = canManage || !note.dismissed;

  return (
    <div
      style={{
        position: "relative",
        padding: "16px 20px",
        border: `1px solid ${isLatest ? token.colorPrimaryBorder : token.colorBorderSecondary}`,
        borderRadius: 12,
        marginBottom: 12,
        background: note.dismissed ? token.colorFillQuaternary : token.colorBgContainer,
        transition: "background .15s, border-color .15s",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 6,
        }}
      >
        <Space align="center" wrap style={{ minWidth: 0, flex: 1 }}>
          <Tag {...tagProps(tagColor)}>v{note.version}</Tag>
          {isLatest ? (
            <Tag {...tagProps("green", { fontSize: 11 })}>
              {t("whatsNew.tagLatest", { defaultValue: "актуальная" })}
            </Tag>
          ) : (
            <Tag {...tagProps("default", { fontSize: 11 })}>
              {t("whatsNew.tagArchive", { defaultValue: "архив релиза" })}
            </Tag>
          )}
          {!note.is_published && (
            <Tag {...tagProps("warning", { fontSize: 11 })}>
              {t("whatsNew.tagDraft", { defaultValue: "черновик" })}
            </Tag>
          )}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {new Date(note.released_at).toLocaleDateString(dateLocale, {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
          </Typography.Text>
          {!note.dismissed && (
            <Tag {...tagProps("processing", { fontSize: 11 })}>
              {t("whatsNew.tagNew", { defaultValue: "новое" })}
            </Tag>
          )}
        </Space>

        {/* A11Y-04: Always keep Edit / Delete / Dismiss buttons mounted in DOM for keyboard & touch users */}
        {hasActions && (
          <Space size={4} style={{ flexShrink: 0 }}>
            {canManage && (
              <>
                <Tooltip
                  title={t("whatsNew.editTooltip", {
                    defaultValue: "Редактировать описание версии",
                  })}
                >
                  <Button
                    size="small"
                    type="text"
                    icon={<EditOutlined />}
                    aria-label={t("whatsNew.editAria", {
                      version: note.version,
                      defaultValue: `Редактировать версию v${note.version}`,
                    })}
                    onClick={onEdit}
                    style={{ minWidth: 32, minHeight: 32 }}
                  />
                </Tooltip>
                <Popconfirm
                  title={t("whatsNew.deleteConfirm", {
                    version: note.version,
                    defaultValue: `Удалить версию v${note.version}?`,
                  })}
                  okText={t("common.delete", { defaultValue: "Удалить" })}
                  cancelText={t("common.cancel", { defaultValue: "Отмена" })}
                  okButtonProps={{ danger: true }}
                  onConfirm={onDelete}
                >
                  <Tooltip
                    title={t("whatsNew.deleteTooltip", {
                      defaultValue: "Удалить запись версии",
                    })}
                  >
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={t("whatsNew.deleteAria", {
                        version: note.version,
                        defaultValue: `Удалить версию v${note.version}`,
                      })}
                      style={{ minWidth: 32, minHeight: 32 }}
                    />
                  </Tooltip>
                </Popconfirm>
              </>
            )}
            {!note.dismissed && (
              <Tooltip
                title={t("whatsNew.dismissTooltip", {
                  defaultValue: "Отметить прочитанным",
                })}
              >
                <Button
                  size="small"
                  type="text"
                  icon={<CloseOutlined />}
                  loading={dismissing}
                  aria-label={t("whatsNew.dismissAria", {
                    version: note.version,
                    defaultValue: `Отметить версию v${note.version} прочитанной`,
                  })}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismiss();
                  }}
                  style={{ minWidth: 32, minHeight: 32 }}
                />
              </Tooltip>
            )}
          </Space>
        )}
      </div>

      <Link
        to={`/whatsnew/${encodeURIComponent(note.version)}`}
        onClick={onNavigate}
        style={{ display: "block", color: "inherit" }}
      >
        <Typography.Title level={4} style={{ margin: "2px 0 6px", fontSize: 17 }}>
          {note.title}
        </Typography.Title>
      </Link>

      {note.excerpt && (
        <Typography.Paragraph style={{ margin: 0, color: token.colorTextSecondary }}>
          {note.excerpt}
        </Typography.Paragraph>
      )}

      {note.body_md && (
        <div style={{ marginTop: 10 }}>
          {expanded && (
            <div
              className="rn-body"
              style={{
                paddingTop: 10,
                marginTop: 6,
                borderTop: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.body_md}</ReactMarkdown>
            </div>
          )}
          <Button
            type="link"
            size="small"
            icon={expanded ? <UpOutlined /> : <DownOutlined />}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            style={{ padding: "4px 0 0", height: "auto", minHeight: 32 }}
          >
            {expanded
              ? t("whatsNew.collapseDetails", { defaultValue: "Свернуть подробности" })
              : t("whatsNew.expandDetails", { defaultValue: "Показать список изменений" })}
          </Button>
        </div>
      )}
    </div>
  );
}
