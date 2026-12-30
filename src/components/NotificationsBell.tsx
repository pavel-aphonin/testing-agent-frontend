import "./record-dialog.css";
import { BellOutlined, CheckOutlined, MailOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Dropdown,
  Modal,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { listNotificationTypes } from "@/api/notificationTypes";
import {
  acceptInvitation,
  declineInvitation,
  listNotifications,
  markAllRead,
  markRead,
  unreadCount,
} from "@/api/notifications";
import { EmptyState } from "@/components/EmptyState";
import { EN_NOTIFICATION_TYPE_OVERLAY } from "@/hooks/useSystemDictionaries";
import { useAuthStore } from "@/store/auth";
import type { NotificationRead, NotificationTypeRead } from "@/types";
import { resolveDynamicIcon } from "@/utils/dynamicIcons";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const CYRILLIC_RE = /[А-Яа-яЁё]/;

function renderNotificationIcon(
  iconName?: string | null,
  color?: string | null,
  isInvite?: boolean,
) {
  const fallback = isInvite ? MailOutlined : BellOutlined;
  const IconComp = iconName ? resolveDynamicIcon(iconName, fallback) : fallback;
  return <IconComp style={{ color: color || undefined, fontSize: 15 }} />;
}

function formatRelativeNotificationTime(
  isoDate: string | null | undefined,
  isEn: boolean,
  t: ReturnType<typeof useTranslation>["t"],
): { short: string; full: string } | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  const locale = isEn ? "en-US" : "ru-RU";
  const full = d.toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const diffMs = Date.now() - d.getTime();
  if (diffMs >= 0) {
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) {
      return {
        short: t("notifications.justNow", {
          defaultValue: isEn ? "just now" : "только что",
        }),
        full,
      };
    }
    if (mins < 60) {
      return {
        short: t("notifications.minsAgo", {
          count: mins,
          defaultValue: isEn ? `${mins}m ago` : `${mins} мин назад`,
        }),
        full,
      };
    }
    const hours = Math.floor(mins / 60);
    if (hours < 24) {
      return {
        short: t("notifications.hoursAgo", {
          count: hours,
          defaultValue: isEn ? `${hours}h ago` : `${hours} ч назад`,
        }),
        full,
      };
    }
    const days = Math.floor(hours / 24);
    if (days < 7) {
      return {
        short: t("notifications.daysAgo", {
          count: days,
          defaultValue: isEn ? `${days}d ago` : `${days} дн. назад`,
        }),
        full,
      };
    }
  }

  const sameYear = d.getFullYear() === new Date().getFullYear();
  const short = d.toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
  });
  return { short, full };
}

function resolveNotificationTypeLabel(
  typeCode: string,
  dictType: NotificationTypeRead | undefined,
  isEn: boolean,
): string | null {
  if (isEn) {
    const overlay = EN_NOTIFICATION_TYPE_OVERLAY[typeCode];
    if (overlay && (!dictType || dictType.is_system !== false || CYRILLIC_RE.test(dictType.name))) {
      return overlay.name;
    }
  }
  return dictType?.name ?? (isEn ? EN_NOTIFICATION_TYPE_OVERLAY[typeCode]?.name ?? null : null);
}

