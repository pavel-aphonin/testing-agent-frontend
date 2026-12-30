import { CloudUploadOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
  Upload,
  theme,
} from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  avatarAssetUrl,
  changeMyEmail,
  updateMyName,
  changeMyPassword,
  deleteMyAvatar,
  getMyProfile,
  uploadMyAvatar,
} from "@/api/profile";
import { listRoles } from "@/api/roles";
import { getMySettings, updateMySettings } from "@/api/settings";
import { PageHeader } from "@/components/PageHeader";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { ThemeTokensEditor } from "@/components/ThemeTokensEditor";
import { canViewNavItem, NAV_GROUPS, NAV_ITEMS } from "@/constants/navigation";
import { useBranding } from "@/hooks/useBranding";
import { useUrlParam } from "@/hooks/useUrlState";
import { ProfileMyApps } from "@/pages/ProfileMyApps";
import { useAuthStore } from "@/store/auth";
import type {
  ChangePasswordRequest,
  CurrentUser,
  Language,
  ThemeTokens,
} from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";

const ROLE_COLOR: Record<string, string> = {
  viewer: "default",
  tester: "blue",
  qa_engineer: "blue",
  developer: "cyan",
  moderator: "purple",
  admin: "red",
};

const VALID_TABS = new Set([
  "general",
  "email",
  "password",
  "avatar",
  "nav",
  "theme",
  "my-apps",
]);

const TAB_ALIASES: Record<string, string> = {
  security: "password",
};

export function Profile() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [rawTab, setActiveTab] = useUrlParam("tab", "general");
  const normalizedTab = TAB_ALIASES[rawTab] ?? rawTab;
  const activeTab = VALID_TABS.has(normalizedTab) ? normalizedTab : "general";

  if (!user) return null;

  return (
    <div style={{ minWidth: 0 }}>
      <PageHeader
        backTo="/profile"
        title={t("profile.title")}
        subtitle={t("profile.subtitle")}
      />

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key)}
        items={[
          {
            key: "general",
            label: t("profile.tabs.general"),
            children: <GeneralTab />,
          },
          {
            key: "email",
            label: t("profile.tabs.email"),
            children: <EmailTab />,
          },
          {
            key: "password",
            label: t("profile.tabs.password"),
            children: <PasswordTab />,
          },
          {
            key: "avatar",
            label: t("profile.tabs.avatar"),
            children: <AvatarTab />,
          },
          {
            key: "nav",
            label: t("profile.tabs.nav"),
            children: <NavigationTab />,
          },
          {
            key: "theme",
            label: t("profile.tabs.theme"),
            children: <MyThemeTab />,
          },
          {
            key: "my-apps",
            label: t("profile.tabs.myApps"),
            children: <ProfileMyApps />,
          },
        ]}
      />
    </div>
  );
}

