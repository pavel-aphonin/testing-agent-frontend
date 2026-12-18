import { theme as antdTheme } from "antd";
import cytoscape, { type Core } from "cytoscape";
// @ts-expect-error — cytoscape-dagre ships its own types but they don't
// re-export the default for use as a Cytoscape extension.
import dagre from "cytoscape-dagre";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useActionLabel } from "@/hooks/useSystemDictionaries";
import type {
  NodeOverlayStyle,
  RunEdgeSummary,
  RunScreenSummary,
} from "@/types";

import { formatGraphEdgeLabel } from "./graphTextUtils";
import { blendOverlayBg, resolveOverlayHex } from "./overlay";

cytoscape.use(dagre);

interface Props {
  screens: RunScreenSummary[];
  edges: RunEdgeSummary[];
  height?: number;
  /** PER-42: same node-interaction contract as the other adapters. */
  onNodeClick?: (screenHash: string) => void;
  onNodeContextMenu?: (screenHash: string, anchor: { x: number; y: number }) => void;
  /** PER-39: hash → visual override; missing entries render with the
   *  built-in defaults. */
  overlayByHash?: Map<string, NodeOverlayStyle>;
}

export function GraphCytoscape({
  screens,
  edges,
  height = 520,
  onNodeClick,
  onNodeContextMenu,
  overlayByHash,
}: Props) {
  const { t } = useTranslation();
  const { token } = antdTheme.useToken();
  const surfaceColor = resolveOverlayHex(
    token.colorBgElevated,
    token.colorBgContainer,
  );
  const { formatAction } = useActionLabel();
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const onNodeClickRef = useRef(onNodeClick);
  const onNodeContextMenuRef = useRef(onNodeContextMenu);
  onNodeClickRef.current = onNodeClick;
  onNodeContextMenuRef.current = onNodeContextMenu;

  useEffect(() => {
    if (!containerRef.current) return;

    const idFor = new Map<string, string>();
    screens.forEach((s, i) => idFor.set(s.screen_id_hash, `s${i}`));

    const nodeElements: cytoscape.ElementDefinition[] = screens.map((s, i) => {
      const overlay = overlayByHash?.get(s.screen_id_hash);
      return {
        data: {
          id: `s${i}`,
          label: overlay?.badgeText
            ? `${s.name || s.screen_id_hash.slice(0, 10)} [${overlay.badgeText}]`
            : s.name || s.screen_id_hash.slice(0, 10),
          visits: s.visit_count,
          bg: overlay?.bgColor
            ? blendOverlayBg(overlay.bgColor, surfaceColor)
            : surfaceColor,
          border: overlay?.borderColor
            ? resolveOverlayHex(overlay.borderColor)
            : token.colorBorderSecondary,
          borderWidth: overlay?.borderColor ? 2 : 1,
        },
      };
    });

    const edgeElements: cytoscape.ElementDefinition[] = [];
    edges.forEach((e, i) => {
      const a = idFor.get(e.source_screen_hash);
      const b = idFor.get(e.target_screen_hash);
      if (!a || !b) return;
      edgeElements.push({
        data: {
          id: `e${i}`,
          source: a,
          target: b,
          label: formatGraphEdgeLabel(e, formatAction),
          success: e.success ? 1 : 0,
        },
      });
    });

    const elements: cytoscape.ElementDefinition[] = [
      ...nodeElements,
      ...edgeElements,
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(bg)",
            "border-width": "data(borderWidth)",
            "border-color": "data(border)",
            label: "data(label)",
            "text-valign": "center",
            "text-halign": "center",
            "font-size": 11,
            color: token.colorText,
            shape: "round-rectangle",
            width: 140,
            height: 50,
            "text-wrap": "wrap",
            "text-max-width": "130px",
            padding: "8px",
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": token.colorPrimary,
            "target-arrow-color": token.colorPrimary,
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": 9,
            "text-background-color": token.colorBgElevated,
            "text-background-opacity": 1,
            "text-background-padding": "2px",
            color: token.colorTextSecondary,
          },
        },
        {
          selector: "edge[success = 0]",
          style: {
            "line-color": token.colorError,
            "target-arrow-color": token.colorError,
            width: 2,
          },
        },
      ],
      layout: {
        name: "dagre",
        // @ts-expect-error — extension props not in the base typedef
        rankDir: "LR",
        nodeSep: 75,
        rankSep: 135,
        fit: true,
        padding: 20,
      },
    });

    cyRef.current = cy;

    const handleTap = (evt: cytoscape.EventObject) => {
      const idx = parseInt(String(evt.target.id()).slice(1), 10);
      const hash = screens[idx]?.screen_id_hash;
      if (hash) onNodeClickRef.current?.(hash);
    };
    const handleContextTap = (evt: cytoscape.EventObject) => {
      const idx = parseInt(String(evt.target.id()).slice(1), 10);
      const hash = screens[idx]?.screen_id_hash;
      if (!hash) return;
      const orig = (evt.originalEvent ?? {}) as {
        clientX?: number;
        clientY?: number;
        preventDefault?: () => void;
      };
      orig.preventDefault?.();
      onNodeContextMenuRef.current?.(hash, {
        x: orig.clientX ?? 0,
        y: orig.clientY ?? 0,
      });
    };
    cy.on("tap", "node", handleTap);
    cy.on("cxttap", "node", handleContextTap);

    return () => {
      cy.off("tap", "node", handleTap);
      cy.off("cxttap", "node", handleContextTap);
      cy.destroy();
      cyRef.current = null;
    };
  }, [
    screens,
    edges,
    overlayByHash,
    formatAction,
    token,
    surfaceColor,
  ]);

  if (screens.length === 0) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: token.colorTextTertiary,
          fontSize: 13,
        }}
      >
        {t("graph.noData")}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        height,
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: 4,
      }}
    />
  );
}

export default GraphCytoscape;
