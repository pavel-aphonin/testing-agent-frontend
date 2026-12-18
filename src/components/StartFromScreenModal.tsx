import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Form,
  InputNumber,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { startFromScreen } from "@/api/runs";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { notify } from "@/utils/notify";

/**
 * PER-41: confirmation modal for "start a new run from this screen".
 * Triggered from the graph node context menu or ScreenDetailDrawer.
 */

interface Props {
  open: boolean;
  sourceRunId: string;
  screenHash: string | null;
  screenName?: string | null;
  defaultMode?: string;
  onClose: () => void;
}

interface FormShape {
  mode: string;
  max_steps: number;
}

export function StartFromScreenModal({
  open,
  sourceRunId,
  screenHash,
  screenName,
  defaultMode,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const [form] = Form.useForm<FormShape>();
  const nav = useNavigate();
  const qc = useQueryClient();
  const modesDict = useSystemDict("exploration-modes", true);
  const modeOptions =
    modesDict.rows.length > 0
      ? modesDict.rows.map((r) => ({ value: r.code, label: r.name }))
      : [
          { value: "ai", label: t("newRunModal.modes.ai") },
          { value: "hybrid", label: t("newRunModal.modes.hybrid") },
          { value: "mc", label: t("newRunModal.modes.mc") },
        ];

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        mode: defaultMode ?? "ai",
        max_steps: 30,
      });
    }
  }, [open, screenHash, defaultMode, form]);

  const m = useMutation({
    mutationFn: (v: FormShape) =>
      startFromScreen(sourceRunId, {
        target_screen_hash: screenHash!,
        mode: v.mode,
        max_steps: v.max_steps,
      }),
    onSuccess: (created) => {
      notify.success(t("startFromScreenModal.createdSuccess"));
      qc.invalidateQueries({ queryKey: ["runs"] });
      onClose();
      nav(`/runs/${created.id}/progress`);
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  return (
    <Modal
      open={open}
      title={t("startFromScreenModal.title")}
      width="min(520px, calc(100vw - 24px))"
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t("startFromScreenModal.startBtn")}
      cancelText={t("common.cancel")}
      confirmLoading={m.isPending}
      destroyOnHidden
    >
      {screenHash && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title={
            <Space size={6} wrap>
              <span>{t("startFromScreenModal.targetScreen")}</span>
              <Typography.Text strong>
                {screenName ||
                  t("screenDrawer.screenWithHash", {
                    hash: screenHash.slice(0, 8),
                  })}
              </Typography.Text>
              <Tag style={{ margin: 0, fontFamily: "monospace", fontSize: 11 }}>
                {screenHash.slice(0, 8)}
              </Tag>
            </Space>
          }
        />
      )}
      <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
        {t("startFromScreenModal.description")}
      </Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        onFinish={(v) => {
          if (!screenHash || m.isPending) return;
          m.mutate(v);
        }}
      >
        <Form.Item
          name="mode"
          label={t("startFromScreenModal.modeLabel")}
        >
          <Select options={modeOptions} loading={modesDict.isLoading} />
        </Form.Item>
        <Form.Item
          name="max_steps"
          label={t("startFromScreenModal.maxStepsLabel")}
          rules={[
            {
              required: true,
              message: t("startFromScreenModal.maxStepsRequired"),
            },
          ]}
        >
          <InputNumber
            autoFocus
            min={1}
            max={1000}
            step={10}
            style={{ width: "100%" }}
            onPressEnter={() => form.submit()}
          />
        </Form.Item>
        <button
          type="submit"
          style={{ display: "none" }}
          tabIndex={-1}
          aria-hidden="true"
        />
      </Form>
    </Modal>
  );
}
