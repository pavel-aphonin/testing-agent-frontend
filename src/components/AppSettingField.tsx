import { QuestionCircleOutlined } from "@ant-design/icons";
import { Form, Input, InputNumber, Select, Space, Switch, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import type { AppManifestSetting } from "@/types";

const labels: Record<string, string> = {
  api_url: "Server URL",
  api_token: "Access key",
  system_id: "System ID",
  default_model: "Default model",
  api_email: "Email",
  default_issue_type: "Default issue type",
  priorities: "Priorities",
  auto_create_priorities: "Automatically create issues for priorities",
  enable_defect_enrichment: "Improve issue descriptions",
  enrichment_prompt: "Instructions",
  auto_enrich_priorities: "Automatically improve issues for priorities",
  greeting: "Greeting",
  webhook_url: "Webhook URL",
  jira_url: "Jira URL",
  project_key: "Project key",
};

export function localizedField(
  field: AppManifestSetting,
  en: boolean,
  code: string,
): AppManifestSetting {
  if (
    !en ||
    !["genai-integration", "jira-integration", "hello-world"].includes(code) ||
    !labels[field.code]
  )
    return field;
  return { ...field, name: labels[field.code] };
}
export function SettingField({ field }: { field: AppManifestSetting }) {
  const { t } = useTranslation();
  const rules = field.required
    ? [
        {
          required: true,
          message: t("workspaceApps.fieldRequired", { name: field.name }),
        },
      ]
    : undefined;

  const label = (
    <Space size={4}>
      <span>{field.name}</span>
      {field.description && (
        <Tooltip title={field.description}>
          <QuestionCircleOutlined style={{ opacity: 0.6, cursor: "help" }} />
        </Tooltip>
      )}
    </Space>
  );

  if (field.type === "boolean") {
    return (
      <Form.Item
        name={field.code}
        label={label}
        valuePropName="checked"
        initialValue={field.default ?? false}
      >
        <Switch aria-label={field.name} />
      </Form.Item>
    );
  }
  if (field.type === "number") {
    return (
      <Form.Item
        name={field.code}
        label={label}
        rules={rules}
        initialValue={field.default}
      >
        <InputNumber style={{ width: "100%" }} aria-label={field.name} />
      </Form.Item>
    );
  }
  if (field.type === "enum") {
    return (
      <Form.Item
        name={field.code}
        label={label}
        rules={rules}
        initialValue={field.default}
      >
        <Select
          aria-label={field.name}
          options={(field.enum_values ?? []).map((v) => ({
            value: v,
            label: v,
          }))}
        />
      </Form.Item>
    );
  }
  if (field.type === "secret") {
    return (
      <Form.Item name={field.code} label={label} rules={rules}>
        <Input.Password autoComplete="off" aria-label={field.name} />
      </Form.Item>
    );
  }
  if (field.type === "text") {
    return (
      <Form.Item
        name={field.code}
        label={label}
        rules={rules}
        initialValue={field.default}
      >
        <Input.TextArea
          autoSize={{ minRows: 3, maxRows: 10 }}
          aria-label={field.name}
        />
      </Form.Item>
    );
  }
  return (
    <Form.Item
      name={field.code}
      label={label}
      rules={rules}
      initialValue={field.default}
    >
      <Input aria-label={field.name} />
    </Form.Item>
  );
}
