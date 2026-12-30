import { useContext, useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RunProfileHost } from "@/components/RunProfileHost";
import { AccessNavigation } from "./AccessNavigation";
import "./access.css";

export function RunProfilePanel({
  children,
  active = "keys",
  className = "",
}: {
  children: ReactNode;
  active?: "keys" | "computers" | "roles";
  className?: string;
}) {
  const setViews = useContext(RunProfileHost);
  useLayoutEffect(() => {
    if (!setViews) return;
    const y = window.scrollY;
    setViews((n) => n + 1);
    window.scrollTo(0, 0);
    return () => {
      setViews((n) => Math.max(0, n - 1));
      window.scrollTo(0, y);
    };
  }, [setViews]);
  const panel = (
    <div className={"access-shell " + className}>
      <AccessNavigation page={active} />
      <section className="access-card">{children}</section>
    </div>
  );
  const main = document.getElementById("ta-main-content");
  return main && setViews ? createPortal(panel, main) : panel;
}
