import { Form, Input, Select, type FormInstance } from "antd";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { EditorDrawer } from "./EditorDrawer";

interface Props {
  open: boolean;
  editing: boolean;
  en: boolean;
  form: FormInstance;
  pending: boolean;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => void;
  strictCode?: boolean;
  children: ReactNode;
}

export function ReferenceEditor({
  open,
  editing,
  en,
  form,
  pending,
  onClose,
  onSave,
  strictCode,
  children,
}: Props) {
  const { t } = useTranslation();
  const [invalid, setInvalid] = useState(false);
  const name = t("dictionaries.common.name");
  const code = t("dictionaries.common.code");
  const required = (label: string) =>
    en ? `Enter a value for “${label}”` : `Заполните поле «${label}»`;
  return (
    <EditorDrawer
      title={
        invalid
          ? en
            ? "Check required fields"
            : "Проверьте поля"
          : editing
            ? en
              ? "Edit entry"
              : "Изменить запись"
            : en
              ? "New entry"
              : "Новая запись"
      }
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={
        invalid
          ? en
            ? "Correct"
            : "Исправить"
          : editing
            ? t("common.save")
            : en
              ? "Add"
              : "Добавить"
      }
      cancelText={t("common.cancel")}
      disabled={invalid}
      confirmLoading={pending}
    >
      <Form
        form={form}
        className="admin-reference-form"
        layout="vertical"
        disabled={pending}
        requiredMark={false}
        onFinish={(values) => {
          if (pending) return;
          const { code: value, ...data } = values;
          onSave(editing ? data : { ...data, code: value });
        }}
        onFinishFailed={() => setInvalid(true)}
        onFieldsChange={(_, fields) => {
          if (invalid)
            setInvalid(fields.some((field) => !!field.errors?.length));
        }}
        scrollToFirstError={{ focus: true }}
      >
        <Form.Item
          name="name"
          label={name}
          rules={[
            { required: true, whitespace: true, message: required(name) },
          ]}
        >
          <Input
            autoFocus
            placeholder={en ? "Enter a value" : "Введите значение"}
          />
        </Form.Item>
        <Form.Item
          name="code"
          label={code}
          rules={
            editing
              ? []
              : [
                  { required: true, message: required(code) },
                  {
                    pattern: strictCode
                      ? /^[a-z][a-z0-9_]*$/
                      : /^[a-z0-9._-]+$/,
                    message: t(
                      strictCode
                        ? "dictionaries.defectRef.codePatternMsg"
                        : "dictionaries.common.codeExtPatternMsg",
                    ),
                  },
                ]
          }
        >
          <Input disabled={editing} autoCapitalize="none" spellCheck={false} />
        </Form.Item>
        <Form.Item
          name="is_active"
          label={en ? "Visibility" : "Отображение"}
          getValueProps={(v) => ({ value: v === false ? "off" : "on" })}
          normalize={(v) => v === "on"}
        >
          <Select
            options={[
              { value: "on", label: en ? "Enabled" : "Включено" },
              { value: "off", label: en ? "Disabled" : "Выключено" },
            ]}
          />
        </Form.Item>
        {children}
      </Form>
    </EditorDrawer>
  );
}

export function filterReference<T extends { name: string; code: string }>(
  rows: T[],
  value: string,
) {
  const needle = value.trim().toLowerCase();
  return needle
    ? rows.filter((row) =>
        [row.name, row.code].some((s) => s?.toLowerCase().includes(needle)),
      )
    : rows;
}
