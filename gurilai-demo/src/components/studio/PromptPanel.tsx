"use client";
import {
  buildCanonicalAssetCacheKey,
  type AIInterpretResponse,
  type AIProvider,
  type GeneratedAssetArtifact,
} from '@gurilai/character-ai';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type { AssetSpatialManifest } from '@gurilai/shared-types';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Layers,
  Loader2,
  Play,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  buildReadablePlanSummary,
  formatSocketLabel,
  translateAssetManifestReadable,
} from './manifestReadable';

interface PromptPanelProps {
  character: GurilaiCharacterHandle;
  aiProvider: AIProvider;
  aiConfigured: boolean;
  providerName: string;
  configuredModels: { textModel: string; imageModel: string };
  selectedModel?: string;
  onAICompleted: (response: AIInterpretResponse) => void;
}

interface ManifestPreviewEntry {
  category: 'outfit' | 'accessory' | 'object' | 'environment';
  name: string;
  socket?: string;
  physicsMode?: string;
  partCount: number;
  manifest?: AssetSpatialManifest;
  manifestSource?: 'ai' | 'fallback';
  manifestDiagnostic?: string;
  source: 'ai-manifest' | 'fallback-manifest' | 'procedural';
}

interface PlanDisplayState {
  prompt: string;
  response: AIInterpretResponse;
  manifests: ManifestPreviewEntry[];
  warnings: string[];
  status: 'pending' | 'executed';
}

