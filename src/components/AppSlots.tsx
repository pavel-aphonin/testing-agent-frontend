import { useQuery } from "@tanstack/react-query";
import { Button, Tooltip } from "antd";
import { Suspense, lazy, useState } from "react";

import { listInstallations } from "@/api/apps";
import { useWorkspaceStore } from "@/store/workspace";
import type { AppInstallationRead } from "@/types";
import { resolveDynamicIcon } from "@/utils/dynamicIcons";

const LazyAppRunner = lazy(() =>
  import("@/components/AppRunner").then((m) => ({ default: m.AppRunner })),
);

interface Props {
  slot: "sidebar" | "top_bar" | "corner" | "run_actions" | string;
  /** Only used for the corner slot — fixed positioning. */
  fixed?: boolean;
  /** Extra key/values passed to the iframe on bootstrap.
   *  Example: `{ run_id: "..." }` on the run-results page. */
  contextData?: Record<string, unknown>;
}

/**
 * Renders buttons for every enabled installation whose `manifest.ui_slots`
 * contains an entry matching `slot`. Click → opens the lazy-loaded iframe modal.
 *
 * Keeps its own modal state so multiple slot hosts on one page don't
 * trip over each other.
 */
export function AppSlots({ slot, fixed = false, contextData }: Props) {
  const ws = useWorkspaceStore((s) => s.current);
  const [runnerMounted, setRunnerMounted] = useState(false);
  const [active, setActive] = useState<{
    inst: AppInstallationRead;
    path: string;
  } | null>(null);

  const installedQ = useQuery({
    queryKey: ["ws-apps", ws?.id ?? "none"],
    queryFn: () => (ws ? listInstallations(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const entries = (installedQ.data ?? [])
    .filter((i) => i.is_enabled)
    .filter((i) => !i.user_prefs?.[`hidden_from_${slot}`])
    .flatMap((i) => {
      const slots = i.version?.manifest?.ui_slots ?? [];
      return slots
        .filter((s) => s.slot === slot)
        .map((s) => ({ inst: i, slot: s }));
    });

  if (entries.length === 0) return null;

  const Buttons = entries.map(({ inst, slot: s }) => {
    const IconComp = s.icon ? resolveDynamicIcon(s.icon) : null;
    const ariaLabel = s.label || inst.package?.name || "App";
    const btn = (
      <Button
        key={`${inst.id}:${s.slot}`}
        type={slot === "corner" ? "primary" : "text"}
        shape={slot === "corner" ? "round" : "default"}
        icon={IconComp ? <IconComp /> : null}
        aria-label={ariaLabel}
        onClick={() => {
          setRunnerMounted(true);
          setActive({ inst, path: s.path || "frontend/index.html" });
        }}
        style={
          slot === "top_bar"
            ? { minHeight: 32, minWidth: 32 }
            : { minHeight: 32, minWidth: 32 }
        }
      >
        {s.label}
      </Button>
    );
    return (
      <Tooltip
        key={`${inst.id}:${s.slot}`}
        title={inst.package?.name}
        placement={slot === "corner" ? "left" : "bottom"}
      >
        {btn}
      </Tooltip>
    );
  });

  const runnerNode = runnerMounted ? (
    <Suspense fallback={null}>
      <LazyAppRunner
        installation={active?.inst ?? null}
        slotPath={active?.path ?? null}
        contextData={contextData}
        onClose={() => setActive(null)}
      />
    </Suspense>
  ) : null;

  if (fixed && slot === "corner") {
    return (
      <>
        <div
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            zIndex: 1000,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {Buttons}
        </div>
        {runnerNode}
      </>
    );
  }

  return (
    <>
      {Buttons}
      {runnerNode}
    </>
  );
}
