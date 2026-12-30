import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloseOutlined,
  HolderOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { Button, Checkbox, Popover } from "antd";
import { useEffect, useRef, useState } from "react";
import "./column-chooser.css";

export type ColumnLayout = {
  column_order: string[];
  visible_columns: string[];
};
type Field = {
  key: string;
  title: string;
  toggleable?: boolean;
  fixed?: "left" | "right";
};

export function normalizeColumns(
  fields: Field[],
  defaults: string[],
  saved: Partial<ColumnLayout>,
): ColumnLayout {
  const keys = fields.map((f) => f.key);
  const valid = (a: unknown): string[] =>
    Array.isArray(a) ? a.filter((k) => keys.includes(k)) : [];
  const ordered = [...new Set([...valid(saved.column_order), ...keys])];
  const available = fields.filter((f) => f.toggleable !== false);
  const pinned = fields.filter((f) => f.toggleable === false).map((f) => f.key);
  const selected = valid(saved.visible_columns);
  const visible = available.some((f) => selected.includes(f.key))
    ? selected
    : defaults;
  const column_order = fields.map((f) => f.key);
  const movable = ordered.filter((k) =>
    fields.some((f) => f.key === k && !f.fixed && f.toggleable !== false),
  );
  let index = 0;
  fields.forEach((f, i) => {
    if (movable.includes(f.key)) column_order[i] = movable[index++];
  });
  return {
    column_order,
    visible_columns: column_order.filter(
      (k) => visible.includes(k) || pinned.includes(k),
    ),
  };
}

type Props = {
  fields: Field[];
  layout: ColumnLayout;
  defaults: string[];
  label: string;
  en: boolean;
  busy: boolean;
  save: (next: ColumnLayout) => Promise<unknown>;
};
export function ColumnChooser({
  fields,
  layout,
  defaults,
  label,
  en,
  busy,
  save,
}: Props) {
  const [draft, setDraft] = useState<ColumnLayout | null>(null);
  const [drag, setDrag] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const expanded = Boolean(draft);
  useEffect(() => {
    if (!expanded) return;
    const timer = requestAnimationFrame(() =>
      box.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(timer);
  }, [expanded]);
  const close = () => {
    setDraft(null);
    setDrag("");
    trigger.current?.focus({ preventScroll: true });
  };
  const current = draft ?? layout;
  const find = (key: string) => fields.find((f) => f.key === key);
  const movable = current.column_order.filter((k) => {
    const f = find(k);
    return f && !f.fixed && f.toggleable !== false;
  });
  function move(key: string, target: number) {
    if (
      busy ||
      !movable.includes(key) ||
      target < 0 ||
      target >= movable.length
    )
      return;
    const ordered = movable.filter((k) => k !== key);
    ordered.splice(target, 0, key);
    let n = 0;
    const column_order = current.column_order.map((k) =>
      movable.includes(k) ? ordered[n++] : k,
    );
    setDraft({ ...current, column_order });
  }
  const checked = current.visible_columns;
  const count = checked.filter((k) => find(k)?.toggleable !== false).length;
  const rows = current.column_order.flatMap((k) => find(k) ?? []);
  const content = (
    <div
      ref={box}
      className="mk-columns"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (!busy) close();
        }
      }}
    >
      <header>
        <b>{label}</b>
        <Button
          size="small"
          type="text"
          icon={<CloseOutlined />}
          aria-label={en ? "Close" : "Закрыть"}
          onClick={close}
          disabled={busy}
        />
      </header>
      <div className="mk-columns-list">
        {rows.map((f) => {
          const k = f.key,
            i = movable.indexOf(k),
            selected = checked.includes(k);
          return (
            <div
              key={k}
              className={"mk-column-option" + (drag === k ? " moving" : "")}
              onDragOver={(e) => {
                if (i >= 0) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                move(drag, i);
                setDrag("");
              }}
            >
              <span
                className="mk-column-handle"
                aria-hidden
                draggable={!busy && i >= 0}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", k);
                  setDrag(k);
                }}
                onDragEnd={() => setDrag("")}
              >
                {i >= 0 && <HolderOutlined />}
              </span>
              <Checkbox
                checked={selected}
                disabled={
                  busy || f.toggleable === false || (count <= 1 && selected)
                }
                onChange={() =>
                  setDraft({
                    ...current,
                    visible_columns: selected
                      ? checked.filter((v) => v !== k)
                      : [...checked, k],
                  })
                }
              >
                {f.title}
              </Checkbox>
              {i >= 0 && (
                <div className="mk-column-arrows">
                  <Button
                    size="small"
                    type="text"
                    icon={<ArrowUpOutlined />}
                    disabled={busy || i === 0}
                    aria-label={(en ? "Move up " : "Выше · ") + f.title}
                    onClick={() => move(k, i - 1)}
                  />
                  <Button
                    size="small"
                    type="text"
                    icon={<ArrowDownOutlined />}
                    disabled={busy || i === movable.length - 1}
                    aria-label={(en ? "Move down " : "Ниже · ") + f.title}
                    onClick={() => move(k, i + 1)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <footer>
        <Button
          disabled={busy}
          onClick={() => setDraft(normalizeColumns(fields, defaults, {}))}
        >
          {en ? "Reset" : "Сбросить"}
        </Button>
        <Button
          type="primary"
          loading={busy}
          onClick={async () => {
            try {
              await save(normalizeColumns(fields, defaults, current));
              close();
            } catch {
              /* Preserve draft on write failure. */
            }
          }}
        >
          {en ? "Done" : "Готово"}
        </Button>
      </footer>
    </div>
  );
  return (
    <Popover
      arrow={false}
      trigger="click"
      placement="bottomRight"
      destroyOnHidden
      open={expanded}
      content={content}
      onOpenChange={(open) => {
        if (!busy) {
          setDraft(open ? layout : null);
          setDrag("");
        }
      }}
    >
      <Button
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        icon={<SettingOutlined />}
        aria-label={label}
      >
        {label}
      </Button>
    </Popover>
  );
}
