import {
  EyeInvisibleOutlined,
  EyeOutlined,
  HolderOutlined,
  DownOutlined,
  UpOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Modal, Select } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getTablePrefs, setTablePrefs } from "@/api/tablePrefs";
import { notify } from "@/utils/notify";
import { useAuthStore } from "@/store/auth";
import { useRunCopy } from "./RunDesign";

const defaults = ["title", "bundle_id", "mode", "status", "steps", "actions"];
const all = [
  ...defaults.slice(0, -1),
  "created_at",
  "finished_at",
  "max_steps",
  "actions",
];
const table = "runs.v15";
export function useRunColumns() {
  const user = useAuthStore((s) => s.user?.id);
  const queryKey = ["table-prefs", table, user];
  const prefs = useQuery({
    queryKey,
    queryFn: () => getTablePrefs(table),
    staleTime: 300000,
  });
  const visible = prefs.data?.visible_columns?.filter((k) => all.includes(k));
  const columns = visible?.length
    ? [
        ...new Set([
          ...(visible.includes("title") ? [] : ["title"]),
          ...visible,
          "actions",
        ]),
      ]
    : defaults;
  const qc = useQueryClient();
  const tr = useRunCopy();
  const { t } = useTranslation();
  const labels: Record<string, string> = {
    title: t("runs.columns.title"),
    bundle_id: t("runs.columns.app"),
    mode: t("runs.columns.mode"),
    status: t("runs.columns.status"),
    steps: tr("Шаги", "Steps"),
    created_at: t("runs.columns.created"),
    finished_at: t("runs.columns.finished"),
    max_steps: t("runs.columns.maxSteps"),
    actions: t("common.actions"),
  };
  const [draft, setDraft] = useState<string[] | null>(null);
  const [order, arrange] = useState(all);
  const [drag, setDrag] = useState("");
  const [mode, filter] = useState("");
  const save = useMutation({
    mutationFn: (next: string[]) =>
      setTablePrefs(table, { ...prefs.data, visible_columns: next }),
    onSuccess: (_, next) => {
      qc.setQueryData(queryKey, { ...prefs.data, visible_columns: next });
      notify.success(tr("Порядок сохранён", "Column order saved"));
      setDraft(null);
    },
    onError: () =>
      notify.error(
        tr("Не удалось сохранить настройки колонок", "Could not save columns"),
      ),
  });
  function move(key: string, index: number) {
    if (index < 0 || index >= order.length || !order.includes(key)) return;
    const next = order.filter((k) => k !== key);
    next.splice(index, 0, key);
    arrange(next);
  }
  const show = (active: string) => {
    filter(active);
    setDraft(columns);
    arrange(
      columns.join() === defaults.join()
        ? all
        : [...new Set([...columns, ...all])],
    );
  };
  const dialog = (
    modes: { value: string; label: string }[],
    onMode: (value: string) => void,
  ) => (
    <Modal
      width={474}
      centered
      open={!!draft}
      className="mk-run-modal mk-cols"
      title={tr("Настроить колонки", "Choose columns")}
      onCancel={() => setDraft(null)}
      okText={t("common.save")}
      cancelText={t("common.cancel")}
      confirmLoading={save.isPending}
      onOk={async () => {
        try {
          await save.mutateAsync(order.filter((k) => draft?.includes(k)));
          onMode(mode);
        } catch {
          /* mutation reports the error */
        }
      }}
    >
      {order.map((key, i) => (
        <div
          key={key}
          className="mk-col-option"
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("text/plain", key);
            setDrag(key);
          }}
          onDragEnd={() => setDrag("")}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            move(drag, i);
            setDrag("");
          }}
        >
          <HolderOutlined aria-hidden />
          <button
            type="button"
            aria-pressed={draft?.includes(key)}
            disabled={key === "actions" || key === "title"}
            onClick={() =>
              setDraft((prev) =>
                prev?.includes(key)
                  ? prev.filter((k) => k !== key)
                  : [...(prev || []), key],
              )
            }
          >
            {draft?.includes(key) ? <EyeOutlined /> : <EyeInvisibleOutlined />}
            {labels[key]}
          </button>
          <Button
            type="text"
            icon={<UpOutlined />}
            disabled={!i}
            aria-label={tr("Выше · ", "Move up · ") + labels[key]}
            onClick={() => move(key, i - 1)}
          />
          <Button
            type="text"
            icon={<DownOutlined />}
            disabled={i === order.length - 1}
            aria-label={tr("Ниже · ", "Move down · ") + labels[key]}
            onClick={() => move(key, i + 1)}
          />
        </div>
      ))}
      <Select
        style={{ width: "100%", marginTop: 10 }}
        allowClear
        value={mode || undefined}
        onChange={(v) => filter(v || "")}
        placeholder={t("runs.filterModePlaceholder")}
        aria-label={t("runs.filterModeAria")}
        options={modes}
      />
    </Modal>
  );
  return { labels, columns, show, dialog, busy: prefs.isLoading };
}
