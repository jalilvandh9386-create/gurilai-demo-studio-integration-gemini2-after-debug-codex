"use client";
import {
  compileManifestToArticulatedSpec,
  normalizeAssetSpatialManifest,
  type HttpAIProvider,
} from '@gurilai/character-ai';
import {
  buildAccessorySpec,
  buildPropObjectSpec,
  buildRigCompatibleOutfit,
  buildSceneSpec,
} from '@gurilai/character-assets';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import {
  ATTACHMENT_SOCKETS,
  type ArticulatedAssetSpec,
  type AssetSpatialManifest,
  type AttachmentSocketId,
  type MotionHistoryRecord,
  type PropObjectSpec,
  type StudioTabId,
  type TokenPricingSettings,
  type WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  extractDomainItemUsage,
  loadSavedSelectedModel,
  loadSavedTokenPricing,
  mergeAssetUsageMetrics,
  saveSelectedModel,
  saveTokenPricing,
  stageUsageFromTaskSummary,
} from './usageMetrics';

function resolveManifestSocket(
  m: AssetSpatialManifest,
  category: WorkspaceAssetRecord['category']
): AttachmentSocketId {
  if (m.socket && (ATTACHMENT_SOCKETS as readonly string[]).includes(m.socket)) {
    return m.socket;
  }
  if (m.gorillaStance === 'worn_on_neck') return 'neck';
  if (m.gorillaStance === 'worn_on_waist') return 'waist';
  if (m.gorillaStance === 'worn_on_head') {
    return m.archetype === 'sunglasses' ? 'eyes_bridge' : 'head_top';
  }
  if (m.gorillaStance === 'mounted_on_back') return 'back_wings';
  if (m.gorillaStance === 'worn_on_body') return 'chest_center';
  if (
    m.gorillaStance === 'seated_inside' ||
    m.gorillaStance === 'straddling' ||
    m.gorillaStance === 'seated_at_desk'
  ) {
    return 'scene_seat';
  }
  if (m.anchorMode === 'ground') return 'ground_front';
  if (m.anchorMode === 'seat') return 'scene_seat';
  return category === 'accessory' ? 'head_top' : 'right_hand_grip';
}

function resolveManifestPhysicsMode(
  m: AssetSpatialManifest,
  socket: AttachmentSocketId
): NonNullable<PropObjectSpec['physicsMode']> {
  if (m.physicsMode) return m.physicsMode;
  if (
    socket === 'ground_front' ||
    socket === 'ground_left' ||
    socket === 'ground_right' ||
    socket === 'scene_foreground'
  ) {
    return 'ground';
  }
  if (socket === 'head_top') return 'head_balance';
  return 'attached';
}

