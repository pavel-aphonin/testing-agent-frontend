/**
 * Admin page «Системные промпты» (PER-111).
 *
 * Lists every editable LLM prompt slot (``goal_decide.system`` and
 * friends) and lets the admin tweak the text without a redeploy.
 * Reset reverts to the migration's ``default_content`` — the operator
 * always has a way back from a bad edit.
 *
 * The page intentionally surfaces the prompt mechanics to the admin:
 * the placeholders list is shown so they know which ``{{...}}`` markers
 * MUST stay in the body, and the editor warns before reset / save.
 */

import {
  EditOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Tag,
  Tooltip,
  Typography,
  theme,
} from "antd";
import { useEffect, useMemo, useState } from "react";

import {
  listSystemPrompts,
  resetSystemPrompt,
  updateSystemPrompt,
} from "@/api/systemPrompts";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import type { SystemPromptRead, SystemPromptUpdate } from "@/types";
import { notify } from "@/utils/notify";

interface EditFormValues {
  name: string;
  description: string;
  content: string;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const time = d.toLocaleTimeString("ru-RU", { hour12: false });
  return `${day}.${month}.${year} ${time}`;
}

/** When ``embedded`` is true the page hides its own top title bar
 * (the parent tab already has a heading) and tightens the layout.
 * PER-123 uses this to mount the page as a tab inside /settings.
 */
