"use client";
import type { HttpAIProvider } from '@gurilai/character-ai';
import { normalizeAssetSpatialManifest } from '@gurilai/character-ai';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  AllDomainSelection,
  AssetSpatialManifest,
  MotionHistoryRecord,
  StudioTabId,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import {
  Check,
  CheckCheck,
  ExternalLink,
  Film,
  Glasses,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Shirt,
  Sparkles,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ModelSelector } from '../ModelSelector';
import { extractDomainItemUsage } from '../usageMetrics';

interface AllWorkspaceProps {
  character: GurilaiCharacterHandle;
  aiProvider: HttpAIProvider;
  assets: WorkspaceAssetRecord[];
  pricing: TokenPricingSettings;
  selectedModel: string;
  defaultServerModel: string;
  onSelectModel: (model: string) => void;
  onAddOrUpdateAsset: (asset: WorkspaceAssetRecord) => void;
  onApproveAssetsBatch: (assetIds: string[], modelOverride?: string) => Promise<void>;
  onAddMotionRecord: (record: MotionHistoryRecord) => void;
  onNavigateTab: (tab: StudioTabId) => void;
}

interface DomainToggleMeta {
  key: keyof AllDomainSelection;
  label: string;
  tab: StudioTabId;
  icon: typeof Shirt;
}

const DOMAIN_OPTIONS: DomainToggleMeta[] = [
  { key: 'clothing', label: 'Clothing', tab: 'clothing', icon: Shirt },
  { key: 'objects', label: 'Objects', tab: 'objects', icon: Package },
  { key: 'accessories', label: 'Accessories', tab: 'accessories', icon: Glasses },
  { key: 'background', label: 'Background', tab: 'background', icon: ImageIcon },
  { key: 'animation', label: 'Animation & Motion', tab: 'animation', icon: Film },
];

const PRESET_ALL_PROMPTS = [
  'یک گوریل فضانورد با لباس نقره‌ای و آبی، کلاه فضایی، شمشیر لیزری آبی، پس‌زمینه ایستگاه فضایی و در حال پرواز',
  'فوتبالیست با لباس قرمز و سفید، عینک آفتابی ورزشی، توپ فوتبال در زمین استادیوم در حال روپایی زدن',
  'مکانیک با لباس کار آبی، کلاه ایمنی زرد، آچار بزرگ در دست کنار ماشین قرمز داخل گاراژ در حال تعمیر کردن',
  'کارآگاه با کت بارانی قهوه‌ای، عینک دودی، ذره‌بین در دست در خیابان شبانه نئون در حال فکر کردن و دست تکان دادن',
];

interface GeneratedSummaryItem {
  domain: keyof AllDomainSelection;
  tab: StudioTabId;
  label: string;
  detail: string;
}

