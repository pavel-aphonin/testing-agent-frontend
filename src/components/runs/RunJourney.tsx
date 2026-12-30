import {
  ArrowRightOutlined,
  SwapOutlined,
  MobileOutlined,
} from "@ant-design/icons";
import { useEffect, useState } from "react";
import { apiClient } from "@/api/client";
import type { RunScreenSummary, RunEdgeSummary } from "@/types";
import { useRunCopy } from "./RunDesign";

function Capture({
  runId,
  screen,
}: {
  runId: string;
  screen: RunScreenSummary;
}) {
  const [src, setSrc] = useState<string>();
  const tr = useRunCopy();
  useEffect(() => {
    setSrc(undefined);
    if (!screen.screenshot_path) return;
    const controller = new AbortController();
    let url: string | undefined;
    apiClient
      .get(`/api/runs/${runId}/screens/${screen.screen_id_hash}/screenshot`, {
        responseType: "blob",
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted && data.size > 0) {
          url = URL.createObjectURL(data);
          setSrc(url);
        }
      })
      .catch(() => {
        /* The screen can still be inspected without an image. */
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [runId, screen.screen_id_hash, screen.screenshot_path]);
  return (
    <span className="mk-capture">
      {src ? (
        <img src={src} alt="" onError={() => setSrc(undefined)} />
      ) : (
        <MobileOutlined aria-label={tr("Снимок недоступен", "No screenshot")} />
      )}
    </span>
  );
}

interface Props {
  runId: string;
  names: Map<string, string>;
  screens: RunScreenSummary[];
  edges: RunEdgeSummary[];
  inspect: (hash: string) => void;
}
export function RunJourney({ runId, names, screens, edges, inspect }: Props) {
  const tr = useRunCopy();
  const [visible,setVisible]=useState(6);
  const byHash = new Map(
    screens.map((screen) => [screen.screen_id_hash, screen]),
  );
  // Keep adjacent steps in the order in which they were actually observed.
  // Distinct unconnected screens may coexist without a transition arrow.
  const visited = new Set<string>();
  const forward = new Map<string, Set<string>>();
  const add = (hash: string) => {
    if (byHash.has(hash)) visited.add(hash);
  };
  for (const edge of edges.slice().sort((a, b) => a.step_idx - b.step_idx)) {
    if (!edge.success) continue;
    const from = edge.source_screen_hash,
      to = edge.target_screen_hash;
    add(from);
    add(to);
    if (!forward.has(from)) forward.set(from, new Set());
    forward.get(from)!.add(to);
  }
  for (const screen of screens) add(screen.screen_id_hash);
  if (!visited.size)
    return (
      <p>
        {tr(
          "В этом запуске нет сохранённых экранов.",
          "No screens were recorded for this run.",
        )}
      </p>
    );
  return (
    <>
    <div className="mk-journey-screens">
      {[...visited].slice(0, visible).map((hash, index, hashes) => {
        const screen = byHash.get(hash)!;
        const previous = hashes[index - 1];
        const name = names.get(hash) || screen.name || hash.slice(0, 8);
        return (
          <div key={runId + hash}>
            {previous &&
              forward.get(previous)?.has(hash) &&
              (forward.get(hash)?.has(previous) ? (
                <SwapOutlined />
              ) : (
                <ArrowRightOutlined />
              ))}
            <button onClick={() => inspect(hash)} title={name}>
              <Capture runId={runId} screen={screen} />
              <strong>{name}</strong>
            </button>
          </div>
        );
      })}
    </div>
    {visited.size>visible&&<button type="button" className="mk-load-screens" onClick={()=>setVisible(n=>n+6)}>{tr("Показать ещё","Show more")} · {visited.size-visible}</button>}
    </>
  );
}