export function AdminSystemPrompts({ embedded = false }: { embedded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { token } = theme.useToken();
  const [form] = Form.useForm<EditFormValues>();
  const [editing, setEditing] = useState<SystemPromptRead | null>(null);

  const promptsQuery = useQuery({
    queryKey: ["system-prompts"],
    queryFn: listSystemPrompts,
  });

  const updateMutation = useMutation({
    mutationFn: ({ code, payload }: { code: string; payload: SystemPromptUpdate }) =>
      updateSystemPrompt(code, payload),
    onSuccess: () => {
      notify.success("Промпт сохранён");
      queryClient.invalidateQueries({ queryKey: ["system-prompts"] });
      setEditing(null);
      form.resetFields();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      // PER-111: backend returns {code, message, missing:[...]} on
      // missing placeholders. Render its message + list so the admin
      // sees exactly which {{var}} they dropped.
      if (
        detail &&
        typeof detail === "object" &&
        (detail as { code?: string }).code === "missing_placeholders"
      ) {
        const d = detail as { message?: string; missing?: string[] };
        const list = (d.missing ?? []).map((m) => `{{${m}}}`).join(", ");
        notify.error(d.message ?? "Не хватает плейсхолдеров", list);
      } else {
        notify.error("Не удалось сохранить промпт");
      }
    },
  });

  const resetMutation = useMutation({
    mutationFn: (code: string) => resetSystemPrompt(code),
    onSuccess: () => {
      notify.success("Промпт сброшен к значению по умолчанию");
      queryClient.invalidateQueries({ queryKey: ["system-prompts"] });
      setEditing(null);
      form.resetFields();
    },
    onError: () => notify.error("Не удалось сбросить промпт"),
  });

  // Sync the form whenever we open the drawer for a different prompt.
  useEffect(() => {
    if (editing) {
      form.setFieldsValue({
        name: editing.name,
        description: editing.description ?? "",
        content: editing.content,
      });
    }
  }, [editing, form]);

  const rows = useMemo(() => promptsQuery.data ?? [], [promptsQuery.data]);

  const columns: DataTableColumn<SystemPromptRead>[] = [
    {
      title: "Код",
      dataIndex: "code",
      key: "code",
      width: 220,
      render: (code: unknown) => (
        <Typography.Text code style={{ fontSize: 12 }}>
          {code as string}
        </Typography.Text>
      ),
    },
    {
      title: "Название",
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (name: unknown, row) => (
        <div>
          <Typography.Text strong>{name as string}</Typography.Text>
          {row.description ? (
            <Typography.Paragraph
              type="secondary"
              style={{ marginBottom: 0, fontSize: 12 }}
              ellipsis={{ rows: 2 }}
            >
              {row.description}
            </Typography.Paragraph>
          ) : null}
        </div>
      ),
    },
    {
      // PER-123: leave width auto-fit. The tag list wraps so a slot
      // with 8 placeholders no longer cuts off mid-tag like on the
      // original page.
      title: "Плейсхолдеры",
      dataIndex: "placeholders",
      key: "placeholders",
      render: (placeholders: unknown) => {
        const ph = (placeholders as string[] | undefined) ?? [];
        if (ph.length === 0) {
          return (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              — (статический текст)
            </Typography.Text>
          );
        }
        return (
          <Space size={[4, 4]} wrap>
            {ph.map((p) => (
              <Tag
                key={p}
                style={{
                  fontFamily: "monospace",
                  fontSize: 11,
                  marginInlineEnd: 0,
                }}
              >
                {`{{${p}}}`}
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: "Изменён",
      dataIndex: "updated_at",
      key: "updated_at",
      width: 180,
      sorter: (a, b) =>
        new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime(),
      render: (v: unknown) => (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {formatDate(v as string)}
        </Typography.Text>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 240,
      toggleable: false,
      render: (_: unknown, row) => (
        <Space size={4}>
          <Button
            icon={<EditOutlined />}
            size="small"
            onClick={() => setEditing(row)}
          >
            Изменить
          </Button>
          <Popconfirm
            title="Сбросить промпт к значению по умолчанию?"
            description="Текущая версия будет потеряна. Изменится поведение агента — после сброса прогоните демо-сценарий."
            okText="Сбросить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            onConfirm={() => resetMutation.mutate(row.code)}
          >
            <Tooltip title="Откатиться к тексту из миграции">
              <Button
                icon={<UndoOutlined />}
                size="small"
                danger
                loading={
                  resetMutation.isPending && resetMutation.variables === row.code
                }
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const onSubmit = (values: EditFormValues) => {
    if (!editing) return;
    const patch: SystemPromptUpdate = {};
    if (values.name !== editing.name) patch.name = values.name;
    if ((values.description ?? "") !== (editing.description ?? "")) {
      patch.description = values.description || null;
    }
    if (values.content !== editing.content) patch.content = values.content;
    if (Object.keys(patch).length === 0) {
      notify.info("Изменений нет");
      setEditing(null);
      return;
    }
    updateMutation.mutate({ code: editing.code, payload: patch });
  };

  return (
    <>
      <Space style={{ marginBottom: 16 }} size="middle" wrap>
        {!embedded && (
          <Typography.Title level={3} style={{ margin: 0 }}>
            Промпты
          </Typography.Title>
        )}
        <Button
          icon={<ReloadOutlined />}
          onClick={() =>
            queryClient.invalidateQueries({ queryKey: ["system-prompts"] })
          }
          loading={promptsQuery.isFetching}
        >
          Обновить
        </Button>
      </Space>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Промпты управляют поведением LLM-агента"
        description={
          <span>
            При редактировании сохраняйте все плейсхолдеры из колонки
            «Плейсхолдеры» — без них агент не подставит данные в нужные
            места. Кнопка <UndoOutlined /> сбросит выбранный промпт к
            значению из миграции.
          </span>
        }
      />

      <DataTable<SystemPromptRead>
        tableKey="system-prompts"
        rowKey="code"
        columns={columns}
        dataSource={rows}
        loading={promptsQuery.isLoading}
        size="small"
        pagination={false}
        scroll={{ x: "max-content" }}
      />

      <Modal
        open={editing !== null}
        title={editing ? `Промпт: ${editing.code}` : ""}
        onCancel={() => {
          setEditing(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText="Сохранить"
        cancelText="Отмена"
        confirmLoading={updateMutation.isPending}
        width={Math.min(960, typeof window !== "undefined" ? window.innerWidth - 80 : 960)}
        destroyOnHidden
      >
        {editing && (
          <Form
            form={form}
            layout="vertical"
            onFinish={onSubmit}
            initialValues={{
              name: editing.name,
              description: editing.description ?? "",
              content: editing.content,
            }}
          >
            <Form.Item label="Код">
              <Input value={editing.code} disabled />
            </Form.Item>
            <Form.Item
              label="Название (для админ-UI)"
              name="name"
              rules={[{ required: true, message: "Название обязательно" }]}
            >
              <Input maxLength={160} />
            </Form.Item>
            <Form.Item label="Краткое описание" name="description">
              <Input.TextArea rows={2} maxLength={2000} />
            </Form.Item>
            {editing.placeholders.length > 0 && (
              <Form.Item
                label={
                  <span>
                    <ExclamationCircleOutlined
                      style={{ color: token.colorWarning, marginRight: 6 }}
                    />
                    Обязательные плейсхолдеры в тексте
                  </span>
                }
              >
                <Space size={[4, 4]} wrap>
                  {editing.placeholders.map((p) => (
                    <Tag key={p} style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {`{{${p}}}`}
                    </Tag>
                  ))}
                </Space>
              </Form.Item>
            )}
            <Form.Item
              label="Текст промпта"
              name="content"
              rules={[{ required: true, message: "Текст обязателен" }]}
            >
              <Input.TextArea
                rows={20}
                style={{
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 12,
                }}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </>
  );
}
