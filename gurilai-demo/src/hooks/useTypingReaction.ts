"use client";

import { useCallback, useEffect, useRef } from "react";
import type {
  ArticulatedAssetSpec,
  AttachmentSocketId,
  FacialExpressionName,
  MotionActionVerb,
} from "@gurilai/shared-types";

export interface TypingReactionResult {
  emotion: FacialExpressionName;
  action: MotionActionVerb;
  intensity: number;
  contextObject?: string;
  proceduralKind?: string;
  objectDescription?: string;
  objectSocket?: AttachmentSocketId;
  objectPhysics?: "attached" | "ground";
  primaryColor?: string;
  secondaryColor?: string;
  statusLabel?: string;
  needsSynthesis?: boolean;
  articulatedAsset?: ArticulatedAssetSpec;
}

interface Options {
  text: string;
  disabled?: boolean;
  onReaction: (reaction: TypingReactionResult) => void;
  onIdle?: () => void;
  debounceMs?: number;
  authToken?: string | null;
}

/**
 * Lightweight debounced typing reaction interpreter + live Studio asset synthesis.
 * Calls POST /api/ai/typing-reaction BEFORE the user presses Send.
 * - Immediately plays expression, animation, and built-in crisp pixel-art props (pizza, airplane, car, etc.)
 * - For custom props not in the built-in PixelArtBuilder set, calls POST /api/ai/generate-asset
 *   freshly in the background using the Gurilai Studio engine (no client cache layer).
 */
export function useTypingReaction({
  text,
  disabled = false,
  onReaction,
  onIdle,
  debounceMs = 480,
  authToken,
}: Options) {
  const onReactionRef = useRef(onReaction);
  const onIdleRef = useRef(onIdle);

  useEffect(() => {
    onReactionRef.current = onReaction;
    onIdleRef.current = onIdle;
  });

  const lastSentTextRef = useRef("");
  const lastHadPropRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const assetAbortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unavailableRef = useRef(false);

  const cancelPending = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (assetAbortRef.current) {
      assetAbortRef.current.abort();
      assetAbortRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    const hadProp = lastHadPropRef.current;
    cancelPending();
    lastSentTextRef.current = "";
    lastHadPropRef.current = false;
    return hadProp;
  }, [cancelPending]);

  useEffect(() => {
    if (disabled) {
      cancelPending();
      return;
    }

    const trimmed = text.trim();
    if (trimmed.length < 2) {
      if (lastSentTextRef.current) {
        lastSentTextRef.current = "";
        lastHadPropRef.current = false;
        onIdleRef.current?.();
      }
      cancelPending();
      return;
    }

    const prev = lastSentTextRef.current;
    if (prev && trimmed === prev) return;
    if (unavailableRef.current) return;

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    debounceTimerRef.current = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      if (assetAbortRef.current) assetAbortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastSentTextRef.current = trimmed;

      if (!authToken) return;
      void fetch("/api/ai/typing-reaction", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        cache: "no-store",
        signal: controller.signal,
        body: JSON.stringify({ text: trimmed }),
      })
        .then(async (res) => {
          if (res.status === 503 || res.status === 401) {
            unavailableRef.current = res.status === 503;
            return null;
          }
          if (!res.ok) return null;
          return (await res.json()) as { reaction?: TypingReactionResult };
        })
        .then((data) => {
          if (controller.signal.aborted || !data?.reaction) return;
          const reaction = data.reaction;
          const objKey = (reaction.contextObject ?? "").trim().toLowerCase();
          const hasProp = Boolean(objKey && objKey !== "none");
          lastHadPropRef.current = hasProp;

          onReactionRef.current(reaction);

          if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
          idleTimerRef.current = setTimeout(() => {
            if (!controller.signal.aborted) {
              lastHadPropRef.current = false;
              onIdleRef.current?.();
            }
          }, hasProp ? 6000 : 4200);

          // Dynamically synthesize custom pixel-art asset freshly for non-builtin objects
          if (hasProp && reaction.needsSynthesis) {
            const assetController = new AbortController();
            assetAbortRef.current = assetController;
            void fetch("/api/ai/generate-asset", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${authToken}`,
              },
              cache: "no-store",
              signal: assetController.signal,
              body: JSON.stringify({
                taskId: `typing_prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                category: "object",
                name: reaction.contextObject,
                imagePrompt:
                  reaction.objectDescription ||
                  `Cute crisp cel-shaded pixel art ${reaction.contextObject}, bold dark outline, transparent background`,
                description: reaction.objectDescription || reaction.contextObject,
                socket: reaction.objectSocket ?? "right_hand_grip",
                physicsMode: reaction.objectPhysics ?? "attached",
                currentAction: reaction.action,
                primaryColor: reaction.primaryColor,
                secondaryColor: reaction.secondaryColor,
                preferDynamicSynthesis: true,
              }),
            })
              .then(async (assetRes) => {
                if (!assetRes.ok) return null;
                return (await assetRes.json()) as { articulatedAsset?: ArticulatedAssetSpec };
              })
              .then((assetData) => {
                const synthesized = assetData?.articulatedAsset;
                if (!synthesized?.parts?.length) return;
                if (!controller.signal.aborted && !assetController.signal.aborted) {
                  onReactionRef.current({
                    ...reaction,
                    needsSynthesis: false,
                    articulatedAsset: synthesized,
                  });
                  if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
                  idleTimerRef.current = setTimeout(() => {
                    if (!controller.signal.aborted) {
                      lastHadPropRef.current = false;
                      onIdleRef.current?.();
                    }
                  }, 5500);
                }
              })
              .catch(() => {
                // Keep procedural animation running cleanly even if asset synthesis aborts
              });
          }
        })
        .catch(() => {
          // Aborted or transient network issue — keep typing uninterrupted
        });
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [text, disabled, debounceMs, cancelPending, authToken]);

  useEffect(() => {
    return () => cancelPending();
  }, [cancelPending]);

  return { reset, cancelPending };
}
