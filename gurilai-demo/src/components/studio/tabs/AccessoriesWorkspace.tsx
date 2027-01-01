"use client";
import type { HttpAIProvider } from '@gurilai/character-ai';
import { normalizeAssetSpatialManifest } from '@gurilai/character-ai';
import { inferTargetFingerBoneFromText } from '@gurilai/character-assets';
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  AssetSpatialManifest,
  AttachmentSocketId,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import { ATTACHMENT_SOCKETS } from '@gurilai/shared-types';
import {
  CheckCheck,
  Eye,
  Glasses,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { ModelSelector } from '../ModelSelector';
import { extractDomainItemUsage } from '../usageMetrics';

interface AccessoriesWorkspaceProps {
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

const PRESET_ACCESSORY_PROMPTS = [
  'عینک آفتابی خلبانی طلایی با شیشه‌های دودی (Aviator Sunglasses)',
  'دستمال گردن یزدی سنتی با گره ظریف (Yazdi Scarf on Neck)',
  'تاج پادشاهی طلایی جواهرنشان با زمرد (Royal Golden Crown)',
  'هدفون بی‌سیم مشکی دور گوش با نوار نئونی (Wireless Headphones)',
  'ساعت مچی غواصی فلزی با صفحه عقربه‌ای (Dive Watch on Wrist)',
  'بال‌های فرشته پردار سفید بزرگ روی پشت (Large Angel Wings on Back)',
  'کمربند چرمی قهوه‌ای با سگک برنجی (Leather Belt on Waist)',
];

export function AccessoriesWorkspace({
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
}: AccessoriesWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [targetSocket, setTargetSocket] = useState<AttachmentSocketId | 'auto'>('auto');
  const [isPlanning, setIsPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [multiItemNotice, setMultiItemNotice] = useState<string | null>(null);

  const accessoryAssets = assets.filter((a) => a.category === 'accessory');
  const pendingAccessoryAssets = accessoryAssets.filter((a) => a.approvalStatus === 'pending');
  const activeAccessories = character.state.accessories;
  const effectiveModel = selectedModel || defaultServerModel;

  const handlePlanAccessory = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isPlanning) return;

    setIsPlanning(true);
    setError(null);
    setMultiItemNotice(null);

    const taskId = `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const planStart = Date.now();

    try {
      const promptWithSocket =
        targetSocket === 'auto' ? trimmed : `${trimmed} (socket: ${targetSocket})`;
      const res = await aiProvider.planDomain('accessories', {
        taskId,
        prompt: promptWithSocket,
        model: effectiveModel || undefined,
        currentState: {
          role: character.state.role,
          accessories: character.state.accessories,
        },
      });

      const interp = res.interpretation;
      const plannedList = res.plannedManifests ?? [];
      const fallbackAccs = interp.accessoriesToAdd ?? [];
      const count = Math.max(plannedList.length, fallbackAccs.length, 1);
      const baseTs = Date.now();
      const records: WorkspaceAssetRecord[] = [];
      const fallbackSocket: AttachmentSocketId =
        targetSocket === 'auto' ? 'head_top' : targetSocket;

      for (let i = 0; i < count; i++) {
        const planned = plannedList[i];
        const targetAcc = fallbackAccs[i] || {
          name: planned?.name || (i === 0 ? trimmed.slice(0, 40) : `Accessory ${i + 1}`),
          description: trimmed,
          socket: (planned?.socket as AttachmentSocketId) || fallbackSocket,
          primaryColor: '#F59E0B',
        };

        const plannedManifest = planned?.manifest;
        const resolvedSocket: AttachmentSocketId =
          targetSocket === 'auto' ? targetAcc.socket : targetSocket;
        const isGroundSocket =
          resolvedSocket === 'ground_front' ||
          resolvedSocket === 'ground_left' ||
          resolvedSocket === 'ground_right' ||
          resolvedSocket === 'scene_foreground';
        const manifest = (
          plannedManifest
            ? targetSocket !== 'auto' && plannedManifest.socket !== targetSocket
              ? {
                  ...plannedManifest,
                  socket: targetSocket,
                  anchorMode: isGroundSocket ? 'ground' : 'socket',
                  physicsMode: isGroundSocket ? 'ground' : plannedManifest.physicsMode,
                }
              : plannedManifest
            : normalizeAssetSpatialManifest(
                {
                  itemName: targetAcc.name,
                  structuralSummary: targetAcc.description,
                  anchorMode: isGroundSocket ? 'ground' : 'socket',
                  socket: resolvedSocket,
                  physicsMode: isGroundSocket ? 'ground' : 'attached',
                  palette: {
                    primary: targetAcc.primaryColor || '#F59E0B',
                    secondary: '#F8FAFC',
                    accent: '#FACC15',
                    metal: '#94A3B8',
                    glass: '#7DD3FC',
                    dark: '#1E293B',
                    glow: '#FEF08A',
                  },
                },
                {
                  name: targetAcc.name,
                  description: targetAcc.description,
                  socket: resolvedSocket,
                  physicsMode: isGroundSocket ? 'ground' : 'attached',
                  primaryColor: targetAcc.primaryColor,
                }
              )
        ) as AssetSpatialManifest;

        const usage = extractDomainItemUsage(
          res.usageSummary,
          planned?.usageSummary,
          plannedList.length || count,
          Date.now() - planStart
        );

        records.push({
          id: `acc_${baseTs}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          category: 'accessory',
          name: manifest.itemName || targetAcc.name,
          prompt: trimmed,
          preferredModel: effectiveModel || undefined,
          aiInterpretation:
            interp.intentSummary || manifest.structuralSummary || `Interpreted accessory: ${targetAcc.name}`,
          manifest,
          manifestSource: planned?.manifestSource,
          manifestDiagnostic: planned?.manifestDiagnostic,
          usage,
          approvalStatus: 'pending', // Manifest first: must be inspected and approved before attaching
          version: 1,
          versionsHistory: [],
          validationErrors: [],
          createdAt: baseTs + i,
          updatedAt: baseTs + i,
        });
      }

      for (let i = records.length - 1; i >= 0; i--) {
        onAddOrUpdateAsset(records[i]);
      }

      if (records.length === 1) {
        onSelectForInspection(records[0].id);
      } else if (records.length > 1) {
        setMultiItemNotice(
          `Created ${records.length} ordered accessory manifests (${records.map((r) => r.name).join(' → ')}). Click "Approve & Attach All" below to attach them together.`
        );
      }
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Accessory manifest planning failed.');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleApproveAllPending = async () => {
    if (pendingAccessoryAssets.length === 0 || isBatchProcessing) return;
    const ids = pendingAccessoryAssets.map((a) => a.id);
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
          <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400">
            <Glasses className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Accessories Workspace</h2>
            <p className="text-xs text-slate-400">
              Wearable items mapped to exact rig bones (head, neck, wrists, waist, back wings)
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-400">
          Equipped on character: <span className="text-slate-100 font-semibold">{activeAccessories.length}</span>
        </div>
      </div>

      {/* Preset Suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_ACCESSORY_PROMPTS.map((p, idx) => (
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

      {/* Input Form with Socket & Model Selectors */}
      <form onSubmit={handlePlanAccessory} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            dir="auto"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe accessory (e.g. عینک دودی خلبانی، یا تاج طلا)..."
            className="flex-1 bg-[#0B0F17] border border-slate-700/80 focus:border-amber-500 focus:outline-none rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />

          <select
            value={targetSocket}
            onChange={(e) => setTargetSocket(e.target.value as AttachmentSocketId | 'auto')}
            className="bg-[#0B0F17] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none cursor-pointer"
          >
            <option value="auto">Socket: Auto-detect</option>
            {ATTACHMENT_SOCKETS.map((s) => (
              <option key={s} value={s}>
                Socket: {s}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={isPlanning || !prompt.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {isPlanning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Planning</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Create Accessory Manifest</span>
              </>
            )}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <ModelSelector
            value={selectedModel}
            onChange={onSelectModel}
            defaultModel={defaultServerModel}
            accent="amber"
            compact
          />
        </div>
      </form>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
          {error}
        </div>
      )}

      {multiItemNotice && (
        <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
          {multiItemNotice}
        </div>
      )}

      {/* Accessory Asset List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Accessory Manifests ({accessoryAssets.length})
          </h3>
          {pendingAccessoryAssets.length >= 2 && (
            <button
              type="button"
              disabled={isBatchProcessing}
              onClick={() => void handleApproveAllPending()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
            >
              {isBatchProcessing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Attaching All...</span>
                </>
              ) : (
                <>
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Approve &amp; Attach All ({pendingAccessoryAssets.length})</span>
                </>
              )}
            </button>
          )}
        </div>

        {accessoryAssets.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500">
            No accessory manifests created yet. Choose a preset or describe an accessory above.
          </div>
        ) : (
          <div className="grid gap-2.5">
            {accessoryAssets.map((asset) => {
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
                        className="p-1.5 text-slate-400 hover:text-amber-300 bg-slate-800 hover:bg-slate-700 rounded transition-colors cursor-pointer"
                        title="Regenerate this accessory only"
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
                          Approve &amp; Attach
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
                    {(() => {
                      const fingerBone = inferTargetFingerBoneFromText(
                        `${asset.name} ${asset.prompt} ${m.structuralSummary ?? ''}`
                      );
                      return fingerBone ? (
                        <span className="px-1.5 py-0.5 bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 rounded">
                          Bone: {fingerBone}
                        </span>
                      ) : null;
                    })()}
                    <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                      Stance: {m.gorillaStance}
                    </span>
                    <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                      Parts: {m.partsBlueprint?.length ?? 1} components
                    </span>
                    {asset.manifestSource && (
                      <span
                        className={`px-1.5 py-0.5 border rounded ${
                          asset.manifestSource === 'ai'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        }`}
                      >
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
