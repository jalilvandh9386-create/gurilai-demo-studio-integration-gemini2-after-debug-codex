"use client";
import type { HttpAIProvider } from '@gurilai/character-ai';
import { normalizeAssetSpatialManifest } from '@gurilai/character-ai';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  AssetSpatialManifest,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import {
  Eye,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { ModelSelector } from '../ModelSelector';
import { extractDomainItemUsage } from '../usageMetrics';

interface BackgroundWorkspaceProps {
  character: GurilaiCharacterHandle;
  aiProvider: HttpAIProvider;
  assets: WorkspaceAssetRecord[];
  pricing: TokenPricingSettings;
  selectedModel: string;
  defaultServerModel: string;
  onSelectModel: (model: string) => void;
  onAddOrUpdateAsset: (asset: WorkspaceAssetRecord) => void;
  onRemoveAsset: (id: string) => void;
  onApproveAsset: (id: string, modelOverride?: string) => void;
  onRejectAsset: (id: string) => void;
  onRegenerateAsset: (id: string, prompt?: string, modelOverride?: string) => void;
  onSelectForInspection: (id: string) => void;
}

const PRESET_BACKGROUND_PROMPTS = [
  'جنگل شبانه جادویی با ماه کامل، ستاره‌ها و درختان پیکسلی (Enchanted Night Forest)',
  'شهر سایبرپانک نئونی در شب بارانی با ساختمان‌های نورانی بنفش و آبی (Cyberpunk Neon City)',
  'استادیوم فوتبال پر تماشاگر با نورافکن‌های درخشان و چمن سبز (Floodlit Football Stadium)',
  'آزمایشگاه علمی-تخیلی آینده‌نگر با نمایشگرهای هولوگرافیک (Futuristic Sci-Fi Lab)',
  'کوچه قدیمی آجری با فانوس‌های گرم و سنگفرش پیکسلی (Warm Cobblestone Alley)',
];

export function BackgroundWorkspace({
  character,
  aiProvider,
  assets,
  pricing,
  selectedModel,
  defaultServerModel,
  onSelectModel,
  onAddOrUpdateAsset,
  onRemoveAsset,
  onApproveAsset,
  onRejectAsset: _onRejectAsset,
  onRegenerateAsset,
  onSelectForInspection,
}: BackgroundWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [isPlanning, setIsPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bgAssets = assets.filter((a) => a.category === 'background');
  const activeScene = character.state.scene;
  const effectiveModel = selectedModel || defaultServerModel;

  const handlePlanBackground = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isPlanning) return;

    setIsPlanning(true);
    setError(null);

    const taskId = `bg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const planStart = Date.now();

    try {
      const res = await aiProvider.planDomain('background', {
        taskId,
        prompt: trimmed,
        model: effectiveModel || undefined,
        currentState: {
          role: character.state.role,
          scene: character.state.scene,
        },
      });

      const interp = res.interpretation;
      const sc = interp.sceneSpec || {
        name: trimmed.slice(0, 48),
        description: trimmed,
        mood: 'custom' as const,
        foregroundOverlayKind: 'none' as const,
        palette: {
          skyTop: '#0F172A',
          skyBottom: '#1E293B',
          midground: '#334155',
          ground: '#1F2937',
          accent: '#38BDF8',
        },
      };

      const planned = res.plannedManifests?.[0];
      const manifest: AssetSpatialManifest = (planned?.manifest ??
        normalizeAssetSpatialManifest(
          {
            itemName: sc.name,
            archetype: 'custom_structured',
            perspective: 'front_facing_symmetric',
            anchorMode: 'ground',
            socket: 'ground_front',
            physicsMode: 'ground',
            gorillaStance: 'standing_beside',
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
          {
            name: sc.name,
            category: 'environment',
            description: sc.description,
            socket: 'ground_front',
            physicsMode: 'ground',
            primaryColor: sc.palette.midground,
            secondaryColor: sc.palette.ground,
          }
        )) as AssetSpatialManifest;

      const usage = extractDomainItemUsage(
        res.usageSummary,
        planned?.usageSummary,
        1,
        Date.now() - planStart
      );

      const record: WorkspaceAssetRecord = {
        id: `bg_${Date.now()}`,
        category: 'background',
        name: manifest.itemName || sc.name,
        prompt: trimmed,
        preferredModel: effectiveModel || undefined,
        aiInterpretation: interp.intentSummary || sc.description || `Interpreted background: ${sc.name}`,
        manifest,
        manifestSource: planned?.manifestSource ?? 'ai',
        manifestDiagnostic: planned?.manifestDiagnostic,
        sceneMeta: {
          mood: sc.mood,
          palette: sc.palette,
        },
        usage,
        approvalStatus: 'pending',
        version: 1,
        versionsHistory: [],
        validationErrors: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      onAddOrUpdateAsset(record);
      onSelectForInspection(record.id);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Background manifest planning failed.');
    } finally {
      setIsPlanning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-violet-500/10 border border-violet-500/30 rounded-lg text-violet-400">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Pixel Background Workspace</h2>
            <p className="text-xs text-slate-400">
              Multi-layer AI pixel-art scenery (sky, distant horizon, structures, floor &amp; foreground)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeScene && (
            <>
              <div className="text-xs px-2.5 py-1 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 rounded-md max-w-[180px] truncate">
                Active: {activeScene.name}
              </div>
              <button
                type="button"
                onClick={() => character.setScene(null)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/80 rounded-md cursor-pointer"
                title="Clear active background"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Clear Scene</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Preset Suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_BACKGROUND_PROMPTS.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setPrompt(p)}
            className="text-[11px] px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded-md text-slate-300 transition-colors cursor-pointer"
          >
            {p.split('(')[0].trim()}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form onSubmit={handlePlanBackground} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            dir="auto"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe pixel background & details (e.g. شهر شبانه سایبرپانک با تابلو نئون و بارون پیکسلی)..."
            className="flex-1 bg-[#0B0F17] border border-slate-700/80 focus:border-violet-500 focus:outline-none rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <ModelSelector
            value={selectedModel}
            onChange={onSelectModel}
            defaultModel={defaultServerModel}
            accent="violet"
          />
          <button
            type="submit"
            disabled={isPlanning || !prompt.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-violet-500 hover:bg-violet-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {isPlanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Planning Scene</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Create Manifest</span>
              </>
            )}
          </button>
        </div>
        <p className="text-[11px] text-slate-400">
          * Scene layers are planned first for inspection, then synthesized live in layered pixel art behind Gurilai.
        </p>
      </form>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
          {error}
        </div>
      )}

      {/* Background Manifests List */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Background Manifests ({bgAssets.length})
        </h3>

        {bgAssets.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500">
            No background manifests created yet. Describe any environment or pixel scene above to plan &amp; build it live.
          </div>
        ) : (
          <div className="grid gap-2.5">
            {bgAssets.map((asset) => {
              const m = asset.manifest as AssetSpatialManifest;
              const pal = asset.sceneMeta?.palette;
              return (
                <div
                  key={asset.id}
                  className="bg-[#0B111E] border border-slate-800/90 hover:border-slate-700 rounded-lg p-3 space-y-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                        <span className="truncate">{asset.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 bg-slate-800 rounded text-slate-400">
                          v{asset.version}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded ${
                            asset.approvalStatus === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : asset.approvalStatus === 'rejected'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {asset.approvalStatus}
                        </span>
                      </div>
                      <div dir="auto" className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                        {asset.prompt}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectForInspection(asset.id)}
                        className="p-1.5 text-slate-400 hover:text-slate-100 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                        title="Inspect Manifest"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRegenerateAsset(asset.id, undefined, effectiveModel || undefined)}
                        className="p-1.5 text-slate-400 hover:text-violet-300 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                        title="Regenerate this background only"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onApproveAsset(asset.id, effectiveModel || undefined)}
                        className="px-2.5 py-1 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded transition-colors cursor-pointer"
                      >
                        {asset.approvalStatus === 'approved' ? 'Re-apply Scene' : 'Approve & Apply'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveAsset(asset.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Scene Palette & Layer Blueprint */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 border-t border-slate-800/80 pt-2">
                    {pal && (
                      <div className="flex items-center gap-1 mr-1">
                        {[pal.skyTop, pal.skyBottom, pal.midground, pal.ground, pal.accent].map((hex, i) => (
                          <span
                            key={i}
                            className="w-3 h-3 rounded-sm border border-slate-700"
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                    )}
                    {m.partsBlueprint?.map((p, idx) => (
                      <span key={idx} className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                        {p.role} ({p.widthTexels}×{p.heightTexels}px)
                      </span>
                    ))}
                  </div>

                  <ItemUsageBadge usage={asset.usage} pricing={pricing} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
