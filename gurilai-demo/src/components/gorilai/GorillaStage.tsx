"use client";

import {
  buildAccessorySpec,
  buildPropObjectSpec,
  buildRigCompatibleOutfit,
  inferProceduralKind,
} from "@gurilai/character-assets";
import { GurilaiCharacter, useGurilaiCharacter } from "@gurilai/character-react";
import type {
  ArticulatedAssetSpec,
  AttachmentSocketId,
  FacialExpressionName,
  MotionActionVerb,
  MotionPlan,
  ObjectEffectKind,
  SavedCharacterStatePayload,
  VFXManifest,
} from "@gurilai/shared-types";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { playDanceCelebrationSound } from "@/lib/gorilai/audio/soundEngine";
import type { PlayOptions } from "@/lib/gorilai/character/controller";
import {
  buildStudioSnapshotFromRole,
  mapDemoAnimationToStudio,
} from "@/lib/gorilai/characters/engineAdapter";
import { charactersApi, isPreviewOtpToken } from "@/lib/api/backendClient";
import { useSession } from "@/lib/auth/sessionStore";
import { getOwnerAuthHeaders } from "@/lib/gorilai/characters/ownerToken";
import type { UnifiedCharacterRecord } from "@/lib/gorilai/characters/types";
import type { AnimationId, RoleConfig } from "@/lib/gorilai/types";
import { useCelebration } from "./CelebrationRain";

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

export interface SentMessageReactionPayload {
  topicRelation: "same_topic" | "new_topic" | "neutral_reset";
  topicSummary: string;
  clearPreviousSentAssets: boolean;
  hasVisualReaction: boolean;
  emotion: FacialExpressionName;
  action: MotionActionVerb;
  intensity: number;
  effect?: string;
  loopAction?: boolean;
  durationMs?: number;
  statusLabel?: string;
  outfitSpec?: {
    name: string;
    description: string;
    styleTag: string;
    primaryColor: string;
    secondaryColor: string;
    accentColor?: string;
    topStyle?: "full" | "crop" | "sleeveless" | "tank";
    bottomStyle?: "pants" | "shorts" | "skirt" | "dress" | "none";
    footwearColor?: string;
  };
  accessoriesToAdd: Array<{
    name: string;
    description: string;
    socket: AttachmentSocketId;
    proceduralKind?: string;
    primaryColor?: string;
    articulatedAsset?: ArticulatedAssetSpec;
  }>;
  objectsToAdd: Array<{
    name: string;
    description: string;
    socket: AttachmentSocketId;
    physicsMode: "attached" | "ground";
    proceduralKind?: string;
    primaryColor?: string;
    secondaryColor?: string;
    articulatedAsset?: ArticulatedAssetSpec;
  }>;
  vfxManifest?: VFXManifest;
}

export interface GorillaHandle {
  play: (id: AnimationId, options?: PlayOptions) => void;
  playStudioReaction?: (reaction: StudioReactionInput) => void;
  applySentMessageReaction?: (reaction: SentMessageReactionPayload) => void;
  clearSentMessageAssets?: () => void;
  enterSleep?: () => void;
  wakeUpSequence?: () => void;
  setTypingPeek?: (active: boolean, glanceX?: number) => void;
}

interface GorillaStageProps {
  role: RoleConfig;
  className?: string;
  onAnimationChange?: (id: AnimationId) => void;
  onCelebrate?: () => void;
  onUserInteraction?: () => void;
  onPettingChange?: (active: boolean) => void;
  onWakeUpStart?: () => void;
  onWakeUpComplete?: () => void;
  isSleeping?: boolean;
  typingPeek?: boolean;
  typingGlanceX?: number;
  typingGlanceY?: number;
  onTickle?: () => void;
  /** Optional zoom factor inside the transparent PixiJS stage */
  zoom?: number;
  /** Optional discovery pose: seated on swing ropes or hanging from overhead branch */
  treePose?: "swing" | "hang";
}

