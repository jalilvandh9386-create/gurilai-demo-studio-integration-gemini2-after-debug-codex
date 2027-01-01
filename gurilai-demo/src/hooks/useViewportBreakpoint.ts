"use client";

import { useEffect, useState } from "react";

/**
 * Hydration-safe viewport media query hook.
 * Returns `null` during SSR and first client render so initial HTML matches
 * hydration, then resolves to boolean (`true` / `false`) immediately on mount.
 * Used to mount only the active mobile or desktop WebGL PixiJS stage, cutting
 * route load time and GPU context creation in half.
 */
export function useViewportBreakpoint(minWidthQuery = "(min-width: 768px)"): boolean | null {
  const [matches, setMatches] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia(minWidthQuery);
    const sync = () => setMatches(mq.matches);
    sync();

    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, [minWidthQuery]);

  return matches;
}
