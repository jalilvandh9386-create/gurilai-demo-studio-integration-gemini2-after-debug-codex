"use client";

import { useCallback, useEffect, useState } from "react";

export interface MobileKeyboardState {
  isKeyboardOpen: boolean;
  /** Height of the virtual keyboard in px (0 when closed). */
  keyboardHeight: number;
  /** Same value as keyboardHeight, exposed under the spec name. */
  keyboardOffset: number;
  viewportHeight: number;
  offsetTop: number;
}

/**
 * Tracks real mobile virtual keyboard state using VisualViewport + focus events.
 * Works reliably on both iOS Safari/Chrome (where window.innerHeight stays fixed
 * and visualViewport.offsetTop may shift) and Android Chrome (where innerHeight
 * and visualViewport.height shrink together).
 */
export function useMobileKeyboard(): MobileKeyboardState {
  const [state, setState] = useState<MobileKeyboardState>({
    isKeyboardOpen: false,
    keyboardHeight: 0,
    keyboardOffset: 0,
    viewportHeight: 0,
    offsetTop: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    let baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0);
    let lastWidth = vv ? vv.width : window.innerWidth;
    let rafId = 0;
    const timers: number[] = [];

    const isInputFocused = () => {
      const el = document.activeElement;
      return (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.isContentEditable)
      );
    };

    const update = () => {
      // Pinch zoom is not a keyboard, and must not reset the orientation baseline.
      if (vv && Math.abs(vv.scale - 1) > 0.05) return;
      const currentHeight = vv ? vv.height : window.innerHeight;
      const currentWidth = vv ? vv.width : window.innerWidth;
      const layoutHeight = window.innerHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      const focused = isInputFocused();

      // Preserve the full-height baseline through blur: Android may keep both
      // viewport heights reduced until the keyboard closing animation finishes.
      if (Math.abs(currentWidth - lastWidth) > 40) {
        lastWidth = currentWidth;
        baselineHeight = Math.max(layoutHeight, currentHeight);
      } else if (currentHeight > baselineHeight) {
        baselineHeight = Math.max(layoutHeight, currentHeight);
      }

      // Keyboard shrinkage from baseline (never subtract offsetTop — on iOS Safari
      // offsetTop is positive when the viewport pans, not negative keyboard size).
      const keyboardDelta = Math.max(0, baselineHeight - currentHeight);
      const isMobileViewport = currentWidth < 768 ||
        window.matchMedia("(orientation: landscape) and (max-width: 1024px) and (max-height: 500px)").matches;

      setState((prev) => {
        const threshold = focused
          ? (prev.isKeyboardOpen ? 58 : 70)
          : (prev.isKeyboardOpen ? 105 : 120);
        const isKeyboardOpen = isMobileViewport && keyboardDelta > threshold;
        const keyboardHeight = isKeyboardOpen ? Math.round(keyboardDelta) : 0;
        if (
          prev.isKeyboardOpen === isKeyboardOpen &&
          prev.keyboardHeight === keyboardHeight &&
          prev.viewportHeight === Math.round(currentHeight) &&
          prev.offsetTop === Math.round(offsetTop)
        ) {
          return prev;
        }
        return {
          isKeyboardOpen,
          keyboardHeight,
          keyboardOffset: keyboardHeight,
          viewportHeight: Math.round(currentHeight),
          offsetTop: Math.round(offsetTop),
        };
      });
    };

    const scheduleDelayedUpdates = (deferFirstFrame = false) => {
      window.cancelAnimationFrame(rafId);
      if (deferFirstFrame) {
        rafId = window.requestAnimationFrame(update);
      } else {
        update();
      }
      for (const id of timers.splice(0)) window.clearTimeout(id);
      for (const delay of [60, 180, 360, 520]) {
        timers.push(window.setTimeout(update, delay));
      }
    };

    const handleFocusIn = () => scheduleDelayedUpdates(false);
    const handleFocusOut = () => scheduleDelayedUpdates(true);

    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("focusin", handleFocusIn);
    window.addEventListener("focusout", handleFocusOut);

    return () => {
      window.cancelAnimationFrame(rafId);
      for (const id of timers) window.clearTimeout(id);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("focusout", handleFocusOut);
    };
  }, []);

  return state;
}

export interface TypingActivityState {
  isTyping: boolean;
  /** Call from onKeyDown for edits that do not fire onChange (e.g. Backspace on empty). */
  markTyping: () => void;
}

/**
 * Debounced typing detector (800–1200ms window; default 1000ms).
 * `isTyping` turns true as soon as the user edits the text and turns false
 * again after `delayMs` of no input, so the gorilla can switch from the
 * "typing" state to the "waiting" state when the user pauses.
 */
export function useTypingActivity(
  value: string,
  delayMs = 1000,
): TypingActivityState {
  const [isTyping, setIsTyping] = useState(false);
  const [trackedValue, setTrackedValue] = useState(value);
  const [keyPulse, setKeyPulse] = useState(0);
  const [trackedPulse, setTrackedPulse] = useState(0);

  // Enter the typing state as soon as the text changes (derived during render).
  if (value !== trackedValue) {
    setTrackedValue(value);
    // Sending a message clears the input; that is not typing.
    if (value.length > 0 && !isTyping) setIsTyping(true);
  }
  if (keyPulse !== trackedPulse) {
    setTrackedPulse(keyPulse);
    if (!isTyping) setIsTyping(true);
  }

  const markTyping = useCallback(() => setKeyPulse((n) => n + 1), []);

  // Leave the typing state after `delayMs` without any further input.
  useEffect(() => {
    if (!isTyping) return;
    const timer = setTimeout(() => setIsTyping(false), delayMs);
    return () => clearTimeout(timer);
  }, [isTyping, value, keyPulse, delayMs]);

  return { isTyping, markTyping };
}
