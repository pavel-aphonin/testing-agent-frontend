import { InboxOutlined, LinkOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Drawer,
  Form,
  Input,
  Segmented,
  Space,
  Tag,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { listFeedbackInbox, updateFeedbackTicket } from "@/api/help";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import "./admin-design.css";
import { AdminRecord } from "./AdminRecord";
import { PromoRequests } from "./PromoRequests";
import { useUrlParam } from "@/hooks/useUrlState";
import type { FeedbackKind, FeedbackStatus, FeedbackTicketRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const KIND_COLOR: Record<FeedbackKind, string> = {
  bug: "red",
  question: "blue",
  proposal: "purple",
  other: "default",
};

const STATUS_COLOR: Record<FeedbackStatus, string> = {
  new: "gold",
  in_progress: "blue",
  closed: "default",
};

const VALID_FILTERS = new Set(["new", "in_progress", "closed", "all"]);

export function FeedbackInbox() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const dateLocale = isEn ? "en-US" : "ru-RU";
  const qc = useQueryClient();
  const tagProps = useTagColorProps();

  const [section, setSection] = useUrlParam("tab", "inbox");
  const promo = section === "requests";
  const [rawFilter, setRawFilter] = useUrlParam("status", "new");
  const filter: FeedbackStatus | "all" = VALID_FILTERS.has(rawFilter)
    ? (rawFilter as FeedbackStatus | "all")
    : "new";

  const [search, setSearch] = useUrlParam("q", "", { replace: true });
  const [ticketParam, setTicketParam] = useUrlParam("ticket", "");
  const [cachedTicket, setCachedTicket] = useState<FeedbackTicketRead | null>(
    null,
  );

  const q = useQuery({
    enabled: !promo,
    queryKey: ["feedback-inbox", filter],
    queryFn: () => listFeedbackInbox(filter === "all" ? undefined : filter),
  });

  // Also fetch "all" silently if a deep-linked ?ticket=<id> isn't in the filtered list
  const fallbackAllQ = useQuery({
    queryKey: ["feedback-inbox", "all"],
    queryFn: () => listFeedbackInbox(undefined),
    enabled:
      !promo &&
      Boolean(ticketParam) &&
      filter !== "all" &&
      !q.isLoading &&
      !(q.data ?? []).some((row) => row.id === ticketParam),
  });

  const selected = useMemo<FeedbackTicketRead | null>(() => {
    if (!ticketParam) return null;
    const fromCurrent = (q.data ?? []).find((r) => r.id === ticketParam);
    if (fromCurrent) return fromCurrent;
    const fromAll = (fallbackAllQ.data ?? []).find((r) => r.id === ticketParam);
    if (fromAll) return fromAll;
    if (cachedTicket && cachedTicket.id === ticketParam) return cachedTicket;
    return null;
  }, [ticketParam, q.data, fallbackAllQ.data, cachedTicket]);

  const openTicket = (record: FeedbackTicketRead) => {
    setCachedTicket(record);
    setTicketParam(record.id);
  };

  const closeTicket = () => {
    setTicketParam("");
    setCachedTicket(null);
  };

  const columns: DataTableColumn<FeedbackTicketRead>[] = [
    {
      key: "kind",
      title: t("feedbackInbox.columns.kind"),
      dataIndex: "kind",
      width: 120,
      toggleable: true,
      render: (_, r) => (
        <Tag {...tagProps(KIND_COLOR[r.kind], { marginRight: 0 })}>
          {t(`feedbackInbox.kinds.${r.kind}`)}
        </Tag>
      ),
    },
    {
      key: "status",
      title: t("feedbackInbox.columns.status"),
      dataIndex: "status",
      width: 108,
      toggleable: true,
      render: (_, r) => (
        <Tag {...tagProps(STATUS_COLOR[r.status], { marginRight: 0 })}>
          {t(`feedbackInbox.statuses.${r.status}`)}
        </Tag>
      ),
    },
    {
      key: "subject",
      title: t("feedbackInbox.columns.subject"),
      dataIndex: "subject",
      render: (_, r) => (
        <div style={{ minWidth: 0 }}>
          <span onClick={(event) => event.stopPropagation()}>
            <AdminRecord
              section={t("feedbackInbox.title")}
              title={r.subject}
              fields={[
                [isEn ? "Sender" : "Отправитель", r.user_email],
                [isEn ? "Message" : "Сообщение", r.body],
                [t("feedbackInbox.columns.status"), t(`feedbackInbox.statuses.${r.status}`)],
              ]}
            />
          </span>
          <Typography.Paragraph
            type="secondary"
            style={{ fontSize: 12, margin: 0 }}
            ellipsis={{ rows: 2 }}
          >
            {r.body}
          </Typography.Paragraph>
        </div>
      ),
    },
    {
      key: "user_email",
      title: t("feedbackInbox.columns.sender"),
      dataIndex: "user_email",
      width: 164,
      toggleable: true,
      render: (_, r) => (
        <Typography.Text
          style={{
            whiteSpace: "normal",
            wordBreak: "break-word",
            fontSize: 12,
          }}
        >
          {r.user_email ?? t("feedbackInbox.anonymous")}
        </Typography.Text>
      ),
    },
    {
      key: "external_id",
      title: t("feedbackInbox.columns.externalId"),
      dataIndex: "external_id",
      width: 128,
      toggleable: true,
      render: (_, r) =>
        r.external_id ? (
          <Tag
            icon={<LinkOutlined />}
            {...tagProps("geekblue", { marginRight: 0 })}
          >
            {r.external_id}
          </Tag>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    {
      key: "created_at",
      title: t("feedbackInbox.columns.createdAt"),
      dataIndex: "created_at",
      width: 144,
      toggleable: true,
      sorter: (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      render: (_, r) => {
        const dt = new Date(r.created_at);
        return (
          <span style={{ whiteSpace: "nowrap", fontSize: 12 }}>
            {dt.toLocaleDateString(dateLocale)}{" "}
            {dt.toLocaleTimeString(dateLocale, {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        );
      },
    },
    {
      key: "actions",
      title: t("feedbackInbox.columns.actions"),
      width: 96,
      toggleable: false,
      align: "right",
      render: (_, r) => (
        <Button
          size="small"
          aria-label={`${t("feedbackInbox.openAction")}: ${r.subject}`}
          onClick={(e) => {
            e.stopPropagation();
            openTicket(r);
          }}
        >
          {t("feedbackInbox.openAction")}
        </Button>
      ),
    },
  ];

  const filteredTickets = useMemo(() => {
    const rows = q.data ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (r) =>
        r.subject.toLowerCase().includes(needle) ||
        r.body.toLowerCase().includes(needle) ||
        (r.user_email ?? "").toLowerCase().includes(needle) ||
        (r.external_id ?? "").toLowerCase().includes(needle),
    );
  }, [q.data, search]);

  const switcher = (
    <Segmented
      className="mk-feedback-tabs"
      block
      value={promo ? "requests" : "inbox"}
      onChange={(value) => setSection(value === "requests" ? value : null)}
      options={[
        { value: "inbox", label: isEn ? "Inbox" : "Обращения" },
        {
          value: "requests",
          label: isEn ? "Access requests" : "Заявки на доступ",
        },
      ]}
    />
  );
  if (promo)
    return (
      <>
        <PageHeader
          title={isEn ? "Access requests" : "Заявки на доступ"}
          subtitle={
            isEn
              ? "Only requests with source tags are counted."
              : "Учитываются только заявки с метками источников."
          }
        />
        {switcher}
        <PromoRequests en={isEn} />
      </>
    );

  return (
    <>
      <PageHeader
        title={t("feedbackInbox.title")}
        subtitle={t("feedbackInbox.subtitle")}
        onRefresh={() => qc.invalidateQueries({ queryKey: ["feedback-inbox"] })}
        refreshLoading={q.isFetching && !q.isLoading}
      />

      {switcher}
      <DataTable<FeedbackTicketRead>
        tableKey="admin-feedback"
        rowKey="id"
        fitContainer
        size="small"
        columns={columns}
        dataSource={filteredTickets}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => q.refetch()}
        leftToolbar={
          <Space wrap size={8}>
            <Input.Search
              allowClear
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={(v) => setSearch(v)}
              placeholder={t("feedbackInbox.searchPlaceholder", {
                defaultValue: "Поиск по теме, тексту, отправителю…",
              })}
              aria-label={t("feedbackInbox.searchPlaceholder", {
                defaultValue: "Поиск по теме, тексту, отправителю…",
              })}
              style={{ width: 260, maxWidth: "100%" }}
            />
            <Segmented
              value={filter}
              onChange={(v) => setRawFilter(String(v))}
              options={[
                { value: "new", label: t("feedbackInbox.filters.new") },
                {
                  value: "in_progress",
                  label: t("feedbackInbox.filters.in_progress"),
                },
                { value: "closed", label: t("feedbackInbox.filters.closed") },
                { value: "all", label: t("feedbackInbox.filters.all") },
              ]}
            />
          </Space>
        }
        locale={{
          emptyText: (
            <EmptyState
              icon={<InboxOutlined />}
              title={search.trim() ? (isEn ? "No matches" : "Нет совпадений") : t("feedbackInbox.emptyTitle")}
              description={t("feedbackInbox.emptyFilteredDesc")}
              primaryAction={
                search.trim() ? (
                  <Button onClick={() => setSearch("")}>{isEn ? "Clear search" : "Сбросить поиск"}</Button>
                ) : filter !== "all" ? (
                  <Button onClick={() => setRawFilter("all")}>
                    {t("feedbackInbox.showAllBtn")}
                  </Button>
                ) : undefined
              }
            />
          ),
        }}
        onRow={(record) => ({
          onClick: () => openTicket(record),
          style: { cursor: "pointer" },
        })}
      />

      <FeedbackDetails
        ticket={selected}
        dateLocale={dateLocale}
        onClose={closeTicket}
        onUpdated={() => {
          qc.invalidateQueries({ queryKey: ["feedback-inbox"] });
        }}
      />
    </>
  );
}

function FeedbackDetails({
  ticket,
  dateLocale,
  onClose,
  onUpdated,
}: {
  ticket: FeedbackTicketRead | null;
  dateLocale: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const [processing, setProcessing] = useState(false);
  const [form] = Form.useForm<{
    status: FeedbackStatus;
    external_id: string;
    admin_notes: string;
  }>();
  const status = Form.useWatch("status", form);
  const { token } = theme.useToken();
  const tagProps = useTagColorProps();

  useEffect(() => {
    setProcessing(false);
    if (ticket) {
      form.setFieldsValue({
        status: ticket.status,
        external_id: ticket.external_id ?? "",
        admin_notes: ticket.admin_notes ?? "",
      });
    }
  }, [ticket, form]);

  const m = useMutation({
    mutationFn: (patch: {
      status?: FeedbackStatus;
      admin_notes?: string;
      external_id?: string;
    }) =>
      ticket
        ? updateFeedbackTicket(ticket.id, patch)
        : Promise.reject(new Error(t("feedbackInbox.notSelectedError"))),
    onSuccess: () => {
      notify.success(t("feedbackInbox.savedToast"));
      onUpdated();
      onClose();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  return (
    <Drawer
      rootClassName="mk-editor admin-editor"
      title={processing ? (en ? "Handle request" : "Обработка обращения") :
        status && status !== ticket?.status ? (en ? "Change status" : "Изменение статуса") :
          (en ? "Support request" : "Обращение пользователя")}

      open={Boolean(ticket)}
      onClose={() => {
        if (!m.isPending) onClose();
      }}
      size="min(530px, 100vw)"
      styles={{
        wrapper: { maxWidth: "100vw" },
        body: {
          overflowX: "hidden",
          maxWidth: "100%",
          boxSizing: "border-box",
        },
      }}
      destroyOnHidden
      footer={
        ticket ? (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <Button onClick={() => processing ? setProcessing(false) : onClose()} disabled={m.isPending}>
              {processing ? (en ? "Back" : "Назад") : t("common.cancel")}
            </Button>
            <Button
              type="primary"
              loading={m.isPending}
              onClick={() => {
                if (!processing && status === ticket.status) setProcessing(true);
                else form.submit();
              }}
            >
              {!processing && status === ticket.status ? (en ? "Handle" : "Обработать") : t("common.save")}
            </Button>
          </div>
        ) : null
      }
    >
      {ticket && (
        <>
          <div hidden={processing}>
          <Typography.Title level={5} style={{ marginTop: 0 }}>{ticket.subject}</Typography.Title>
          <Space style={{ marginBottom: 12 }} wrap>
            <Tag {...tagProps(KIND_COLOR[ticket.kind])}>
              {t(`feedbackInbox.kinds.${ticket.kind}`)}
            </Tag>
            <Tag {...tagProps(STATUS_COLOR[ticket.status])}>
              {t(`feedbackInbox.statuses.${ticket.status}`)}
            </Tag>
          </Space>
          <div style={{ marginBottom: 16 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {ticket.user_email ?? t("feedbackInbox.anonymous")} ·{" "}
              {new Date(ticket.created_at).toLocaleString(dateLocale)}
            </Typography.Text>
          </div>

          <Alert
            type="info"
            showIcon={false}
            banner
            title={
              <Typography.Paragraph
                style={{ margin: 0, whiteSpace: "pre-wrap" }}
              >
                {ticket.body}
              </Typography.Paragraph>
            }
            style={{ marginBottom: 20, borderRadius: token.borderRadius }}
          />

          {ticket.context && Object.keys(ticket.context).length > 0 && (
            <details style={{ marginBottom: 20 }}>
              <summary
                style={{
                  cursor: "pointer",
                  fontSize: 12,
                  color: token.colorTextSecondary,
                }}
              >
                {t("feedbackInbox.techContext")}
              </summary>
              <pre
                style={{
                  fontSize: 11,
                  background: token.colorFillAlter,
                  border: `1px solid ${token.colorBorderSecondary}`,
                  padding: 10,
                  borderRadius: 6,
                  marginTop: 6,
                  overflowX: "auto",
                }}
              >
                {JSON.stringify(ticket.context, null, 2)}
              </pre>
            </details>
          )}

          </div>
          <Form
            form={form}
            layout="vertical"
            initialValues={{
              status: ticket.status,
              external_id: ticket.external_id ?? "",
              admin_notes: ticket.admin_notes ?? "",
            }}
            onFinish={(v) => {
              if (!m.isPending) m.mutate(processing ? v : { status: v.status });
            }}
          >
            <Form.Item name="status" label={t("feedbackInbox.statusLabel")}>
              <Segmented
                options={[
                  { value: "new", label: t("feedbackInbox.statuses.new") },
                  {
                    value: "in_progress",
                    label: t("feedbackInbox.statuses.in_progress"),
                  },
                  {
                    value: "closed",
                    label: t("feedbackInbox.statuses.closed"),
                  },
                ]}
              />
            </Form.Item>
            <Form.Item
              hidden={!processing}
              name="external_id"
              label={t("feedbackInbox.externalIdLabel")}
              extra={t("feedbackInbox.externalIdExtra")}
            >
              <Input placeholder={t("feedbackInbox.externalIdPlaceholder")} />
            </Form.Item>
            <Form.Item
              hidden={!processing}
              extra={en ? "Only administrators see this note. It will not be sent to the user." : "Заметка видна только администраторам. Пользователь её не получит."}
              name="admin_notes"
              label={t("feedbackInbox.adminNotesLabel")}
            >
              <Input.TextArea
                rows={4}
                placeholder={t("feedbackInbox.adminNotesPlaceholder")}
              />
            </Form.Item>
          </Form>
        </>
      )}
    </Drawer>
  );
}
