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
  CheckCheck,
  Eye,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { ModelSelector } from '../ModelSelector';
import { extractDomainItemUsage } from '../usageMetrics';

interface ObjectsWorkspaceProps {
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
  onApproveAssetsBatch?: (ids: string[], modelOverride?: string) => void | Promise<void>;
  isBatchProcessing?: boolean;
  onRejectAsset: (id: string) => void;
  onRegenerateAsset: (id: string, prompt?: string, modelOverride?: string) => void;
  onSelectForInspection: (id: string) => void;
}

const PRESET_OBJECT_PROMPTS = [
  'کامیون بنز نارنجی با نشان ستاره و جلوپنجره کروم (Orange Mercedes Truck)',
  'موتورسیکلت کلاسیک با اگزوز کروم و فرمان عریض (Classic Motorcycle)',
  'لپ‌تاپ باز با مانیتور درخشان و کیبورد (Open Laptop on Desk)',
  'موز زرد رسیده با پوست کنده شده (Ripe Banana)',
  'توپ فوتبال چرمی سفید و سیاه با طرح کلاسیک (Soccer Ball)',
  'تفنگ پلیس با لوله فلزی و مگسک نشانه (Police Pistol)',
  'گیتار آکوستیک چوبی قهوه‌ای با سیم‌های براق (Acoustic Guitar)',
];

