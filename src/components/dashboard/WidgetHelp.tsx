import { Modal, Typography } from "antd";
import { useTranslation } from "react-i18next";

import type { DashboardWidgetRead } from "@/types";

export function WidgetHelp({
  widget,
  open,
  onClose,
}: {
  widget: DashboardWidgetRead;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const title = t(`widgetHelp.items.${widget.widget_type}.title`, {
    defaultValue: t("widgetHelp.fallbackTitle"),
  });
  const body = t(`widgetHelp.items.${widget.widget_type}.body`, {
    defaultValue: t("widgetHelp.fallbackBody"),
  });

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={onClose}
      title={title}
      footer={null}
      destroyOnHidden
    >
      <Typography.Paragraph>{body}</Typography.Paragraph>
      <Typography.Title level={5} style={{ marginTop: 16 }}>
        {t("widgetHelp.currentSettings")}
      </Typography.Title>
      <ul style={{ paddingLeft: 20, margin: 0 }}>
        <li>
          <Typography.Text>{t("widgetHelp.typePrefix")}</Typography.Text>
          <Typography.Text strong>{title}</Typography.Text>
        </li>
        <li>
          <Typography.Text>{t("widgetHelp.datasourcePrefix")}</Typography.Text>
          <Typography.Text code>{widget.datasource_code ?? "—"}</Typography.Text>
        </li>
        {widget.datasource_params && (
          <li>
            <Typography.Text>{t("widgetHelp.paramsPrefix")}</Typography.Text>
            <Typography.Text code>
              {JSON.stringify(widget.datasource_params)}
            </Typography.Text>
          </li>
        )}
      </ul>
    </Modal>
  );
}
