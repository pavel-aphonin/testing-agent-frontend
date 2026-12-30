import { tracedFetch } from "@/observability/http";
import { FocusMark } from "@/components/BrandMark";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { resolveApiBaseUrl } from "@/api/base";
import { readPromoAttribution } from "./attribution";
import { asset, type Palette } from "./art";
import type { Copy } from "./content";

type Status = "editing" | "invalid" | "sending" | "received" | "failed";

export function Access({ copy, en, close, theme }: { theme: Palette; copy: Copy; en: boolean; close: () => void }) {
  const f = copy.form;
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("editing");
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const invalid = status === "invalid";
  const sending = status === "sending";
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (status === "invalid" && (window.visualViewport?.height ?? innerHeight) < 120) {
      // Make room for the validation message when the keyboard fills the screen.
      input.current?.blur();
    } else if (status === "editing" || status === "invalid") input.current?.focus();
    else result.current?.focus();
  }, [status]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (request.current) return;
    if (!input.current?.validity.valid || !email.split("@")[1]?.includes(".")) {
      setStatus("invalid");
      input.current?.focus();
      return;
    }
    const ctrl = new AbortController();
    request.current = ctrl;
    const timeout = window.setTimeout(() => ctrl.abort(), 15000);
    setStatus("sending");
    try {
      const response = await tracedFetch(resolveApiBaseUrl().replace(/\/$/, "") + "/api/help/access-requests", {
        method: "POST", signal: ctrl.signal, credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          language: en ? "en" : "ru",
          attribution: readPromoAttribution(window.location.search),
        }),
      });
      if (response.status === 422) setStatus("invalid");
      else if (response.status === 202 && (await response.json()).accepted === true) setStatus("received");
      else setStatus("failed");
    } catch {
      setStatus("failed");
    } finally {
      window.clearTimeout(timeout);
      request.current = null;
    }
  }
  if (status === "failed" || status === "received") {
    const ok = status === "received";
    return <div className={"lp-result " + (ok ? "success" : "failure")}>
      <div aria-hidden="true">
        <img src={asset(theme, ok ? "Success" : "Failure")} width="48" alt="" />
        <img src={asset(theme, ok ? "Tick" : "Warning")} width="26" alt="" />
      </div>
      <h2 tabIndex={-1} ref={result} id="lp-title">{ok ? f.received : f.failed}</h2>
      <p>{ok ? f.response.replace("{email}", () => email.trim()) : f.retry}</p>
      <button className="pill primary" onClick={ok ? close : () => setStatus("editing")}>{ok ? f.done : f.back}</button>
    </div>;
  }
  return <form aria-busy={sending} onSubmit={submit} noValidate>
    <div className="lp-mark" aria-hidden="true"><FocusMark /></div>
    <h2 id="lp-title">{copy.request}</h2>
    <p>{f.intro}</p>
    <label htmlFor="lp-email">{f.email}</label>
    <input ref={input} id="lp-email" type="email" autoComplete="email" maxLength={254}
      required placeholder="name@company.com" value={email} readOnly={sending}
      aria-invalid={invalid} aria-describedby={invalid ? "lp-error" : undefined}
      onChange={e => { setEmail(e.target.value); if (invalid) setStatus("editing"); }} />
    <div id="lp-error" role="alert">{invalid && (email ? (en ? "Enter a valid email address." : "Проверьте адрес почты.") : f.error)}</div>
    <button className="pill primary" type="submit" disabled={sending} aria-live="polite">
      {sending ? f.sending : invalid ? f.edit : f.submit}
      {!sending && <img src={asset(theme, "FormArrow")} width="19" alt="" />}
    </button>
  </form>;
}