function GeneralTab() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const resolvedLang: Language = (
    i18n.resolvedLanguage ||
    i18n.language ||
    "ru"
  ).startsWith("en")
    ? "en"
    : "ru";
  const isEn = resolvedLang === "en";
  const user = useAuthStore((s) => s.user)!;
  const tagProps = useTagColorProps();
  const [name, setName] = useState<string | null>(null);
  const displayName = user.full_name ?? "";
  const saveName = useMutation({
    mutationFn: updateMyName,
    onSuccess: updated => {
      const current = useAuthStore.getState().user;
      if (current?.id !== updated.id) return;
      useAuthStore.getState().setUser({ ...current, full_name: updated.full_name });
      setName(null);
      void qc.invalidateQueries({ queryKey: ["my-profile"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      notify.success(isEn ? "Display name saved" : "Имя сохранено");
    },
    onError: () => notify.error(isEn ? "Couldn’t save display name" : "Не удалось сохранить имя"),
  });
  const roleCode = user.role_code || user.role;
  const canViewRolesDict = Boolean(
    user.is_superuser || user.permissions?.includes("dictionaries.view"),
  );
  const rolesQ = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles,
    staleTime: 60_000,
    enabled: canViewRolesDict,
  });
  const dictRole = (rolesQ.data ?? []).find(
    (r) => !r.is_group && (r.id === user.role_id || r.code === roleCode),
  );
  const roleLabel = isEn
    ? t(`roles.${roleCode}`, {
        defaultValue: dictRole?.name || user.role_name || roleCode,
      })
    : dictRole?.name ||
      user.role_name ||
      t(`roles.${roleCode}`, { defaultValue: roleCode });

  const handleLanguageChange = (next: Language) => {
    try {
      localStorage.setItem("ta-language-explicit", "1");
      localStorage.setItem("ta-language", next);
    } catch {
      // ignore storage errors
    }
    void i18n.changeLanguage(next);
    updateMySettings({ language: next })
      .then(() => {
        void qc.invalidateQueries({ queryKey: ["my-settings"] });
      })
      .catch(() => {
        // silent best-effort persistence for restricted roles
      });
  };

  return (
    <Card style={{ minWidth: 0 }}>
      <Descriptions
        column={1}
        bordered
        size="small"
        items={[
          {
            key: "displayName",
            label: isEn ? "Display name" : "Отображаемое имя",
            children: (
              <Space wrap>
                <Input
                  aria-label={isEn ? "Display name" : "Отображаемое имя"}
                  autoComplete="name"
                  placeholder={user.email}
                  maxLength={120}
                  value={name ?? displayName}
                  disabled={saveName.isPending}
                  allowClear
                  onChange={event => setName(event.target.value)}
                  onPressEnter={() => {
                    if (name !== null && name.trim() !== displayName && !saveName.isPending) saveName.mutate(name);
                  }}
                />
                <Button loading={saveName.isPending}
                  disabled={name === null || name.trim() === displayName}
                  onClick={() => saveName.mutate(name ?? displayName)}>
                  {isEn ? "Save" : "Сохранить"}
                </Button>
              </Space>
            ),
          },
          {
            key: "email",
            label: t("profile.email"),
            children: (
              <span style={{ overflowWrap: "anywhere" }}>{user.email}</span>
            ),
          },
          {
            key: "role",
            label: t("profile.role"),
            children: (
              <Tag {...tagProps(ROLE_COLOR[roleCode] ?? "default")}>
                {roleLabel}
              </Tag>
            ),
          },
          {
            key: "permissions",
            label: t("profile.permissionsCount"),
            children: user.permissions?.length ?? 0,
          },
          {
            key: "language",
            label: t("profile.interfaceLanguage"),
            children: (
              <Select
                aria-label={t("profile.interfaceLanguage")}
                value={resolvedLang}
                onChange={(val) => handleLanguageChange(val as Language)}
                style={{ minWidth: 180 }}
                options={[
                  {
                    value: "ru",
                    label: t("profile.languages.ru", {
                      defaultValue: "Русский",
                    }),
                  },
                  {
                    value: "en",
                    label: t("profile.languages.en", {
                      defaultValue: "English",
                    }),
                  },
                ]}
              />
            ),
          },
        ]}
      />
      {user.must_change_password && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 16 }}
          title={t("profile.mustChangePasswordAlert")}
        />
      )}
    </Card>
  );
}