const CONTEXT_PROP_PREFIX = "typing_ctx_";
const SENT_ASSET_PREFIX = "sent_ctx_";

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
  "sleep",
  "petted",
  "typing_peek",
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
      onUserInteraction,
      onPettingChange,
      onWakeUpStart,
      onWakeUpComplete,
      isSleeping = false,
      typingPeek = false,
      typingGlanceX = 0,
      typingGlanceY = .92,
      onTickle,
      zoom = 1,
      treePose,
    },
    ref,
  ) {
    const callbackRef = useRef(onAnimationChange);
    callbackRef.current = onAnimationChange;
    const celebrateRef = useRef(onCelebrate);
    celebrateRef.current = onCelebrate;
    const interactionRef = useRef(onUserInteraction);
    interactionRef.current = onUserInteraction;
    const pettingChangeRef = useRef(onPettingChange);
    pettingChangeRef.current = onPettingChange;
    const wakeStartRef = useRef(onWakeUpStart);
    wakeStartRef.current = onWakeUpStart;
    const wakeCompleteRef = useRef(onWakeUpComplete);
    wakeCompleteRef.current = onWakeUpComplete;
    const isSleepingRef = useRef(isSleeping);
    isSleepingRef.current = isSleeping;
    const typingPeekRef = useRef(typingPeek);
    typingPeekRef.current = typingPeek;
    const typingGlanceXRef = useRef(typingGlanceX);
    typingGlanceXRef.current = typingGlanceX;

    const { token: sessionToken } = useSession();
    const { triggerCelebration } = useCelebration();

    const controller = useGurilaiCharacter({
      characterId: role.linkedCharacterId || `role-${role.id}`,
      role: role.profession,
      appearance: { expression: "happy" },
      showScene: false,
      syncTelemetry: false,
    });

    const {
      core,
      setExpression,
      setFacialOverrides,
      executeMotionPlan,
      playAnimation,
      restoreCharacterSnapshot,
      setOutfit,
      addAccessory,
      updateAccessory,
      removeAccessory,
      addObject,
      removeObject,
      spawnVFX,
      clearVFX,
      setZoom,
      getInteractiveZoneAtClientPoint,
    } = controller;

    const isPettingRef = useRef(false);
    const isWakingRef = useRef(false);
    const prevTypingPeekRef = useRef(typingPeek);
    const roleBaselineRef = useRef<SavedCharacterStatePayload | null>(null);
    const hiddenBaselineAccIdsRef = useRef<Set<string>>(new Set());
    const wakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const bellyTaps = useRef<number[]>([]);
    const lastFaceTapTimeRef = useRef(0);
    const pointerSessionRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      zone: "face" | "left_arm" | "right_arm" | "body" | null;
      moved: boolean;
    } | null>(null);

    const clearGestureTimers = useCallback(() => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    }, []);

    useEffect(() => {
      return () => {
        clearGestureTimers();
        if (wakeTimerRef.current) {
          clearTimeout(wakeTimerRef.current);
          wakeTimerRef.current = null;
        }
      };
    }, [clearGestureTimers]);

    // Apply zoom smoothly without remounting PixiJS
    useEffect(() => {
      setZoom(zoom);
    }, [zoom, setZoom]);

    const applyTreePose = useCallback(
      (mode?: "swing" | "hang") => {
        if (!mode) return;
        setExpression("happy", { smileIntensity: 0.72 });
        if (mode === "swing") {
          const liveOutfit = core?.getState()?.outfit;
          const wearsLongCoatOrSkirt =
            role.character.outfit === "manto_edari" ||
            liveOutfit?.bottomStyle === "skirt" ||
            liveOutfit?.bottomStyle === "dress" ||
            liveOutfit?.layers?.some(
              (l) =>
                l.slot === "skirt" ||
                l.proceduralKind === "manto_edari" ||
                l.proceduralKind === "manto_long_coat",
            );
          const legRotLeftThigh = wearsLongCoatOrSkirt ? 0.22 : 1.05;
          const legRotRightThigh = wearsLongCoatOrSkirt ? -0.22 : -1.05;
          const legRotLeftShin = wearsLongCoatOrSkirt ? -0.34 : -1.28;
          const legRotRightShin = wearsLongCoatOrSkirt ? 0.34 : 1.28;
          const legMidLeftThigh = wearsLongCoatOrSkirt ? 0.24 : 1.08;
          const legMidRightThigh = wearsLongCoatOrSkirt ? -0.24 : -1.08;
          const legMidLeftShin = wearsLongCoatOrSkirt ? -0.36 : -1.32;
          const legMidRightShin = wearsLongCoatOrSkirt ? 0.36 : 1.32;
          const hipOffsetLeft = wearsLongCoatOrSkirt ? { x: 8, y: -12 } : { x: 0, y: -12 };
          const hipOffsetRight = wearsLongCoatOrSkirt ? { x: -8, y: -12 } : { x: 0, y: -12 };
          const thighScale = wearsLongCoatOrSkirt ? { x: 0.86, y: 0.54 } : { x: 1.05, y: 0.56 };

          executeMotionPlan({
            id: `tree_swing_${Date.now()}`,
            summary: "Seated happily on swing holding both ropes",
            expression: "happy",
            expressionBlendMs: 180,
            interruptCurrent: true,
            returnToIdle: false,
            sequence: [],
            parallel: [
              {
                type: "pose",
                action: "custom_pose",
                durationMs: 2800,
                repetitions: 1,
                speed: 1,
                loop: true,
                blendMs: 200,
                intensity: 1,
                keyframes: [
                  {
                    at: 0,
                    boneRotations: {
                      left_upper_arm: 0.75,
                      left_forearm: 1.75,
                      right_upper_arm: -0.75,
                      right_forearm: -1.75,
                      left_thigh: legRotLeftThigh,
                      left_lower_leg: legRotLeftShin,
                      right_thigh: legRotRightThigh,
                      right_lower_leg: legRotRightShin,
                      chest: -0.03,
                      head: -0.04,
                    },
                    boneOffsets: {
                      left_hip: hipOffsetLeft,
                      right_hip: hipOffsetRight,
                    },
                    boneScales: {
                      left_thigh: thighScale,
                      right_thigh: thighScale,
                    },
                    leftHandPose: "closed",
                    rightHandPose: "closed",
                  },
                  {
                    at: 0.5,
                    boneRotations: {
                      left_upper_arm: 0.75,
                      left_forearm: 1.75,
                      right_upper_arm: -0.75,
                      right_forearm: -1.75,
                      left_thigh: legMidLeftThigh,
                      left_lower_leg: legMidLeftShin,
                      right_thigh: legMidRightThigh,
                      right_lower_leg: legMidRightShin,
                      chest: 0.03,
                      head: 0.05,
                    },
                    boneOffsets: {
                      left_hip: hipOffsetLeft,
                      right_hip: hipOffsetRight,
                    },
                    boneScales: {
                      left_thigh: thighScale,
                      right_thigh: thighScale,
                    },
                    leftHandPose: "closed",
                    rightHandPose: "closed",
                  },
                  {
                    at: 1,
                    boneRotations: {
                      left_upper_arm: 0.75,
                      left_forearm: 1.75,
                      right_upper_arm: -0.75,
                      right_forearm: -1.75,
                      left_thigh: legRotLeftThigh,
                      left_lower_leg: legRotLeftShin,
                      right_thigh: legRotRightThigh,
                      right_lower_leg: legRotRightShin,
                      chest: -0.03,
                      head: -0.04,
                    },
                    boneOffsets: {
                      left_hip: hipOffsetLeft,
                      right_hip: hipOffsetRight,
                    },
                    boneScales: {
                      left_thigh: thighScale,
                      right_thigh: thighScale,
                    },
                    leftHandPose: "closed",
                    rightHandPose: "closed",
                  },
                ],
              },
            ],
          });
          return;
        }

        // Hanging by both hands gripping the overhead branch
        executeMotionPlan({
          id: `tree_hang_${Date.now()}`,
          summary: "Hanging from overhead branch with both hands",
          expression: "happy",
          expressionBlendMs: 180,
          interruptCurrent: true,
          returnToIdle: false,
          sequence: [],
          parallel: [
            {
              type: "pose",
              action: "custom_pose",
              durationMs: 3200,
              repetitions: 1,
              speed: 1,
              loop: true,
              blendMs: 200,
              intensity: 1,
              keyframes: [
                {
                  at: 0,
                  boneRotations: {
                    left_upper_arm: 2.65,
                    left_forearm: 0.35,
                    right_upper_arm: -2.65,
                    right_forearm: -0.35,
                    left_thigh: 0.16,
                    left_lower_leg: -0.46,
                    right_thigh: -0.14,
                    right_lower_leg: 0.42,
                    chest: -0.02,
                    head: -0.05,
                  },
                  leftHandPose: "closed",
                  rightHandPose: "closed",
                },
                {
                  at: 0.5,
                  boneRotations: {
                    left_upper_arm: 2.65,
                    left_forearm: 0.35,
                    right_upper_arm: -2.65,
                    right_forearm: -0.35,
                    left_thigh: 0.24,
                    left_lower_leg: -0.58,
                    right_thigh: -0.22,
                    right_lower_leg: 0.54,
                    chest: 0.02,
                    head: 0.06,
                  },
                  leftHandPose: "closed",
                  rightHandPose: "closed",
                },
                {
                  at: 1,
                  boneRotations: {
                    left_upper_arm: 2.65,
                    left_forearm: 0.35,
                    right_upper_arm: -2.65,
                    right_forearm: -0.35,
                    left_thigh: 0.16,
                    left_lower_leg: -0.46,
                    right_thigh: -0.14,
                    right_lower_leg: 0.42,
                    chest: -0.02,
                    head: -0.05,
                  },
                  leftHandPose: "closed",
                  rightHandPose: "closed",
                },
              ],
            },
          ],
        });
      },
      [core, role.character.outfit, executeMotionPlan, setExpression],
    );

    useEffect(() => {
      if (treePose) {
        applyTreePose(treePose);
      }
    }, [treePose, applyTreePose]);

    // Load linked Studio character snapshot live (zero client snapshot cache; StrictMode-safe)
    const lastLoadedKeyRef = useRef<string>("");
    useEffect(() => {
      const roleSignature = `${role.preferPresetAppearance}:${role.id}:${role.linkedCharacterId ?? ""}:${role.updatedAt}:${role.character.outfit}:${role.character.accessories.join(",")}:${sessionToken ? "auth" : "anon"}:${treePose ?? ""}`;
      if (lastLoadedKeyRef.current === roleSignature) return;

      let cancelled = false;
      const abortController = new AbortController();

      const applyBaseline = () => {
        const baseline = buildStudioSnapshotFromRole(role);
        roleBaselineRef.current = baseline;
        hiddenBaselineAccIdsRef.current.clear();
        restoreCharacterSnapshot(baseline);
        applyTreePose(treePose);
      };

      if (role.preferPresetAppearance || !role.linkedCharacterId) {
        lastLoadedKeyRef.current = roleSignature;
        applyBaseline();
        return;
      }

      const charId = role.linkedCharacterId;
      void (async () => {
        try {
          if (!isPreviewOtpToken(sessionToken)) {
            try {
              const backendRes = await charactersApi.get(charId, sessionToken);
              if (!cancelled && backendRes?.ok && backendRes.character) {
                const rec = backendRes.character as {
                  character?: SavedCharacterStatePayload;
                  snapshot?: SavedCharacterStatePayload;
                };
                const snap = rec.character ?? rec.snapshot;
                if (snap) {
                  lastLoadedKeyRef.current = roleSignature;
                  roleBaselineRef.current = snap;
                  hiddenBaselineAccIdsRef.current.clear();
                  restoreCharacterSnapshot(snap);
                  applyTreePose(treePose);
                  return;
                }
              }
            } catch {
              // Fall through to Next.js preview store
            }
          }

          const r = await fetch(`/api/characters/${encodeURIComponent(charId)}`, {
            cache: "no-store",
            credentials: "same-origin",
            headers: getOwnerAuthHeaders(),
            signal: abortController.signal,
          });
          const data = (r.ok ? await r.json() : null) as {
            character?: UnifiedCharacterRecord;
          } | null;

          if (cancelled) return;
          lastLoadedKeyRef.current = roleSignature;
          if (data?.character?.character) {
            roleBaselineRef.current = data.character.character;
            hiddenBaselineAccIdsRef.current.clear();
            restoreCharacterSnapshot(data.character.character);
            applyTreePose(treePose);
          } else {
            applyBaseline();
          }
        } catch (err) {
          if (cancelled || (err as { name?: string })?.name === "AbortError") return;
          lastLoadedKeyRef.current = roleSignature;
          applyBaseline();
        }
      })();

      return () => {
        cancelled = true;
        abortController.abort();
      };
    }, [role, restoreCharacterSnapshot, sessionToken, treePose, applyTreePose]);

    // Clear temporary typing/action props when switching animation state
    const clearTypingContextProps = useCallback(() => {
      const objs = core.getState().objects;
      for (const obj of objs) {
        if (obj.id.startsWith(CONTEXT_PROP_PREFIX)) {
          removeObject(obj.id);
        }
      }
    }, [core, removeObject]);

    // Clear persistent sent-message outfits/accessories/props & optionally restore role baseline outfit
    const clearSentAssets = useCallback(
      (restoreOutfit = true) => {
        const st = core.getState();
        for (const obj of st.objects) {
          if (obj.id.startsWith(SENT_ASSET_PREFIX)) {
            removeObject(obj.id);
          }
        }
        for (const acc of st.accessories) {
          if (acc.id.startsWith(SENT_ASSET_PREFIX)) {
            removeAccessory(acc.id);
          } else if (hiddenBaselineAccIdsRef.current.has(acc.id)) {
            updateAccessory(acc.id, { visible: true });
          }
        }
        if (restoreOutfit) {
          hiddenBaselineAccIdsRef.current.clear();
          setOutfit(roleBaselineRef.current?.outfit ?? null);
        }
        clearVFX();
      },
      [core, removeObject, removeAccessory, updateAccessory, setOutfit, clearVFX],
    );

    const playTypingPeekPose = useCallback(
      (glanceX = typingGlanceXRef.current) => {
        clearTypingContextProps();
        setExpression("focused", {
          eyeDirectionY: 0.96,
          eyeDirectionX: glanceX,
          smileIntensity: 0.45,
          eyebrowPosition: -0.04,
          headTilt: 0.02,
        });
        executeMotionPlan({
          id: `typing_peek_${Date.now()}`,
          summary: "Typing peek over mobile composer",
          expression: "focused",
          expressionBlendMs: 220,
          interruptCurrent: true,
          returnToIdle: false,
          sequence: [],
          parallel: [
            {
              type: "motion",
              action: "typing_peek",
              durationMs: 4000,
              repetitions: 1,
              speed: 1,
              loop: true,
              intensity: 1,
              blendMs: 260,

            },
          ],
        });
      },
      [clearTypingContextProps, setExpression, executeMotionPlan],
    );

    const enterSleepState = useCallback(() => {
      clearTypingContextProps();
      isPettingRef.current = false;
      isWakingRef.current = false;
      setExpression("neutral", {
        eyeOpenness: 0.02,
        leftEyeOpenness: 0.02,
        rightEyeOpenness: 0.02,
        mouthShape: "neutral",
        smileIntensity: 0.12,
      });
      executeMotionPlan({
        id: `sleep_${Date.now()}`,
        summary: "Gorilla sleeping peacefully",
        expression: "neutral",
        expressionBlendMs: 360,
        interruptCurrent: true,
        returnToIdle: false,
        sequence: [],
        parallel: [
          {
            type: "motion",
            action: "sleep",
            durationMs: 4000,
            repetitions: 1,
            speed: 1,
            loop: true,
            intensity: 1,
            blendMs: 460,
          },
        ],
      });
    }, [clearTypingContextProps, setExpression, executeMotionPlan]);

    const runWakeUpSequence = useCallback(() => {
      if (isWakingRef.current) return;
      isWakingRef.current = true;
      isPettingRef.current = false;
      clearTypingContextProps();
      if (wakeTimerRef.current) {
        clearTimeout(wakeTimerRef.current);
        wakeTimerRef.current = null;
      }

      wakeStartRef.current?.();

      const wakePlan: MotionPlan = {
        id: `wake_up_seq_${Date.now()}`,
        summary: "One-eye peek -> both eyes open -> yawn -> stretch -> wave",
        expression: "neutral",
        expressionBlendMs: 220,
        interruptCurrent: true,
        returnToIdle: true,
        parallel: [],
        sequence: [
          // Stage 1: Open ONE eye slightly & glance sideways ("زیر چشمی نگاه کنه")
          {
            type: "pose",
            action: "custom_pose",
            durationMs: 1200,
            repetitions: 1,
            speed: 1,
            loop: false,
            blendMs: 260,
            intensity: 1,
            keyframes: [
              {
                at: 0,
                boneRotations: { head: 0.09, chest: 0.02 },
                facialOverrides: {
                  eyeOpenness: 0.02,
                  leftEyeOpenness: 0.02,
                  rightEyeOpenness: 0.02,
                  eyeDirectionX: -0.78,
                  eyeDirectionY: 0.08,
                  smileIntensity: 0.15,
                  headTilt: -0.06,
                },
              },
              {
                at: 0.45,
                boneRotations: { head: 0.06, chest: 0.02 },
                facialOverrides: {
                  eyeOpenness: 0.45,
                  leftEyeOpenness: 0.78,
                  rightEyeOpenness: 0.03,
                  eyeDirectionX: -0.82,
                  eyeDirectionY: 0.1,
                  smileIntensity: 0.32,
                  eyebrowPosition: 0.24,
                  headTilt: -0.14,
                },
              },
              {
                at: 1,
                boneRotations: { head: 0.04, chest: 0.01 },
                facialOverrides: {
                  eyeOpenness: 0.55,
                  leftEyeOpenness: 0.8,
                  rightEyeOpenness: 0.04,
                  eyeDirectionX: -0.76,
                  eyeDirectionY: 0.06,
                  smileIntensity: 0.36,
                  eyebrowPosition: 0.28,
                  headTilt: -0.12,
                },
              },
            ],
          },
          // Stage 2: Open BOTH eyes fully
          {
            type: "pose",
            action: "custom_pose",
            durationMs: 700,
            repetitions: 1,
            speed: 1,
            loop: false,
            blendMs: 200,
            intensity: 1,
            keyframes: [
              {
                at: 0,
                boneRotations: { head: 0.04 },
                facialOverrides: {
                  eyeOpenness: 0.6,
                  leftEyeOpenness: 0.85,
                  rightEyeOpenness: 0.15,
                  eyeDirectionX: -0.5,
                  headTilt: -0.08,
                },
              },
              {
                at: 0.7,
                boneRotations: { head: 0 },
                facialOverrides: {
                  eyeOpenness: 1.05,
                  leftEyeOpenness: 1.05,
                  rightEyeOpenness: 1.05,
                  eyeDirectionX: 0,
                  eyeDirectionY: 0,
                  eyebrowPosition: 0.32,
                  smileIntensity: 0.48,
                  headTilt: 0,
                },
              },
              {
                at: 1,
                boneRotations: { head: 0 },
                facialOverrides: {
                  eyeOpenness: 1.0,
                  leftEyeOpenness: 1.0,
                  rightEyeOpenness: 1.0,
                  eyeDirectionX: 0,
                  eyeDirectionY: 0,
                  smileIntensity: 0.45,
                  headTilt: 0,
                },
              },
            ],
          },
          // Stage 3: Sleepy Yawn ("خمیازه بکشه")
          {
            type: "motion",
            action: "yawn",
            durationMs: 1450,
            repetitions: 1,
            speed: 1,
            loop: false,
            blendMs: 220,
            intensity: 1,
          },
          // Stage 4: Full-body Morning Stretch ("خودش رو بکشه")
          {
            type: "motion",
            action: "stretch",
            durationMs: 1500,
            repetitions: 1,
            speed: 1,
            loop: false,
            blendMs: 260,
            intensity: 1,
          },
          // Stage 5: Awake & Happy Wave ("بیدار بشه و دست تکون بده")
          {
            type: "motion",
            action: "wave",
            expression: "happy",
            durationMs: 1650,
            repetitions: 1,
            speed: 1,
            loop: false,
            blendMs: 220,
            intensity: 1,
          },
        ],
      };

      setExpression("neutral");
      executeMotionPlan(wakePlan);

      wakeTimerRef.current = setTimeout(() => {
        isWakingRef.current = false;
        wakeTimerRef.current = null;
        if (typingPeekRef.current) {
          playTypingPeekPose(typingGlanceXRef.current);
        } else {
          setExpression("happy");
          playAnimation("idle", { loop: true, expression: "happy" });
        }
        wakeCompleteRef.current?.();
      }, 6500);
    }, [clearTypingContextProps, setExpression, executeMotionPlan, playAnimation, playTypingPeekPose]);

    const handleTriggerHawaiianDance = useCallback(() => {
      if (isSleepingRef.current || isWakingRef.current) return;
      clearTypingContextProps();
      setExpression("happy");
      playAnimation("dance", {
        durationMs: 3600,
        loop: false,
        intensity: 1,
        expression: "happy",
      });
      callbackRef.current?.("dance");
      playDanceCelebrationSound();
      triggerCelebration();
      celebrateRef.current?.();
    }, [clearTypingContextProps, setExpression, playAnimation, triggerCelebration]);

    const startPetting = useCallback(() => {
      if (isPettingRef.current || isSleepingRef.current || isWakingRef.current) return;
      isPettingRef.current = true;
      clearTypingContextProps();
      executeMotionPlan({
        id: `petted_${Date.now()}`,
        summary: "Affectionate face petting",
        expression: "happy",
        expressionBlendMs: 220,
        interruptCurrent: true,
        returnToIdle: false,
        sequence: [],
        parallel: [
          {
            type: "motion",
            action: "petted",
            durationMs: 3200,
            repetitions: 1,
            speed: 1,
            loop: true,
            intensity: 1,
            blendMs: 240,
          },
        ],
      });
      pettingChangeRef.current?.(true);
    }, [clearTypingContextProps, executeMotionPlan]);

    const stopPetting = useCallback(() => {
      if (!isPettingRef.current) return;
      isPettingRef.current = false;
      pettingChangeRef.current?.(false);
      if (typingPeekRef.current) {
        playTypingPeekPose(typingGlanceXRef.current);
      } else {
        setExpression("happy");
        playAnimation("idle", { loop: true, expression: "happy" });
      }
    }, [setExpression, playAnimation, playTypingPeekPose]);

    // Sync mobile typing peek head/gaze automatically
    useEffect(() => {
      const wasPeeking = prevTypingPeekRef.current;
      prevTypingPeekRef.current = typingPeek;
      if (isSleeping || isWakingRef.current || isPettingRef.current) return;
      if (typingPeek) {
        playTypingPeekPose(typingGlanceXRef.current);
      } else if (wasPeeking) {
        clearTypingContextProps();
        setExpression("happy");
        playAnimation("idle", { loop: true, expression: "happy" });
      }
    }, [
      typingPeek,
      isSleeping,
      playTypingPeekPose,
      clearTypingContextProps,
      setExpression,
      playAnimation,
    ]);

    // Update horizontal reading eye gaze smoothly while user types
    useEffect(() => {
      if (!typingPeek || isSleeping || isWakingRef.current || isPettingRef.current) return;
      setFacialOverrides({
        eyeDirectionX: typingGlanceX,
        eyeDirectionY: typingGlanceY,
      });
    }, [typingGlanceX, typingGlanceY, typingPeek, isSleeping, setFacialOverrides]);

    useImperativeHandle(
      ref,
      () => ({
        play: (id, options) => {
          if (wakeTimerRef.current) {
            clearTimeout(wakeTimerRef.current);
            wakeTimerRef.current = null;
          }
          isWakingRef.current = false;
          isPettingRef.current = false;
          clearTypingContextProps();

          if (id === "eating_banana") {
            addObject(
              buildPropObjectSpec({
                id: `${CONTEXT_PROP_PREFIX}eating_banana`,
                name: "banana",
                description: "Ripe yellow pixel banana",
                socket: "right_hand_grip",
                physicsMode: "attached",
                proceduralKind: "banana",
                primaryColor: "#FACC15",
                secondaryColor: "#713F12",
              }),
            );
          }

          if (id === "idle" && typingPeekRef.current && !isSleepingRef.current) {
            playTypingPeekPose(typingGlanceXRef.current);
            callbackRef.current?.(id);
            return;
          }

          const mapped = mapDemoAnimationToStudio(id);
          setExpression(mapped.expression);
          playAnimation(mapped.action, {
            durationMs: mapped.durationMs,
            loop: mapped.loop,
            intensity: options?.intensity ?? 1,
            expression: mapped.expression,
          });
          callbackRef.current?.(id);
        },
        playStudioReaction: (reaction) => {
          if (isSleepingRef.current || isWakingRef.current || isPettingRef.current) return;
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
              addObject(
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
          setExpression(reaction.emotion);
          playAnimation(reaction.action, {
            durationMs: 4200,
            loop:
              reaction.emotion === "crying" ||
              CONTINUOUS_REACTION_ACTIONS.has(reaction.action),
            intensity: Math.max(0.3, Math.min(1, reaction.intensity)),
            expression: reaction.emotion,
          });
        },
        applySentMessageReaction: (reaction) => {
          if (wakeTimerRef.current) {
            clearTimeout(wakeTimerRef.current);
            wakeTimerRef.current = null;
          }
          isWakingRef.current = false;
          isPettingRef.current = false;
          isSleepingRef.current = false;
          clearTypingContextProps();

          if (reaction.clearPreviousSentAssets) {
            clearSentAssets(!reaction.outfitSpec);
          }

          if (!reaction.hasVisualReaction) {
            return;
          }

          const ts = Date.now();

          if (reaction.outfitSpec) {
            setOutfit(
              buildRigCompatibleOutfit({
                id: `${SENT_ASSET_PREFIX}outfit_${ts}`,
                name: reaction.outfitSpec.name,
                role: role.profession,
                description: reaction.outfitSpec.description,
                primaryColor: reaction.outfitSpec.primaryColor,
                secondaryColor: reaction.outfitSpec.secondaryColor,
                accentColor: reaction.outfitSpec.accentColor,
                styleTag: reaction.outfitSpec.styleTag,
                topStyle: reaction.outfitSpec.topStyle,
                bottomStyle: reaction.outfitSpec.bottomStyle,
                footwearColor: reaction.outfitSpec.footwearColor,
              }),
            );
          }

          reaction.accessoriesToAdd.forEach((acc, idx) => {
            const isWing =
              acc.socket === "back_wings" ||
              (acc.proceduralKind ?? "").includes("wing") ||
              /\b(wing|wings)\b|بال/i.test(acc.name);

            if (isWing) {
              for (const existing of core.getState().objects) {
                if (existing.id.startsWith(SENT_ASSET_PREFIX) && existing.socket === "back_wings") {
                  removeObject(existing.id);
                }
              }
              addObject(
                buildPropObjectSpec({
                  id: `${SENT_ASSET_PREFIX}wing_${ts}_${idx}`,
                  name: acc.name,
                  description: acc.description,
                  socket: "back_wings",
                  physicsMode: "attached",
                  proceduralKind: acc.proceduralKind ?? inferProceduralKind(acc.name),
                  primaryColor: acc.primaryColor,
                  articulatedAsset: acc.articulatedAsset,
                }),
              );
              return;
            }

            // Temporarily hide conflicting baseline accessories on the same socket
            for (const existing of core.getState().accessories) {
              if (existing.id.startsWith(SENT_ASSET_PREFIX)) {
                if (
                  existing.socket === acc.socket ||
                  existing.name.toLowerCase() === acc.name.toLowerCase()
                ) {
                  removeAccessory(existing.id);
                }
              } else if (existing.socket === acc.socket && existing.visible) {
                hiddenBaselineAccIdsRef.current.add(existing.id);
                updateAccessory(existing.id, { visible: false });
              }
            }

            addAccessory(
              buildAccessorySpec({
                id: `${SENT_ASSET_PREFIX}acc_${ts}_${idx}`,
                name: acc.name,
                description: acc.description,
                socket: acc.socket,
                proceduralKind: acc.proceduralKind ?? inferProceduralKind(acc.name),
                primaryColor: acc.primaryColor,
                articulatedAsset: acc.articulatedAsset,
              }),
            );
          });

          reaction.objectsToAdd.forEach((obj, idx) => {
            const resolvedKind = obj.proceduralKind ?? inferProceduralKind(obj.name);
            const isGround =
              obj.physicsMode === "ground" ||
              obj.socket === "ground_front" ||
              GROUND_PROP_KINDS.has(resolvedKind);
            const socket: AttachmentSocketId =
              obj.socket ?? (isGround ? "ground_front" : "right_hand_grip");
            const physicsMode: "attached" | "ground" = isGround ? "ground" : "attached";

            for (const existing of core.getState().objects) {
              if (
                existing.id.startsWith(SENT_ASSET_PREFIX) &&
                (existing.socket === socket ||
                  existing.proceduralKind === resolvedKind ||
                  existing.name.toLowerCase() === obj.name.toLowerCase())
              ) {
                removeObject(existing.id);
              }
            }

            addObject(
              buildPropObjectSpec({
                id: `${SENT_ASSET_PREFIX}obj_${ts}_${idx}`,
                name: obj.name,
                description: obj.description,
                socket,
                physicsMode,
                proceduralKind: resolvedKind,
                primaryColor: obj.primaryColor,
                secondaryColor: obj.secondaryColor,
                articulatedAsset: obj.articulatedAsset,
              }),
            );
          });

          setExpression(reaction.emotion);
          const loopMotion = Boolean(
            reaction.loopAction ||
              reaction.emotion === "crying" ||
              CONTINUOUS_REACTION_ACTIONS.has(reaction.action),
          );
          executeMotionPlan({
            id: `sent_action_${ts}`,
            summary: reaction.statusLabel ?? "Sent message reaction",
            expression: reaction.emotion,
            expressionBlendMs: 220,
            interruptCurrent: true,
            returnToIdle: !loopMotion,
            sequence: [
              {
                id: "sent_seq_0",
                type: "motion",
                action: reaction.action,
                durationMs: reaction.durationMs ?? 3200,
                repetitions: reaction.action === "shoot" ? 2 : 1,
                speed: 1,
                loop: loopMotion,
                intensity: Math.max(0.35, Math.min(1, reaction.intensity)),
                blendMs: 240,
                ...(reaction.effect
                  ? { effect: reaction.effect as ObjectEffectKind }
                  : {}),
              },
            ],
            parallel: [],
          });

          if (reaction.vfxManifest) {
            spawnVFX(reaction.vfxManifest, false);
          }
        },
        clearSentMessageAssets: () => {
          clearSentAssets(true);
        },
        enterSleep: enterSleepState,
        wakeUpSequence: runWakeUpSequence,
        setTypingPeek: (active, glanceX) => {
          if (isSleepingRef.current || isWakingRef.current || isPettingRef.current) return;
          if (active) {
            playTypingPeekPose(glanceX ?? typingGlanceXRef.current);
          } else {
            clearTypingContextProps();
            setExpression("happy");
            playAnimation("idle", { loop: true, expression: "happy" });
          }
        },
      }),
      [
        addAccessory,
        addObject,
        clearSentAssets,
        clearTypingContextProps,
        core,
        enterSleepState,
        executeMotionPlan,
        playAnimation,
        playTypingPeekPose,
        removeAccessory,
        removeObject,
        role.profession,
        runWakeUpSequence,
        setExpression,
        setOutfit,
        spawnVFX,
        updateAccessory,
      ],
    );

    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
      interactionRef.current?.();
      clearGestureTimers();

      const zone = getInteractiveZoneAtClientPoint(
        event.clientX,
        event.clientY,
      );
      pointerSessionRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        zone,
        moved: false,
      };

      if (!isSleepingRef.current && !isWakingRef.current && zone === "face") {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // ignore unsupported pointer capture
        }
        holdTimerRef.current = setTimeout(() => {
          holdTimerRef.current = null;
          startPetting();
        }, 200);
      }
    };

    const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
      const sess = pointerSessionRef.current;
      if (!sess || sess.pointerId !== event.pointerId) return;

      const dist = Math.hypot(
        event.clientX - sess.startX,
        event.clientY - sess.startY,
      );
      if (dist > 10) {
        sess.moved = true;
      }

      // Rubbing on the face immediately engages affectionate petting
      if (!isSleepingRef.current && !isWakingRef.current && sess.zone === "face" && dist > 6) {
        clearGestureTimers();
        interactionRef.current?.();
        startPetting();
      }
    };

    const finishPointerSession = (
      event: ReactPointerEvent<HTMLDivElement>,
      cancelled = false,
    ) => {
      clearGestureTimers();
      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // ignore pointer release error
      }
      const sess = pointerSessionRef.current;
      if (sess && sess.pointerId === event.pointerId) {
        pointerSessionRef.current = null;
      }

      if (isPettingRef.current) {
        stopPetting();
        return;
      }

      if (cancelled || !sess || sess.moved) return;

      const releaseZone =
        getInteractiveZoneAtClientPoint(event.clientX, event.clientY) ??
        sess.zone;

      if (isSleepingRef.current) {
        if (releaseZone === "face") {
          const now = Date.now();
          if (now - lastFaceTapTimeRef.current <= 480) {
            lastFaceTapTimeRef.current = 0;
            runWakeUpSequence();
          } else {
            lastFaceTapTimeRef.current = now;
          }
        }
        return;
      }

      if (onTickle && sess.zone === "body" && releaseZone === "body" && !isWakingRef.current) {
        const now = performance.now();
        bellyTaps.current = [...bellyTaps.current.filter(time => now - time < 1100), now];
        if (bellyTaps.current.length === 3) {
          bellyTaps.current = [];
          onTickle();
        }
        return;
      }
      bellyTaps.current = [];
      if (releaseZone === "left_arm" || releaseZone === "right_arm") {
        handleTriggerHawaiianDance();
      }
    };

    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={`شخصیت پیکسلی ${role.name} — لمس دست‌ها برای رقص هاوایی، نگه داشتن صورت برای ناز کردن`}
        title={`${role.name} — روی دست‌ها بزنید تا رقص هاوایی برود، صورتش را نگه دارید تا ناز بیاورد`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointerSession(e, false)}
        onPointerCancel={(e) => finishPointerSession(e, true)}
        onPointerLeave={(e) => {
          if (isPettingRef.current) {
            finishPointerSession(e, true);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            interactionRef.current?.();
            if (isSleepingRef.current) {
              runWakeUpSequence();
            } else {
              handleTriggerHawaiianDance();
            }
          }
        }}
        className={`relative aspect-square w-full cursor-pointer touch-none select-none overflow-visible bg-transparent transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35D6C8] ${className ?? ""}`}
      >
        <GurilaiCharacter
          controller={controller}
          transparentOnly
          syncTelemetry={false}
          className="h-full w-full overflow-visible bg-transparent"
        />
      </div>
    );
  },
);
