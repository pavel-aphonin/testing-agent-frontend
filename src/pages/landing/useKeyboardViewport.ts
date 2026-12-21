import { useEffect, type RefObject } from "react";

export function useKeyboardViewport(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const viewport = window.visualViewport;
    const el = ref.current;
    if (!enabled || !viewport || !el) return;
    // Safari shrinks the visual viewport when the software keyboard opens.
    const fit = () => {
      const keyboard = viewport.scale === 1 && window.innerHeight - viewport.height > 100;
      el.toggleAttribute("data-keyboard", keyboard);
      if (keyboard) {
        el.style.setProperty("--visible-height", viewport.height + "px");
        el.style.setProperty("--visible-top", viewport.offsetTop + "px");
      }
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      el.removeAttribute("data-keyboard");
      el.style.removeProperty("--visible-height");
      el.style.removeProperty("--visible-top");
    };
  }, [ref, enabled]);
}
