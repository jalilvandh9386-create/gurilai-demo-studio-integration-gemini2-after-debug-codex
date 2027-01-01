'use client';

import type { AIInterpretResponse } from '@gurilai/character-ai';
import { AnimationController } from '@gurilai/character-animation';
import {
  AssetCache,
  buildAccessorySpec,
  buildPropObjectSpec,
  buildRigCompatibleOutfit,
  buildSceneSpec,
  DEMO_SCENARIO_PRESETS,
  inferProceduralKind,
  prepareTransparentSpriteAsset,
  prepareWingPairAsset,
  runFullCharacterValidation,
  socketToDefaultBone,
  type DemoScenarioPreset,
  type PreparedSpriteResult,
} from '@gurilai/character-assets';
import { GorillaCore } from '@gurilai/character-core';
import { FacialController } from '@gurilai/character-face';
import { GurilaiRenderer } from '@gurilai/character-renderer';
import type {
  AccessorySpec,
  ArticulatedAssetSpec,
  CharacterAppearanceConfig,
  CharacterState,
  CharacterValidationReport,
  FacialExpressionName,
  FacialParameters,
  MotionActionVerb,
  MotionPlan,
  VFXManifest,
  OutfitSpec,
  PropObjectSpec,
  SavedCharacterStatePayload,
  SceneSpec,
} from '@gurilai/shared-types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface UseGurilaiCharacterOptions {
  characterId?: string;
  role?: string;
  appearance?: CharacterAppearanceConfig;
  initialState?: Partial<CharacterState>;
  onStateChange?: (state: CharacterState) => void;
  /** When false, hides scene backdrop so canvas stays purely transparent (for chat overlay). */
  showScene?: boolean;
  /** When false, skips 120ms telemetry polling to avoid unnecessary React re-renders. */
  syncTelemetry?: boolean;
}

export interface GurilaiCharacterHandle {
  core: GorillaCore;
  facial: FacialController;
  animation: AnimationController;
  assetCache: AssetCache;
  state: CharacterState;
  validationReport: CharacterValidationReport | null;
  zoom: number;
  debugBones: boolean;
  mountRenderer: (el: HTMLElement) => Promise<void>;
  unmountRenderer: () => void;
  playAnimation: (
    action: MotionActionVerb,
    options?: {
      durationMs?: number;
      repetitions?: number;
      loop?: boolean;
      speed?: number;
      intensity?: number;
      angle?: number;
      target?: string;
      expression?: FacialExpressionName;
    }
  ) => void;
  executeMotionPlan: (plan: MotionPlan) => boolean;
  setExpression: (expression: FacialExpressionName, overrides?: Partial<FacialParameters>) => void;
  setFacialOverrides: (overrides: Partial<FacialParameters>) => void;
  setOutfit: (outfit: OutfitSpec | null) => void;
  addAccessory: (accessory: AccessorySpec) => void;
  updateAccessory: (id: string, patch: Partial<AccessorySpec>) => void;
  removeAccessory: (nameOrId: string) => void;
  addObject: (obj: PropObjectSpec) => void;
  updateObject: (id: string, patch: Partial<PropObjectSpec>) => void;
  removeObject: (nameOrId: string) => void;
  setScene: (scene: SceneSpec | null) => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  stop: () => void;
  reset: () => void;
  setZoom: (zoom: number) => void;
  resetView: () => void;
  setDebugBones: (enabled: boolean) => void;
  setShowScene: (enabled: boolean) => void;
  applyPreset: (presetOrId: DemoScenarioPreset | string) => void;
  applyAIInterpretation: (
    response: AIInterpretResponse,
    options?: { forceReplaceOutfit?: boolean }
  ) => Promise<void>;
  spawnVFX: (manifest: VFXManifest, loop?: boolean) => void;
  clearVFX: () => void;
  captureSnapshotDataUrl: () => string | null;
  restoreCharacterSnapshot: (snapshot: SavedCharacterStatePayload) => void;
  getInteractiveZoneAtClientPoint: (
    clientX: number,
    clientY: number
  ) => 'face' | 'left_arm' | 'right_arm' | 'body' | null;
}