export function ObjectsWorkspace({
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
  onApproveAssetsBatch,
  isBatchProcessing = false,
  onRejectAsset: _onRejectAsset,
  onRegenerateAsset,
  onSelectForInspection,
}: ObjectsWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [isPlanning, setIsPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [multiItemNotice, setMultiItemNotice] = useState<string | null>(null);

  const objectAssets = assets.filter((a) => a.category === 'object');
  const pendingObjectAssets = objectAssets.filter((a) => a.approvalStatus === 'pending');
  const activeObjects = character.state.objects;
  const effectiveModel = selectedModel || defaultServerModel;

  const handlePlanObject = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isPlanning) return;

    setIsPlanning(true);
    setError(null);
    setMultiItemNotice(null);

    const taskId = `object_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const planStart = Date.now();

    try {
      const res = await aiProvider.planDomain('objects', {
        taskId,
        prompt: trimmed,
        model: effectiveModel || undefined,
        currentState: {
          role: character.state.role,
          objects: character.state.objects,
        },
      });

      const interp = res.interpretation;
      const plannedList = res.plannedManifests ?? [];
      const fallbackObjs = interp.objectsToAdd ?? [];
      const count = Math.max(plannedList.length, fallbackObjs.length, 1);
      const baseTs = Date.now();
      const records: WorkspaceAssetRecord[] = [];

      for (let i = 0; i < count; i++) {
        const planned = plannedList[i];
        const targetObj = fallbackObjs[i] || {
          name: planned?.name || (i === 0 ? trimmed.slice(0, 40) : `Object ${i + 1}`),
          description: trimmed,
          socket: planned?.socket || 'ground_front',
          physicsMode: planned?.physicsMode || 'ground',
          primaryColor: '#DC2626',
          secondaryColor: '#F8FAFC',
        };

        const manifest = (planned?.manifest ??
          normalizeAssetSpatialManifest(
            {
              itemName: targetObj.name,
              structuralSummary: targetObj.description,
              anchorMode: targetObj.physicsMode === 'ground' ? 'ground' : 'socket',
              socket: targetObj.socket,
              physicsMode: targetObj.physicsMode,
              palette: {
                primary: targetObj.primaryColor || '#DC2626',
                secondary: targetObj.secondaryColor || '#F8FAFC',
                accent: '#FACC15',
                metal: '#94A3B8',
                glass: '#7DD3FC',
                dark: '#1E293B',
                glow: '#FEF08A',
              },
            },
            {
              name: targetObj.name,
              socket: targetObj.socket,
              physicsMode: targetObj.physicsMode,
              primaryColor: targetObj.primaryColor,
              secondaryColor: targetObj.secondaryColor,
            }
          )) as AssetSpatialManifest;

        const usage = extractDomainItemUsage(
          res.usageSummary,
          planned?.usageSummary,
          plannedList.length || count,
          Date.now() - planStart
        );

        records.push({
          id: `obj_${baseTs}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          category: 'object',
          name: manifest.itemName || targetObj.name,
          prompt: trimmed,
          preferredModel: effectiveModel || undefined,
          aiInterpretation:
            interp.intentSummary || manifest.structuralSummary || `Interpreted object: ${targetObj.name}`,
          manifest,
          manifestSource: planned?.manifestSource,
          manifestDiagnostic: planned?.manifestDiagnostic,
          usage,
          approvalStatus: 'pending', // Manifest first: must be inspected and approved before rendering
          version: 1,
          versionsHistory: [],
          validationErrors: [],
          createdAt: baseTs + i,
          updatedAt: baseTs + i,
        });
      }

      // Insert in reverse so addOrUpdateAsset (which prepends) preserves requested order top-to-bottom
      for (let i = records.length - 1; i >= 0; i--) {
        onAddOrUpdateAsset(records[i]);
      }

      if (records.length === 1) {
        onSelectForInspection(records[0].id);
      } else if (records.length > 1) {
        setMultiItemNotice(
          `Created ${records.length} ordered object manifests (${records.map((r) => r.name).join(' → ')}). Click "Approve & Construct All" below to build them together.`
        );
      }
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Object manifest planning failed.');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleApproveAllPending = async () => {
    if (pendingObjectAssets.length === 0 || isBatchProcessing) return;
    const ids = pendingObjectAssets.map((a) => a.id);
    if (onApproveAssetsBatch) {
      await onApproveAssetsBatch(ids, effectiveModel || undefined);
      setMultiItemNotice(null);
      return;
    }
    for (const id of ids) {
      await Promise.resolve(onApproveAsset(id, effectiveModel || undefined));
    }
    setMultiItemNotice(null);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Objects Workspace</h2>
            <p className="text-xs text-slate-400">
              Independent multi-component props, vehicles, tools &amp; instruments with hierarchical decomposition
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-400">
          Equipped in scene: <span className="text-slate-100 font-semibold">{activeObjects.length}</span>
        </div>
      </div>

      {/* Preset Suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_OBJECT_PROMPTS.map((p, idx) => (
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
      <form onSubmit={handlePlanObject} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            dir="auto"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe object (e.g. کامیون بنز نارنجی، یا گیتار آکوستیک)..."
            className="flex-1 bg-[#0B0F17] border border-slate-700/80 focus:border-emerald-500 focus:outline-none rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <ModelSelector
            value={selectedModel}
            onChange={onSelectModel}
            defaultModel={defaultServerModel}
            accent="emerald"
          />
          <button
            type="submit"
            disabled={isPlanning || !prompt.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {isPlanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Decomposing</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Create Object Manifest</span>
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
          {error}
        </div>
      )}

      {multiItemNotice && (
        <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
          {multiItemNotice}
        </div>
      )}

      {/* Object Asset List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Object Manifests ({objectAssets.length})
          </h3>
          {pendingObjectAssets.length >= 2 && (
            <button
              type="button"
              disabled={isBatchProcessing}
              onClick={() => void handleApproveAllPending()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
            >
              {isBatchProcessing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Constructing All...</span>
                </>
              ) : (
                <>
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Approve &amp; Construct All ({pendingObjectAssets.length})</span>
                </>
              )}
            </button>
          )}
        </div>

        {objectAssets.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500">
            No independent object manifests yet. Choose a preset or describe an object above.
          </div>
        ) : (
          <div className="grid gap-2.5">
            {objectAssets.map((asset) => {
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
                        className="p-1.5 text-slate-400 hover:text-emerald-300 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                        title="Regenerate this object only"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>

                      {asset.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          disabled={isBatchProcessing}
                          onClick={() => onApproveAsset(asset.id, effectiveModel || undefined)}
                          className="px-2.5 py-1 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-slate-950 rounded transition-colors cursor-pointer"
                        >
                          Approve &amp; Construct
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

                  <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400 border-t border-slate-800/80 pt-2">
                    <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                      Archetype: {m.archetype}
                    </span>
                    <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                      Socket: {m.socket ?? m.anchorMode}
                    </span>
                    <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                      Parts: {m.partsBlueprint?.length ?? 1} components
                    </span>
                    {asset.manifestSource && (
                      <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded uppercase">
                        Plan: {asset.manifestSource}
                      </span>
                    )}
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
