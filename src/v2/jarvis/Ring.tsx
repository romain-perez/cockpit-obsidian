// Ring of Jarvis, his name at the center. It turns while he works; around his name, the waves of the voice being
// heard: the user's while he listens, his own while he speaks.
import { useEffect, useRef } from "react";

const TICKS = 72;
const RADIUS = 49;

/** Waves around the name: each tick follows a band of the voice, mirrored so that the drawing is balanced. */
function waves(levels: Uint8Array | null): string {
  let path = "";
  for (let i = 0; i < TICKS; i++) {
    const angle = (2 * Math.PI * i) / TICKS - Math.PI / 2;
    const half = i <= TICKS / 2 ? i : TICKS - i;
    const level = levels ? levels[1 + half] / 255 : 0;
    const end = RADIUS + 1 + level * 8;
    path += `M${(75 + RADIUS * Math.cos(angle)).toFixed(1)} ${(75 + RADIUS * Math.sin(angle)).toFixed(1)}`;
    path += `L${(75 + end * Math.cos(angle)).toFixed(1)} ${(75 + end * Math.sin(angle)).toFixed(1)}`;
  }
  return path;
}

interface Props {
  working: boolean;
  /** Loudness of the bands; given only while a voice is heard. */
  readLevels?: ((into: Uint8Array<ArrayBuffer>) => void) | undefined;
}

export function Ring({ working, readLevels }: Props) {
  const path = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (!readLevels) return;
    const levels = new Uint8Array(128);
    let frame = 0;
    // Drawn straight into the page: sixty times a second is too much for React
    const draw = () => {
      readLevels(levels);
      path.current?.setAttribute("d", waves(levels));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [readLevels]);
  return (
    <svg className={`ring${working ? " working" : ""}`} viewBox="0 0 150 150" aria-hidden="true">
      <circle className="ring-edge" cx="75" cy="75" r="71" />
      <circle className="ring-arcs" cx="75" cy="75" r={readLevels ? 64 : 59} />
      {readLevels ? <path ref={path} className="ring-waves" d={waves(null)} /> : <circle className="ring-dots" cx="75" cy="75" r="49" />}
      <text x="75.5" y="80.3">
        J.A.R.V.I.S
      </text>
    </svg>
  );
}
