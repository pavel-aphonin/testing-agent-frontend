import { Menu, theme } from "antd";
import { useEffect, useRef, type CSSProperties } from "react";

/**
 * Floating context menu rendered next to a graph node on right-click
 * (PER-42). Manages keyboard focus on open and restores focus on Escape.
 */

export interface NodeContextMenuItem {
  key: string;
  label: string;
  /** Receives the screen hash the menu was opened for. */
  onClick: (screenHash: string) => void;
  danger?: boolean;
  disabled?: boolean;
}

interface Props {
  /** Pointer position in viewport coords (returned by the renderer). */
  anchor: { x: number; y: number };
  screenHash: string;
  items: NodeContextMenuItem[];
  onClose: () => void;
}

export function NodeContextMenu({ anchor, screenHash, items, onClose }: Props) {
  const { token } = theme.useToken();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (items.length === 0) return;

    previousFocusRef.current =
      typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    const rafId = requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"]), li.ant-menu-item:not(.ant-menu-item-disabled)',
      );
      if (firstItem) {
        firstItem.focus();
      } else {
        menuRef.current?.focus();
      }
    });

    const handleMouseDown = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        const prev = previousFocusRef.current;
        onClose();
        requestAnimationFrame(() => {
          prev?.focus?.();
        });
      }
    };
    const handleViewportChange = () => {
      onClose();
    };

    document.addEventListener("mousedown", handleMouseDown, true);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("wheel", handleViewportChange, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("mousedown", handleMouseDown, true);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("wheel", handleViewportChange);
    };
  }, [items.length, onClose]);

  if (items.length === 0) return null;

  const maxLeft =
    typeof window !== "undefined" ? Math.max(8, window.innerWidth - 220) : anchor.x;
  const maxTop =
    typeof window !== "undefined" ? Math.max(8, window.innerHeight - 160) : anchor.y;

  const style: CSSProperties = {
    position: "fixed",
    top: Math.max(8, Math.min(anchor.y, maxTop)),
    left: Math.max(8, Math.min(anchor.x, maxLeft)),
    zIndex: 1100,
    boxShadow: token.boxShadowSecondary,
    borderRadius: 6,
    border: `1px solid ${token.colorBorderSecondary}`,
    background: token.colorBgElevated,
    overflow: "hidden",
    outline: "none",
  };

  return (
    <div ref={menuRef} tabIndex={-1} style={style}>
      <Menu
        selectable={false}
        items={items.map((it) => ({
          key: it.key,
          label: it.label,
          danger: it.danger,
          disabled: it.disabled,
          onClick: () => {
            it.onClick(screenHash);
            onClose();
          },
        }))}
      />
    </div>
  );
}
