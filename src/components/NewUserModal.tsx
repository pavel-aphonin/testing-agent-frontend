import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LockOutlined, MailOutlined } from "@ant-design/icons";
import { Form, Input, Select } from "antd";
import { EditorDrawer } from "./EditorDrawer";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { listRoles } from "@/api/roles";
import { createAdminUser } from "@/api/users";
import type { AdminUserCreate } from "@/types";
import { notify } from "@/utils/notify";

const BUILTIN_ROLE_CODES = new Set([
  "admin",
  "moderator",
  "tester",
  "viewer",
  "qa_engineer",
]);

interface NewUserModalProps {
  open: boolean;
  onClose: () => void;
}

export function NewUserModal({ open, onClose }: NewUserModalProps) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const [form] = Form.useForm<AdminUserCreate>();
  const queryClient = useQueryClient();

  const rolesQ = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles,
    enabled: open,
  });

  const selectableRoles = useMemo(
    () => (rolesQ.data ?? []).filter((r) => !r.is_group),
    [rolesQ.data],
  );

  const roleOptions = useMemo(
    () =>
      selectableRoles.map((r) => ({
        value: r.id,
        label:
          isEn && BUILTIN_ROLE_CODES.has(r.code)
            ? t(`roles.${r.code}`, { defaultValue: r.name })
            : r.name,
      })),
    [selectableRoles, isEn, t],
  );

  // Default to "tester" system role (never a folder group)
  const defaultRoleId =
    selectableRoles.find((r) => r.code === "tester")?.id ??
    selectableRoles[0]?.id;

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      form.resetFields();
      if (defaultRoleId) {
        form.setFieldsValue({ role_id: defaultRoleId });
      }
    } else if (open && defaultRoleId && !form.getFieldValue("role_id")) {
      form.setFieldsValue({ role_id: defaultRoleId });
    }
    wasOpenRef.current = open;
  }, [open, form, defaultRoleId]);

  const mutation = useMutation({
    mutationFn: createAdminUser,
    onSuccess: () => {
      notify.success(t("newUserModal.created"));
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      onClose();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("newUserModal.createFailed");
      notify.error(detail);
    },
  });

  return (
    <EditorDrawer
      title={t("newUserModal.title")}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t("newUserModal.create")}
      cancelText={t("common.cancel")}
      confirmLoading={mutation.isPending}
    >
      <Form
        form={form}
        layout="vertical"
        className="mk-user-create"
        noValidate
        onFinish={(values) => { if (!mutation.isPending) mutation.mutate(values); }}
        initialValues={{
          must_change_password: true,
        }}
      >
        <button
          type="submit"
          style={{ display: "none" }}
          tabIndex={-1}
          aria-hidden="true"
        />

        <Form.Item
          name="email"
          label={isEn ? "Email" : "Электронная почта"}
          rules={[
            { required: true, message: t("newUserModal.emailRequired") },
            { type: "email", message: t("newUserModal.emailInvalid") },
          ]}
        >
          <Input
            autoFocus
            type="email"
            prefix={<MailOutlined aria-hidden />}
            autoComplete="off"
            placeholder={t("newUserModal.emailPlaceholder")}
          />
        </Form.Item>

        <Form.Item
          name="role_id"
          label={t("newUserModal.role")}
          rules={[
            { required: true, message: t("newUserModal.roleRequired") },
          ]}
        >
          <Select
            options={roleOptions}
            loading={rolesQ.isLoading}
            placeholder={t("newUserModal.rolePlaceholder")}
          />
        </Form.Item>

        <Form.Item
          name="password"
          label={isEn ? "Temporary password" : "Временный пароль"}
          rules={[
            { required: true, message: t("newUserModal.passwordRequired") },
            { min: 8, message: t("newUserModal.passwordMin") },
          ]}
          tooltip={isEn ? "Use at least 8 characters and share this password privately." : "Минимум 8 символов. Передайте пароль пользователю лично."}
        >
          <Input.Password prefix={<LockOutlined aria-hidden />} autoComplete="new-password" placeholder={isEn ? "At least 8 characters" : "Не менее 8 символов"} />
        </Form.Item>

        <Form.Item
          name="must_change_password"
          label={isEn ? "Change password at first sign-in" : "Смена пароля при входе"}
          getValueProps={(required: boolean) => ({ value: required ? "required" : "optional" })}
          normalize={(value: string) => value === "required"}
        >
          <Select
            options={[
              { value: "required", label: isEn ? "Required" : "Обязательна" },
              { value: "optional", label: isEn ? "Optional" : "Необязательна" },
            ]}
          />
        </Form.Item>
      </Form>
    </EditorDrawer>
  );
}
