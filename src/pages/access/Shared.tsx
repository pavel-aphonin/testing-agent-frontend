import { trAccess } from "@/i18n/access";
import { type ReactNode, useEffect, useRef } from "react";
import {
  ArrowLeftOutlined,
  CheckOutlined,
  CloseOutlined,
  InfoCircleOutlined,
  RightOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
export function Row({
  icon = <SettingOutlined />,
  title,
  sub,
  go,
  tone = "",
  selected,
  textTone = "",
}: {
  icon?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  go?: () => void;
  tone?: string;
  selected?: boolean;
  textTone?: string;
}) {
  const children = (
    <>
      <span className={"ac-symbol " + tone}>{icon}</span>
      <span className="ac-copy">
        <b>{title}</b>
        {sub && <small className={textTone}>{sub}</small>}
      </span>
      {selected ? <CheckOutlined /> : go && <RightOutlined />}
    </>
  );
  return go ? (
    <button
      className="access-row"
      type="button"
      aria-pressed={selected}
      onClick={go}
    >
      {children}
    </button>
  ) : (
    <div className="access-row">{children}</div>
  );
}
export function Panel({
  title,
  sub,
  back = trAccess("Назад"),
  busy = false,
  onClose,
  onBack,
  children,
}: {
  title: string;
  sub?: string;
  back?: string;
  busy?: boolean;
  onBack: () => void;
  onClose?: () => void;
  children: ReactNode;
}) {
  const nav = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current
      ?.closest(".access-card")
      ?.scrollIntoView({ block: "nearest" });
  }, [title]);
  useEffect(() => {
    if (busy) return;
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        document.querySelector(".access-card fieldset[disabled]") ||
        Array.from(document.querySelectorAll('[role="dialog"]')).some(
          (dialog) => dialog.getClientRects().length > 0,
        ) ||
        e.target instanceof HTMLSelectElement
      )
        return;
      e.preventDefault();
      onBack();
    }
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [busy, onBack]);
  return (
    <>
      <div className="access-top">
        <button className="access-back" onClick={onBack} disabled={busy}>
          <ArrowLeftOutlined />
          {back}
        </button>
        <button
          className="access-back close"
          disabled={busy}
          aria-label={trAccess("Закрыть")}
          onClick={onClose ?? (() => nav("/runs"))}
        >
          <CloseOutlined />
        </button>
      </div>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <p className="access-sub">{sub}</p>
      <div className="access-body" key={title}>
        {children}
      </div>
    </>
  );
}
export function Note({
  children,
  icon = <InfoCircleOutlined />,
  error = false,
}: {
  children: ReactNode;
  icon?: ReactNode;
  error?: boolean;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={"access-note " + (error ? "bad" : "link")}
    >
      {icon}
      <span>{children}</span>
    </div>
  );
}
export function Actions({
  label,
  run,
  cancel,
  alt = trAccess("Отмена"),
  disabled = false,
}: {
  label: string;
  run: () => void;
  cancel?: () => void;
  alt?: string;
  disabled?: boolean;
}) {
  return (
    <div className="access-actions">
      <button
        className="access-action primary"
        type="button"
        disabled={disabled}
        onClick={run}
      >
        {label}
      </button>
      {cancel && (
        <button className="access-action" type="button" onClick={cancel}>
          {alt}
        </button>
      )}
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="ac-field">
      {label}
      {children}
    </label>
  );
}
