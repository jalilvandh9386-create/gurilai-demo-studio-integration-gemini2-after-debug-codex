"use client";

import Link, { type LinkProps } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { playLeafRustleSound } from "@/lib/gorilai/audio/soundEngine";

interface LeafContextValue {
  triggerLeaf: (onMidpoint?: () => void) => void;
  navigateWithLeaf: (href: string) => void;
}

const LeafContext = createContext<LeafContextValue | null>(null);

const LEAF_DURATION_MS = 440;
const LEAF_MIDPOINT_MS = 170;

export function PixelLeafProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [runId, setRunId] = useState<number>(0);
  const [active, setActive] = useState(false);

  const midpointTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPathname = useRef(pathname);
  const pendingProgrammaticNav = useRef(false);

  const clearTimers = useCallback(() => {
    if (midpointTimer.current) {
      clearTimeout(midpointTimer.current);
      midpointTimer.current = null;
    }
    if (finishTimer.current) {
      clearTimeout(finishTimer.current);
      finishTimer.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    router.prefetch("/");
    router.prefetch("/room");
    router.prefetch("/admin");
  }, [router]);

  const triggerLeaf = useCallback(
    (onMidpoint?: () => void) => {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce), (update: slow)").matches;

      if (!reduced) {
        playLeafRustleSound();
      }

      if (reduced) {
        onMidpoint?.();
        return;
      }

      clearTimers();
      setRunId((id) => id + 1);
      setActive(true);

      if (onMidpoint) {
        midpointTimer.current = setTimeout(() => {
          onMidpoint();
        }, LEAF_MIDPOINT_MS);
      }

      finishTimer.current = setTimeout(() => {
        setActive(false);
      }, LEAF_DURATION_MS);
    },
    [clearTimers],
  );

  const navigateWithLeaf = useCallback(
    (href: string) => {
      const targetPath = href.split("?")[0] || "/";
      if (targetPath === pathname && !href.includes("?")) {
        triggerLeaf();
        return;
      }
      pendingProgrammaticNav.current = targetPath !== pathname;
      triggerLeaf();
      router.push(href);
    },
    [pathname, router, triggerLeaf],
  );

  useEffect(() => {
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname;
      if (pendingProgrammaticNav.current) {
        pendingProgrammaticNav.current = false;
        return;
      }
      queueMicrotask(() => {
        triggerLeaf();
      });
    }
  }, [pathname, triggerLeaf]);

  const value = useMemo<LeafContextValue>(
    () => ({ triggerLeaf, navigateWithLeaf }),
    [triggerLeaf, navigateWithLeaf],
  );

  return (
    <LeafContext.Provider value={value}>
      {children}

      {active && (
        <div
          key={runId}
          aria-hidden="true"
          className="page-leaf-curtain"
        >
          <i><b /></i>
          <i><b /></i>
        </div>
      )}
    </LeafContext.Provider>
  );
}

export function usePixelLeaf(): LeafContextValue {
  const ctx = useContext(LeafContext);
  if (!ctx) {
    return {
      triggerLeaf: (onMidpoint) => onMidpoint?.(),
      navigateWithLeaf: () => {},
    };
  }
  return ctx;
}

// Backwards-compatible aliases
export const OceanWaveProvider = PixelLeafProvider;
export const useOceanWave = usePixelLeaf;

type LeafLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
    href: string;
  };

export function PixelLeafLink({ href, onClick, ...props }: LeafLinkProps) {
  const { navigateWithLeaf } = usePixelLeaf();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    navigateWithLeaf(href);
  };

  return <Link href={href} onClick={handleClick} {...props} />;
}

export const OceanLink = PixelLeafLink;
