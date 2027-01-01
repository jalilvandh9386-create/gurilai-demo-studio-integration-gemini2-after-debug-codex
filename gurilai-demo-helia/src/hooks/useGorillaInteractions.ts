"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  canInterrupt,
  REACTIONS,
  TapSequence,
  type StageReaction,
} from "@/lib/gorilai/chat/interaction";

function subscribeConnection(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

function subscribeMedia(query: string, notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

const motionQuery = "(prefers-reduced-motion: reduce)";
const landscapeQuery = "(orientation: landscape) and (max-height: 500px)";
const subscribeMotion = (notify: () => void) => subscribeMedia(motionQuery, notify);
const subscribeLandscape = (notify: () => void) => subscribeMedia(landscapeQuery, notify);
const serverFalse = () => false;

export function useGorillaInteractions(
  reduceEffects: boolean,
  play: (reaction: StageReaction) => void,
) {
  const offline = useSyncExternalStore(subscribeConnection, () => !navigator.onLine, serverFalse);
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => window.matchMedia(motionQuery).matches, serverFalse);
  const landscape = useSyncExternalStore(subscribeLandscape, () => window.matchMedia(landscapeQuery).matches, serverFalse);
  const effects = !reduceEffects && !reducedMotion;
  const [active, setActive] = useState<StageReaction | null>(null);
  const current = useRef<StageReaction | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const taps = useRef(new TapSequence());

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    current.current = null;
    setActive(null);
  }, []);

  const trigger = useCallback((next: StageReaction, responding: boolean) => {
    const occupied = responding && current.current !== "pause" ? "response" : current.current;
    if ((!effects && next !== "pause") || !canInterrupt(occupied, next)) return false;
    clearTimeout(timer.current);
    current.current = next;
    setActive(next);
    play(next);
    timer.current = setTimeout(clear, REACTIONS[next].duration);
    return true;
  }, [clear, effects, play]);

  const tap = useCallback((responding: boolean) => {
    if (responding || current.current === "pause" || current.current === "peek") return true;
    if (effects && taps.current.tap(performance.now()) && trigger("peek", false)) return true;
    clear();
    return false;
  }, [clear, effects, trigger]);

  useEffect(() => () => clearTimeout(timer.current), []);
  const isActive = useCallback(() => current.current !== null, []);
  return { active, clear, effects, isActive, landscape, offline, reducedMotion, tap, trigger };
}
