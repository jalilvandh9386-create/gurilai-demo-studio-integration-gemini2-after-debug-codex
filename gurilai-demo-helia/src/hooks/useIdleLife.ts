"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnimationId } from "@/lib/gorilai/types";

export interface IdleThought {
  emoji: string;
  text: string;
}

const IDLE_THOUGHTS: IdleThought[] = [
  { emoji: "🍌", text: "موز؟" },
  { emoji: "💭", text: "هممم..." },
  { emoji: "💡", text: "یه ایده!" },
  { emoji: "👀", text: "اینجام!" },
  { emoji: "✨", text: "چه خبر؟" },
  { emoji: "😎", text: "آماده‌ام" },
];

type IdleAction = "thought" | "banana" | "glance";

interface UseIdleLifeOptions {
  /** True only when user is quiet/idle and no reply or animation is running. */
  enabled: boolean;
  /** Reset key (e.g. input text or message count) so activity resets the timer. */
  activityKey?: string | number;
  /** Callback to trigger a brief subtle animation on the gorilla stage. */
  onTriggerAnimation: (anim: AnimationId, durationMs: number) => void;
  /** Callback to trigger a quick cursor-glance pulse on the stage wrapper. */
  onGlance?: () => void;
}

/**
 * Brings the gorilla subtly to life during quiet pauses (7–10s of silence)
 * with either a tiny thought bubble, a quick banana nibble, or a curious glance.
 */
export function useIdleLife({
  enabled,
  activityKey = "",
  onTriggerAnimation,
  onGlance,
}: UseIdleLifeOptions) {
  const [thoughtState, setThoughtState] = useState<{
    key: string | number;
    value: IdleThought;
  } | null>(null);
  const animCbRef = useRef(onTriggerAnimation);
  const glanceCbRef = useRef(onGlance);
  const lastActionRef = useRef<IdleAction | null>(null);
  const lastThoughtIdxRef = useRef(-1);

  useEffect(() => {
    animCbRef.current = onTriggerAnimation;
    glanceCbRef.current = onGlance;
  }, [onTriggerAnimation, onGlance]);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let mainTimer: ReturnType<typeof setTimeout> | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = (minMs = 7000, maxMs = 10500) => {
      const delay = Math.round(minMs + Math.random() * (maxMs - minMs));
      mainTimer = setTimeout(() => {
        if (cancelled) return;

        // Avoid repeating the exact same behavior twice in a row.
        const pool: IdleAction[] = (
          ["thought", "banana", "glance"] as IdleAction[]
        ).filter((a) => a !== lastActionRef.current);
        const action =
          pool[Math.floor(Math.random() * pool.length)] ?? "thought";
        lastActionRef.current = action;

        if (action === "thought") {
          let nextIdx = Math.floor(Math.random() * IDLE_THOUGHTS.length);
          if (nextIdx === lastThoughtIdxRef.current) {
            nextIdx = (nextIdx + 1) % IDLE_THOUGHTS.length;
          }
          lastThoughtIdxRef.current = nextIdx;
          setThoughtState({ key: activityKey, value: IDLE_THOUGHTS[nextIdx] });
          clearTimer = setTimeout(() => {
            if (!cancelled) setThoughtState(null);
          }, 2800);
          scheduleNext(8500, 12500);
        } else if (action === "banana") {
          setThoughtState({
            key: activityKey,
            value: { emoji: "🍌", text: "یم‌یم" },
          });
          animCbRef.current("eating_banana", 2400);
          clearTimer = setTimeout(() => {
            if (!cancelled) setThoughtState(null);
          }, 2200);
          scheduleNext(10000, 14000);
        } else {
          glanceCbRef.current?.();
          animCbRef.current("listening", 1900);
          scheduleNext(8000, 11500);
        }
      }, delay);
    };

    scheduleNext(6500, 9500);

    return () => {
      cancelled = true;
      if (mainTimer) clearTimeout(mainTimer);
      if (clearTimer) clearTimeout(clearTimer);
    };
  }, [enabled, activityKey]);

  const thought =
    enabled && thoughtState && thoughtState.key === activityKey
      ? thoughtState.value
      : null;

  const clearThought = useCallback(() => setThoughtState(null), []);

  return { thought, clearThought };
}