export function useStudioState(character: GurilaiCharacterHandle, aiProvider: HttpAIProvider) {
  const [activeTab, setActiveTab] = useState<StudioTabId>('preview');
  const [assets, setAssets] = useState<WorkspaceAssetRecord[]>([]);
  const [motionHistory, setMotionHistory] = useState<MotionHistoryRecord[]>([]);
  const [tokenPricing, setTokenPricingState] = useState<TokenPricingSettings>(() =>
    loadSavedTokenPricing()
  );
  const [selectedModel, setSelectedModelState] = useState<string>(() => loadSavedSelectedModel());
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const assetsRef = useRef<WorkspaceAssetRecord[]>(assets);
  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  const setTokenPricing = useCallback((next: TokenPricingSettings) => {
    setTokenPricingState(next);
    saveTokenPricing(next);
  }, []);

  const setSelectedModel = useCallback((next: string) => {
    const cleaned = next.trim();
    setSelectedModelState(cleaned);
    saveSelectedModel(cleaned);
  }, []);

  const initDefaultModelIfUnset = useCallback((serverDefault: string) => {
    const trimmed = serverDefault.trim();
    if (!trimmed) return;
    setSelectedModelState((prev) => (prev ? prev : trimmed));
  }, []);

  const addMotionRecord = useCallback((record: MotionHistoryRecord) => {
    setMotionHistory((prev) => [record, ...prev]);
  }, []);

  const replaceMotionHistory = useCallback((records: MotionHistoryRecord[]) => {
    setMotionHistory(Array.isArray(records) ? records : []);
  }, []);

  const replaceAllAssets = useCallback((nextAssets: WorkspaceAssetRecord[]) => {
    const clean = Array.isArray(nextAssets) ? nextAssets : [];
    assetsRef.current = clean;
    setAssets(clean);
    setSelectedAssetId(null);
  }, []);

  const addOrUpdateAsset = useCallback((asset: WorkspaceAssetRecord) => {
    const prev = assetsRef.current;
    const idx = prev.findIndex((a) => a.id === asset.id);
    let next: WorkspaceAssetRecord[];
    if (idx >= 0) {
      next = [...prev];
      next[idx] = asset;
    } else {
      next = [asset, ...prev];
    }
    assetsRef.current = next;
    setAssets(next);
  }, []);

  const removeAsset = useCallback(
    (assetId: string) => {
      setAssets((prev) => {
        const target = prev.find((a) => a.id === assetId);
        if (target) {
          if (target.category === 'clothing') character.setOutfit(null);
          else if (target.category === 'accessory') character.removeAccessory(target.id);
          else if (target.category === 'object') character.removeObject(target.id);
          else if (target.category === 'background') character.setScene(null);
        }
        const next = prev.filter((a) => a.id !== assetId);
        assetsRef.current = next;
        return next;
      });
      if (selectedAssetId === assetId) setSelectedAssetId(null);
    },
    [character, selectedAssetId]
  );

  const approveSingleAsset = useCallback(
    async (target: WorkspaceAssetRecord, modelOverride?: string) => {
      const buildModel =
        modelOverride?.trim() || selectedModel?.trim() || target.preferredModel?.trim() || undefined;
      const approveStart = Date.now();

      const cleanText = (val: unknown, fallback = '', max = 4000): string => {
        const s = typeof val === 'string' ? val.trim() : '';
        return (s || fallback).slice(0, max);
      };
      const cleanOpt = (val: unknown, max = 64): string | undefined => {
        if (typeof val !== 'string') return undefined;
        const s = val.trim();
        return s ? s.slice(0, max) : undefined;
      };

      if (target.category === 'clothing') {
        const m = target.manifest as AssetSpatialManifest;
        const taskId = `approve_outfit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const combinedClothingDesc = [target.prompt, m.structuralSummary, m.frontViewNotes]
          .map((s) => (s ?? '').trim())
          .filter((s, idx, arr) => s.length > 0 && arr.indexOf(s) === idx)
          .join(' | ');
        const safeName = cleanText(m.itemName || target.name, 'Custom Outfit', 300);

        const synth = await aiProvider.generateAssetImage({
          taskId,
          category: 'outfit',
          name: safeName,
          imagePrompt: cleanText(`${combinedClothingDesc}${m.frontViewNotes ? ` | View: ${m.frontViewNotes}` : ''}`, safeName, 8000),
          description: cleanOpt(combinedClothingDesc, 5000),
          socket: 'chest_center',
          physicsMode: 'attached',
          primaryColor: cleanOpt(m.palette?.primary, 60),
          secondaryColor: cleanOpt(m.palette?.secondary, 60),
          manifest: m,
          preferDynamicSynthesis: true,
          model: cleanOpt(buildModel, 80),
        });

        const outfit = buildRigCompatibleOutfit({
          id: target.id,
          name: m.itemName || target.name,
          role: character.state.role,
          description: combinedClothingDesc,
          primaryColor: m.palette?.primary || '#1D4ED8',
          secondaryColor: m.palette?.secondary || '#F8FAFC',
          accentColor: m.palette?.accent || '#FACC15',
          styleTag: target.outfitMeta?.styleTag ?? 'custom',
          topStyle: target.outfitMeta?.topStyle ?? 'full',
          bottomStyle: target.outfitMeta?.bottomStyle ?? 'pants',
          footwearColor: target.outfitMeta?.footwearColor ?? m.palette?.dark,
          pixelParts: synth.articulatedAsset?.parts,
        });
        character.setOutfit(outfit);
        const synthesisUsage = stageUsageFromTaskSummary(
          synth.usageSummary,
          Math.max(1, Date.now() - approveStart)
        );
        addOrUpdateAsset({
          ...target,
          preferredModel: buildModel ?? target.preferredModel,
          approvalStatus: 'approved',
          manifest: synth.manifest ?? m,
          manifestSource: synth.manifestSource ?? target.manifestSource,
          manifestDiagnostic: synth.manifestDiagnostic ?? target.manifestDiagnostic,
          activeSpec: outfit,
          usage: mergeAssetUsageMetrics(target.usage, { synthesis: synthesisUsage }),
          updatedAt: Date.now(),
        });
      } else if (target.category === 'background') {
        const m = target.manifest as AssetSpatialManifest;
        const taskId = `approve_bg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const combinedBgDesc = [target.prompt, m.structuralSummary, m.frontViewNotes]
          .map((s) => (s ?? '').trim())
          .filter((s, idx, arr) => s.length > 0 && arr.indexOf(s) === idx)
          .join(' | ');
        const safeName = cleanText(m.itemName || target.name, 'Custom Pixel Background', 300);

        const synth = await aiProvider.generateAssetImage({
          taskId,
          category: 'environment',
          name: safeName,
          imagePrompt: cleanText(`${combinedBgDesc}${m.frontViewNotes ? ` | Layers: ${m.frontViewNotes}` : ''}`, safeName, 8000),
          description: cleanOpt(combinedBgDesc, 5000),
          socket: 'ground_front',
          physicsMode: 'ground',
          primaryColor: cleanOpt(m.palette?.primary, 60),
          secondaryColor: cleanOpt(m.palette?.secondary, 60),
          manifest: m,
          preferDynamicSynthesis: true,
          model: cleanOpt(buildModel, 80),
        });

        const spec: ArticulatedAssetSpec | undefined = synth.articulatedAsset;
        if (!spec || spec.parts.length === 0) {
          throw new Error(`Could not synthesize layered pixel background for ${target.name}`);
        }

        const sceneSpec = buildSceneSpec({
          id: target.id,
          name: m.itemName || target.name,
          role: character.state.role,
          description: combinedBgDesc,
          mood: target.sceneMeta?.mood ?? 'custom',
          proceduralKind: 'custom',
          palette: target.sceneMeta?.palette ?? {
            skyTop: m.palette?.primary || '#0F172A',
            skyBottom: m.palette?.secondary || '#1E293B',
            midground: m.palette?.accent || '#334155',
            ground: m.palette?.dark || '#1F2937',
            accent: m.palette?.glow || '#38BDF8',
          },
          pixelArtSpec: spec,
        });
        character.setScene(sceneSpec);
        const synthesisUsage = stageUsageFromTaskSummary(
          synth.usageSummary,
          Math.max(1, Date.now() - approveStart)
        );
        addOrUpdateAsset({
          ...target,
          preferredModel: buildModel ?? target.preferredModel,
          approvalStatus: 'approved',
          manifest: synth.manifest ?? m,
          manifestSource: synth.manifestSource ?? target.manifestSource,
          manifestDiagnostic: synth.manifestDiagnostic ?? target.manifestDiagnostic,
          activeSpec: sceneSpec,
          usage: mergeAssetUsageMetrics(target.usage, { synthesis: synthesisUsage }),
          updatedAt: Date.now(),
        });
      } else if (target.category === 'accessory') {
        const m = target.manifest as AssetSpatialManifest;
        const resolvedSocket = resolveManifestSocket(m, 'accessory');
        const resolvedPhysics = resolveManifestPhysicsMode(m, resolvedSocket);
        const taskId = `approve_acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const combinedAccDesc = [target.prompt, m.structuralSummary]
          .map((s) => (s ?? '').trim())
          .filter((s, idx, arr) => s.length > 0 && arr.indexOf(s) === idx)
          .join(' | ');
        const safeName = cleanText(m.itemName || target.name, 'Custom Accessory', 300);

        const synth = await aiProvider.generateAssetImage({
          taskId,
          category: 'accessory',
          name: safeName,
          imagePrompt: cleanText(`${combinedAccDesc}${m.frontViewNotes ? ` | Front view: ${m.frontViewNotes}` : ''}`, safeName, 8000),
          description: cleanOpt(combinedAccDesc, 5000),
          socket: resolvedSocket,
          physicsMode: resolvedPhysics,
          primaryColor: cleanOpt(m.palette?.primary, 60),
          secondaryColor: cleanOpt(m.palette?.secondary, 60),
          manifest: m,
          preferDynamicSynthesis: true,
          model: cleanOpt(buildModel, 80),
        });

        const spec =
          synth.articulatedAsset ?? compileManifestToArticulatedSpec(m, resolvedSocket);
        if (!spec) throw new Error(`Could not synthesize pixel art for ${target.name}`);

        const accSpec = buildAccessorySpec({
          id: target.id,
          name: m.itemName || target.name,
          description: combinedAccDesc,
          socket: resolvedSocket,
          proceduralKind:
            synth.manifest?.archetype && synth.manifest.archetype !== 'custom_structured'
              ? synth.manifest.archetype
              : m.archetype !== 'custom_structured'
                ? m.archetype
                : undefined,
          primaryColor: m.palette?.primary || '#F59E0B',
          articulatedAsset: spec,
        });
        character.addAccessory(accSpec);
        const synthesisUsage = stageUsageFromTaskSummary(
          synth.usageSummary,
          Date.now() - approveStart
        );
        addOrUpdateAsset({
          ...target,
          preferredModel: buildModel ?? target.preferredModel,
          approvalStatus: 'approved',
          manifest: synth.manifest ?? m,
          manifestSource: synth.manifestSource ?? target.manifestSource,
          manifestDiagnostic: synth.manifestDiagnostic ?? target.manifestDiagnostic,
          activeSpec: spec,
          usage: mergeAssetUsageMetrics(target.usage, { synthesis: synthesisUsage }),
          updatedAt: Date.now(),
        });
      } else if (target.category === 'object') {
        const m = target.manifest as AssetSpatialManifest;
        const resolvedSocket = resolveManifestSocket(m, 'object');
        const resolvedPhysics = resolveManifestPhysicsMode(m, resolvedSocket);
        const taskId = `approve_obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

        const combinedObjDesc = [target.prompt, m.structuralSummary]
          .map((s) => (s ?? '').trim())
          .filter((s, idx, arr) => s.length > 0 && arr.indexOf(s) === idx)
          .join(' | ');
        const safeName = cleanText(m.itemName || target.name, 'Custom Object', 300);

        const synth = await aiProvider.generateAssetImage({
          taskId,
          category: 'object',
          name: safeName,
          imagePrompt: cleanText(`${combinedObjDesc}${m.frontViewNotes ? ` | View: ${m.frontViewNotes}` : ''}`, safeName, 8000),
          description: cleanOpt(combinedObjDesc, 5000),
          socket: resolvedSocket,
          physicsMode: resolvedPhysics,
          primaryColor: cleanOpt(m.palette?.primary, 60),
          secondaryColor: cleanOpt(m.palette?.secondary, 60),
          manifest: m,
          preferDynamicSynthesis: true,
          model: cleanOpt(buildModel, 80),
        });

        const spec =
          synth.articulatedAsset ?? compileManifestToArticulatedSpec(m, resolvedSocket);
        if (!spec) throw new Error(`Could not synthesize pixel art for ${target.name}`);

        const objSpec = buildPropObjectSpec({
          id: target.id,
          name: m.itemName || target.name,
          description: m.structuralSummary || target.prompt,
          socket: resolvedSocket,
          physicsMode: resolvedPhysics,
          primaryColor: m.palette?.primary || '#DC2626',
          secondaryColor: m.palette?.secondary || '#F8FAFC',
          articulatedAsset: spec,
        });
        character.addObject(objSpec);
        const synthesisUsage = stageUsageFromTaskSummary(
          synth.usageSummary,
          Date.now() - approveStart
        );
        addOrUpdateAsset({
          ...target,
          preferredModel: buildModel ?? target.preferredModel,
          approvalStatus: 'approved',
          manifest: synth.manifest ?? m,
          manifestSource: synth.manifestSource ?? target.manifestSource,
          manifestDiagnostic: synth.manifestDiagnostic ?? target.manifestDiagnostic,
          activeSpec: spec,
          usage: mergeAssetUsageMetrics(target.usage, { synthesis: synthesisUsage }),
          updatedAt: Date.now(),
        });
      }
    },
    [character, aiProvider, addOrUpdateAsset, selectedModel]
  );

  const approveAsset = useCallback(
    async (assetId: string, modelOverride?: string) => {
      const target = assetsRef.current.find((a) => a.id === assetId);
      if (!target) return;

      const buildModel =
        modelOverride?.trim() || selectedModel?.trim() || target.preferredModel?.trim() || undefined;
      setIsProcessing(true);
      setStatusMessage(
        `Synthesizing pixel rig for ${target.name}${buildModel ? ` (${buildModel})` : ''}...`
      );
      setErrorMessage(null);

      try {
        await approveSingleAsset(target, modelOverride);
        setStatusMessage(`Successfully generated approved asset: ${target.name}`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Asset approval and construction failed.');
      } finally {
        setIsProcessing(false);
      }
    },
    [approveSingleAsset, selectedModel]
  );

  const approveAssetsBatch = useCallback(
    async (assetIds: string[], modelOverride?: string) => {
      const targets = assetIds
        .map((id) => assetsRef.current.find((a) => a.id === id))
        .filter((a): a is WorkspaceAssetRecord => Boolean(a));
      if (targets.length === 0) return;

      setIsProcessing(true);
      setErrorMessage(null);

      let builtCount = 0;
      try {
        for (let i = 0; i < targets.length; i++) {
          const item = assetsRef.current.find((a) => a.id === targets[i].id) ?? targets[i];
          setStatusMessage(`Constructing item ${i + 1}/${targets.length}: ${item.name}...`);
          await approveSingleAsset(item, modelOverride);
          builtCount++;
        }
        setStatusMessage(
          builtCount === 1
            ? `Successfully constructed ${targets[0].name}.`
            : `Successfully constructed ${builtCount} items in order.`
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? `${err.message} (${builtCount}/${targets.length} completed)`
            : 'Batch asset construction failed.'
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [approveSingleAsset]
  );

  const rejectAsset = useCallback(
    (assetId: string) => {
      const target = assets.find((a) => a.id === assetId);
      if (!target) return;
      addOrUpdateAsset({
        ...target,
        approvalStatus: 'rejected',
        updatedAt: Date.now(),
      });
      // Remove from character if previously equipped
      if (target.category === 'clothing') character.setOutfit(null);
      else if (target.category === 'accessory') character.removeAccessory(target.id);
      else if (target.category === 'object') character.removeObject(target.id);
      else if (target.category === 'background') character.setScene(null);
    },
    [assets, addOrUpdateAsset, character]
  );

  const regenerateIndividualAsset = useCallback(
    async (assetId: string, customPrompt?: string, modelOverride?: string) => {
      const target = assets.find((a) => a.id === assetId);
      if (!target) return;

      const regenModel = modelOverride?.trim() || selectedModel?.trim() || target.preferredModel?.trim() || undefined;
      setIsProcessing(true);
      setStatusMessage(
        `Regenerating Manifest for ${target.name}${regenModel ? ` (${regenModel})` : ''}...`
      );
      setErrorMessage(null);

      const taskId = `regen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const activePrompt = customPrompt?.trim() || target.prompt;

      const regenStart = Date.now();
      try {
        const domain =
          target.category === 'clothing'
            ? 'clothing'
            : target.category === 'accessory'
              ? 'accessories'
              : target.category === 'background'
                ? 'background'
                : 'objects';

        const res = await aiProvider.planDomain(domain, {
          taskId,
          prompt: activePrompt,
          model: regenModel,
        });

        const interp = res.interpretation;
        const planned = res.plannedManifests?.[0];
        const regenUsage = extractDomainItemUsage(
          res.usageSummary,
          planned?.usageSummary,
          res.plannedManifests?.length ?? 1,
          Date.now() - regenStart
        );
        let newManifest: AssetSpatialManifest | undefined = planned?.manifest;
        let nextOutfitMeta = target.outfitMeta;
        const nextSceneMeta =
          target.category === 'background' && interp.sceneSpec
            ? { mood: interp.sceneSpec.mood, palette: interp.sceneSpec.palette }
            : target.sceneMeta;

        if (!newManifest && target.category === 'clothing' && interp.outfitSpec) {
          nextOutfitMeta = {
            styleTag: interp.outfitSpec.styleTag || 'custom',
            topStyle: interp.outfitSpec.topStyle || 'full',
            bottomStyle: interp.outfitSpec.bottomStyle || 'pants',
            footwearColor: interp.outfitSpec.footwearColor,
          };
          newManifest = normalizeAssetSpatialManifest(
            {
              itemName: interp.outfitSpec.name,
              structuralSummary: interp.outfitSpec.description,
              palette: {
                primary: interp.outfitSpec.primaryColor,
                secondary: interp.outfitSpec.secondaryColor,
                accent: interp.outfitSpec.accentColor || '#FACC15',
                metal: '#94A3B8',
                glass: '#7DD3FC',
                dark: interp.outfitSpec.footwearColor || '#1E293B',
                glow: '#FEF08A',
              },
            },
            { name: interp.outfitSpec.name }
          );
        } else if (target.category === 'clothing' && interp.outfitSpec) {
          nextOutfitMeta = {
            styleTag: interp.outfitSpec.styleTag || 'custom',
            topStyle: interp.outfitSpec.topStyle || 'full',
            bottomStyle: interp.outfitSpec.bottomStyle || 'pants',
            footwearColor: interp.outfitSpec.footwearColor,
          };
        } else if (!newManifest && target.category === 'accessory' && interp.accessoriesToAdd.length > 0) {
          const acc = interp.accessoriesToAdd[0];
          newManifest = normalizeAssetSpatialManifest(
            {
              itemName: acc.name,
              structuralSummary: acc.description,
              socket: acc.socket,
              physicsMode: 'attached',
              palette: {
                primary: acc.primaryColor || '#F59E0B',
                secondary: '#F8FAFC',
                accent: '#FACC15',
                metal: '#94A3B8',
                glass: '#7DD3FC',
                dark: '#1E293B',
                glow: '#FEF08A',
              },
            },
            { name: acc.name, socket: acc.socket, physicsMode: 'attached', primaryColor: acc.primaryColor }
          );
        } else if (!newManifest && target.category === 'object' && interp.objectsToAdd.length > 0) {
          const obj = interp.objectsToAdd[0];
          newManifest = normalizeAssetSpatialManifest(
            {
              itemName: obj.name,
              structuralSummary: obj.description,
              socket: obj.socket,
              physicsMode: obj.physicsMode,
              palette: {
                primary: obj.primaryColor || '#DC2626',
                secondary: obj.secondaryColor || '#F8FAFC',
                accent: '#FACC15',
                metal: '#94A3B8',
                glass: '#7DD3FC',
                dark: '#1E293B',
                glow: '#FEF08A',
              },
            },
            {
              name: obj.name,
              socket: obj.socket,
              physicsMode: obj.physicsMode,
              primaryColor: obj.primaryColor,
              secondaryColor: obj.secondaryColor,
            }
          );
        } else if (!newManifest && target.category === 'background' && interp.sceneSpec) {
          const sc = interp.sceneSpec;
          newManifest = normalizeAssetSpatialManifest(
            {
              itemName: sc.name,
              structuralSummary: sc.description,
              anchorMode: 'ground',
              socket: 'ground_front',
              physicsMode: 'ground',
              palette: {
                primary: sc.palette.skyTop,
                secondary: sc.palette.skyBottom,
                accent: sc.palette.accent,
                metal: '#94A3B8',
                glass: '#7DD3FC',
                dark: sc.palette.ground,
                glow: sc.palette.accent,
              },
            },
            {
              name: sc.name,
              category: 'environment',
              socket: 'ground_front',
              physicsMode: 'ground',
              primaryColor: sc.palette.midground,
              secondaryColor: sc.palette.ground,
            }
          );
        }

        if (!newManifest) {
          throw new Error('AI interpretation did not produce a valid new manifest.');
        }

        const nextVersion = target.version + 1;
        const updatedRecord: WorkspaceAssetRecord = {
          ...target,
          name: newManifest.itemName || target.name,
          prompt: activePrompt,
          preferredModel: regenModel ?? target.preferredModel,
          aiInterpretation:
            interp.intentSummary || newManifest.structuralSummary || target.aiInterpretation,
          manifest: newManifest,
          manifestSource: planned?.manifestSource ?? target.manifestSource,
          manifestDiagnostic: planned?.manifestDiagnostic ?? target.manifestDiagnostic,
          manifestEdited: false,
          outfitMeta: nextOutfitMeta,
          sceneMeta: nextSceneMeta,
          usage: regenUsage ?? target.usage,
          approvalStatus: 'pending', // Requires user inspection and approval
          version: nextVersion,
          versionsHistory: [
            ...target.versionsHistory,
            { version: target.version, manifest: target.manifest, timestamp: Date.now() },
          ],
          updatedAt: Date.now(),
        };

        addOrUpdateAsset(updatedRecord);
        setSelectedAssetId(updatedRecord.id);
        setActiveTab('inspector'); // Immediately navigate to Inspector so user can review the new manifest
        setStatusMessage(`New manifest version v${nextVersion} generated. Ready for review.`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Regeneration failed.');
      } finally {
        setIsProcessing(false);
      }
    },
    [assets, aiProvider, addOrUpdateAsset, selectedModel]
  );

  return {
    activeTab,
    setActiveTab,
    assets,
    motionHistory,
    addMotionRecord,
    replaceMotionHistory,
    replaceAllAssets,
    tokenPricing,
    setTokenPricing,
    selectedModel,
    setSelectedModel,
    initDefaultModelIfUnset,
    selectedAssetId,
    setSelectedAssetId,
    isProcessing,
    errorMessage,
    statusMessage,
    addOrUpdateAsset,
    removeAsset,
    approveAsset,
    approveAssetsBatch,
    rejectAsset,
    regenerateIndividualAsset,
  };
}
