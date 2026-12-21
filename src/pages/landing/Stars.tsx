import { useEffect, useRef, useState, type CSSProperties } from "react";
import { skies } from "./sky";

function sizeFor(width: number): keyof typeof skies {
  if (width < 740) return 390;
  if (width < 1024) return 834;
  return width < 1300 ? 1194 : 1440;
}

export function Stars() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(() => sizeFor(window.innerWidth));
  useEffect(() => {
    const layer = ref.current!;
    let visible = false;
    const sync = () => layer.classList.toggle("running", visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const resize = () => setSize(sizeFor(window.innerWidth));
    observer.observe(layer);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  const { stars, height } = skies[size];
  return (
    <div className="lp-sky" ref={ref} aria-hidden="true">
      {stars.map(([x, y, diameter, phase, amp], i) =>
        <i key={i} style={{
          left: x / size * 100 + "%", top: y / height * 100 + "%",
          width: diameter, height: diameter,
          background: ["#e8f4ff", "#ccdfff", "#fff2e4", "#fafdff"][i % 4],
          boxShadow: diameter > 2 ? "0 0 4px #a4c9ff99" : undefined,
          "--still": .09 + amp * (.5 + .5 * Math.sin(phase)),
          "--peak": .09 + amp,
          animationDelay: -(phase / (2 * Math.PI) + .25) * 8.36 + "s",
        } as CSSProperties} />
      )}
    </div>
  );
}
