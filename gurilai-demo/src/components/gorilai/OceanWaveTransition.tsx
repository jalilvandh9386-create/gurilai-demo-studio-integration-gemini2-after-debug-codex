"use client";

import Link, { type LinkProps } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { playOceanWaveSound } from "@/lib/gorilai/audio/soundEngine";

interface OceanWaveContextValue {
  triggerWave: (onMidpoint?: () => void) => void;
  navigateWithWave: (href: string, beforeNavigate?: () => void) => void;
}

const OceanWaveContext = createContext<OceanWaveContextValue | null>(null);

const WAVE_DURATION_MS = 680;

/**
 * Fast multi-layer ocean wave curtain sweeping from top to bottom on
 * page/tab switches without delaying Next.js route transitions.
 */
export function OceanWaveProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const uid = useId().replace(/:/g, "");

  const [waveRunId, setWaveRunId] = useState<number>(0);
  const [active, setActive] = useState(false);

  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const midpointTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPathname = useRef(pathname);
  const pendingProgrammaticNav = useRef(false);

  const clearWaveTimers = useCallback(() => {
    if (midpointTimer.current) {
      clearTimeout(midpointTimer.current);
      midpointTimer.current = null;
    }
    if (finishTimer.current) {
      clearTimeout(finishTimer.current);
      finishTimer.current = null;
    }
  }, []);

  useEffect(() => clearWaveTimers, [clearWaveTimers]);

  // Warm Next.js route chunks ahead of navigation for instant page switches
  useEffect(() => {
    router.prefetch("/");
    router.prefetch("/room");
    router.prefetch("/admin");
  }, [router]);

  const triggerWave = useCallback(
    (onMidpoint?: () => void) => {
      playOceanWaveSound();

      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        onMidpoint?.();
        return;
      }

      clearWaveTimers();
      setWaveRunId((id) => id + 1);
      setActive(true);
      if (onMidpoint) {
        midpointTimer.current = setTimeout(() => {
          midpointTimer.current = null;
          onMidpoint();
        }, WAVE_DURATION_MS * .44);
      }

      finishTimer.current = setTimeout(() => {
        setActive(false);
      }, WAVE_DURATION_MS);
    },
    [clearWaveTimers],
  );

  const navigateWithWave = useCallback(
    (href: string, beforeNavigate?: () => void) => {
      const targetPath = href.split("?")[0] || "/";
      if (targetPath === pathname && !href.includes("?")) {
        triggerWave();
        return;
      }
      triggerWave(() => {
        beforeNavigate?.();
        pendingProgrammaticNav.current = targetPath !== pathname;
        router.push(href);
      });
    },
    [pathname, router, triggerWave],
  );

  // Trigger wave on browser back/forward navigation as well
  useEffect(() => {
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname;
      if (pendingProgrammaticNav.current) {
        pendingProgrammaticNav.current = false;
        return;
      }
      queueMicrotask(() => {
        triggerWave();
      });
    }
  }, [pathname, triggerWave]);

  const value = useMemo<OceanWaveContextValue>(
    () => ({ triggerWave, navigateWithWave }),
    [triggerWave, navigateWithWave],
  );

  const deepGradId = `oceanDeep-${uid}`;
  const midGradId = `oceanMid-${uid}`;
  const frontGradId = `oceanFront-${uid}`;
  const foamGradId = `oceanFoam-${uid}`;

  return (
    <OceanWaveContext.Provider value={value}>
      {children}

      {active && (
        <div
          key={waveRunId}
          aria-hidden="true"
          className="anim-ocean-wave-sweep pointer-events-none fixed inset-0 z-[100] overflow-hidden"
        >
          {/* Deep Ocean Base Body */}
          <svg
            viewBox="0 0 2880 1200"
            preserveAspectRatio="none"
            className="anim-wave-slosh-a absolute inset-y-0 -left-1/2 h-full w-[200%]"
          >
            <defs>
              <linearGradient id={deepGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#042433" stopOpacity="0.96" />
                <stop offset="35%" stopColor="#065A70" stopOpacity="0.98" />
                <stop offset="72%" stopColor="#088395" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#2CD3C6" stopOpacity="0.92" />
              </linearGradient>
            </defs>
            <path
              d="M0,78 C240,12 480,136 720,74 C960,12 1200,136 1440,74 C1680,12 1920,136 2160,74 C2400,12 2640,136 2880,74 L2880,1080 C2640,1152 2400,1022 2160,1095 C1920,1168 1680,1034 1440,1104 C1200,1170 960,1034 720,1102 C480,1170 240,1038 0,1106 Z"
              fill={`url(#${deepGradId})`}
            />
          </svg>

          {/* Mid Turquoise Swell Moving Together */}
          <svg
            viewBox="0 0 2880 1200"
            preserveAspectRatio="none"
            className="anim-wave-slosh-b absolute inset-y-0 -left-1/2 h-full w-[200%]"
          >
            <defs>
              <linearGradient id={midGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0A7B8B" stopOpacity="0.22" />
                <stop offset="68%" stopColor="#14B8C4" stopOpacity="0.72" />
                <stop offset="94%" stopColor="#5CEADF" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#BFFCF6" stopOpacity="0.94" />
              </linearGradient>
            </defs>
            <path
              d="M0,120 C240,190 480,55 720,125 C960,195 1200,58 1440,126 C1680,192 1920,62 2160,128 C2400,192 2640,58 2880,124 L2880,1112 C2640,1045 2400,1176 2160,1108 C1920,1042 1680,1174 1440,1106 C1200,1038 960,1172 720,1104 C480,1038 240,1174 0,1108 Z"
              fill={`url(#${midGradId})`}
            />
          </svg>

          {/* Front Translucent Wave + White Sea-Foam Crest */}
          <svg
            viewBox="0 0 2880 1200"
            preserveAspectRatio="none"
            className="anim-wave-slosh-a absolute inset-y-0 -left-1/2 h-full w-[200%]"
          >
            <defs>
              <linearGradient id={frontGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#35D6C8" stopOpacity="0" />
                <stop offset="76%" stopColor="#35D6C8" stopOpacity="0.45" />
                <stop offset="95%" stopColor="#A5F3FC" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.96" />
              </linearGradient>
              <linearGradient id={foamGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#ECFEFF" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#CCFBF1" stopOpacity="0.92" />
              </linearGradient>
            </defs>
            <path
              d="M0,760 C260,690 500,825 740,752 C980,680 1220,825 1440,755 C1680,685 1920,820 2160,750 C2400,682 2640,818 2880,750 L2880,1135 C2640,1190 2400,1072 2160,1138 C1920,1194 1680,1075 1440,1140 C1200,1194 960,1075 720,1140 C480,1194 240,1076 0,1140 Z"
              fill={`url(#${frontGradId})`}
            />
            <path
              d="M0,1112 C240,1050 480,1176 720,1110 C960,1045 1200,1174 1440,1108 C1680,1044 1920,1174 2160,1110 C2400,1046 2640,1176 2880,1112 L2880,1134 C2640,1196 2400,1072 2160,1136 C1920,1198 1680,1072 1440,1134 C1200,1198 960,1072 720,1136 C480,1198 240,1076 0,1138 Z"
              fill={`url(#${foamGradId})`}
            />
            {/*Trailing top foam crest as wave sweeps down */}
            <path
              d="M0,72 C240,8 480,134 720,70 C960,8 1200,134 1440,70 C1680,8 1920,134 2160,70 C2400,8 2640,134 2880,70 L2880,88 C2640,152 2400,26 2160,88 C1920,152 1680,26 1440,88 C1200,152 960,26 720,88 C480,152 240,26 0,88 Z"
              fill={`url(#${foamGradId})`}
              fillOpacity="0.82"
            />
          </svg>
        </div>
      )}
    </OceanWaveContext.Provider>
  );
}

export function useOceanWave(): OceanWaveContextValue {
  const ctx = useContext(OceanWaveContext);
  if (!ctx) {
    return {
      triggerWave: (onMidpoint) => onMidpoint?.(),
      navigateWithWave: () => {},
    };
  }
  return ctx;
}

type OceanLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
    href: string;
  };

/** Drop-in Next.js Link that triggers the top-to-bottom ocean wave transition. */
export function OceanLink({ href, onClick, ...props }: OceanLinkProps) {
  const { navigateWithWave } = useOceanWave();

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
    navigateWithWave(href);
  };

  return <Link href={href} onClick={handleClick} {...props} />;
}
