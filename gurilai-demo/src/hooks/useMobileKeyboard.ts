"use client";

import { useEffect, useState } from "react";

export interface MobileKeyboardState {
  isKeyboardOpen: boolean;
  keyboardHeight: number;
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
    viewportHeight: 0,
    offsetTop: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    let baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0);
    let lastWidth = vv ? vv.width : window.innerWidth;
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
      const currentHeight = vv ? vv.height : window.innerHeight;
      const currentWidth = vv ? vv.width : window.innerWidth;
      const layoutHeight = window.innerHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      const focused = isInputFocused();

      // Re-calibrate baseline only on orientation/width change, viewport expansion,
      // or when no text input is focused and layout/visual heights match.
      if (Math.abs(currentWidth - lastWidth) > 40) {
        lastWidth = currentWidth;
        baselineHeight = Math.max(layoutHeight, currentHeight);
      } else if (currentHeight > baselineHeight) {
        baselineHeight = Math.max(layoutHeight, currentHeight);
      } else if (!focused && Math.abs(layoutHeight - currentHeight) < 20) {
        baselineHeight = Math.max(layoutHeight, currentHeight);
      }

      // Keyboard shrinkage from baseline (never subtract offsetTop — on iOS Safari
      // offsetTop is positive when the viewport pans, not negative keyboard size).
      const keyboardDelta = Math.max(0, baselineHeight - currentHeight);
      const isNarrowViewport = currentWidth < 768;
      const isKeyboardOpen =
        isNarrowViewport &&
        (keyboardDelta > 95 || (focused && keyboardDelta > 45));

      const nextKbHeight = isKeyboardOpen ? Math.round(keyboardDelta) : 0;
      const nextVh = Math.round(currentHeight);
      const nextOffsetTop = Math.round(offsetTop);

      setState((prev) =>
        prev.isKeyboardOpen === isKeyboardOpen &&
        prev.keyboardHeight === nextKbHeight &&
        prev.viewportHeight === nextVh &&
        prev.offsetTop === nextOffsetTop
          ? prev
          : {
              isKeyboardOpen,
              keyboardHeight: nextKbHeight,
              viewportHeight: nextVh,
              offsetTop: nextOffsetTop,
            },
      );
    };

    const scheduleDelayedUpdates = () => {
      update();
      for (const delay of [60, 180, 360]) {
        timers.push(window.setTimeout(update, delay));
      }
    };

    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("focusin", scheduleDelayedUpdates);
    window.addEventListener("focusout", scheduleDelayedUpdates);

    return () => {
      for (const id of timers) window.clearTimeout(id);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("focusin", scheduleDelayedUpdates);
      window.removeEventListener("focusout", scheduleDelayedUpdates);
    };
  }, []);

  return state;
}
