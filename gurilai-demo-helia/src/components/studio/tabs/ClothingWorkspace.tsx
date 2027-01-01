"use client";
import type { HttpAIProvider } from '@gurilai/character-ai';
import { normalizeAssetSpatialManifest } from '@gurilai/character-ai';
import { extractClothingDetailsFromText } from '@gurilai/character-assets';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  AssetSpatialManifest,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import {
  Eye,
  Loader2,
  RefreshCw,
  Shirt,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { ModelSelector } from '../ModelSelector';
import { extractDomainItemUsage } from '../usageMetrics';

interface ClothingWorkspaceProps {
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

const PRESET_CLOTHING_PROMPTS = [
  'کت و شلوار رسمی مشکی با پیراهن سفید و کراوات سرخ (Formal Black Suit)',
  'لباس فضانوردی آینده‌نگر با جزئیات نقره‌ای و آبی (Futuristic Astronaut Suit)',
  'لباس ورزشی بسکتبال قرمز و طلایی با شلوارک (Sports Uniform)',
  'پالتوی زمستانی خزدار ضخیم با الگوهای هندسی (Detailed Winter Coat)',
  'زره شوالیه سلطنتی با نقاب و محافظ شانه (Royal Knight Armor)',
];

export function ClothingWorkspace({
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
}: ClothingWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [isPlanning, setIsPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clothingAssets = assets.filter((a) => a.category === 'clothing');
  const activeOutfit = character.state.outfit;
  const effectiveModel = selectedModel || defaultServerModel;

  const handlePlanClothing = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isPlanning) return;

    setIsPlanning(true);
    setError(null);

    const taskId = `clothing_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const planStart = Date.now();

    try {
      const res = await aiProvider.planDomain('clothing', {
        taskId,
        prompt: trimmed,
        model: effectiveModel || undefined,
        currentState: {
          role: character.state.role,
          outfit: character.state.outfit,
        },
      });

      const interp = res.interpretation;
      const spec = interp.outfitSpec || {
        name: 'Custom Tailored Clothing',
        description: trimmed,
        primaryColor: '#1E293B',
        secondaryColor: '#F8FAFC',
        accentColor: '#F59E0B',
        styleTag: 'formal_suit',
        topStyle: 'full' as const,
        bottomStyle: 'pants' as const,
        footwearColor: undefined as string | undefined,
      };

      const topStyle = spec.topStyle || 'full';
      const bottomStyle = spec.bottomStyle || 'pants';
      const planned = res.plannedManifests?.[0];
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
          {
            name: spec.name,
            category: 'outfit',
            description: spec.description,
            socket: 'chest_center',
            physicsMode: 'attached',
            primaryColor: spec.primaryColor,
            secondaryColor: spec.secondaryColor,
          }
        )) as AssetSpatialManifest;

      const usage = extractDomainItemUsage(
        res.usageSummary,
        planned?.usageSummary,
        1,
        Date.now() - planStart
      );

      const record: WorkspaceAssetRecord = {
        id: `clothing_${Date.now()}`,
        category: 'clothing',
        name: manifest.itemName || spec.name,
        prompt: trimmed,
        preferredModel: effectiveModel || undefined,
        aiInterpretation: interp.intentSummary || `Interpreted clothing: ${spec.name}`,
        manifest,
        manifestSource: planned?.manifestSource ?? 'ai',
        manifestDiagnostic: planned?.manifestDiagnostic,
        outfitMeta: {
          styleTag: spec.styleTag || 'custom',
          topStyle,
          bottomStyle,
          footwearColor: spec.footwearColor,
        },
        usage,
        approvalStatus: 'pending', // Manifest-first: user must inspect and approve before construction!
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
      setError(err instanceof Error ? err.message : 'Clothing manifest planning failed.');
    } finally {
      setIsPlanning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Concept */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 border border-sky-500/30 rounded-lg text-sky-400">
            <Shirt className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Clothing Workspace</h2>
            <p className="text-xs text-slate-400">
              Rig-compatible multi-layer garments (torso, sleeves, legs, footwear) without flattening character
            </p>
          </div>
        </div>
        {activeOutfit && (
          <div className="text-xs px-2.5 py-1 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 rounded-full">
            Active: {activeOutfit.name}
          </div>
        )}
      </div>

      {/* Preset Suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_CLOTHING_PROMPTS.map((p, idx) => (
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
      <form onSubmit={handlePlanClothing} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            dir="auto"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe clothing (e.g. کت و شلوار مجلسی سیاه با جلیقه نقره‌ای)..."
            className="flex-1 bg-[#0B0F17] border border-slate-700/80 focus:border-sky-500 focus:outline-none rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <ModelSelector
            value={selectedModel}
            onChange={onSelectModel}
            defaultModel={defaultServerModel}
            accent="sky"
          />
          <button
            type="submit"
            disabled={isPlanning || !prompt.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {isPlanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Planning Manifest</span>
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
          * Manifest is synthesized first for inspection and approval before pixel generation starts.
        </p>
      </form>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
          {error}
        </div>
      )}

      {/* Clothing Asset List */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Clothing Manifests ({clothingAssets.length})
        </h3>

        {clothingAssets.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500">
            No clothing manifests created yet. Enter a prompt above to generate your first garment manifest.
          </div>
        ) : (
          <div className="grid gap-2.5">
            {clothingAssets.map((asset) => {
              const m = asset.manifest as AssetSpatialManifest;
              return (
                <div
                  key={asset.id}
                  className="bg-[#0B111E] border border-slate-800/90 hover:border-slate-700 rounded-lg p-3 space-y-2 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                        <span>{asset.name}</span>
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
                      <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{asset.prompt}</div>
                    </div>

                    <div className="flex items-center gap-1.5">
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
                        className="p-1.5 text-slate-400 hover:text-sky-300 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                        title="Regenerate this clothing item only"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>

                      {asset.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => onApproveAsset(asset.id, effectiveModel || undefined)}
                          className="px-2.5 py-1 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded transition-colors cursor-pointer"
                        >
                          Approve &amp; Wear
                        </button>
                      )}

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

                  {/* Components blueprint preview */}
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400 border-t border-slate-800/80 pt-2">
                    {m.partsBlueprint?.map((p, idx) => (
                      <span key={idx} className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                        {p.role} ({p.widthTexels}×{p.heightTexels}px)
                      </span>
                    ))}
                    {(() => {
                      const extracted = extractClothingDetailsFromText(
                        `${asset.name} ${m.structuralSummary || ''} ${m.frontViewNotes || ''} ${asset.prompt}`
                      );
                      return (
                        <>
                          {extracted.pattern && (
                            <span className="px-1.5 py-0.5 bg-sky-500/15 border border-sky-500/30 text-sky-300 rounded">
                              Pattern: {extracted.pattern}
                            </span>
                          )}
                          {extracted.details.slice(0, 5).map((detail) => (
                            <span
                              key={detail}
                              className="px-1.5 py-0.5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 rounded"
                            >
                              {detail.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </>
                      );
                    })()}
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