export function PromptPanel({
  character,
  aiProvider,
  aiConfigured,
  providerName,
  configuredModels,
  selectedModel,
  onAICompleted,
}: PromptPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [generateImages, setGenerateImages] = useState(true);
  const [requireApproval, setRequireApproval] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [progressStage, setProgressStage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [unsupportedNotes, setUnsupportedNotes] = useState<string[]>([]);
  const [activePlan, setActivePlan] = useState<PlanDisplayState | null>(null);
  const [manifestViewMode, setManifestViewMode] = useState<'both' | 'readable' | 'technical'>('both');
  const [showInstructionJson, setShowInstructionJson] = useState(false);
  const [expandedManifests, setExpandedManifests] = useState<Record<number, boolean>>({});

  const executeCombinedPlan = async (plan: PlanDisplayState) => {
    setIsApplying(true);
    setProgressStage('Applying objects & starting synchronized animation...');
    try {
      await character.applyAIInterpretation(plan.response);
      setActivePlan({ ...plan, status: 'executed' });
      setLastSummary(plan.response.interpretation.intentSummary);
      setUnsupportedNotes(plan.warnings);
      setProgressStage(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to execute approved plan.';
      setErrorMessage(msg);
      setProgressStage(null);
    } finally {
      setIsApplying(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isGenerating || isApplying) return;

    setIsGenerating(true);
    setActivePlan(null);
    setShowInstructionJson(false);
    setExpandedManifests({});
    setErrorMessage(null);
    setLastSummary(null);
    setUnsupportedNotes([]);
    setProgressStage('Interpreting prompt & planning instructions...');

    const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const state = character.state;

    // Strip large base64 data URLs and layer geometry so currentState stays tiny (< 2KB)
    const compactState = {
      role: state.role,
      expression: state.expression,
      outfit: state.outfit
        ? {
            id: state.outfit.id,
            name: state.outfit.name,
            role: state.outfit.role,
            description: state.outfit.description,
            primaryColor: state.outfit.primaryColor,
            secondaryColor: state.outfit.secondaryColor,
            accentColor: state.outfit.accentColor,
            styleTag: state.outfit.styleTag,
            layers: [],
            createdAt: state.outfit.createdAt,
          }
        : null,
      accessories: state.accessories.map((a) => ({
        ...a,
        imageUrl: undefined,
      })),
      objects: state.objects.map((o) => ({
        ...o,
        imageUrl: undefined,
        secondaryImageUrl: undefined,
      })),
      scene: state.scene
        ? {
            ...state.scene,
            backgroundUrl: undefined,
          }
        : null,
    };

    try {
      const response = await aiProvider.interpretPrompt({
        taskId,
        prompt: trimmed,
        model: selectedModel || undefined,
        generateImages: false,
        currentState: compactState,
      });

      const interp = response.interpretation;
      const currentAction =
        interp.motionPlan?.sequence?.[0]?.action ?? interp.motionPlan?.parallel?.[0]?.action;

      type AssetJob = {
        category: 'outfit' | 'accessory' | 'object' | 'environment';
        name: string;
        cacheKey: string;
        imagePrompt: string;
        description?: string;
        socket?: string;
        physicsMode?: string;
        currentAction?: string;
        primaryColor?: string;
        secondaryColor?: string;
      };
      const jobs: AssetJob[] = [];
      const willSynthesizeAssets = generateImages && aiConfigured;

      if (willSynthesizeAssets) {
        if (interp.updateFlags.updateAccessories) {
          for (const acc of interp.accessoriesToAdd) {
            const cacheKey = buildCanonicalAssetCacheKey('accessory', acc.name, acc.primaryColor ?? '');
            if (acc.generateVisualAsset) {
              jobs.push({
                category: 'accessory',
                name: acc.name.slice(0, 180),
                cacheKey,
                description: acc.description,
                socket: acc.socket,
                physicsMode: 'attached',
                currentAction,
                primaryColor: acc.primaryColor,
                imagePrompt: (
                  acc.imagePrompt ||
                  `Rigged cel-shaded 2D pixel-art accessory ${acc.name} (${acc.description}), color ${acc.primaryColor ?? 'natural'}, socket ${acc.socket}.`
                ).slice(0, 3800),
              });
            }
          }
        }

        if (interp.updateFlags.updateObjects) {
          for (const obj of interp.objectsToAdd) {
            const cacheKey = buildCanonicalAssetCacheKey('object', obj.name, obj.primaryColor ?? '');
            if (obj.generateVisualAsset) {
              jobs.push({
                category: 'object',
                name: obj.name.slice(0, 180),
                cacheKey,
                description: obj.description,
                socket: obj.socket,
                physicsMode: obj.physicsMode,
                currentAction,
                primaryColor: obj.primaryColor,
                secondaryColor: obj.secondaryColor,
                imagePrompt: (
                  obj.imagePrompt ||
                  `Rigged cel-shaded 2D pixel-art object ${obj.name} (${obj.description}), color ${obj.primaryColor ?? 'natural'}, socket ${obj.socket}, physics ${obj.physicsMode}.`
                ).slice(0, 3800),
              });
            }
          }
        }

        if (interp.updateFlags.updateScene && interp.sceneSpec?.generateVisualAsset) {
          const sc = interp.sceneSpec;
          const cacheKey = buildCanonicalAssetCacheKey('environment', sc.name, sc.mood);
          jobs.push({
            category: 'environment',
            name: sc.name.slice(0, 180),
            cacheKey,
            description: sc.description,
            imagePrompt: (
              sc.imagePrompt ||
              `Wide 2D pixel-art background environment of ${sc.name}: ${sc.description}.`
            ).slice(0, 3800),
          });
        }
      }

      // Build ALL assets BEFORE previewing or starting animation so everything stays synchronized
      let generatedAssets: GeneratedAssetArtifact[] = [];
      let latestUsageSummary = response.usageSummary;
      const warnings: string[] = [...(interp.unsupportedNotes ?? [])];

      if (jobs.length > 0) {
        setProgressStage(
          `Synthesizing ${jobs.length} AI manifest${jobs.length > 1 ? 's' : ''} & front-view rigged pixel asset${jobs.length > 1 ? 's' : ''}...`
        );
        const settled = await Promise.allSettled(
          jobs.map(async (job): Promise<GeneratedAssetArtifact> => {
            const safeName = (job.name || '').trim().slice(0, 300) || 'Custom Asset';
            const res = await aiProvider.generateAssetImage({
              taskId,
              category: job.category,
              name: safeName,
              model: selectedModel || undefined,
              imagePrompt: (job.imagePrompt || safeName).trim().slice(0, 8000),
              description: job.description?.trim() ? job.description.trim().slice(0, 5000) : undefined,
              socket: job.socket?.trim() || undefined,
              physicsMode: job.physicsMode?.trim() || undefined,
              currentAction: job.currentAction?.trim() || undefined,
              primaryColor: job.primaryColor?.trim() ? job.primaryColor.trim().slice(0, 60) : undefined,
              secondaryColor: job.secondaryColor?.trim() ? job.secondaryColor.trim().slice(0, 60) : undefined,
            });
            latestUsageSummary = res.usageSummary;
            return {
              category: job.category,
              name: job.name,
              imageUrl: res.imageUrl,
              articulatedAsset: res.articulatedAsset,
              manifest: res.manifest,
              manifestSource: res.manifestSource,
              manifestDiagnostic: res.manifestDiagnostic,
              cacheKey: job.cacheKey,
            };
          })
        );

        generatedAssets = settled
          .filter((r): r is PromiseFulfilledResult<GeneratedAssetArtifact> => r.status === 'fulfilled')
          .map((r) => r.value);
        const failedReasons = settled
          .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
          .map((r) => (r.reason instanceof Error ? r.reason.message : String(r.reason)));

        if (failedReasons.length > 0) {
          const uniqueReason = failedReasons[0];
          warnings.push(
            generatedAssets.length > 0
              ? `Some custom pixel rigs fell back to procedural sprites (${uniqueReason}).`
              : `Live pixel-rig synthesis failed (${uniqueReason}); using procedural sprites.`
          );
        }
      } else if (!generateImages && (interp.objectsToAdd.length > 0 || interp.accessoriesToAdd.length > 0)) {
        warnings.push('Live AI manifest synthesis is unchecked; procedural sprites used.');
      }

      const combinedResponse: AIInterpretResponse = {
        ...response,
        generatedAssets,
        usageSummary: latestUsageSummary,
      };
      onAICompleted(combinedResponse);

      // Build human-readable manifest summary list for preview & post-run inspection
      const manifestEntries: ManifestPreviewEntry[] = [];
      const consumedManifestIdx = new Set<number>();
      const pickGeneratedAsset = (category: 'accessory' | 'object', name: string) => {
        const idx = generatedAssets.findIndex(
          (g, i) =>
            !consumedManifestIdx.has(i) &&
            g.category === category &&
            g.name.toLowerCase() === name.toLowerCase()
        );
        if (idx >= 0) {
          consumedManifestIdx.add(idx);
          return generatedAssets[idx];
        }
        return undefined;
      };
      if (interp.updateFlags.updateAccessories) {
        for (const acc of interp.accessoriesToAdd) {
          const gen = pickGeneratedAsset('accessory', acc.name);
          manifestEntries.push({
            category: 'accessory',
            name: acc.name,
            socket: acc.socket,
            partCount:
              gen?.articulatedAsset?.parts?.length ?? acc.articulatedAsset?.parts?.length ?? 0,
            manifest: gen?.manifest,
            manifestSource: gen?.manifestSource,
            manifestDiagnostic: gen?.manifestDiagnostic,
            source: gen?.manifest
              ? gen.manifestSource === 'fallback'
                ? 'fallback-manifest'
                : 'ai-manifest'
              : 'procedural',
          });
        }
      }
      if (interp.updateFlags.updateObjects) {
        for (const obj of interp.objectsToAdd) {
          const gen = pickGeneratedAsset('object', obj.name);
          manifestEntries.push({
            category: 'object',
            name: obj.name,
            socket: obj.socket,
            physicsMode: obj.physicsMode,
            partCount:
              gen?.articulatedAsset?.parts?.length ?? obj.articulatedAsset?.parts?.length ?? 0,
            manifest: gen?.manifest,
            manifestSource: gen?.manifestSource,
            manifestDiagnostic: gen?.manifestDiagnostic,
            source: gen?.manifest
              ? gen.manifestSource === 'fallback'
                ? 'fallback-manifest'
                : 'ai-manifest'
              : 'procedural',
          });
        }
      }

      // Default all object manifests to expanded so JSON & geometry blueprint are immediately visible
      const defaultExpanded: Record<number, boolean> = {};
      manifestEntries.forEach((_, idx) => {
        defaultExpanded[idx] = true;
      });
      setExpandedManifests(defaultExpanded);

      const preparedPlan: PlanDisplayState = {
        prompt: trimmed,
        response: combinedResponse,
        manifests: manifestEntries,
        warnings,
        status: 'pending',
      };

      if (requireApproval) {
        setActivePlan(preparedPlan);
        setProgressStage(null);
      } else {
        await executeCombinedPlan(preparedPlan);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to interpret prompt.';
      setErrorMessage(msg);
      setProgressStage(null);
    } finally {
      setIsGenerating(false);
    }
  };

  const interp = activePlan?.response.interpretation;
  const readablePlan = interp ? buildReadablePlanSummary(interp) : null;
  const showReadable = manifestViewMode === 'both' || manifestViewMode === 'readable';
  const showTechnical = manifestViewMode === 'both' || manifestViewMode === 'technical';
  const allSteps = [
    ...(interp?.motionPlan?.sequence ?? []).map((s, idx) => ({ ...s, track: `Seq #${idx + 1}` })),
    ...(interp?.motionPlan?.parallel ?? []).map((s, idx) => ({ ...s, track: `Parallel #${idx + 1}` })),
  ];

  return (
    <section className="bg-[#111827] border border-slate-800/90 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">Prompt Director</h2>
        <div className="text-xs text-slate-400">
          <span>Provider: {providerName}</span>
          <span aria-hidden="true"> · </span>
          <span>Model: {configuredModels.textModel}</span>
          <span aria-hidden="true"> · </span>
          <span className={aiConfigured ? 'text-emerald-400' : 'text-amber-400'}>
            {aiConfigured ? 'Connected' : 'API Key Missing'}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <textarea
            dir="auto"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Describe facial expressions, hand/leg movements, outfits, or props (e.g. با تفنگ شلیک کن، یا توپ رو پرت کن)..."
            className="flex-1 bg-[#0B0F17] border border-slate-700/80 focus:border-sky-500 focus:outline-none rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 resize-none"
          />
          <button
            type="submit"
            disabled={isGenerating || isApplying || !prompt.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Preparing</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Generate</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={generateImages}
                onChange={(e) => setGenerateImages(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500"
              />
              <span>Synthesize real-time AI manifest &amp; rigged pixel art</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sky-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-sky-500 focus:ring-sky-500"
              />
              <span>Preview &amp; approve manifest &amp; instructions (پیش‌نمایش و تایید قبل از اجرا)</span>
            </label>
          </div>
          <span className="text-slate-500">Synchronized launch after all objects finish</span>
        </div>
      </form>

      {progressStage && (
        <div className="flex items-center gap-2 text-xs text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded-lg px-3 py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{progressStage}</span>
        </div>
      )}

      {activePlan && interp && readablePlan && (
        <div
          className={`rounded-xl border p-3.5 space-y-3 ${
            activePlan.status === 'pending'
              ? 'border-sky-500/40 bg-[#0B111E]'
              : 'border-emerald-500/35 bg-[#0A1318]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/90">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles
                className={`w-4 h-4 shrink-0 ${
                  activePlan.status === 'pending' ? 'text-sky-400' : 'text-emerald-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">
                  {activePlan.status === 'pending'
                    ? 'Manifest & Instruction Preview (آماده تایید و اجرا)'
                    : 'Executed Manifest & Instructions (مانیفست و دستورالعمل اجرا شده)'}
                </div>
                <div dir="auto" className="text-xs text-slate-400 truncate">
                  {interp.intentSummary}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Dual-version toggle: Readable vs Technical JSON vs Both */}
              <div
                className="inline-flex items-center rounded-lg border border-slate-700/80 bg-[#070B12] p-0.5 text-[11px]"
                role="group"
                aria-label="Manifest view mode"
              >
                <button
                  type="button"
                  onClick={() => setManifestViewMode('both')}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    manifestViewMode === 'both'
                      ? 'bg-sky-500/20 text-sky-300 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  هر دو نسخه
                </button>
                <button
                  type="button"
                  onClick={() => setManifestViewMode('readable')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    manifestViewMode === 'readable'
                      ? 'bg-emerald-500/20 text-emerald-300 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>نسخه خوانا</span>
                </button>
                <button
                  type="button"
                  onClick={() => setManifestViewMode('technical')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    manifestViewMode === 'technical'
                      ? 'bg-indigo-500/20 text-indigo-300 font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileCode2 className="w-3 h-3" />
                  <span>نسخه فنی (JSON)</span>
                </button>
              </div>

              {activePlan.status === 'pending' ? (
                <>
                  <button
                    type="button"
                    disabled={isApplying}
                    onClick={() => {
                      setActivePlan(null);
                      setProgressStage(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>لغو (Reject)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isApplying}
                    onClick={() => void executeCombinedPlan(activePlan)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-700 disabled:text-slate-400 rounded-lg transition-colors cursor-pointer"
                  >
                    {isApplying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>تایید و اجرا (Approve &amp; Run)</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setActivePlan(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-slate-100 bg-slate-800/80 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  title="Hide manifest inspector"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>بستن</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Instruction / Understanding + Execution Card */}
            <div className="rounded-lg border border-slate-800 bg-[#0F172A]/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                  <Play className="w-3.5 h-3.5" />
                  <span>برداشت از دستور و برنامه اجرا (Understanding &amp; Execution)</span>
                </div>
                {showTechnical && (
                  <button
                    type="button"
                    onClick={() => setShowInstructionJson((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showInstructionJson || manifestViewMode === 'technical' ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <FileCode2 className="w-3 h-3" />
                    <span>JSON کامل</span>
                  </button>
                )}
              </div>

              {/* Version 1: Readable Understanding & Execution */}
              {showReadable && (
                <div dir="rtl" className="space-y-2.5 text-right">
                  {/* What AI understood from the prompt */}
                  <div className="rounded-lg border border-sky-500/25 bg-[#08101E] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-sky-300">
                        ۱) چی متوجه شد و چی برداشت کرد؟
                      </span>
                      <span className="text-[10px] text-slate-500">نسخه خوانا</span>
                    </div>

                    <div className="text-[11px] text-slate-400 bg-slate-900/70 rounded px-2 py-1.5 border border-slate-800/80">
                      <span className="text-slate-500">پرامپت شما: </span>
                      <span dir="auto" className="text-slate-200">{activePlan.prompt}</span>
                    </div>

                    <div dir="auto" className="text-xs text-slate-100 leading-relaxed">
                      <span className="text-emerald-300 font-medium">برداشت هوش مصنوعی: </span>
                      {readablePlan.understoodSummary}
                    </div>

                    {readablePlan.understandingItems.length > 0 ? (
                      <div className="space-y-1">
                        {readablePlan.understandingItems.map((item, i) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-baseline gap-1.5 text-[11px] bg-slate-900/60 rounded px-2 py-1 border border-slate-800/60"
                          >
                            <span
                              className={`font-semibold ${
                                item.tone === 'emerald'
                                  ? 'text-emerald-300'
                                  : item.tone === 'amber'
                                    ? 'text-amber-300'
                                    : item.tone === 'indigo'
                                      ? 'text-indigo-300'
                                      : item.tone === 'rose'
                                        ? 'text-rose-300'
                                        : 'text-sky-300'
                              }`}
                            >
                              {item.label}:
                            </span>
                            <span dir="auto" className="text-slate-200">
                              {item.detail}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        تغییر مستقیمی در لباس یا اشیاء درخواست نشده؛ تمرکز روی حرکت/ژست گوریل است.
                      </div>
                    )}

                    {activePlan.warnings.length > 0 && (
                      <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1">
                        نکته/محدودیت: {activePlan.warnings.join(' · ')}
                      </div>
                    )}
                  </div>

                  {/* What will actually be executed */}
                  <div className="rounded-lg border border-emerald-500/25 bg-[#071316] p-2.5 space-y-2">
                    <div className="text-[11px] font-semibold text-emerald-300">
                      ۲) قرار است دقیقاً چه چیزی اجرا شود؟
                    </div>

                    {readablePlan.syncUpdates.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-slate-200 list-disc list-inside">
                        {readablePlan.syncUpdates.map((u, i) => (
                          <li key={i}>{u}</li>
                        ))}
                      </ul>
                    )}

                    {readablePlan.executionSteps.length > 0 ? (
                      <div className="space-y-1.5">
                        {readablePlan.executionSteps.map((step, i) => (
                          <div
                            key={i}
                            className="rounded border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 space-y-0.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-sky-300">
                                {step.orderLabel}: {step.actionTitle}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {step.timingText}
                              </span>
                            </div>
                            {(step.targetText || step.effectText) && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                                {step.targetText && <span>{step.targetText}</span>}
                                {step.effectText && (
                                  <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300">
                                    افکت: {step.effectText}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        حرکت اکشن یا انیمیشن مجزایی ثبت نشده (فقط تغییر ظاهر/چهره/اشیاء اعمال می‌شود).
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Version 2: Technical Instructions & Raw JSON */}
              {showTechnical && (
                <div className="space-y-2 pt-1 border-t border-slate-800/80">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    نسخه فنی (Technical MotionPlan &amp; Flags)
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {interp.updateFlags.updateRole && interp.role && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        Role: {interp.role}
                      </span>
                    )}
                    {interp.updateFlags.updateExpression && interp.expression && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                        Expression: {interp.expression}
                      </span>
                    )}
                    {interp.updateFlags.updateOutfit && interp.outfitSpec && (
                      <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                        Outfit: {interp.outfitSpec.name}
                      </span>
                    )}
                    {interp.updateFlags.updateScene && interp.sceneSpec && (
                      <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-300">
                        Scene: {interp.sceneSpec.name}
                      </span>
                    )}
                  </div>

                  {allSteps.length > 0 ? (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {allSteps.map((s, idx) => (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-900/90 border border-slate-800 rounded px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-500 font-mono">{s.track}</span>
                            <span className="font-mono font-semibold text-sky-300">{s.action}</span>
                            {s.target && (
                              <span className="text-[11px] text-slate-400">({s.target})</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                            {s.effect && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300">
                                fx:{s.effect}
                              </span>
                            )}
                            <span>{s.durationMs}ms</span>
                            {s.repetitions && s.repetitions > 1 && <span>×{s.repetitions}</span>}
                            {s.loop && <span className="text-emerald-400">loop</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 italic">
                      No explicit motion steps (expression/asset update only).
                    </div>
                  )}

                  {(showInstructionJson || manifestViewMode === 'technical') && (
                    <pre className="text-[11px] font-mono text-slate-300 bg-[#070B12] border border-slate-800 rounded-lg p-2.5 max-h-60 overflow-auto whitespace-pre-wrap break-words">
                      {JSON.stringify(interp, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>

            {/* Object & Accessory Manifests Card (Readable + Technical JSON) */}
            <div className="rounded-lg border border-slate-800 bg-[#0F172A]/80 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <Layers className="w-3.5 h-3.5" />
                <span>فایل مانیفست ساخت اشیا (Object Build Manifests · {activePlan.manifests.length})</span>
              </div>

              {activePlan.manifests.length > 0 ? (
                <div className="space-y-2.5 max-h-[34rem] overflow-y-auto pr-1">
                  {activePlan.manifests.map((entry, idx) => {
                    const isOpen = expandedManifests[idx] ?? true;
                    const m = entry.manifest;
                    const readableManifest = m ? translateAssetManifestReadable(m) : null;
                    const isAI = entry.source === 'ai-manifest';
                    const isFallbackManifest = entry.source === 'fallback-manifest';
                    return (
                      <div
                        key={`${entry.category}_${entry.name}_${idx}`}
                        className="rounded border border-slate-800 bg-slate-900/90 p-2.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-xs font-medium text-slate-100 truncate">
                              {entry.name}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                              {entry.socket ?? entry.category}
                            </span>
                            {isAI && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                                AI Manifest · تولید با AI
                              </span>
                            )}
                            {isFallbackManifest && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                                Fallback Manifest · پیش‌فرض
                              </span>
                            )}
                            {entry.partCount > 0 && (
                              <span className="text-[10px] text-sky-300 font-mono">
                                {entry.partCount} rig parts
                              </span>
                            )}
                          </div>
                          {m && showTechnical ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedManifests((prev) => ({ ...prev, [idx]: !isOpen }))
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 shrink-0 cursor-pointer"
                            >
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              <span>{isOpen ? 'Hide JSON' : 'Show JSON'}</span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-500 font-mono">
                              {entry.source}
                            </span>
                          )}
                        </div>

                        {entry.manifestDiagnostic && (
                          <div className="text-[10px] text-slate-400">
                            {entry.manifestDiagnostic}
                          </div>
                        )}

                        {/* Version 1: Human-Readable Object Build Manifest */}
                        {showReadable && readableManifest && (
                          <div
                            dir="rtl"
                            className="rounded-lg border border-emerald-500/20 bg-[#081219] p-2.5 space-y-2 text-right"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-emerald-300">
                                نسخه خوانای مانیفست ساخت
                              </span>
                              <span className="text-[10px] text-slate-400">
                                محل: {formatSocketLabel(entry.socket)}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                              <div className="bg-slate-900/70 rounded px-2 py-1 border border-slate-800/70">
                                <span className="text-slate-400">الگو: </span>
                                <span className="text-slate-100 font-medium">
                                  {readableManifest.archetypeLabel}
                                </span>
                              </div>
                              <div className="bg-slate-900/70 rounded px-2 py-1 border border-slate-800/70">
                                <span className="text-slate-400">زاویه دید: </span>
                                <span className="text-sky-300">
                                  {readableManifest.perspectiveLabel}
                                </span>
                              </div>
                              <div className="bg-slate-900/70 rounded px-2 py-1 border border-slate-800/70">
                                <span className="text-slate-400">وضعیت گوریل: </span>
                                <span className="text-slate-100">
                                  {readableManifest.stanceLabel}
                                </span>
                              </div>
                              <div className="bg-slate-900/70 rounded px-2 py-1 border border-slate-800/70">
                                <span className="text-slate-400">نحوه اتصال: </span>
                                <span className="text-slate-100">
                                  {readableManifest.anchorLabel}
                                </span>
                              </div>
                            </div>

                            <div className="text-[11px] text-slate-200 leading-relaxed">
                              <span className="text-slate-400">خلاصه ساختار: </span>
                              <span dir="auto">{readableManifest.structuralSummary}</span>
                            </div>

                            {readableManifest.frontViewNotes && (
                              <div className="text-[11px] text-sky-200 bg-sky-500/10 border border-sky-500/20 rounded px-2 py-1">
                                <span className="font-medium text-sky-300">نمای روبرو: </span>
                                <span dir="auto">{readableManifest.frontViewNotes}</span>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 text-[10px]">
                              <span className="text-slate-400">پالت رنگ:</span>
                              {readableManifest.paletteSwatches.map((sw, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-800 text-slate-300"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-sm border border-slate-600 inline-block"
                                    style={{ backgroundColor: sw.color }}
                                  />
                                  <span>{sw.label}</span>
                                </span>
                              ))}
                            </div>

                            <div className="space-y-1">
                              <div className="text-[10px] font-semibold text-slate-300">
                                قطعات سازنده ({readableManifest.parts.length} قطعه):
                              </div>
                              <div className="space-y-1">
                                {readableManifest.parts.map((p, pIdx) => (
                                  <div
                                    key={`${p.partId}_${pIdx}`}
                                    className="rounded bg-slate-900/75 border border-slate-800/80 px-2 py-1.5 text-[11px] space-y-0.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className="w-2.5 h-2.5 rounded-sm border border-slate-600 shrink-0"
                                          style={{ backgroundColor: p.colorHex }}
                                        />
                                        <span dir="auto" className="font-medium text-slate-100">
                                          {p.role}
                                        </span>
                                      </div>
                                      <span className="text-[10px] text-slate-400">
                                        {p.sizeText} · {p.layerLabel}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-sky-300/90">
                                      فرم: {p.shapeLabel}
                                      {p.motionLabel !== 'ثابت' ? ` · حرکت: ${p.motionLabel}` : ''}
                                      {p.symmetric ? ' · متقارن' : ''}
                                      {p.details.length > 0 ? ` · جزئیات: ${p.details.join('، ')}` : ''}
                                    </div>
                                    <div dir="auto" className="text-[10px] text-slate-400">
                                      {p.pixelLayoutPlan}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Version 2: Technical Manifest Metadata & JSON (Exact Current Version) */}
                        {showTechnical && m && (
                          <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              نسخه فنی (Technical Manifest &amp; JSON)
                            </div>
                            <div className="space-y-1 text-[11px] text-slate-400">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-slate-300">
                                  {m.archetype} · {m.perspective} · {m.gorillaStance}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className="w-2.5 h-2.5 rounded-sm border border-slate-700 inline-block"
                                    style={{ backgroundColor: m.palette.primary }}
                                    title={`Primary: ${m.palette.primary}`}
                                  />
                                  <span
                                    className="w-2.5 h-2.5 rounded-sm border border-slate-700 inline-block"
                                    style={{ backgroundColor: m.palette.secondary }}
                                    title={`Secondary: ${m.palette.secondary}`}
                                  />
                                  <span
                                    className="w-2.5 h-2.5 rounded-sm border border-slate-700 inline-block"
                                    style={{ backgroundColor: m.palette.accent }}
                                    title={`Accent: ${m.palette.accent}`}
                                  />
                                </span>
                              </div>
                              {m.partsBlueprint && m.partsBlueprint.length > 0 && (
                                <div className="text-[10px] text-slate-500 font-mono">
                                  Parts:{' '}
                                  {m.partsBlueprint
                                    .map(
                                      (pb) =>
                                        `${pb.partId}[${pb.shapeProfile ?? 'auto'}·${pb.layer}]`
                                    )
                                    .join(', ')}
                                </div>
                              )}
                            </div>

                            {(isOpen || manifestViewMode === 'technical') && (
                              <pre className="text-[11px] font-mono text-emerald-200/90 bg-[#070B12] border border-slate-800 rounded p-2 max-h-56 overflow-auto whitespace-pre-wrap break-words">
                                {JSON.stringify(m, null, 2)}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-400 space-y-1">
                  <div className="italic">No new objects or accessories were added in this step.</div>
                  {character.state.objects.length > 0 && (
                    <div className="text-[11px] text-slate-500">
                      Active stage objects: {character.state.objects.map((o) => o.name).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lastSummary && (
        <div dir="auto" className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
          Applied: {lastSummary}
        </div>
      )}

      {unsupportedNotes.length > 0 && (
        <div dir="auto" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          {unsupportedNotes.join(' · ')}
        </div>
      )}

      {errorMessage && (
        <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
    </section>
  );
}