export function useGurilaiCharacter(
  options: UseGurilaiCharacterOptions = {}
): GurilaiCharacterHandle {
  const {
    characterId = 'gurilai-default',
    role,
    appearance,
    initialState,
    onStateChange,
    showScene = true,
    syncTelemetry = true,
  } = options;

  const rendererRef = useRef<GurilaiRenderer | null>(null);
  const onStateChangeRef = useRef(onStateChange);
  const zoomRef = useRef(1);
  const debugBonesRef = useRef(false);
  const showSceneRef = useRef(showScene);

  const [instances] = useState(() => {
    const core = new GorillaCore(characterId, {
      role: role ?? appearance?.role ?? initialState?.role ?? 'default',
      expression: appearance?.expression ?? initialState?.expression ?? 'happy',
    });
    if (initialState?.outfit) core.setOutfit(initialState.outfit);
    if (initialState?.scene) core.setScene(initialState.scene);
    if (initialState?.accessories) {
      initialState.accessories.forEach((a) => core.addAccessory(a));
    }
    if (initialState?.objects) {
      initialState.objects.forEach((o) => core.addObject(o));
    }
    const facial = new FacialController();
    facial.setExpression(core.getState().expression);
    const assetCache = new AssetCache(0);
    const animation = new AnimationController(facial, {
      onActionLabelChange: (label) => {
        core.setActionLabel(label);
      },
      onWearStepTriggered: (target, action = 'wear') => {
        const t = (target ?? '').trim().toLowerCase();
        const accessories = core.getState().accessories;
        const found = accessories.find((a) => {
          const idLow = a.id.toLowerCase();
          const nameLow = a.name.toLowerCase();
          const kindLow = (a.proceduralKind ?? '').toLowerCase();
          if (!t) {
            return ['eyes_bridge', 'head_top', 'neck'].includes(a.socket);
          }
          return (
            idLow === t ||
            nameLow.includes(t) ||
            kindLow.includes(t) ||
            (/\b(glass|sunglass|shade|mask)\b|عینک|ماسک/.test(t) &&
              (a.socket === 'eyes_bridge' || /glass|shade|mask|عینک|ماسک/.test(`${nameLow} ${kindLow}`))) ||
            (/\b(hat|cap|crown|wig|helmet)\b|کلاه|تاج/.test(t) &&
              (a.socket === 'head_top' || /hat|cap|crown|wig|helmet|کلاه|تاج/.test(`${nameLow} ${kindLow}`))) ||
            (/\b(scarf|tie|bowtie|necklace)\b|شال|دستمال|کراوات|پاپیون|گردنبند/.test(t) &&
              a.socket === 'neck') ||
            (/\b(belt|waist|sash)\b|کمربند|کمر/.test(t) && a.socket === 'waist') ||
            (/\b(watch|bracelet|wrist)\b|ساعت|دستبند|مچ/.test(t) &&
              (a.socket === 'left_wrist' || a.socket === 'right_wrist')) ||
            (/\b(chest|badge|medal|pin)\b|سینه|نشان|مدال/.test(t) && a.socket === 'chest_center')
          );
        });
        if (!found) return;
        const nextVisible = action !== 'remove_wearable';
        if (found.visible !== nextVisible) {
          core.updateAccessory(found.id, { visible: nextVisible });
        }
      },
      onPickUpStepTriggered: (target) => {
        const t = (target ?? '').trim().toLowerCase();
        const objs = core.getState().objects;
        const found =
          (t
            ? objs.find(
                (o) =>
                  o.id.toLowerCase() === t ||
                  o.name.toLowerCase().includes(t) ||
                  (o.proceduralKind ?? '').toLowerCase().includes(t)
              )
            : undefined) ?? objs[0];
        if (!found) return;
        const patch: Partial<PropObjectSpec> = { visible: true };
        if (found.physicsMode === 'ground' && /ball|banana|apple|cup|mug|phone|book|wrench|key|توپ|موز|سیب|فنجان|لیوان|آچار/i.test(`${found.name} ${found.proceduralKind ?? ''}`)) {
          patch.socket = t.includes('left') ? 'left_hand_grip' : 'right_hand_grip';
          patch.physicsMode = 'attached';
          patch.boneId = socketToDefaultBone(patch.socket);
        }
        core.updateObject(found.id, patch);
      },
      onBiteProgress: (delta) => {
        const objs = core.getState().objects;
        const edible = objs.find((o) => o.proceduralKind === 'banana' || o.name.toLowerCase().includes('banana'));
        if (edible) {
          const next = Math.min(0.85, (edible.biteProgress ?? 0) + delta);
          core.updateObject(edible.id, { biteProgress: next });
        }
      },
    });
    return { core, facial, animation, assetCache };
  });

  const { core, facial, animation, assetCache } = instances;

  const [state, setState] = useState<CharacterState>(() => core.getState());
  const [validationReport, setValidationReport] = useState<CharacterValidationReport | null>(() =>
    runFullCharacterValidation({ rig: animation.rig, state: core.getState() })
  );
  const [zoom, setZoomState] = useState(1);
  const [debugBones, setDebugBonesState] = useState(false);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
    zoomRef.current = zoom;
    debugBonesRef.current = debugBones;
    showSceneRef.current = showScene;
  }, [onStateChange, zoom, debugBones, showScene]);

  useEffect(() => {
    const unsub = core.subscribe((next) => {
      setState({ ...next });
      onStateChangeRef.current?.(next);
    });
    return unsub;
  }, [core]);

  // Periodic UI sync for live bone/facial telemetry when inspector is active (10fps lightweight sync)
  useEffect(() => {
    if (!syncTelemetry) return;
    const timer = window.setInterval(() => {
      const liveFacial = facial.getCurrentParameters();
      core.updateFacialParams(liveFacial, false);
      setState({ ...core.getState() });
    }, 120);
    return () => window.clearInterval(timer);
  }, [core, facial, syncTelemetry]);

  useEffect(() => {
    rendererRef.current?.setShowScene(showScene);
  }, [showScene]);

  const mountIdRef = useRef(0);

  const mountRenderer = useCallback(
    async (el: HTMLElement) => {
      const mountId = ++mountIdRef.current;
      if (rendererRef.current) {
        const prev = rendererRef.current;
        rendererRef.current = null;
        prev.destroy();
      }
      const renderer = new GurilaiRenderer(core, animation);
      rendererRef.current = renderer;
      renderer.setShowScene(showSceneRef.current);
      try {
        await renderer.mount(el);
      } catch (err) {
        console.error('[Gurilai] Failed to initialize PixiJS renderer:', err);
        if (rendererRef.current === renderer) {
          rendererRef.current = null;
        }
        renderer.destroy();
        return;
      }
      if (mountId !== mountIdRef.current || rendererRef.current !== renderer) {
        // Stale mount superseded by a newer mount or unmount — only clean up this instance
        renderer.destroy();
        return;
      }
      renderer.setShowScene(showSceneRef.current);
      renderer.setZoom(zoomRef.current);
      renderer.setDebugBones(debugBonesRef.current);
    },
    [core, animation]
  );

  const unmountRenderer = useCallback(() => {
    mountIdRef.current += 1;
    if (rendererRef.current) {
      const current = rendererRef.current;
      rendererRef.current = null;
      current.destroy();
    }
  }, []);

  const playAnimation = useCallback(
    (
      action: MotionActionVerb,
      opts?: {
        durationMs?: number;
        repetitions?: number;
        loop?: boolean;
        speed?: number;
        intensity?: number;
        angle?: number;
        target?: string;
        expression?: FacialExpressionName;
      }
    ) => {
      const plan = animation.planner.createSingleActionPlan(action, opts);
      core.setActiveMotionPlan(plan, action);
      core.setPlaybackState(true, false);
      animation.executeMotionPlan(plan);
      if (opts?.expression) {
        core.setExpression(opts.expression, facial.getTargetParameters());
      }
    },
    [animation, core, facial]
  );

  const executeMotionPlan = useCallback(
    (plan: MotionPlan) => {
      const ok = animation.executeMotionPlan(plan);
      if (ok) {
        core.setActiveMotionPlan(plan, plan.summary);
        core.setPlaybackState(true, false);
        if (plan.expression) {
          core.setExpression(plan.expression, facial.getTargetParameters());
        }
      }
      return ok;
    },
    [animation, core, facial]
  );

  const setExpression = useCallback(
    (expression: FacialExpressionName, overrides?: Partial<FacialParameters>) => {
      facial.setExpression(expression, overrides);
      core.setExpression(expression, facial.getTargetParameters());
    },
    [facial, core]
  );

  const setFacialOverrides = useCallback(
    (overrides: Partial<FacialParameters>) => {
      facial.setFacialOverrides(overrides);
      core.updateFacialParams(facial.getTargetParameters(), true);
    },
    [facial, core]
  );

  const spawnVFX = useCallback((manifest: VFXManifest, loop = false) => {
    rendererRef.current?.spawnVFX(manifest, loop);
  }, []);

  const clearVFX = useCallback(() => {
    rendererRef.current?.clearVFX();
  }, []);

  const captureSnapshotDataUrl = useCallback(() => {
    return rendererRef.current?.captureSnapshotDataUrl() ?? null;
  }, []);

  const restoreCharacterSnapshot = useCallback(
    (snapshot: SavedCharacterStatePayload) => {
      rendererRef.current?.clearVFX();
      animation.stop();
      core.restoreSnapshot(snapshot);
      facial.setExpression(snapshot.expression || 'happy', snapshot.facialParams);
      if (snapshot.activeMotionPlan) {
        const planClone =
          typeof structuredClone === 'function'
            ? structuredClone(snapshot.activeMotionPlan)
            : JSON.parse(JSON.stringify(snapshot.activeMotionPlan));
        animation.executeMotionPlan(planClone);
        if (snapshot.isPaused) {
          animation.pause();
        }
      } else {
        core.setPlaybackState(Boolean(snapshot.isPlaying), Boolean(snapshot.isPaused));
      }
      setValidationReport(runFullCharacterValidation({ rig: animation.rig, state: core.getState() }));
    },
    [core, animation, facial]
  );

  const setOutfit = useCallback(
    (outfit: OutfitSpec | null) => {
      core.setOutfit(outfit);
    },
    [core]
  );

  const addAccessory = useCallback(
    (acc: AccessorySpec) => {
      core.addAccessory(acc);
    },
    [core]
  );

  const updateAccessory = useCallback(
    (id: string, patch: Partial<AccessorySpec>) => {
      const nextPatch = { ...patch };
      if (patch.socket && !patch.boneId) {
        nextPatch.boneId = socketToDefaultBone(patch.socket) ?? 'head';
      }
      core.updateAccessory(id, nextPatch);
    },
    [core]
  );

  const removeAccessory = useCallback((nameOrId: string) => core.removeAccessory(nameOrId), [core]);

  const addObject = useCallback(
    (obj: PropObjectSpec) => {
      core.addObject(obj);
    },
    [core]
  );

  const updateObject = useCallback(
    (id: string, patch: Partial<PropObjectSpec>) => {
      const nextPatch = { ...patch };
      if (patch.socket && !patch.boneId) {
        nextPatch.boneId = socketToDefaultBone(patch.socket);
      }
      core.updateObject(id, nextPatch);
    },
    [core]
  );

  const removeObject = useCallback((nameOrId: string) => core.removeObject(nameOrId), [core]);

  const setScene = useCallback(
    (scene: SceneSpec | null) => {
      core.setScene(scene);
    },
    [core]
  );

  const pause = useCallback(() => {
    animation.pause();
    core.setPlaybackState(true, true);
  }, [animation, core]);

  const resume = useCallback(() => {
    animation.resume();
    core.setPlaybackState(true, false);
  }, [animation, core]);

  const restart = useCallback(() => {
    for (const obj of core.getState().objects) {
      if ((obj.biteProgress ?? 0) > 0) {
        core.updateObject(obj.id, { biteProgress: 0 });
      }
    }
    animation.restart();
    core.setPlaybackState(true, false);
  }, [animation, core]);

  const stop = useCallback(() => {
    animation.stop();
    core.setActiveMotionPlan(null, 'Natural Idle');
  }, [animation, core]);

  const reset = useCallback(() => {
    animation.stop();
    facial.reset();
    core.reset();
    rendererRef.current?.resetView();
    setZoomState(1);
    setValidationReport(runFullCharacterValidation({ rig: animation.rig, state: core.getState() }));
  }, [animation, facial, core]);

  const setZoom = useCallback((nextZoom: number) => {
    const clamped = Math.max(0.5, Math.min(2.4, nextZoom));
    setZoomState(clamped);
    rendererRef.current?.setZoom(clamped);
  }, []);

  const resetView = useCallback(() => {
    setZoomState(1);
    rendererRef.current?.resetView();
  }, []);

  const setDebugBones = useCallback((enabled: boolean) => {
    setDebugBonesState(enabled);
    rendererRef.current?.setDebugBones(enabled);
  }, []);

  const setShowScene = useCallback((enabled: boolean) => {
    showSceneRef.current = enabled;
    rendererRef.current?.setShowScene(enabled);
  }, []);

  const getInteractiveZoneAtClientPoint = useCallback(
    (clientX: number, clientY: number) =>
      rendererRef.current?.getInteractiveZoneAtClientPoint(clientX, clientY) ?? null,
    []
  );

  const applyPreset = useCallback(
    (presetOrId: DemoScenarioPreset | string) => {
      const preset =
        typeof presetOrId === 'string'
          ? DEMO_SCENARIO_PRESETS.find((p) => p.id === presetOrId)
          : presetOrId;
      if (!preset) return;

      core.setRole(preset.role);
      setOutfit(preset.outfit ?? null);

      // Clear existing accessories & objects cleanly for showcase preset
      for (const existingAcc of core.getState().accessories) {
        core.removeAccessory(existingAcc.id);
      }
      for (const existingObj of core.getState().objects) {
        core.removeObject(existingObj.id);
      }

      preset.accessories?.forEach((a) => addAccessory({ ...a }));
      preset.objects?.forEach((o) => addObject({ ...o, biteProgress: 0 }));
      setScene(preset.scene ?? null);
      setExpression(preset.expression);
      executeMotionPlan(preset.motionPlan);
      setValidationReport(runFullCharacterValidation({ rig: animation.rig, state: core.getState() }));
    },
    [core, animation, setOutfit, addAccessory, addObject, setScene, setExpression, executeMotionPlan]
  );

  const applyAIInterpretation = useCallback(
    async (
      response: AIInterpretResponse,
      options?: { forceReplaceOutfit?: boolean }
    ) => {
      const interpretation = response?.interpretation;
      if (!interpretation) return;
      const generatedAssets = Array.isArray(response?.generatedAssets) ? response.generatedAssets : [];
      const preparedAssets: Array<{ label: string; result: PreparedSpriteResult }> = [];

      const consumedAssets = new Set<number>();
      const findGenerated = (
        category: 'outfit' | 'accessory' | 'object' | 'environment',
        name: string
      ) => {
        const idx = generatedAssets.findIndex(
          (a, i) =>
            !consumedAssets.has(i) &&
            a.category === category &&
            a.name.toLowerCase() === name.toLowerCase()
        );
        if (idx >= 0) {
          consumedAssets.add(idx);
          return generatedAssets[idx];
        }
        const fallbackIdx = generatedAssets.findIndex(
          (a, i) => !consumedAssets.has(i) && a.name.toLowerCase() === name.toLowerCase()
        );
        if (fallbackIdx >= 0) {
          consumedAssets.add(fallbackIdx);
          return generatedAssets[fallbackIdx];
        }
        return undefined;
      };

      if (interpretation.updateFlags.updateRole && interpretation.role) {
        core.setRole(interpretation.role);
      }

      if (interpretation.updateFlags.updateOutfit && interpretation.outfitSpec) {
        const spec = interpretation.outfitSpec;
        const existingOutfit = core.getState().outfit;
        const sourceOutfitUrl: string | undefined = undefined;

        // Incremental color swap only when cut/styleTag matches and not forcing a fresh rebuild
        const outfitCutMatches =
          !options?.forceReplaceOutfit &&
          existingOutfit &&
          existingOutfit.styleTag === spec.styleTag &&
          (!spec.topStyle || existingOutfit.topStyle === spec.topStyle) &&
          (!spec.bottomStyle || existingOutfit.bottomStyle === spec.bottomStyle);

        if (outfitCutMatches) {
          core.updateOutfitColors(spec.primaryColor, spec.secondaryColor, spec.accentColor);
        } else {
          const genOutfit = findGenerated('outfit', spec.name);
          setOutfit(
            buildRigCompatibleOutfit({
              id: `outfit_${Date.now()}`,
              name: spec.name,
              role: interpretation.role ?? core.getState().role,
              description: spec.description,
              primaryColor: spec.primaryColor,
              secondaryColor: spec.secondaryColor,
              accentColor: spec.accentColor,
              styleTag: spec.styleTag,
              topStyle: spec.topStyle,
              bottomStyle: spec.bottomStyle,
              includeHeadwear: spec.includeHeadwear,
              headwearLabel: spec.headwearLabel,
              footwearColor: spec.footwearColor,
              sourceImageUrl: sourceOutfitUrl,
              pixelParts: genOutfit?.articulatedAsset?.parts,
            })
          );
        }
      }

      if (interpretation.updateFlags.updateAccessories) {
        for (const rem of interpretation.accessoriesToRemove) {
          removeAccessory(rem);
        }
        for (const acc of interpretation.accessoriesToAdd) {
          const isWing =
            acc.socket === 'back_wings' ||
            (acc.proceduralKind ?? '').includes('wing') ||
            /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
              acc.name
            );

          if (isWing) {
            const genWing =
              findGenerated('accessory', acc.name) ?? findGenerated('object', acc.name);
            const wingArticulated =
              genWing?.articulatedAsset ?? acc.articulatedAsset;
            let leftUrl = genWing?.imageUrl;
            let rightUrl: string | undefined;
            if (genWing?.imageUrl && !wingArticulated) {
              const wingRes = await prepareWingPairAsset(genWing.imageUrl);
              leftUrl = wingRes.leftWingUrl;
              rightUrl = wingRes.rightWingUrl;
            }
            addObject(
              buildPropObjectSpec({
                id: `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: acc.name,
                description: acc.description,
                socket: 'back_wings',
                physicsMode: 'attached',
                proceduralKind: acc.proceduralKind,
                primaryColor: acc.primaryColor,
                imageUrl: leftUrl,
                secondaryImageUrl: rightUrl,
                pixelSprite: acc.pixelSprite,
                articulatedAsset: wingArticulated,
              })
            );
            continue;
          }

          const gen = findGenerated('accessory', acc.name);
          const resolvedArticulated =
            gen?.articulatedAsset ?? acc.articulatedAsset;
          let preparedUrl = gen?.imageUrl;
          if (gen?.imageUrl && !resolvedArticulated) {
            const pixelGridMaxDim =
              acc.socket === 'waist' ? 46 : acc.socket === 'eyes_bridge' ? 36 : 50;
            const prepped = await prepareTransparentSpriteAsset(gen.imageUrl, {
              targetMaxDim: Math.max(pixelGridMaxDim * 2, 160),
              pixelGridMaxDim,
              enforcePixelArt: true,
            });
            preparedUrl = prepped.dataUrl;
            preparedAssets.push({ label: acc.name, result: prepped });
          }
          addAccessory(
            buildAccessorySpec({
              id: `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: acc.name,
              description: acc.description,
              socket: acc.socket,
              boneId: acc.boneId,
              proceduralKind: acc.proceduralKind,
              primaryColor: acc.primaryColor,
              imageUrl: preparedUrl,
              pixelSprite: acc.pixelSprite,
              articulatedAsset: resolvedArticulated,
            })
          );
        }
      }

      if (interpretation.updateFlags.updateObjects) {
        for (const rem of interpretation.objectsToRemove) {
          removeObject(rem);
        }
        for (const obj of interpretation.objectsToAdd) {
          const gen = findGenerated('object', obj.name);
          const resolvedArticulated =
            gen?.articulatedAsset ?? obj.articulatedAsset;
          const inferredKind = obj.proceduralKind ?? inferProceduralKind(obj.name);
          const isWing =
            obj.socket === 'back_wings' ||
            inferredKind.includes('wing') ||
            /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
              obj.name
            );
          const isCabVehicle =
            inferredKind === 'car' ||
            inferredKind === 'truck' ||
            inferredKind === 'ambulance' ||
            inferredKind === 'train' ||
            /\b(car|vehicle|convertible|truck|ambulance|paramedic|fire\s*truck|police\s*car|train|locomotive|subway|tram|auto|jeep|taxi|racecar|van|bus)\b/i.test(obj.name) ||
            /(ماشین|خودرو|کامیون|وانت|اتوبوس|امبولانس|آمبولانس|اورژانس|آتش|قطار|لوکوموتیو|مترو)/.test(obj.name);
          const isTwoWheel =
            inferredKind === 'bicycle' ||
            inferredKind === 'motorcycle' ||
            /\b(bicycle|bike|motorcycle|motorbike|scooter)\b/i.test(obj.name) ||
            /(دوچرخه|موتور|اسکوتر)/.test(obj.name);
          const isAircraft =
            inferredKind === 'airplane' ||
            /\b(airplane|plane|aircraft|jet|helicopter|chopper)\b/i.test(obj.name) ||
            /(هواپیما|جت|هلیکوپتر|بالگرد)/.test(obj.name);
          const isVehicle = isCabVehicle || isTwoWheel || isAircraft;
          const isLargeProp =
            isVehicle ||
            isWing ||
            inferredKind === 'chair' ||
            /\b(chair|sofa|couch|throne|boat)\b/i.test(obj.name);

          let preparedUrl = gen?.imageUrl;
          let secondaryUrl: string | undefined;

          if (isWing && gen?.imageUrl && !resolvedArticulated) {
            const wingRes = await prepareWingPairAsset(gen.imageUrl);
            preparedUrl = wingRes.leftWingUrl;
            secondaryUrl = wingRes.rightWingUrl;
          } else if (gen?.imageUrl && !resolvedArticulated) {
            const pixelGridMaxDim = isCabVehicle || isAircraft
              ? 96
              : isTwoWheel
                ? 82
                : isLargeProp
                  ? 68
                  : 56;
            const prepped = await prepareTransparentSpriteAsset(gen.imageUrl, {
              targetMaxDim: isLargeProp ? 256 : 168,
              pixelGridMaxDim,
              anchorY: isVehicle ? 0.94 : 0.5,
              clearVehicleCabinGlass: isCabVehicle,
              enforcePixelArt: true,
            });
            preparedUrl = prepped.dataUrl;
            preparedAssets.push({ label: obj.name, result: prepped });
          }

          const hasExplicitObjBone = Boolean(obj.boneId && obj.boneId !== 'root');
          const resolvedSocket = hasExplicitObjBone
            ? obj.socket
            : isVehicle
              ? 'ground_front'
              : isWing
                ? 'back_wings'
                : obj.socket;
          const resolvedPhysics = hasExplicitObjBone
            ? obj.physicsMode ?? 'attached'
            : isVehicle
              ? 'ground'
              : obj.physicsMode;

          addObject(
            buildPropObjectSpec({
              id: `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: obj.name,
              description: obj.description,
              socket: resolvedSocket,
              boneId: obj.boneId,
              physicsMode: resolvedPhysics,
              proceduralKind: inferredKind,
              primaryColor: obj.primaryColor,
              secondaryColor: obj.secondaryColor,
              imageUrl: preparedUrl,
              secondaryImageUrl: secondaryUrl,
              pixelSprite: obj.pixelSprite,
              articulatedAsset: resolvedArticulated,
            })
          );
        }
      }

      if (interpretation.updateFlags.updateScene && interpretation.sceneSpec) {
        const sc = interpretation.sceneSpec;
        const gen = findGenerated('environment', sc.name);
        setScene(
          buildSceneSpec({
            id: `scene_${Date.now()}`,
            name: sc.name,
            role: interpretation.role ?? core.getState().role,
            description: sc.description,
            mood: sc.mood,
            proceduralKind: sc.proceduralKind,
            foregroundOverlayKind: sc.foregroundOverlayKind,
            palette: sc.palette,
            backgroundUrl: gen?.imageUrl,
            pixelArtSpec: sc.articulatedAsset ?? gen?.articulatedAsset,
          })
        );
      }

      if (interpretation.updateFlags.updateMotion && interpretation.motionPlan) {
        executeMotionPlan(interpretation.motionPlan);
      }

      if (interpretation.updateFlags.updateExpression) {
        if (interpretation.expression) {
          setExpression(interpretation.expression, interpretation.facialOverrides);
        } else if (interpretation.facialOverrides) {
          setFacialOverrides(interpretation.facialOverrides);
        }
      } else if (interpretation.facialOverrides) {
        setFacialOverrides(interpretation.facialOverrides);
      }

      setValidationReport(
        runFullCharacterValidation({
          rig: animation.rig,
          state: core.getState(),
          preparedAssets,
        })
      );
    },
    [
      core,
      animation,
      assetCache,
      setOutfit,
      removeAccessory,
      addAccessory,
      removeObject,
      addObject,
      setScene,
      setExpression,
      setFacialOverrides,
      executeMotionPlan,
    ]
  );

  return useMemo(
    () => ({
      core,
      facial,
      animation,
      assetCache,
      state,
      validationReport,
      zoom,
      debugBones,
      mountRenderer,
      unmountRenderer,
      playAnimation,
      executeMotionPlan,
      setExpression,
      setFacialOverrides,
      setOutfit,
      addAccessory,
      updateAccessory,
      removeAccessory,
      addObject,
      updateObject,
      removeObject,
      setScene,
      pause,
      resume,
      restart,
      stop,
      reset,
      setZoom,
      resetView,
      setDebugBones,
      setShowScene,
      applyPreset,
      applyAIInterpretation,
      spawnVFX,
      clearVFX,
      captureSnapshotDataUrl,
      restoreCharacterSnapshot,
      getInteractiveZoneAtClientPoint,
    }),
    [
      core,
      facial,
      animation,
      assetCache,
      state,
      validationReport,
      zoom,
      debugBones,
      mountRenderer,
      unmountRenderer,
      playAnimation,
      executeMotionPlan,
      setExpression,
      setFacialOverrides,
      setOutfit,
      addAccessory,
      updateAccessory,
      removeAccessory,
      addObject,
      updateObject,
      removeObject,
      setScene,
      pause,
      resume,
      restart,
      stop,
      reset,
      setZoom,
      resetView,
      setDebugBones,
      setShowScene,
      applyPreset,
      applyAIInterpretation,
      spawnVFX,
      clearVFX,
      captureSnapshotDataUrl,
      restoreCharacterSnapshot,
      getInteractiveZoneAtClientPoint,
    ]
  );
}
