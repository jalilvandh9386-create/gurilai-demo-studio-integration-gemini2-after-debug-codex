"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { buildPropObjectSpec, inferProceduralKind } from "@gurilai/character-assets";
import { GurilaiCharacter, useGurilaiCharacter } from "@gurilai/character-react";
import type {
  ArticulatedAssetSpec,
  AttachmentSocketId,
  FacialExpressionName,
  MotionActionVerb,
  PropObjectSpec,
  SavedCharacterStatePayload,
} from "@gurilai/shared-types";
import type { AnimationId, RoleConfig } from "@/lib/gorilai/types";
import type { PlayOptions } from "@/lib/gorilai/character/controller";
import {
  buildStudioSnapshotFromRole,
  mapDemoAnimationToStudio,
} from "@/lib/gorilai/characters/engineAdapter";
import type { UnifiedCharacterRecord } from "@/lib/gorilai/characters/types";
import { useCelebration } from "./CelebrationRain";
import { playDanceCelebrationSound } from "@/lib/gorilai/audio/soundEngine";
import { REACTIONS, type StageReaction } from "@/lib/gorilai/chat/interaction";
import {
  JungleIslandPedestal,
  type IslandVariant,
} from "./JungleIslandPedestal";

export interface StudioReactionInput {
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

export type GorillaDockBehavior =
  | "idle"
  | "typing"
  | "waiting"
  | "fly_return"
  | "jump_return";

export interface GorillaHandle {
  snapshot?: () => string | null;
  dressAction?: (action: MotionActionVerb) => void;
  play: (id: AnimationId, options?: PlayOptions) => void;
  playStudioReaction?: (reaction: StudioReactionInput) => void;
  playShyReaction?: () => void;
  /** Switches between existing engine states for the mobile keyboard dock. */
  setDockBehavior?: (behavior: GorillaDockBehavior) => void;
  playInteraction: (reaction: StageReaction) => void;
  setInteractionPose: (
    pose: "idle" | "sit" | "history" | "landscape",
    gaze?: "up" | "down" | "keyboard_typing",
  ) => void;
}

interface GorillaStageProps {
  role: RoleConfig;
  className?: string;
  onAnimationChange?: (id: AnimationId) => void;
  onCelebrate?: () => void;
  /** Optional zoom factor inside the transparent PixiJS stage */
  zoom?: number;
  /** Renders a hand-crafted pixel-art tropical island pedestal beneath the gorilla */
  showIsland?: boolean;
  /** Selects the island style: lush jungle meadow, wooden boutique fitting stage, or compact mini island */
  islandVariant?: IslandVariant;
  /** Highlights the island rim when the gorilla is speaking or focused */
  islandActive?: boolean;
  /** Accent color used for the speaking/active island glow */
  islandAccent?: string;
  /** Enables subtle, zero-rerender mouse cursor tracking on desktop pointers */
  trackCursor?: boolean;
  /** Optional tiny floating thought bubble shown briefly during quiet pauses */
  thoughtBubble?: { emoji: string; text: string } | null;
  /** Bubble vertical placement relative to stage top ("above" default, "inset" avoids header overlap) */
  bubblePlacement?: "above" | "inset";
  /** Return true to consume the tap instead of playing the usual celebration. */
  onInteractionTap?: () => boolean;
  allowDrag?: boolean;
  preserveVerticalScroll?: boolean;
  celebrationEffects?: boolean;
  /** Subtle grounded contact shadow & downward attentive posture when perched on the mobile keyboard */
  keyboardPerch?: boolean;
  /** Gentle attentive nod when user is actively typing on the mobile keyboard */
  watchingTyping?: boolean;
}

const INTERACTION_ACTION: Record<StageReaction, MotionActionVerb> = {
  keyboard: "jump",
  peek: "ui_cover_peek",
  hang: "ui_hang",
  scan: "ui_scan",
  pause: "ui_pause",
};

const INTERACTION_POSE = {
  idle: "idle",
  sit: "sit",
  history: "ui_look_up",
  landscape: "ui_elbow_rest",
} as const;

// Module-level snapshot cache keyed by characterId so switching agents is instant
const snapshotCache = new Map<string, SavedCharacterStatePayload>();
const inflightSnapshotFetches = new Map<string, Promise<SavedCharacterStatePayload | null>>();

const MOBILE_OR_TOUCH_QUERY = "(max-width: 767px), (pointer: coarse)";

function subscribeMobileOrTouch(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_OR_TOUCH_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

function getMobileOrTouchSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(MOBILE_OR_TOUCH_QUERY).matches;
}

function fetchCharacterSnapshot(characterId: string): Promise<SavedCharacterStatePayload | null> {
  const existing = inflightSnapshotFetches.get(characterId);
  if (existing) return existing;
  const req = fetch(`/api/characters/${encodeURIComponent(characterId)}`, {
    cache: "no-store",
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { character?: UnifiedCharacterRecord } | null) => {
      const payload = data?.character?.character ?? null;
      if (payload) {
        snapshotCache.set(characterId, payload);
      }
      return payload;
    })
    .catch(() => null)
    .finally(() => {
      inflightSnapshotFetches.delete(characterId);
    });
  inflightSnapshotFetches.set(characterId, req);
  return req;
}

const CONTEXT_PROP_PREFIX = "typing_ctx_";
const BANANA_PROP_ID = "typing_ctx_banana";
const BANANA_DROP_PREFIX = "banana_drop_";

const GROUND_PROP_KINDS = new Set([
  "car",
  "truck",
  "ambulance",
  "train",
  "bicycle",
  "motorcycle",
  "airplane",
  "helicopter",
  "boat",
  "rocket",
  "chair",
  "sofa",
  "throne",
  "desk",
  "table",
  "piano",
]);

const CONTINUOUS_REACTION_ACTIONS = new Set<MotionActionVerb>([
  "steer",
  "fly",
  "flap_wings",
  "swim",
  "type_laptop",
  "eat",
  "juggle_ball",
  "walk_in_place",
  "whistle",
]);

/**
 * Unified Gurilai Character Stage powered exclusively by the integrated
 * Gurilai Studio engine (46-bone GorillaRig + PixiJS v8 + IK + VFX).
 *
 * Always renders transparently (backgroundAlpha: 0, showScene: false) with no
 * rectangular background behind the character.
 */
export const GorillaStage = forwardRef<GorillaHandle, GorillaStageProps>(
  function GorillaStage(
    {
      role,
      className,
      onAnimationChange,
      onCelebrate,
      zoom = 1,
      showIsland = false,
      islandVariant = "jungle",
      islandActive = false,
      islandAccent,
      trackCursor = false,
      thoughtBubble = null,
      bubblePlacement = "above",
      onInteractionTap,
      allowDrag = true,
      preserveVerticalScroll = false,
      celebrationEffects = true,
      keyboardPerch = false,
      watchingTyping = false,
    },
    ref,
  ) {
    const isMobileOrTouch = useSyncExternalStore(
      subscribeMobileOrTouch,
      getMobileOrTouchSnapshot,
      () => false,
    );
    const canDrag = allowDrag && !isMobileOrTouch;
    const callbackRef = useRef(onAnimationChange);
    callbackRef.current = onAnimationChange;
    const celebrateRef = useRef(onCelebrate);
    celebrateRef.current = onCelebrate;
    const stageWrapperRef = useRef<HTMLDivElement>(null);
    const gazeLayerRef = useRef<HTMLDivElement>(null);
    const dragLayerRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<{
      pointerId: number;
      x: number;
      y: number;
      moved: boolean;
    } | null>(null);
    const suppressClickRef = useRef(false);
    const sceneOffset = useRef({ x: 0, y: 0 });
    const bananaTimersRef = useRef<number[]>([]);
    const savedHandPropsRef = useRef<PropObjectSpec[]>([]);
    const activeInteractionPoseRef = useRef<{
      pose: "idle" | "sit" | "history" | "landscape";
      gaze?: "up" | "down" | "keyboard_typing";
    } | null>(null);
    const [bananaBubble, setBananaBubble] = useState<{
      emoji: string;
      text: string;
    } | null>(null);
    const [showSweatDrop, setShowSweatDrop] = useState(false);

    useEffect(() => {
      if (canDrag) return;
      const host = stageWrapperRef.current;
      const pointerId = dragRef.current?.pointerId;
      dragRef.current = null;
      if (pointerId !== undefined && host?.hasPointerCapture(pointerId)) {
        host.releasePointerCapture(pointerId);
      }
      sceneOffset.current = { x: 0, y: 0 };
      dragLayerRef.current?.style.removeProperty("transform");
    }, [canDrag]);

    useEffect(() => {
      const host = stageWrapperRef.current;
      return () => {
        const pointerId = dragRef.current?.pointerId;
        if (pointerId !== undefined && host?.hasPointerCapture(pointerId)) {
          host.releasePointerCapture(pointerId);
        }
      };
    }, []);

    const { triggerCelebration } = useCelebration();

    const controller = useGurilaiCharacter({
      characterId: role.linkedCharacterId || `role-${role.id}`,
      role: role.profession,
      appearance: { expression: "happy" },
      showScene: false,
      syncTelemetry: false,
    });

    // Apply zoom smoothly without remounting PixiJS
    useEffect(() => {
      controller.setZoom(zoom);
    }, [zoom, controller]);

    // Subtle, zero-rerender cursor gaze tracking on desktop fine pointers
    useEffect(() => {
      if (!trackCursor) return;
      if (typeof window === "undefined") return;
      const prefersReduced = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const isFinePointer = window.matchMedia?.("(pointer: fine)").matches;
      if (prefersReduced || !isFinePointer) return;

      const host = stageWrapperRef.current;
      const gazeNode = gazeLayerRef.current;
      if (!host || !gazeNode) return;

      let rafId = 0;
      let latestX = 0;
      let latestY = 0;

      const applyGaze = () => {
        rafId = 0;
        const rect = host.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height * 0.42;
        const nx = Math.max(-1, Math.min(1, (latestX - cx) / 360));
        const ny = Math.max(-1, Math.min(1, (latestY - cy) / 320));

        const tx = (nx * 4.5).toFixed(2);
        const ty = (ny * 2.5).toFixed(2);
        const rot = (nx * 2.8).toFixed(2);
        gazeNode.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg)`;
      };

      const onPointerMove = (event: PointerEvent) => {
        latestX = event.clientX;
        latestY = event.clientY;
        if (!rafId) {
          rafId = window.requestAnimationFrame(applyGaze);
        }
      };

      const onPointerLeave = () => {
        gazeNode.style.transform = "translate3d(0px, 0px, 0) rotate(0deg)";
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("pointerleave", onPointerLeave);

      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        window.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerleave", onPointerLeave);
        gazeNode.style.transform = "";
      };
    }, [trackCursor]);

    // Load linked Studio character snapshot (NEVER regenerate) or build baseline from RoleConfig
    const lastLoadedKeyRef = useRef<string>("");
    useEffect(() => {
      const roleSignature = JSON.stringify([role.id, role.linkedCharacterId, role.updatedAt, role.character]);
      if (lastLoadedKeyRef.current === roleSignature) return;
      lastLoadedKeyRef.current = roleSignature;

      let cancelled = false;

      const applyBaseline = () => {
        const baseline = buildStudioSnapshotFromRole(role);
        controller.restoreCharacterSnapshot(baseline);
      };

      if (!role.linkedCharacterId) {
        applyBaseline();
        return;
      }

      const restore = (snapshot: SavedCharacterStatePayload) => {
        if (!role.character.wardrobeOverride) return controller.restoreCharacterSnapshot(snapshot);
        const { outfit, accessories, objects } = buildStudioSnapshotFromRole(role);
        controller.restoreCharacterSnapshot({ ...snapshot, outfit, accessories, objects });
      };
      const cached = snapshotCache.get(role.linkedCharacterId);
      if (cached) {
        restore(cached);
        return;
      }

      // Render baseline immediately so the character appears dressed on frame 1
      applyBaseline();

      void fetchCharacterSnapshot(role.linkedCharacterId).then((payload) => {
        if (cancelled || !payload) return;
        restore(payload);
      });

      return () => {
        cancelled = true;
      };
    }, [role, controller]);

    // Clean up any pending banana-eating sequence and restore held props
    const clearBananaSequence = () => {
      for (const timer of bananaTimersRef.current) {
        window.clearTimeout(timer);
      }
      bananaTimersRef.current = [];
      setBananaBubble(null);
      setShowSweatDrop(false);

      const objs = controller.core.getState().objects;
      for (const obj of objs) {
        if (obj.id === BANANA_PROP_ID || obj.id.startsWith(BANANA_DROP_PREFIX)) {
          controller.removeObject(obj.id);
        }
      }

      const saved = savedHandPropsRef.current;
      savedHandPropsRef.current = [];
      for (const prop of saved) {
        controller.addObject({ ...prop });
      }
    };

    // Clear temporary typing context props when switching back to idle
    const clearTypingContextProps = () => {
      clearBananaSequence();
      const objs = controller.core.getState().objects;
      for (const obj of objs) {
        if (obj.id.startsWith(CONTEXT_PROP_PREFIX)) {
          controller.removeObject(obj.id);
        }
      }
    };

    useEffect(() => {
      return () => {
        for (const timer of bananaTimersRef.current) {
          window.clearTimeout(timer);
        }
        bananaTimersRef.current = [];
      };
    }, []);

    // Playful 3-beat banana-eating choreography shared by Chat, Hangout & Closet
    const runBananaSequence = (intensity = 1) => {
      clearTypingContextProps();

      // 1) Save any prop currently held in either hand and visibly drop it to the floor
      const currentObjs = controller.core.getState().objects;
      const handheld = currentObjs.filter(
        (obj) =>
          (obj.socket === "right_hand_grip" || obj.socket === "left_hand_grip") &&
          !obj.id.startsWith(CONTEXT_PROP_PREFIX) &&
          !obj.id.startsWith(BANANA_DROP_PREFIX),
      );
      savedHandPropsRef.current = handheld.map((obj) => ({ ...obj }));

      const pushTimer = (fn: () => void, delayMs: number) => {
        const id = window.setTimeout(fn, delayMs);
        bananaTimersRef.current.push(id);
      };

      if (handheld.length > 0) {
        handheld.forEach((prop, idx) => {
          controller.removeObject(prop.id);
          const sideSign = idx % 2 === 0 ? -1 : 1;
          const landX = sideSign * (58 + idx * 18);
          const dropId = `${BANANA_DROP_PREFIX}${prop.id}`;
          const dropFrames = [
            { t: 0, x: sideSign * 30, y: -68, rot: sideSign * 0.1 },
            { t: 65, x: sideSign * 42, y: -44, rot: sideSign * 0.25 },
            { t: 130, x: sideSign * 50, y: -14, rot: sideSign * 0.36 },
            { t: 195, x: sideSign * 54, y: -22, rot: sideSign * 0.28 },
            { t: 265, x: landX, y: -6, rot: sideSign * 0.22 },
          ];
          for (const frame of dropFrames) {
            pushTimer(() => {
              controller.addObject({
                ...prop,
                id: dropId,
                socket: "ground_front",
                physicsMode: "ground",
                offsetX: frame.x,
                offsetY: frame.y,
                rotation: frame.rot,
                biteProgress: 0,
              });
            }, frame.t);
          }
        });
      }

      // 2) Beat 1: Craving banana with cute 😅 reaction
      setBananaBubble({ emoji: "😅", text: "دلم موز میخواد" });
      setShowSweatDrop(true);
      const cravingPlan = controller.animation.planner.createSingleActionPlan(
        "idle",
        { durationMs: 1150, loop: false, intensity: 0.85, expression: "playful" },
      );
      controller.setExpression("playful");
      controller.executeMotionPlan({
        ...cravingPlan,
        facialOverrides: {
          eyeDirectionX: -0.45,
          eyeDirectionY: 0.25,
          eyebrowTilt: -0.32,
          eyebrowPosition: 0.18,
          smileIntensity: 0.72,
          headTilt: -0.14,
          eyeOpenness: 0.9,
        },
      });

      const makeBanana = (biteProgress: number): PropObjectSpec => ({
        ...buildPropObjectSpec({
          id: BANANA_PROP_ID,
          name: "Banana",
          description: "Peeled golden tropical banana",
          socket: "right_hand_grip",
          physicsMode: "attached",
          proceduralKind: "banana",
          primaryColor: "#FFD43B",
          secondaryColor: "#6B3F1D",
        }),
        biteProgress,
      });

      // 3) Beat 2: Hold peeled banana & happily chew saying "یام یام!"
      pushTimer(() => {
        setShowSweatDrop(false);
        setBananaBubble({ emoji: "😋", text: "یام یام!" });
        controller.addObject(makeBanana(0));
        controller.setExpression("chewing");
        controller.playAnimation("eat", {
          durationMs: 2400,
          loop: false,
          intensity,
          expression: "chewing",
        });
      }, 1150);

      // Progressive bites so the banana visibly shrinks as it gets eaten
      pushTimer(() => controller.addObject(makeBanana(0.32)), 1750);
      pushTimer(() => controller.addObject(makeBanana(0.62)), 2300);
      pushTimer(() => controller.addObject(makeBanana(0.92)), 2850);

      // 4) Beat 3: Happy finish smile with "یام یام!"
      pushTimer(() => {
        controller.removeObject(BANANA_PROP_ID);
        setBananaBubble({ emoji: "😄", text: "یام یام!" });
        controller.setExpression("happy");
        controller.playAnimation("idle", {
          durationMs: 900,
          loop: false,
          intensity: 1,
          expression: "happy",
        });
      }, 3400);

      // 5) Restore any dropped item cleanly back into the gorilla's hands
      pushTimer(() => {
        clearBananaSequence();
        controller.setExpression("happy");
      }, 4350);
    };

    const runShySequence = () => {
      clearTypingContextProps();
      setBananaBubble({ emoji: "😅", text: "خجالت میکشم" });
      setShowSweatDrop(true);
      controller.setExpression("shy");
      controller.playAnimation("shy", {
        durationMs: 3600,
        loop: false,
        intensity: 1,
        expression: "shy",
      });
      const finishTimer = window.setTimeout(() => {
        clearBananaSequence();
        controller.setExpression("happy");
      }, 3650);
      bananaTimersRef.current.push(finishTimer);
    };

    useImperativeHandle(
      ref,
      () => ({
        playInteraction: (reaction) => {
          activeInteractionPoseRef.current = null;
          clearTypingContextProps();
          controller.playAnimation(INTERACTION_ACTION[reaction], {
            durationMs: REACTIONS[reaction].duration,
            intensity: reaction === "keyboard" ? 0.64 : 1,
            expression: "happy",
          });
        },
        setInteractionPose: (pose, gaze) => {
          const isKeyboardGaze = gaze === "down" || gaze === "keyboard_typing";
          const expectedAction = INTERACTION_POSE[pose];
          const isSameActionRunning = controller.animation
            .getActiveActionInfo()
            .actions.some((a) => a.action === expectedAction);

          if (
            activeInteractionPoseRef.current?.pose === pose &&
            activeInteractionPoseRef.current?.gaze === gaze &&
            isSameActionRunning
          ) {
            return;
          }

          if (pose === "sit") {
            const facialOverrides = gaze
              ? isKeyboardGaze
                ? {
                    eyeDirectionY: gaze === "keyboard_typing" ? 0.72 : 0.56,
                    eyeDirectionX: gaze === "keyboard_typing" ? -0.22 : -0.1,
                    eyebrowPosition: gaze === "keyboard_typing" ? 0.08 : 0.14,
                    eyebrowTilt: gaze === "keyboard_typing" ? 0.08 : 0.02,
                    eyeOpenness: gaze === "keyboard_typing" ? 0.96 : 0.94,
                    smileIntensity: gaze === "keyboard_typing" ? 0.64 : 0.74,
                    headTilt: gaze === "keyboard_typing" ? -0.04 : -0.015,
                  }
                : {
                    eyeDirectionY: -0.68,
                    eyebrowPosition: 0.24,
                  }
              : undefined;

            const prev = activeInteractionPoseRef.current;
            activeInteractionPoseRef.current = { pose, gaze };

            if (prev?.pose === "sit" && isSameActionRunning) {
              controller.animation.updateActivePlanFacial(facialOverrides, "happy");
              return;
            }

            const plan = controller.animation.planner.createSingleActionPlan("sit", {
              loop: true,
              expression: "happy",
              intensity: 1,
            });
            controller.executeMotionPlan(
              facialOverrides ? { ...plan, facialOverrides } : plan,
            );
            return;
          }

          activeInteractionPoseRef.current = { pose, gaze };
          controller.playAnimation(expectedAction, {
            loop: true,
            expression: "happy",
            intensity: 1,
          });
        },
        snapshot: controller.captureSnapshotDataUrl,
        dressAction: (action) => {
          activeInteractionPoseRef.current = null;
          return controller.playAnimation(action, {
            durationMs: action === "raise_arms" ? 760 : 2100,
            loop: false,
            intensity: 1,
            expression: "happy",
          });
        },
        play: (id, options) => {
          activeInteractionPoseRef.current = null;
          if (id === "eating_banana") {
            runBananaSequence(options?.intensity ?? 1);
            callbackRef.current?.(id);
            return;
          }
          clearTypingContextProps();
          const mapped = mapDemoAnimationToStudio(id);
          controller.setExpression(mapped.expression);
          controller.playAnimation(mapped.action, {
            durationMs: mapped.durationMs,
            loop: mapped.loop,
            intensity: options?.intensity ?? 1,
            expression: mapped.expression,
          });
          callbackRef.current?.(id);
        },
        setDockBehavior: (behavior) => {
          activeInteractionPoseRef.current = null;
          clearTypingContextProps();
          if (behavior === "typing") {
            // Genuine 46-bone seated pose perched on the keyboard rim with attentive face.
            controller.setExpression("focused");
            controller.playAnimation("sit", {
              loop: true,
              intensity: 0.92,
              expression: "focused",
            });
            callbackRef.current?.("listening");
            return;
          }
          if (behavior === "waiting") {
            // Stay genuinely seated calmly above the keyboard with a warm smile.
            controller.setExpression("happy");
            controller.playAnimation("sit", {
              loop: true,
              intensity: 0.9,
              expression: "happy",
            });
            callbackRef.current?.("idle");
            return;
          }
          if (behavior === "fly_return") {
            controller.setExpression("excited");
            controller.playAnimation("fly", {
              durationMs: 920,
              loop: false,
              intensity: 0.95,
              expression: "excited",
            });
            callbackRef.current?.("happy");
            return;
          }
          if (behavior === "jump_return") {
            controller.setExpression("happy");
            controller.playAnimation("jump", {
              durationMs: 700,
              loop: false,
              intensity: 0.95,
              expression: "happy",
            });
            callbackRef.current?.("happy");
            return;
          }
          // "idle" uses the existing natural standing idle (breathing, sway).
          controller.setExpression("happy");
          controller.playAnimation("idle", {
            loop: true,
            intensity: 1,
            expression: "happy",
          });
          callbackRef.current?.("idle");
        },
        playStudioReaction: (reaction) => {
          activeInteractionPoseRef.current = null;
          if (reaction.action === "eat") {
            const rawEatObj = (reaction.contextObject ?? "").trim();
            if (
              !rawEatObj ||
              rawEatObj.toLowerCase() === "none" ||
              /banana|موز/i.test(rawEatObj)
            ) {
              runBananaSequence(Math.max(0.3, Math.min(1, reaction.intensity)));
              return;
            }
          }
          clearTypingContextProps();
          const rawObj = (reaction.contextObject ?? "").trim();
          if (rawObj && rawObj.toLowerCase() !== "none") {
            const resolvedKind =
              reaction.proceduralKind || inferProceduralKind(rawObj);
            const isGround =
              reaction.objectPhysics === "ground" ||
              reaction.objectSocket === "ground_front" ||
              GROUND_PROP_KINDS.has(resolvedKind);
            const socket: AttachmentSocketId =
              reaction.objectSocket ?? (isGround ? "ground_front" : "right_hand_grip");
            const physicsMode: "attached" | "ground" = isGround ? "ground" : "attached";
            const defaultPrimary =
              resolvedKind === "car"
                ? "#0EA5B7"
                : resolvedKind === "airplane"
                  ? "#2563EB"
                  : undefined;

            // Attach immediately for built-in procedural kinds OR once synthesized articulatedAsset arrives
            if (!reaction.needsSynthesis || reaction.articulatedAsset) {
              controller.addObject(
                buildPropObjectSpec({
                  id: `${CONTEXT_PROP_PREFIX}${resolvedKind}`,
                  name: rawObj,
                  description:
                    reaction.objectDescription || `Temporary typing reaction prop: ${rawObj}`,
                  socket,
                  physicsMode,
                  proceduralKind: resolvedKind,
                  primaryColor: reaction.primaryColor ?? defaultPrimary,
                  secondaryColor: reaction.secondaryColor,
                  articulatedAsset: reaction.articulatedAsset,
                }),
              );
            }
          }
          controller.setExpression(reaction.emotion);
          controller.playAnimation(reaction.action, {
            durationMs: 4200,
            loop:
              reaction.emotion === "crying" ||
              CONTINUOUS_REACTION_ACTIONS.has(reaction.action),
            intensity: Math.max(0.3, Math.min(1, reaction.intensity)),
            expression: reaction.emotion,
          });
        },
        playShyReaction: () => {
          activeInteractionPoseRef.current = null;
          runShySequence();
        },
      }),
      [controller], // eslint-disable-line react-hooks/exhaustive-deps
    );

    const handleTriggerDanceAndRain = (pointerTap = false) => {
      if (pointerTap && onInteractionTap?.()) return;
      activeInteractionPoseRef.current = null;
      clearTypingContextProps();
      controller.setExpression("happy");
      controller.playAnimation("dance", {
        durationMs: 3400,
        loop: false,
        intensity: 1,
        expression: "happy",
      });
      callbackRef.current?.("dance");
      if (!onInteractionTap) playDanceCelebrationSound();
      if (celebrationEffects) triggerCelebration();
      celebrateRef.current?.();
    };

    return (
      <div
        ref={stageWrapperRef}
        role="button"
        tabIndex={0}
        aria-label={`شخصیت پیکسلی ${role.name} — لمس برای واکنش`}
        title={canDrag ? "لمس برای واکنش، کشیدن برای جابه‌جایی" : "لمس برای واکنش"}
        onClick={(event) => {
          if (event.detail > 0 && suppressClickRef.current) {
            suppressClickRef.current = false;
            event.stopPropagation();
            return;
          }
          handleTriggerDanceAndRain(event.detail > 0);
        }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          suppressClickRef.current = false;
          if (!canDrag || event.pointerType === "touch") return;
          dragRef.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            moved: false,
          };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== event.pointerId) return;
          const dx = event.clientX - drag.x;
          const dy = event.clientY - drag.y;
          if (!drag.moved && Math.hypot(dx, dy) < 7) return;
          if (!drag.moved) {
            if (preserveVerticalScroll && event.pointerType === "touch" && Math.abs(dx) <= Math.abs(dy)) return;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          drag.moved = true;
          suppressClickRef.current = true;
          drag.x = event.clientX;
          drag.y = event.clientY;
          const offset = sceneOffset.current;
          offset.x = Math.max(-110, Math.min(110, offset.x + dx));
          offset.y = Math.max(-70, Math.min(70, offset.y + dy));
          if (dragLayerRef.current) {
            dragLayerRef.current.style.transform = `translate3d(${offset.x}px, ${offset.y}px, 0)`;
          }
        }}
        onPointerUp={(event) => {
          if (dragRef.current?.pointerId !== event.pointerId) return;
          dragRef.current = null;
        }}
        onLostPointerCapture={(event) => {
          if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
        }}
        onPointerCancel={(event) => {
          if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
        }}
        onPointerLeave={(event) => {
          if (dragRef.current?.pointerId === event.pointerId && !dragRef.current.moved) dragRef.current = null;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!event.repeat && !onInteractionTap?.()) handleTriggerDanceAndRain();
          }
        }}
        className={`relative aspect-square w-full select-none overflow-visible bg-transparent transition-transform duration-150 ease-out active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FD1B6] ${canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${canDrag && !preserveVerticalScroll ? "touch-none" : "touch-pan-y"} ${className ?? ""}`}
      >
        {(bananaBubble ?? thoughtBubble) && (
          <div
            aria-hidden="true"
            className={`thought-pop pointer-events-none absolute ${
              bubblePlacement === "inset" ? "top-1 sm:top-1.5" : "-top-3"
            } start-1/2 z-30 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-2xl border px-2.5 py-1 text-[11px] font-bold shadow-sm rtl:translate-x-1/2`}
            style={{
              backgroundColor: "var(--g-surface-strong)",
              borderColor: "var(--g-border)",
              color: "var(--g-text)",
              boxShadow: "0 6px 16px -6px rgba(14, 30, 46, 0.2)",
            }}
          >
            <span className="font-display text-[11px] font-extrabold">
              {(bananaBubble ?? thoughtBubble)?.text}
            </span>
            <span>{(bananaBubble ?? thoughtBubble)?.emoji}</span>
          </div>
        )}
        {showSweatDrop && (
          <div
            aria-hidden="true"
            className="thought-pop pointer-events-none absolute end-[10%] top-[16%] z-30 select-none text-lg leading-none drop-shadow-sm"
          >
            😅
          </div>
        )}
        {showIsland && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute z-0 flex flex-col items-center ${
              islandVariant === "mini"
                ? "inset-x-[4%] bottom-[-2%]"
                : "inset-x-[6%] bottom-[-4%]"
            }`}
          >
            <JungleIslandPedestal
              variant={islandVariant}
              active={islandActive}
              accentColor={islandAccent}
              className="w-full"
            />
          </div>
        )}
        {keyboardPerch && (
          <div
            aria-hidden="true"
            className="gorilla-perch-shadow pointer-events-none absolute inset-x-[18%] bottom-[12px] z-0 h-[12px] rounded-[100%]"
          />
        )}
        <div
          ref={dragLayerRef}
          className="relative z-10 h-full w-full overflow-visible bg-transparent transition-transform duration-150 ease-out will-change-transform"
        >
          <div
            ref={gazeLayerRef}
            className={`h-full w-full origin-bottom transition-transform duration-300 ease-out ${
              keyboardPerch
                ? watchingTyping
                  ? "gorilla-watch-keys-typing"
                  : "gorilla-watch-keys"
                : ""
            }`}
          >
            <GurilaiCharacter
              controller={controller}
              transparentOnly
              syncTelemetry={false}
              className="h-full w-full overflow-visible bg-transparent"
            />
          </div>
        </div>
      </div>
    );
  },
);