export function AllWorkspace({
  character,
  aiProvider,
  assets,
  pricing: _pricing,
  selectedModel,
  defaultServerModel,
  onSelectModel,
  onAddOrUpdateAsset,
  onApproveAssetsBatch,
  onAddMotionRecord,
  onNavigateTab,
}: AllWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [domains, setDomains] = useState<AllDomainSelection>({
    clothing: true,
    objects: true,
    accessories: true,
    background: true,
    animation: true,
  });
  const [autoBuild, setAutoBuild] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [isApprovingAll, setIsApprovingAll] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastResults, setLastResults] = useState<GeneratedSummaryItem[]>([]);
  const [lastModelUsed, setLastModelUsed] = useState<string | null>(null);

  const effectiveModel = selectedModel || defaultServerModel;
  const enabledCount = Object.values(domains).filter(Boolean).length;
  const isBusy = isRunning || isApprovingAll;

  const pendingAssets = assets.filter((a) => a.approvalStatus === 'pending');
  const buildableAssets = assets.filter((a) => a.approvalStatus !== 'rejected');
  const approveTargets = pendingAssets.length > 0 ? pendingAssets : buildableAssets;

  const categoryToTab = (category: WorkspaceAssetRecord['category']): StudioTabId => {
    if (category === 'clothing') return 'clothing';
    if (category === 'background') return 'background';
    if (category === 'accessory') return 'accessories';
    return 'objects';
  };

  const handleApproveAll = async () => {
    if (isBusy || approveTargets.length === 0) return;
    setIsApprovingAll(true);
    setError(null);
    setPhaseLabel(`Approving & building ${approveTargets.length} item(s)...`);
    try {
      await onApproveAssetsBatch(
        approveTargets.map((a) => a.id),
        effectiveModel || undefined
      );
      setPhaseLabel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'All Approve failed.');
      setPhaseLabel(null);
    } finally {
      setIsApprovingAll(false);
    }
  };

  const toggleDomain = (key: keyof AllDomainSelection) => {
    setDomains((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllDomains = (value: boolean) => {
    setDomains({
      clothing: value,
      objects: value,
      accessories: value,
      background: value,
      animation: value,
    });
  };

  const handleGenerateAll = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isRunning) return;
    if (enabledCount === 0) {
      setError('Select at least one tab to include in your prompt.');
      return;
    }

    setIsRunning(true);
    setError(null);
    setLastResults([]);
    setPhaseLabel(`Planning selected tabs (${enabledCount})...`);

    const taskId = `all_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const planStart = Date.now();

    try {
      const compactCurrentState = {
        role: character.state.role,
        expression: character.state.expression,
        outfit: character.state.outfit
          ? {
              id: character.state.outfit.id,
              name: character.state.outfit.name,
              styleTag: character.state.outfit.styleTag,
              primaryColor: character.state.outfit.primaryColor,
            }
          : null,
        objects: character.state.objects.map((o) => ({
          id: o.id,
          name: o.name,
          socket: o.socket,
          physicsMode: o.physicsMode,
          proceduralKind: o.proceduralKind,
          visible: o.visible,
        })),
        accessories: character.state.accessories.map((a) => ({
          id: a.id,
          name: a.name,
          socket: a.socket,
          proceduralKind: a.proceduralKind,
          visible: a.visible,
        })),
        scene: character.state.scene
          ? {
              id: character.state.scene.id,
              name: character.state.scene.name,
              mood: character.state.scene.mood,
            }
          : null,
      };

      const res = await aiProvider.planAll({
        taskId,
        prompt: trimmed,
        model: effectiveModel || undefined,
        domains,
        currentState: compactCurrentState,
      });

      const executedModel =
        (res as unknown as { executedModel?: string }).executedModel || effectiveModel || '';
      setLastModelUsed(executedModel || null);

      const interp = res.interpretation;
      const plannedList = Array.isArray(res.plannedManifests) ? res.plannedManifests : [];
      const createdIds: string[] = [];
      const summaryItems: GeneratedSummaryItem[] = [];
      const now = Date.now();
      const itemCount = Math.max(1, plannedList.length);

      const findPlanned = (
        cat: 'outfit' | 'object' | 'accessory' | 'environment',
        name?: string
      ) => {
        if (name) {
          const exact = plannedList.find(
            (p) => p.category === cat && p.name.toLowerCase() === name.toLowerCase()
          );
          if (exact) return exact;
        }
        return plannedList.find((p) => p.category === cat);
      };

      if (domains.clothing && interp.outfitSpec) {
        const spec = interp.outfitSpec;
        const planned = findPlanned('outfit', spec.name);
        const manifest: AssetSpatialManifest = (planned?.manifest ??
          normalizeAssetSpatialManifest(
            {
              itemName: spec.name,
              archetype: 'custom_structured',
              perspective: 'front_facing_symmetric',
              anchorMode: 'socket',
              socket: 'chest_center',
              physicsMode: 'attached',
              gorillaStance: 'worn_on_body',
              structuralSummary: spec.description,
              palette: {
                primary: spec.primaryColor,
                secondary: spec.secondaryColor,
                accent: spec.accentColor || '#FACC15',
                metal: '#94A3B8',
                glass: '#7DD3FC',
                dark: spec.footwearColor || '#0F172A',
                glow: '#FEF08A',
              },
            },
            { name: spec.name, socket: 'chest_center', physicsMode: 'attached' }
          ))!;
        const id = `outfit_${now}_${Math.random().toString(36).slice(2, 6)}`;
        onAddOrUpdateAsset({
          id,
          category: 'clothing',
          name: manifest.itemName || spec.name,
          prompt: trimmed,
          aiInterpretation: interp.intentSummary || spec.description,
          manifest,
          manifestSource: planned?.manifestSource,
          manifestDiagnostic: planned?.manifestDiagnostic,
          preferredModel: effectiveModel || undefined,
          outfitMeta: {
            styleTag: spec.styleTag || 'custom_ai',
            topStyle: spec.topStyle || 'full',
            bottomStyle: spec.bottomStyle || 'pants',
            footwearColor: spec.footwearColor,
          },
          usage: extractDomainItemUsage(
            res.usageSummary,
            planned?.usageSummary,
            itemCount,
            Date.now() - planStart
          ),
          approvalStatus: 'pending',
          version: 1,
          versionsHistory: [{ version: 1, manifest, timestamp: now }],
          validationErrors: [],
          createdAt: now,
          updatedAt: now,
        });
        createdIds.push(id);
        summaryItems.push({
          domain: 'clothing',
          tab: 'clothing',
          label: manifest.itemName || spec.name,
          detail: spec.styleTag || 'Outfit',
        });
      }

      if (domains.background && interp.sceneSpec) {
        const sc = interp.sceneSpec;
        const planned = findPlanned('environment', sc.name);
        const manifest: AssetSpatialManifest = (planned?.manifest ??
          normalizeAssetSpatialManifest(
            {
              itemName: sc.name,
              archetype: 'custom_structured',
              perspective: 'front_facing_symmetric',
              anchorMode: 'ground',
              socket: 'ground_front',
              physicsMode: 'ground',
              gorillaStance: 'standing_on_ground',
              structuralSummary: sc.description,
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
            { name: sc.name, socket: 'ground_front', physicsMode: 'ground' }
          ))!;
        const id = `bg_${now}_${Math.random().toString(36).slice(2, 6)}`;
        onAddOrUpdateAsset({
          id,
          category: 'background',
          name: manifest.itemName || sc.name,
          prompt: trimmed,
          aiInterpretation: interp.intentSummary || sc.description,
          manifest,
          manifestSource: planned?.manifestSource,
          manifestDiagnostic: planned?.manifestDiagnostic,
          preferredModel: effectiveModel || undefined,
          sceneMeta: { mood: sc.mood, palette: sc.palette },
          usage: extractDomainItemUsage(
            res.usageSummary,
            planned?.usageSummary,
            itemCount,
            Date.now() - planStart
          ),
          approvalStatus: 'pending',
          version: 1,
          versionsHistory: [{ version: 1, manifest, timestamp: now }],
          validationErrors: [],
          createdAt: now,
          updatedAt: now,
        });
        createdIds.push(id);
        summaryItems.push({
          domain: 'background',
          tab: 'background',
          label: manifest.itemName || sc.name,
          detail: sc.mood || 'custom scene',
        });
      }

      if (domains.objects && interp.objectsToAdd.length > 0) {
        const objPlans = plannedList.filter((p) => p.category === 'object');
        interp.objectsToAdd.forEach((obj, idx) => {
          const planned =
            objPlans.find((p) => p.name.toLowerCase() === obj.name.toLowerCase()) ?? objPlans[idx];
          const manifest: AssetSpatialManifest = (planned?.manifest ??
            normalizeAssetSpatialManifest(
              {
                itemName: obj.name,
                archetype: 'custom_structured',
                perspective: 'front_facing_symmetric',
                socket: obj.socket,
                physicsMode: obj.physicsMode,
                structuralSummary: obj.description,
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
            ))!;
          const id = `obj_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
          onAddOrUpdateAsset({
            id,
            category: 'object',
            name: manifest.itemName || obj.name,
            prompt: trimmed,
            aiInterpretation: interp.intentSummary || obj.description,
            manifest,
            manifestSource: planned?.manifestSource,
            manifestDiagnostic: planned?.manifestDiagnostic,
            preferredModel: effectiveModel || undefined,
            usage: extractDomainItemUsage(
              res.usageSummary,
              planned?.usageSummary,
              itemCount,
              Date.now() - planStart
            ),
            approvalStatus: 'pending',
            version: 1,
            versionsHistory: [{ version: 1, manifest, timestamp: now }],
            validationErrors: [],
            createdAt: now,
            updatedAt: now,
          });
          createdIds.push(id);
          summaryItems.push({
            domain: 'objects',
            tab: 'objects',
            label: manifest.itemName || obj.name,
            detail: manifest.socket || obj.socket,
          });
        });
      }

      if (domains.accessories && interp.accessoriesToAdd.length > 0) {
        const accPlans = plannedList.filter((p) => p.category === 'accessory');
        interp.accessoriesToAdd.forEach((acc, idx) => {
          const planned =
            accPlans.find((p) => p.name.toLowerCase() === acc.name.toLowerCase()) ?? accPlans[idx];
          const manifest: AssetSpatialManifest = (planned?.manifest ??
            normalizeAssetSpatialManifest(
              {
                itemName: acc.name,
                archetype: 'custom_structured',
                perspective: 'front_facing_symmetric',
                socket: acc.socket,
                physicsMode: 'attached',
                structuralSummary: acc.description,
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
              {
                name: acc.name,
                socket: acc.socket,
                physicsMode: 'attached',
                primaryColor: acc.primaryColor,
              }
            ))!;
          const id = `acc_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
          onAddOrUpdateAsset({
            id,
            category: 'accessory',
            name: manifest.itemName || acc.name,
            prompt: trimmed,
            aiInterpretation: interp.intentSummary || acc.description,
            manifest,
            manifestSource: planned?.manifestSource,
            manifestDiagnostic: planned?.manifestDiagnostic,
            preferredModel: effectiveModel || undefined,
            usage: extractDomainItemUsage(
              res.usageSummary,
              planned?.usageSummary,
              itemCount,
              Date.now() - planStart
            ),
            approvalStatus: 'pending',
            version: 1,
            versionsHistory: [{ version: 1, manifest, timestamp: now }],
            validationErrors: [],
            createdAt: now,
            updatedAt: now,
          });
          createdIds.push(id);
          summaryItems.push({
            domain: 'accessories',
            tab: 'accessories',
            label: manifest.itemName || acc.name,
            detail: manifest.socket || acc.socket,
          });
        });
      }

      if (autoBuild && createdIds.length > 0) {
        setPhaseLabel(`Building & equipping ${createdIds.length} asset(s) on stage...`);
        await onApproveAssetsBatch(createdIds, effectiveModel || undefined);
      }

      if (domains.animation) {
        const resolvedExpression = interp.motionPlan?.expression ?? interp.expression;
        const resolvedOverrides = interp.motionPlan?.facialOverrides ?? interp.facialOverrides;
        if (resolvedExpression) {
          character.setExpression(resolvedExpression, resolvedOverrides);
        } else if (resolvedOverrides) {
          character.setFacialOverrides(resolvedOverrides);
        }
        if (interp.motionPlan) {
          const enrichedPlan = {
            ...interp.motionPlan,
            ...(resolvedExpression ? { expression: resolvedExpression } : {}),
            ...(resolvedOverrides ? { facialOverrides: resolvedOverrides } : {}),
          };
          character.executeMotionPlan(enrichedPlan);
          onAddMotionRecord({
            id: `motion_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            prompt: trimmed,
            preferredModel: effectiveModel || undefined,
            summary: enrichedPlan.summary || interp.intentSummary || trimmed,
            plan: enrichedPlan,
            ...(resolvedExpression ? { expression: resolvedExpression } : {}),
            ...(resolvedOverrides ? { facialOverrides: resolvedOverrides } : {}),
            usage: extractDomainItemUsage(
              res.usageSummary,
              undefined,
              itemCount,
              Date.now() - planStart
            ),
            createdAt: Date.now(),
          });
          summaryItems.push({
            domain: 'animation',
            tab: 'animation',
            label: enrichedPlan.summary || 'Motion Plan',
            detail: `${enrichedPlan.sequence.length + enrichedPlan.parallel.length} step(s)`,
          });
        } else if (resolvedExpression) {
          summaryItems.push({
            domain: 'animation',
            tab: 'animation',
            label: `Expression: ${resolvedExpression}`,
            detail: 'Facial update',
          });
        }
      }

      setLastResults(summaryItems);
      setPrompt('');
      setPhaseLabel(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'All-in-one generation failed.');
      setPhaseLabel(null);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <span>All-in-One Character Builder</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Write one prompt to build any combination of Clothing, Objects, Accessories, Background, and Animation &amp; Motion simultaneously. Every created item also appears in its own tab.
          </p>
        </div>

        <ModelSelector
          value={effectiveModel}
          defaultModel={defaultServerModel}
          onChange={onSelectModel}
          accent="sky"
        />
      </div>

      {/* Domain Selection Toggles */}
      <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">
            Active Tabs to Generate ({enabledCount}/5)
          </span>
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setAllDomains(true)}
              className="text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              Select All
            </button>
            <span className="text-slate-600">·</span>
            <button
              type="button"
              onClick={() => setAllDomains(false)}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {DOMAIN_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const checked = domains[opt.key];
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => toggleDomain(opt.key)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                  checked
                    ? 'bg-sky-500/20 text-sky-200 border-sky-400/60 shadow-sm shadow-sky-500/10'
                    : 'bg-[#111827] text-slate-500 border-slate-800 hover:text-slate-300'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                    checked
                      ? 'bg-sky-400 border-sky-400 text-slate-950'
                      : 'border-slate-600 bg-transparent'
                  }`}
                >
                  {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <Icon className="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified Prompt Form */}
      <form onSubmit={handleGenerateAll} className="space-y-3">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Example: یک گوریل مکانیک با لباس کار آبی، عینک محافظ، آچار بزرگ در دست، پس‌زمینه گاراژ و در حال تعمیر..."
          dir="auto"
          rows={4}
          disabled={isRunning}
          className="w-full rounded-xl bg-[#0B111E] border border-slate-800 focus:border-sky-500/70 focus:outline-none p-3.5 text-sm text-slate-100 placeholder:text-slate-500 resize-y"
        />

        {/* Quick Presets */}
        <div className="flex flex-wrap gap-1.5">
          {PRESET_ALL_PROMPTS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setPrompt(preset)}
              disabled={isRunning}
              className="text-[11px] px-2.5 py-1 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition-colors cursor-pointer text-left"
              dir="auto"
            >
              {preset.length > 52 ? `${preset.slice(0, 52)}...` : preset}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoBuild}
              onChange={(e) => setAutoBuild(e.target.checked)}
              className="rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-0"
            />
            <span>Auto-build &amp; apply pixel rigs directly onto the character stage</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleApproveAll}
              disabled={isBusy || approveTargets.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
              title={
                pendingAssets.length > 0
                  ? 'Approve and build all pending items across all tabs'
                  : 'Build and apply all existing items across all tabs'
              }
            >
              {isApprovingAll ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{phaseLabel || 'Approving...'}</span>
                </>
              ) : (
                <>
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>
                    All Approve{approveTargets.length > 0 ? ` (${approveTargets.length})` : ''}
                  </span>
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={isBusy || !prompt.trim() || enabledCount === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{phaseLabel || 'Generating...'}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Selected Tabs</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">
          {error}
        </div>
      )}

      {/* Results Breakdown */}
      {lastResults.length > 0 && (
        <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-300">
              Generated {lastResults.length} item(s)
              {lastModelUsed ? ` · ${lastModelUsed}` : ''}
            </span>
            <span className="text-[11px] text-slate-400">
              {autoBuild ? 'Applied live on stage' : 'Saved as pending in each tab'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {lastResults.map((item, idx) => (
              <div
                key={`${item.domain}_${idx}`}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#111827] border border-slate-800"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate" dir="auto">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-slate-400 capitalize">
                    {item.domain} · {item.detail}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(item.tab)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-slate-800 hover:bg-slate-700 text-sky-300 shrink-0 cursor-pointer"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cross-Tab Queue Summary */}
      {buildableAssets.length > 0 && (
        <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">
              All Items Across Tabs ({buildableAssets.length})
              {pendingAssets.length > 0 ? (
                <span className="ml-2 text-amber-300 font-normal">
                  {pendingAssets.length} pending
                </span>
              ) : (
                <span className="ml-2 text-emerald-300 font-normal">All built</span>
              )}
            </span>

            <button
              type="button"
              onClick={handleApproveAll}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-[11px] disabled:opacity-40 cursor-pointer transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>
                {pendingAssets.length > 0
                  ? `All Approve (${pendingAssets.length})`
                  : `Rebuild All (${buildableAssets.length})`}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {buildableAssets.map((asset) => (
              <div
                key={asset.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#111827] border border-slate-800"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate" dir="auto">
                    {asset.name}
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5 capitalize">
                    <span>{asset.category}</span>
                    <span>·</span>
                    <span
                      className={
                        asset.approvalStatus === 'approved'
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }
                    >
                      {asset.approvalStatus}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(categoryToTab(asset.category))}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-slate-800 hover:bg-slate-700 text-sky-300 shrink-0 cursor-pointer"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