function EmailTab() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user)!;
  const setUser = useAuthStore((s) => s.setUser);
  const qc = useQueryClient();
  const [form] = Form.useForm<{
    current_password: string;
    new_email: string;
  }>();

  const mutation = useMutation({
    mutationFn: changeMyEmail,
    onSuccess: (updated) => {
      notify.success(t("profile.emailChanged"));
      setUser({ ...user, email: updated.email });
      qc.invalidateQueries({ queryKey: ["me"] });
      form.resetFields();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("profile.emailChangeFailed");
      notify.error(detail);
    },
  });

  return (
    <Card style={{ maxWidth: 480 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        title={t("profile.currentEmailAlert", { email: user.email })}
      />
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) =>
          mutation.mutate({
            current_password: values.current_password,
            new_email: values.new_email.trim(),
          })
        }
      >
        <Form.Item
          name="new_email"
          label={t("profile.newEmailLabel")}
          rules={[
            { required: true, message: t("profile.fieldRequired") },
            { type: "email", message: t("profile.emailInvalid") },
          ]}
        >
          <Input
            autoComplete="email"
            placeholder={t("profile.newEmailPlaceholder")}
          />
        </Form.Item>
        <Form.Item
          name="current_password"
          label={t("profile.currentPassword")}
          extra={t("profile.currentPasswordExtra")}
          rules={[{ required: true, message: t("profile.fieldRequired") }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={mutation.isPending}>
            {t("profile.saveEmailBtn")}
          </Button>
        </Space>
      </Form>
    </Card>
  );
}

function PasswordTab() {
  const { t } = useTranslation();
  const [form] = Form.useForm<
    ChangePasswordRequest & { confirm_password: string }
  >();

  const mutation = useMutation({
    mutationFn: changeMyPassword,
    onSuccess: () => {
      notify.success(t("profile.passwordChanged"));
      form.resetFields();
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("profile.passwordChangeFailed");
      notify.error(detail);
    },
  });

  return (
    <Card style={{ maxWidth: 480 }}>
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) =>
          mutation.mutate({
            current_password: values.current_password,
            new_password: values.new_password,
          })
        }
      >
        <Form.Item
          name="current_password"
          label={t("profile.currentPassword")}
          rules={[
            { required: true, message: t("profile.currentPasswordRequired") },
          ]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="new_password"
          label={t("profile.newPassword")}
          rules={[
            { required: true, message: t("profile.newPasswordRequired") },
            { min: 8, message: t("profile.passwordMin") },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirm_password"
          label={t("profile.confirmPassword")}
          dependencies={["new_password"]}
          rules={[
            { required: true, message: t("profile.newPasswordRequired") },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue("new_password") === value) {
                  return Promise.resolve();
                }
                return Promise.reject(
                  new Error(t("profile.passwordsDontMatch")),
                );
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={mutation.isPending}>
            {t("profile.changePassword")}
          </Button>
        </Space>
      </Form>
    </Card>
  );
}

function MyThemeTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const branding = useBranding();
  const q = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
  });
  const m = useMutation({
    mutationFn: (tokens: ThemeTokens | null) =>
      updateMySettings({ theme_overrides: tokens }),
    onSuccess: () => {
      notify.success(t("profile.themeSaved"));
      qc.invalidateQueries({ queryKey: ["my-settings"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("profile.themeSaveFailed");
      notify.error(detail);
    },
  });
  return (
    <Card loading={q.isLoading}>
      <QueryErrorAlert error={q.error} onRetry={() => q.refetch()} />
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title={t("profile.themeInfoTitle")}
        description={t("profile.themeInfoDesc")}
      />
      <ThemeTokensEditor
        value={q.data?.theme_overrides ?? null}
        baseTokens={branding.systemTokens}
        saving={m.isPending}
        onSave={(tokens) => m.mutate(tokens)}
        allowFontSize
        labels={{
          intro: undefined,
          saveLabel: t("profile.themeSaveLabel"),
          resetAllLabel: t("profile.themeResetLabel"),
        }}
      />
    </Card>
  );
}

function AvatarTab() {
  const { t, i18n } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  const user = useAuthStore((s) => s.user);
  const { token } = theme.useToken();

  const profileQ = useQuery({
    queryKey: ["my-profile"],
    queryFn: getMyProfile,
  });

  const syncMe = (updated: CurrentUser) => {
    setUser({ ...(user ?? ({} as CurrentUser)), ...updated });
    qc.invalidateQueries({ queryKey: ["my-profile"] });
    qc.invalidateQueries({ queryKey: ["me"] });
  };

  const uploadM = useMutation({
    mutationFn: uploadMyAvatar,
    onSuccess: (u) => {
      notify.success(t("profile.avatarUpdated"));
      syncMe(u);
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const removeM = useMutation({
    mutationFn: deleteMyAvatar,
    onSuccess: (u) => {
      setDeleting(false);
      notify.success(t("profile.avatarDeleted"));
      syncMe(u);
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("profile.avatarDeleteFailed");
      notify.error(detail);
    },
  });

  if (profileQ.isLoading) {
    return <Card loading style={{ minHeight: 220 }} />;
  }
  if (profileQ.isError || !profileQ.data) {
    return (
      <Card>
        <QueryErrorAlert
          error={profileQ.error}
          onRetry={() => profileQ.refetch()}
        />
      </Card>
    );
  }

  const p = profileQ.data;
  const avatarUrl = avatarAssetUrl(p.avatar_path);
  const fullName = (p as { full_name?: string | null }).full_name;
  const initial = (
    fullName?.trim()?.[0] ||
    p.email?.trim()?.[0] ||
    "M"
  ).toUpperCase();

  return (
    <Card>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 20 }}
        title={t("profile.avatarInfoTitle")}
        description={t("profile.avatarInfoDesc")}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 20,
          padding: "20px 24px",
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          maxWidth: 560,
          minWidth: 0,
        }}
      >
        <Avatar
          size={96}
          src={avatarUrl ?? undefined}
          style={{
            background: token.colorPrimary,
            color: "#fff",
            fontSize: 40,
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          {!avatarUrl ? initial : null}
        </Avatar>
        <Space orientation="vertical" size={6} style={{ minWidth: 0 }}>
          <Typography.Text strong style={{ overflowWrap: "anywhere" }}>
            {p.email}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {avatarUrl ? t("profile.customAvatar") : t("profile.defaultAvatar")}
          </Typography.Text>
          <Space wrap style={{ marginTop: 6 }}>
            <Upload
              accept=".png,.jpg,.jpeg,.webp,.gif"
              showUploadList={false}
              disabled={uploadM.isPending || removeM.isPending}
              beforeUpload={(f) => {
                uploadM.mutate(f);
                return false;
              }}
            >
              <Button
                type="primary"
                icon={<CloudUploadOutlined />}
                loading={uploadM.isPending}
              >
                {avatarUrl
                  ? t("profile.replaceAvatar")
                  : t("profile.uploadAvatar")}
              </Button>
            </Upload>
            {avatarUrl && (
              <>
                <Button
                  danger
                  disabled={uploadM.isPending}
                  onClick={() => setDeleting(true)}
                >
                  {t("profile.deleteAvatar")}
                </Button>
                <Modal
                  centered
                  open={deleting}
                  title={t("profile.deleteAvatarConfirm")}
                  confirmLoading={removeM.isPending}
                  onOk={() => removeM.mutate()}
                  onCancel={() => !removeM.isPending && setDeleting(false)}
                  okText={t("common.delete")}
                  cancelText={t("common.cancel")}
                  okButtonProps={{ danger: true }}
                >
                  {i18n.language.startsWith("en")
                    ? "Your initials will appear in place of the photo."
                    : "Вместо фотографии в профиле появятся инициалы."}
                </Modal>
              </>
            )}
          </Space>
          {uploadM.isPending && (
            <progress
              aria-label={t("profile.uploadAvatar")}
              style={{ width: "100%", accentColor: token.colorPrimary }}
            />
          )}
        </Space>
      </div>
    </Card>
  );
}

function NavigationTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { token } = theme.useToken();

  const q = useQuery({
    queryKey: ["my-settings"],
    queryFn: getMySettings,
  });
  const m = useMutation({
    mutationFn: (hidden: string[]) =>
      updateMySettings({ hidden_nav_items: hidden }),
    onSuccess: (fresh) => {
      notify.success(t("profile.navSaved"));
      qc.setQueryData(["my-settings"], fresh);
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const hidden = new Set(q.data?.hidden_nav_items ?? []);

  const toggle = (key: string, checked: boolean) => {
    const next = new Set(hidden);
    if (checked) next.delete(key);
    else next.add(key);
    m.mutate(Array.from(next));
  };

  const allowedItems = NAV_ITEMS.filter((it) =>
    canViewNavItem(user, it.permission),
  );
  const sections: {
    key: string;
    title: string;
    items: typeof allowedItems;
  }[] = [
    {
      key: "ws",
      title: t(NAV_GROUPS.ws.i18nKey, { defaultValue: NAV_GROUPS.ws.label }),
      items: allowedItems.filter((it) => it.group === "ws"),
    },
    {
      key: "sys",
      title: t(NAV_GROUPS.sys.i18nKey, { defaultValue: NAV_GROUPS.sys.label }),
      items: allowedItems.filter((it) => it.group === "sys"),
    },
    {
      key: "root",
      title: t("profile.navGeneralSections"),
      items: allowedItems.filter((it) => it.group === "root"),
    },
  ].filter((sec) => sec.items.length > 0);

  return (
    <Card loading={q.isLoading}>
      <QueryErrorAlert error={q.error} onRetry={() => q.refetch()} />
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title={t("profile.navInfoTitle")}
        description={t("profile.navInfoDesc")}
      />

      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        {sections.map((sec) => (
          <div
            key={sec.key}
            style={{
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: token.borderRadiusLG,
              padding: "14px 16px",
            }}
          >
            <Typography.Text
              strong
              style={{ display: "block", marginBottom: 10, fontSize: 13 }}
            >
              {sec.title}
            </Typography.Text>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                gap: 10,
              }}
            >
              {sec.items.map((it) => {
                const visible = !hidden.has(it.key);
                const IconComp = it.icon;
                const labelText = it.i18nKey
                  ? t(it.i18nKey, { defaultValue: it.label })
                  : it.label;
                return (
                  <Checkbox
                    key={it.key}
                    checked={visible}
                    disabled={m.isPending}
                    onChange={(e) => toggle(it.key, e.target.checked)}
                  >
                    <Space size={6}>
                      <IconComp style={{ color: token.colorTextSecondary }} />
                      <span>{labelText}</span>
                    </Space>
                  </Checkbox>
                );
              })}
            </div>
          </div>
        ))}
      </Space>

      {hidden.size > 0 && (
        <div style={{ marginTop: 16 }}>
          <Button
            size="small"
            disabled={m.isPending}
            onClick={() => m.mutate([])}
          >
            {t("profile.showAllNavItems")}
          </Button>
        </div>
      )}
    </Card>
  );
}
