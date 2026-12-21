import { useState } from "react";
import { asset, type Palette } from "./art";

// The only network images in the illustration are two dashed rings.
// Replace the entire picture on failure so a matching <source> cannot
// override the local fallback or trigger a retry loop.
export function Orbit({ theme, outer = false, responsive = false }: {
  theme: Palette;
  outer?: boolean;
  responsive?: boolean;
}) {
  const [failed, setFailed] = useState<Palette>();
  if (failed === theme) {
    const color = theme === "light" ? "white" : "#9fbfff";
    const opacity = (outer ? 0.16 : 0.25) * (theme === "dark" ? 0.25 : 1);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 730 730"><circle cx="365" cy="365" r="364.5" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-dasharray="4 7"/></svg>`;
    return <img alt="" src={"data:image/svg+xml," + encodeURIComponent(svg)} />;
  }
  const ring = <img alt="" src={asset(theme, outer ? "Point1" : "Point")} onError={() => setFailed(theme)} />;
  if (!responsive) return ring;
  return <picture>
    <source media="(max-width: 739px)" srcSet={asset(theme, outer ? "SmallPoint1" : "SmallPoint")} />
    {ring}
  </picture>;
}
