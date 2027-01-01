"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type RainKind = "banana" | "coconut" | "star" | "pinkHeart";

interface RainDrop {
  id: string;
  kind: RainKind;
  leftPct: number;
  sizePx: number;
  delayMs: number;
  durationMs: number;
  swayPx: number;
}

interface CelebrationContextValue {
  triggerCelebration: () => void;
}

const CelebrationContext = createContext<CelebrationContextValue | null>(null);

// 70% bananas (28/40) + 30% coconuts, stars, pink hearts (12/40)
const DROP_TOTAL = 40;
const OTHER_KINDS: RainKind[] = ["coconut", "star", "pinkHeart"];

function RainItemSvg({ kind }: { kind: RainKind }) {
  const uid = useId().replace(/:/g, "");
  const heartGradId = `rainPinkHeart-${uid}`;

  switch (kind) {
    case "banana":
      return (
        <svg viewBox="0 0 40 40" fill="none" className="h-full w-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.28)]">
          <path
            d="M30.5 6.8c1.2 9.2-4.6 18.8-13.8 23.4-3.9 2-8 2.5-11.5 1.8 1.2-2.2 3-3.9 5.3-5.1 7.1-3.6 12.1-11.1 12.7-18.9.1-1.3 1.3-2.3 2.7-2.3 1.5 0 4.3.4 4.6 1.1Z"
            fill="#FACC15"
            stroke="#B45309"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M27.4 9.6c-1.4 7-5.8 13.7-12.1 17.5"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M29.2 5.4L30.8 8" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case "coconut":
      return (
        <svg viewBox="0 0 36 36" fill="none" className="h-full w-full drop-shadow-md">
          <circle cx="18" cy="19" r="11" fill="#6B3E26" stroke="#451A03" strokeWidth="1.6" />
          <circle cx="18" cy="19" r="7.2" fill="#F8FAFC" />
          <circle cx="18" cy="19" r="4.6" fill="#E2E8F0" />
          <circle cx="15.5" cy="12" r="1.2" fill="#451A03" />
          <circle cx="20.5" cy="12" r="1.2" fill="#451A03" />
          <path d="M18 7C21 4 26 5 28 8C24 9 21 9 18 7Z" fill="#22C55E" />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 36 36" fill="none" className="h-full w-full drop-shadow-md">
          <path
            d="M18 4L21.9 12.2L31 13.4L24.3 19.7L26 28.8L18 24.4L10 28.8L11.7 19.7L5 13.4L14.1 12.2L18 4Z"
            fill="#FFD166"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "pinkHeart":
      return (
        <svg viewBox="0 0 36 36" fill="none" className="h-full w-full drop-shadow-md">
          <defs>
            <linearGradient id={heartGradId} x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F9A8D4" />
              <stop offset="0.5" stopColor="#F472B6" />
              <stop offset="1" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <path
            d="M18 31S5.5 22.8 5.5 13.8A6.9 6.9 0 0 1 18 9.6A6.9 6.9 0 0 1 30.5 13.8C30.5 22.8 18 31 18 31Z"
            fill={`url(#${heartGradId})`}
            stroke="#DB2777"
            strokeWidth="1.2"
          />
        </svg>
      );
  }
}

/**
 * Full-screen tropical rain overlay triggered whenever the user clicks any
 * Gorilla character: 70% larger bananas + 30% coconuts, stars, and pink hearts.
 */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [drops, setDrops] = useState<RainDrop[]>([]);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const batchCounterRef = useRef(0);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);

  const triggerCelebration = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    batchCounterRef.current += 1;
    const batchId = `burst-${Date.now()}-${batchCounterRef.current}`;

    // Build exact 70% bananas (28) + 30% other tropical drops (12)
    const kindPool: RainKind[] = Array.from({ length: DROP_TOTAL }, (_, idx) =>
      idx < 28 ? "banana" : OTHER_KINDS[idx % OTHER_KINDS.length],
    );
    for (let i = kindPool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = kindPool[i];
      kindPool[i] = kindPool[j];
      kindPool[j] = tmp;
    }

    const nextDrops: RainDrop[] = kindPool.map((kind, idx) => {
      const isBanana = kind === "banana";
      return {
        id: `${batchId}-${idx}`,
        kind,
        leftPct: 2 + ((idx * 17 + Math.round(Math.random() * 14)) % 93),
        sizePx: isBanana ? 44 + (idx % 4) * 6 : 24 + (idx % 3) * 4,
        delayMs: (idx % 10) * 70,
        durationMs: 2150 + (idx % 5) * 240,
        swayPx: (idx % 2 === 0 ? 1 : -1) * (14 + (idx % 4) * 8),
      };
    });

    setDrops((prev) => [...prev.slice(-80), ...nextDrops]);

    const cleanupTimer = setTimeout(() => {
      setDrops((prev) => prev.filter((item) => !item.id.startsWith(batchId)));
    }, 3600);
    timersRef.current.push(cleanupTimer);
  }, []);

  const value = useMemo(() => ({ triggerCelebration }), [triggerCelebration]);

  return (
    <CelebrationContext.Provider value={value}>
      {children}
      {drops.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[90] overflow-hidden select-none"
        >
          {drops.map((drop) => (
            <div
              key={drop.id}
              className="anim-tropical-rain absolute -top-16"
              style={
                {
                  left: `${drop.leftPct}%`,
                  width: `${drop.sizePx}px`,
                  height: `${drop.sizePx}px`,
                  animationDelay: `${drop.delayMs}ms`,
                  animationDuration: `${drop.durationMs}ms`,
                  "--rain-sway": `${drop.swayPx}px`,
                } as React.CSSProperties
              }
            >
              <RainItemSvg kind={drop.kind} />
            </div>
          ))}
        </div>
      )}
    </CelebrationContext.Provider>
  );
}

export function useCelebration(): CelebrationContextValue {
  const ctx = useContext(CelebrationContext);
  if (!ctx) {
    return { triggerCelebration: () => {} };
  }
  return ctx;
}
