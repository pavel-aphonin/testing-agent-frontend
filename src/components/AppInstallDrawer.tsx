import { Alert, Button, Form, Input } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EditorDrawer } from "./EditorDrawer";
import { SettingField, localizedField } from "./AppSettingField";
import type { AppPackageVersionRead } from "@/types";
import { installApp } from "@/api/apps";

export function AppInstallDrawer({
  version,
  workspace,
  onDone,
  onCancel,
}: {
  version: AppPackageVersionRead;
  workspace: { id: string; name: string };
  onDone: () => void;
  onCancel: () => void;
}) {
  const en = useTranslation().i18n.language.startsWith("en");
  const [form] = Form.useForm();
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const fields = version.manifest.settings_schema ?? [];
  const permissions = version.manifest.permissions_required ?? [];
  const names: Record<string, string> = {
    "runs.view": en ? "View runs" : "Просмотр запусков",
    "defects.view": en ? "View defects" : "Просмотр дефектов",
  };
  async function submit() {
    if (pending) return;
    if (!confirm) {
      try {
        await form.validateFields();
      } catch {
        return;
      }
      setConfirm(true);
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      await installApp(workspace.id, {
        app_package_id: version.app_package_id,
        version_id: version.id,
        settings: form.getFieldsValue(),
      });
      form.resetFields();
      onDone();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <EditorDrawer
      open
      title={
        confirm
          ? en
            ? "App permissions"
            : "Разрешения приложения"
          : en
            ? "Set up integration"
            : "Настройка интеграции"
      }
      onCancel={() => {
        form.resetFields();
        onCancel();
      }}
      onOk={submit}
      cancelText={en ? "Cancel" : "Отмена"}
      confirmLoading={pending}
      okText={
        confirm
          ? en
            ? "Install"
            : "Установить"
          : en
            ? "Review access"
            : "Проверить доступ"
      }
    >
      <p>
        <strong>{version.manifest.name}</strong> · {version.version}
      </p>
      <Form
        layout="vertical"
        form={form}
        onFinish={() => {
          if (!confirm) setConfirm(true);
        }}
      >
        <Form.Item label={en ? "Workspace" : "Рабочее пространство"}>
          <Input readOnly value={workspace.name} />
        </Form.Item>
        <div hidden={confirm}>
          {fields.map((field) => (
            <SettingField
              key={field.code}
              field={localizedField(field, en, version.manifest.code)}
            />
          ))}
        </div>
      </Form>
      {confirm && (
        <>
          {permissions.length ? (
            <ul>
              {permissions.map((code) => (
                <li key={code}>{names[code] || code}</li>
              ))}
            </ul>
          ) : (
            <p>
              {en
                ? "No permissions listed in the manifest."
                : "В манифесте нет запрошенных разрешений."}
            </p>
          )}
          <Alert
            type="info"
            showIcon
            title={
              en
                ? "The app will be installed in the selected workspace."
                : "Приложение будет установлено в выбранном пространстве."
            }
          />
          <Button
            type="link"
            onClick={() => setConfirm(false)}
            disabled={pending}
          >
            {en ? "Edit settings" : "Изменить настройки"}
          </Button>
        </>
      )}
      {failed && (
        <Alert
          type="error"
          showIcon
          title={
            en
              ? "Installation failed. Check your settings and permissions."
              : "Не удалось установить приложение. Проверьте настройки и права доступа."
          }
        />
      )}
    </EditorDrawer>
  );
}
