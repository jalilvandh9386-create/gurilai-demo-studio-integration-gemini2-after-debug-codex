import type { CSSProperties } from "react";

const pixels = [
  [-20, -15], [-9, -23], [2, -14], [12, -24], [23, -13],
];

export function ComposerPixels({ burst }: { burst: number }) {
  if (!burst) return null;
  return (
    <span key={burst} aria-hidden="true" className="gorilla-delete-pixels">
      {pixels.map(([x, y], index) => (
        <i key={x} style={{ "--dx": `${x}px`, "--dy": `${y}px`, animationDelay: `${index * 24}ms` } as CSSProperties} />
      ))}
    </span>
  );
}

export function StagePixels({ offline, scrollId }: { offline: boolean; scrollId: string | null }) {
  return (
    <span className="gorilla-stage-pixels" aria-hidden="true">
      {offline && <i className="gorilla-pixel-antenna" />}
      {scrollId && <i key={scrollId} className="gorilla-pixel-scroll" />}
    </span>
  );
}