/** Bell icon in the top-right with unread badge + accessible dropdown list of recent notifications. */
export function NotificationsBell({ quiet = false }: { quiet?: boolean }) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru")
    .toLowerCase()
    .startsWith("en");
  const token = useAuthStore((s) => s.token);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { token: themeToken } = theme.useToken();
  const [declineId,setDeclineId]=useState<string|null>(null);
  const [open, setOpen] = useState(false);
  const [showRead, setShowRead] = useState(false);

  const countQ = useQuery({
    queryKey: ["notif-unread-count"],
    queryFn: unreadCount,
    enabled: Boolean(token),
    refetchInterval: quiet ? false : 15_000,
  });

  const listQ = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listNotifications(false),
    enabled: Boolean(token) && (!quiet || open),
    staleTime: 10_000,
  });

  const notifTypesQ = useQuery({
    queryKey: ["notification-types"],
    queryFn: listNotificationTypes,
    enabled: Boolean(token),
    staleTime: 60_000,
    retry: false,
  });

  const notifTypeByCode = useMemo(() => {
    const m = new Map<string, NotificationTypeRead>();
    for (const nt of notifTypesQ.data ?? []) {
      if (!nt.is_group && nt.code) m.set(nt.code, nt);
    }
    return m;
  }, [notifTypesQ.data]);

  const markReadM = useMutation({
    mutationFn: markRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notif-unread-count"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("notifications.markReadError", {
          defaultValue: "Не удалось обновить статус уведомления",
        });
      notify.error(detail);
    },
  });

  const markAllM = useMutation({
    mutationFn: markAllRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notif-unread-count"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("notifications.markAllError", {
          defaultValue: "Не удалось отметить уведомления прочитанными",
        });
      notify.error(detail);
    },
  });

  const acceptM = useMutation({
    mutationFn: acceptInvitation,
    onSuccess: () => {
      notify.success(
        t("notifications.inviteAccepted", { defaultValue: "Приглашение принято" }),
      );
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notif-unread-count"] });
      qc.invalidateQueries({ queryKey: ["my-workspaces"] });
      qc.invalidateQueries({ queryKey: ["pending-invitations"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("notifications.actionError", { defaultValue: "Ошибка" });
      notify.error(detail);
    },
  });

  const declineM = useMutation({
    mutationFn: declineInvitation,
    onSuccess: () => {
      setDeclineId(null);
      qc.invalidateQueries({ queryKey: ["pending-invitations"] });
      notify.info(
        t("notifications.inviteDeclined", { defaultValue: "Приглашение отклонено" }),
      );
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["notif-unread-count"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        t("notifications.actionError", { defaultValue: "Ошибка" });
      notify.error(detail);
    },
  });

  const count = countQ.data?.count ?? 0;
  const allItems = listQ.data ?? [];
  const unread = allItems.filter(n => !n.is_read || n.type === "workspace_invite");
  const items = showRead ? allItems : unread;

  const handleSelectNotification = (n: NotificationRead) => {
    if (!n.is_read) {
      markReadM.mutate(n.id);
    }
    if (n.type === "workspace_invite") return;
    if (n.action_url) {
      setOpen(false);
      if (/^https?:\/\//i.test(n.action_url)) {
        window.open(n.action_url, "_blank", "noopener,noreferrer");
      } else {
        navigate(n.action_url);
      }
    }
  };

  const titleLabel = t("notifications.title", { defaultValue: "Уведомления" });
  const bellAriaLabel =
    count > 0
      ? t("notifications.bellAriaCount", {
          count,
          defaultValue: `Уведомления (непрочитанных: ${count})`,
        })
      : t("notifications.bellAria", { defaultValue: "Уведомления" });

  const dropdownContent = (
    <div
      style={{
        background: themeToken.colorBgElevated,
        boxShadow: themeToken.boxShadowSecondary,
        border: `1px solid ${themeToken.colorBorderSecondary}`,
        borderRadius: themeToken.borderRadiusLG,
        width: "min(450px, calc(100vw - 24px))",
        minHeight: "min(252px, 54dvh)",
        maxHeight: "min(480px, 75dvh)",
        overflow: "auto",
      }}
    >
      <div
        style={{
          padding: "10px 16px",
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Typography.Text strong>{titleLabel}</Typography.Text>
        {count > 0 && (
          <Button
            size="small"
            type="link"
            loading={markAllM.isPending}
            onClick={() => markAllM.mutate()}
          >
            {t("notifications.markAllRead", { defaultValue: "Прочитать всё" })}
          </Button>
        )}
      </div>

      {listQ.isPending ? (
        <div role="status" style={{ padding: 24 }}>{t("common.loading")}</div>
      ) : listQ.isError ? (
        <div role="alert" style={{ padding: 24 }}>
          {isEn ? "Could not load notifications." : "Не удалось загрузить уведомления."}
          <Button type="link" onClick={() => listQ.refetch()}>{isEn ? "Retry" : "Повторить"}</Button>
        </div>
      ) : items.length === 0 ? (
        <div style={{ padding: "16px 12px" }}>
          <EmptyState
            compact
            icon={<BellOutlined />}
            title={isEn ? "No new notifications" : "Новых уведомлений нет"}
            description={isEn ? "Events and invitations will appear here." : "Здесь появятся события и приглашения."}
          />
        </div>
      ) : (
        <div role="list" aria-label={titleLabel}>
          {items.map((n, index) => {
            const invId = (n.payload as { invitation_id?: string } | null)?.invitation_id;
            return (
              <NotificationItem
                key={n.id}
                n={n}
                isEn={isEn}
                isLast={index === items.length - 1}
                dictType={notifTypeByCode.get(n.type)}
                onSelect={() => handleSelectNotification(n)}
                onAccept={() => {
                  if (invId) acceptM.mutate(invId);
                }}
                onDecline={() => {
                  if (invId && !acceptM.isPending) setDeclineId(invId);
                }}
                accepting={Boolean(invId && acceptM.isPending && acceptM.variables === invId)}
                declining={Boolean(invId && declineM.isPending && declineM.variables === invId)}
              />
            );
          })}
        </div>
      )}
      {allItems.length > unread.length && (
        <Button type="link" block aria-pressed={showRead} onClick={() => setShowRead(v => !v)}>
          {showRead
            ? (isEn ? "Hide read notifications" : "Скрыть прочитанные")
            : (isEn ? "Show read notifications" : "Показать прочитанные")}
        </Button>
      )}
    </div>
  );

  return (<>
    <Dropdown
      open={open}
      onOpenChange={next => {
        if (!declineId) {
          setOpen(next);
          if (!next) setShowRead(false);
          else void listQ.refetch();
        }
      }}
      popupRender={() => dropdownContent}
      trigger={["click"]}
      placement="bottom"
    >
      <Tooltip
        title={open ? "" : titleLabel}
        open={open ? false : undefined}
        placement="bottom"
      >
        <Badge dot={count > 0} offset={[-7, 8]}>
          <Button
            type="text"
            aria-label={bellAriaLabel}
            aria-expanded={open}
            icon={
              <BellOutlined
                style={{
                  fontSize: 16,
                  color: themeToken.colorTextSecondary,
                }}
              />
            }
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 32,
              minHeight: 32,
            }}
          />
        </Badge>
      </Tooltip>
    </Dropdown>
    <Modal centered className="mk-record-modal mk-removal" width="min(528px, calc(100vw - 32px))"
      title={isEn?"Decline invitation?":"Отклонить приглашение?"}
      open={!!declineId}
      okText={t("notifications.decline")} cancelText={t("common.cancel")}
      okButtonProps={{danger:true}} confirmLoading={declineM.isPending}
      cancelButtonProps={{disabled:declineM.isPending}}
      closable={!declineM.isPending} keyboard={!declineM.isPending}
      mask={{closable:!declineM.isPending}}
      onCancel={()=>setDeclineId(null)}
      onOk={()=>{if(declineId&&!declineM.isPending)declineM.mutate(declineId)}}>
      {isEn?"You can ask the team to invite you again later.":"Если решите присоединиться позже, попросите команду прислать новое приглашение."}
    </Modal>
    </>
  );
}

function NotificationItem({
  n,
  isEn,
  isLast,
  dictType,
  onSelect,
  onAccept,
  onDecline,
  accepting,
  declining,
}: {
  n: NotificationRead;
  isEn: boolean;
  isLast: boolean;
  dictType?: NotificationTypeRead;
  onSelect: () => void;
  onAccept: () => void;
  onDecline: () => void;
  accepting: boolean;
  declining: boolean;
}) {
  const { t } = useTranslation();
  const isInvite = n.type === "workspace_invite";
  const { token: themeToken } = theme.useToken();
  const tagProps = useTagColorProps();

  const localizedBadgeName = resolveNotificationTypeLabel(n.type, dictType, isEn);
  const itemTitle =
    n.title ||
    localizedBadgeName ||
    t("notifications.defaultItemTitle", { defaultValue: "Уведомление" });
  const timestamp = formatRelativeNotificationTime(n.created_at, isEn, t);

  return (
    <div
      role="listitem"
      style={{
        background: n.is_read ? themeToken.colorBgElevated : themeToken.colorPrimaryBg,
        borderBottom: isLast ? "none" : `1px solid ${themeToken.colorBorderSecondary}`,
        transition: "background 0.15s",
      }}
    >
      <button
        type="button"
        className="ta-shell-btn"
        onClick={onSelect}
        aria-label={itemTitle}
        style={{
          width: "100%",
          textAlign: "left",
          display: "block",
          padding: isInvite ? "10px 16px 6px" : "10px 16px",
          minHeight: 36,
          cursor: !n.is_read || n.action_url ? "pointer" : "default",
          color: themeToken.colorText,
        }}
      >
        <Space
          style={{ width: "100%", justifyContent: "space-between", alignItems: "flex-start" }}
        >
          <Space size={8} style={{ minWidth: 0 }}>
            {renderNotificationIcon(dictType?.icon, dictType?.color, isInvite)}
            <Typography.Text strong>{itemTitle}</Typography.Text>
          </Space>
          <Space size={4} style={{ flexShrink: 0 }}>
            {localizedBadgeName && (
              <Tag
                {...tagProps(dictType?.color ?? "default", {
                  marginRight: 0,
                  fontSize: 11,
                  whiteSpace: "nowrap",
                })}
              >
                {localizedBadgeName}
              </Tag>
            )}
            {!n.is_read && (
              <Tag {...tagProps("red", { marginRight: 0, whiteSpace: "nowrap" })}>
                {t("notifications.newTag", { defaultValue: "Новое" })}
              </Tag>
            )}
          </Space>
        </Space>
        {n.body && (
          <Typography.Paragraph
            type="secondary"
            style={{ marginTop: 4, marginBottom: 0, fontSize: 12 }}
          >
            {n.body}
          </Typography.Paragraph>
        )}
        {timestamp && (
          <Typography.Text
            type="secondary"
            title={timestamp.full}
            style={{ display: "block", marginTop: 4, fontSize: 11 }}
          >
            {timestamp.short}
          </Typography.Text>
        )}
      </button>

      {isInvite && (
        <Space style={{ padding: "2px 16px 10px" }} size="small">
          <Button
            type="primary"
            size="small"
            icon={<CheckOutlined />}
            disabled={declining} loading={accepting}
            onClick={onAccept}
          >
            {t("notifications.accept", { defaultValue: "Принять" })}
          </Button>
          <Button size="small" disabled={accepting} loading={declining} onClick={onDecline}>
            {t("notifications.decline", { defaultValue: "Отклонить" })}
          </Button>
        </Space>
      )}
    </div>
  );
}
