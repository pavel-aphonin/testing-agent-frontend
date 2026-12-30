import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Form,
  InputNumber,
  Modal,
  Select,
  Input,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { startFromScreen } from "@/api/runs";
import { useSystemDict } from "@/hooks/useSystemDictionaries";
import { listActiveDevices } from "@/api/devices";
import type { Run, RunEdgeSummary } from "@/types";
import { useRunCopy } from "./runs/RunDesign";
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
  source: Run;
  edges: RunEdgeSummary[];
  workspaceId?: string|null;
  names: Map<string,string>;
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
  defaultMode, source, workspaceId, edges, names,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const [form] = Form.useForm<FormShape>();
  const nav = useNavigate();
  const tr = useRunCopy();
  const [settings, setSettings] = useState(false);
  const [device, setDevice] = useState<string>();
  const devices = useQuery({
    queryKey:["start-devices",workspaceId],
    queryFn:()=>listActiveDevices(workspaceId),
    enabled:open && Boolean(workspaceId),
  });
  const deviceOptions = devices.data?.filter(d=>d.platform === source.platform)
    .map(d=>({value:d.id,label:d.name})) ?? [];
  // Match the replay service's root and first-discovered, shortest path.
  const path = useMemo(() => {
    if (!open || !screenHash || !edges.length) return "";
    const ordered=[...edges].sort((a,b)=>a.step_idx-b.step_idx);
    const targets=new Set(ordered.map(e=>e.target_screen_hash));
    const root=(ordered.find(e=>!targets.has(e.source_screen_hash)) ?? ordered[0]).source_screen_hash;
    const links=new Map<string,string[]>();
    for (const edge of ordered) {
      if(!links.has(edge.source_screen_hash)) links.set(edge.source_screen_hash,[]);
      links.get(edge.source_screen_hash)!.push(edge.target_screen_hash);
    }
    const queue=[root], seen=new Map([[root,""]]);
    for(const current of queue){
      if(current===screenHash){
        const parts=[];
        for(let key:string=current;key;key=seen.get(key)??"") parts.push(names.get(key)||key.slice(0,8));
        return parts.reverse().join(" → ");
      }
      for(const next of links.get(current)??[]) {
        if(seen.has(next))continue;
        seen.set(next,current); queue.push(next);
      }
    }
    return "";
  },[edges,open,screenHash,names]);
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
      setSettings(false);setDevice(undefined);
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
        device_config_id: device,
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
      title={settings ? tr("Настройки запуска","Run settings") : tr("Запуск с экрана","Start from screen")}
      width="min(612px, calc(100vw - 24px))"
      rootClassName="mk-from-screen-overlay"
      className="mk-run-modal mk-from-screen"
      centered
      onCancel={() => { if(!m.isPending) onClose(); }}
      onOk={() => { if(settings) form.submit(); else setSettings(true); }}
      okText={settings ? t("startFromScreenModal.startBtn") : tr("К настройкам","Settings")}
      cancelText={settings ? tr("Назад","Back") : t("common.cancel")}
      footer={(_, { OkBtn }) => <>
        <Button disabled={m.isPending} onClick={()=>settings?setSettings(false):onClose()}>
          {settings ? tr("Назад","Back") : t("common.cancel")}
        </Button>
        <OkBtn />
      </>}
      confirmLoading={m.isPending}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        disabled={m.isPending}
        onFinish={(v) => {
          if (!screenHash || m.isPending || !settings) return;
          m.mutate(v);
        }}
      >
        <div hidden={settings}>
          <Form.Item label={tr("Начальный экран","Starting screen")}>
            <Input readOnly value={screenName || screenHash?.slice(0,8) || ""} />
          </Form.Item>
          <Form.Item label={tr("Сборка","Build")}>
            <Input readOnly value={source.app_file_path?.split(/[\\/]/).pop() || source.bundle_id} />
          </Form.Item>
          <Form.Item label={tr("Устройство","Device")}>
            <Select loading={devices.isFetching} value={device} onChange={setDevice}
              allowClear placeholder={source.device_type || tr("Исходное устройство","Original device")}
              options={deviceOptions} />
          </Form.Item>
          <Form.Item label={tr("Путь","Path")}><Input readOnly value={path || "—"} title={path} /></Form.Item>
          <Alert type="info" showIcon title={tr("Агент повторит сохранённые шаги до выбранного экрана.","The agent will replay the saved steps to the selected screen.")} />
        </div>
        <div hidden={!settings}>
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
            min={1}
            max={1000}
            step={10}
            style={{ width: "100%" }}
          />
        </Form.Item>
        <button
          type="submit"
          style={{ display: "none" }}
          tabIndex={-1}
          aria-hidden="true"
        />
        </div>
      </Form>
    </Modal>
  );
}
