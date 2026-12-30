import type { ReactNode } from "react";
import { Button, Drawer, Space } from "antd";

interface EditorProps {
  title: ReactNode;
  children: ReactNode;
  open: boolean;
  confirmLoading: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onOk: () => void;
  okText: string;
  cancelText: string;
}

export function EditorDrawer({
  title,
  children,
  open,
  onCancel,
  onOk,
  okText,
  cancelText,
  disabled,
  confirmLoading,
}: EditorProps) {
  return (
    <Drawer
      open={open}
      title={title}
      onClose={onCancel}
      placement="right"
      rootClassName="mk-editor"
      size="min(530px, 100vw)"
      destroyOnHidden
      keyboard={!confirmLoading}
      closable={!confirmLoading}
      mask={{ closable: !confirmLoading }}
      footer={
        <Space wrap>
          <Button disabled={confirmLoading} onClick={onCancel}>
            {cancelText}
          </Button>
          <Button
            type="primary"
            loading={confirmLoading}
            disabled={disabled}
            onClick={onOk}
          >
            {okText}
          </Button>
        </Space>
      }
    >
      {children}
    </Drawer>
  );
}
