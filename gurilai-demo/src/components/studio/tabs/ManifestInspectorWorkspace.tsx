"use client";
import type {
  AssetSpatialManifest,
  AttachmentSocketId,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import { ATTACHMENT_SOCKETS } from '@gurilai/shared-types';
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Code2,
  Edit3,
  Layers,
  Loader2,
  Palette,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { ModelSelector } from '../ModelSelector';
import { translateAssetManifestReadable } from '../manifestReadable';

function stampManifestEdit(
  asset: WorkspaceAssetRecord,
  manifest: AssetSpatialManifest
): WorkspaceAssetRecord {
  return {
    ...asset,
    manifest,
    manifestEdited: true,
    updatedAt: Date.now(),
  };
}

interface ManifestInspectorWorkspaceProps {
  assets: WorkspaceAssetRecord[];
  selectedAssetId: string | null;
  pricing: TokenPricingSettings;
  selectedModel: string;
  defaultServerModel: string;
  onSelectModel: (model: string) => void;
  isProcessing?: boolean;
  onSelectAsset: (id: string) => void;
  onUpdateAsset: (asset: WorkspaceAssetRecord) => void;
  onApproveAsset: (id: string, modelOverride?: string) => void;
  onApproveAssetsBatch?: (ids: string[], modelOverride?: string) => void | Promise<void>;
  onRejectAsset: (id: string) => void;
  onRegenerateAsset: (id: string, prompt?: string, modelOverride?: string) => void;
  onDeleteAsset: (id: string) => void;
}

function resolveInspectorSocket(
  manifest: AssetSpatialManifest,
  category: WorkspaceAssetRecord['category']
): AttachmentSocketId {
  if (manifest.socket && (ATTACHMENT_SOCKETS as readonly string[]).includes(manifest.socket)) {
    return manifest.socket;
  }
  if (manifest.gorillaStance === 'worn_on_neck') return 'neck';
  if (manifest.gorillaStance === 'worn_on_waist') return 'waist';
  if (manifest.gorillaStance === 'worn_on_head') {
    return manifest.archetype === 'sunglasses' ? 'eyes_bridge' : 'head_top';
  }
  if (manifest.gorillaStance === 'mounted_on_back') return 'back_wings';
  if (manifest.gorillaStance === 'worn_on_body') return 'chest_center';
  if (
    manifest.gorillaStance === 'seated_inside' ||
    manifest.gorillaStance === 'straddling' ||
    manifest.gorillaStance === 'seated_at_desk'
  ) {
    return 'scene_seat';
  }
  if (manifest.anchorMode === 'ground' || category === 'background') return 'ground_front';
  return category === 'accessory' ? 'head_top' : 'right_hand_grip';
}

export function ManifestInspectorWorkspace({
  assets,
  selectedAssetId,
  pricing,
  selectedModel,
  defaultServerModel,
  onSelectModel,
  isProcessing = false,
  onSelectAsset,
  onUpdateAsset,
  onApproveAsset,
  onApproveAssetsBatch,
  onRejectAsset: _onRejectAsset,
  onRegenerateAsset,
  onDeleteAsset: _onDeleteAsset,
}: ManifestInspectorWorkspaceProps) {
  const [viewMode, setViewMode] = useState<'readable' | 'json' | 'both'>('both');
  const [expandedParts, setExpandedParts] = useState<Record<string, boolean>>({});
  const [isEditing, setIsEditing] = useState(false);

  const selectedAsset =
    assets.find((a) => a.id === selectedAssetId) || (assets.length > 0 ? assets[0] : null);

  if (!selectedAsset) {
    return (
      <div className="border border-dashed border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
        No asset manifests available to inspect. Create an asset in the Clothing, Objects, Accessories, or Background tabs first.
      </div>
    );
  }

  const manifest = selectedAsset.manifest as AssetSpatialManifest;
  const readable = manifest ? translateAssetManifestReadable(manifest) : null;

  const togglePartExpanded = (partId: string) => {
    setExpandedParts((prev) => ({
      ...prev,
      [partId]: !prev[partId],
    }));
  };

  const handlePaletteChange = (key: keyof AssetSpatialManifest['palette'], newHex: string) => {
    if (!manifest) return;
    const updatedManifest: AssetSpatialManifest = {
      ...manifest,
      palette: {
        ...manifest.palette,
        [key]: newHex,
      },
    };
    onUpdateAsset(stampManifestEdit(selectedAsset, updatedManifest));
  };

  const handleSocketChange = (socket: AttachmentSocketId) => {
    if (!manifest) return;
    const isGround =
      socket === 'ground_front' ||
      socket === 'ground_left' ||
      socket === 'ground_right' ||
      socket === 'scene_foreground';
    const nextAnchor = isGround ? 'ground' : socket === 'scene_seat' ? 'seat' : 'socket';
    const nextStance: AssetSpatialManifest['gorillaStance'] =
      socket === 'neck'
        ? 'worn_on_neck'
        : socket === 'waist'
          ? 'worn_on_waist'
          : socket === 'head_top' || socket === 'eyes_bridge'
            ? 'worn_on_head'
            : socket === 'back_wings'
              ? 'mounted_on_back'
              : socket === 'chest_center'
                ? 'worn_on_body'
                : nextAnchor === 'ground'
                  ? 'standing_beside'
                  : 'standing_holding';
    const nextPhysics: AssetSpatialManifest['physicsMode'] = isGround
      ? 'ground'
      : socket === 'head_top'
        ? 'head_balance'
        : 'attached';
    const updatedManifest: AssetSpatialManifest = {
      ...manifest,
      socket,
      anchorMode: nextAnchor,
      gorillaStance: nextStance,
      physicsMode: nextPhysics,
    };
    onUpdateAsset({
      ...selectedAsset,
      manifest: updatedManifest,
      manifestEdited: true,
      updatedAt: Date.now(),
    });
  };

  const handleDescriptionChange = (newDesc: string) => {
    if (!manifest) return;
    const updatedManifest: AssetSpatialManifest = {
      ...manifest,
      structuralSummary: newDesc,
    };
    onUpdateAsset({
      ...selectedAsset,
      manifest: updatedManifest,
      manifestEdited: true,
      updatedAt: Date.now(),
    });
  };

  const handleFrontViewNotesChange = (newNotes: string) => {
    if (!manifest) return;
    const updatedManifest: AssetSpatialManifest = {
      ...manifest,
      frontViewNotes: newNotes,
    };
    onUpdateAsset({
      ...selectedAsset,
      manifest: updatedManifest,
      manifestEdited: true,
      updatedAt: Date.now(),
    });
  };

  const handlePartLayoutChange = (index: number, newPlan: string) => {
    if (!manifest?.partsBlueprint) return;
    const updatedParts = manifest.partsBlueprint.map((p, idx) =>
      idx === index ? { ...p, pixelLayoutPlan: newPlan } : p
    );
    onUpdateAsset(
      stampManifestEdit(selectedAsset, {
        ...manifest,
        partsBlueprint: updatedParts,
      })
    );
  };

  const resolvedSocket = resolveInspectorSocket(manifest, selectedAsset.category);
  const effectiveModel = selectedModel || selectedAsset.preferredModel || defaultServerModel;
  const pendingAssets = assets.filter((a) => a.approvalStatus === 'pending');

  return (
    <div className="space-y-4">
      {/* Top Asset Selector & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-400">Select Manifest:</label>
          <select
            value={selectedAsset.id}
            onChange={(e) => onSelectAsset(e.target.value)}
            className="bg-[#0B0F17] border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-100 font-semibold focus:border-sky-500 focus:outline-none cursor-pointer"
          >
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.category.toUpperCase()}] {a.name} (v{a.version} - {a.approvalStatus})
              </option>
            ))}
          </select>
        </div>

        {/* View Mode, Model Selector & Approval Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <ModelSelector
            compact
            value={effectiveModel}
            defaultModel={defaultServerModel}
            accent="emerald"
            onChange={(nextModel) => {
              onSelectModel(nextModel);
              onUpdateAsset({
                ...selectedAsset,
                preferredModel: nextModel,
                updatedAt: Date.now(),
              });
            }}
          />

          <div className="inline-flex items-center bg-[#070B12] border border-slate-800 rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('both')}
              className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                viewMode === 'both' ? 'bg-sky-500/20 text-sky-300 font-medium' : 'text-slate-400'
              }`}
            >
              Both
            </button>
            <button
              type="button"
              onClick={() => setViewMode('readable')}
              className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                viewMode === 'readable' ? 'bg-emerald-500/20 text-emerald-300 font-medium' : 'text-slate-400'
              }`}
            >
              Readable
            </button>
            <button
              type="button"
              onClick={() => setViewMode('json')}
              className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                viewMode === 'json' ? 'bg-indigo-500/20 text-indigo-300 font-medium' : 'text-slate-400'
              }`}
            >
              JSON
            </button>
          </div>

          {selectedAsset.approvalStatus !== 'approved' ? (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onApproveAsset(selectedAsset.id, effectiveModel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Synthesizing Pixel Rig...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve &amp; Generate Asset</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onApproveAsset(selectedAsset.id, effectiveModel)}
              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg font-semibold transition-colors cursor-pointer"
              title="Re-synthesize pixel art from your edited manifest"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Re-synthesizing...</span>
                </>
              ) : (
                <span>Re-apply Edited Manifest</span>
              )}
            </button>
          )}

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onRegenerateAsset(selectedAsset.id, undefined, effectiveModel)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 border border-slate-700/80 text-xs rounded-lg transition-colors cursor-pointer"
            title="Regenerate this asset manifest only"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Regenerate Single Asset</span>
          </button>

          {pendingAssets.length >= 2 && onApproveAssetsBatch && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() =>
                void onApproveAssetsBatch(
                  pendingAssets.map((a) => a.id),
                  effectiveModel
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500 hover:bg-sky-400 disabled:bg-sky-500/50 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
              title="Synthesize and attach/place all pending manifests sequentially"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Approve All Pending ({pendingAssets.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Side-by-Side: Original Prompt vs AI Interpretation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#0B111E] border border-slate-800/90 rounded-xl p-3.5">
        <div>
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <span>Original User Prompt</span>
          </div>
          <div dir="auto" className="text-xs text-slate-100 bg-[#070B14] border border-slate-800 rounded-lg p-2.5 min-h-[52px]">
            {selectedAsset.prompt}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-bold text-sky-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" />
            <span>AI Interpretation &amp; Structural Plan</span>
          </div>
          <div dir="auto" className="text-xs text-slate-200 bg-[#070B14] border border-slate-800 rounded-lg p-2.5 min-h-[52px]">
            {selectedAsset.aiInterpretation}
          </div>
        </div>
      </div>

      {/* Item Token Consumption, Cost & Build Duration Breakdown */}
      <ItemUsageBadge usage={selectedAsset.usage} pricing={pricing} />

      {/* Live Color Palette Editor */}
      <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
            <Palette className="w-4 h-4 text-amber-400" />
            <span>Live Color Palette &amp; Material Swatches (Click to customize)</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          {manifest &&
            Object.entries(manifest.palette).map(([role, hex]) => (
              <label
                key={role}
                className="flex items-center gap-2 bg-[#070B14] border border-slate-800 rounded-lg p-1.5 text-xs cursor-pointer hover:border-slate-700 transition-colors"
              >
                <input
                  type="color"
                  value={hex}
                  onChange={(e) =>
                    handlePaletteChange(role as keyof AssetSpatialManifest['palette'], e.target.value)
                  }
                  className="w-5 h-5 rounded border border-slate-700 bg-transparent cursor-pointer p-0"
                />
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400 capitalize truncate">{role}</div>
                  <div className="text-[11px] font-mono text-slate-200 uppercase">{hex}</div>
                </div>
              </label>
            ))}
        </div>
      </div>

      {/* Editable Properties: Socket, Layer, Structural Summary */}
      <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-3.5 space-y-3">
        <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-emerald-400" />
          <span>Editable Rig Attachment &amp; Construction Summary</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-slate-400 block mb-1">Rig Attachment Socket:</label>
            <select
              value={resolvedSocket}
              onChange={(e) => handleSocketChange(e.target.value as AttachmentSocketId)}
              className="w-full bg-[#070B14] border border-slate-800 rounded-lg p-2 text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              {ATTACHMENT_SOCKETS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="text-slate-400 block mb-1">Structural Summary:</label>
            <input
              dir="auto"
              type="text"
              value={manifest.structuralSummary}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-800 rounded-lg p-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="text-slate-400 block mb-1">Front-View Visual Design Notes:</label>
            <input
              dir="auto"
              type="text"
              value={manifest.frontViewNotes ?? ''}
              onChange={(e) => handleFrontViewNotesChange(e.target.value)}
              placeholder="Specify front-facing silhouette, details, lenses, buttons, straps..."
              className="w-full bg-[#070B14] border border-slate-800 rounded-lg p-2 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Parts Breakdown & Technical Blueprint */}
      {(viewMode === 'both' || viewMode === 'readable') && (
        <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-3.5 space-y-3">
          <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <span>Component Breakdown ({manifest.partsBlueprint?.length ?? 1} parts)</span>
          </div>

          <div className="space-y-2">
            {manifest.partsBlueprint?.map((part, idx) => {
              const isExpanded = expandedParts[part.partId] ?? true;
              return (
                <div
                  key={idx}
                  className="bg-[#070B14] border border-slate-800 rounded-lg overflow-hidden text-xs"
                >
                  <button
                    type="button"
                    onClick={() => togglePartExpanded(part.partId)}
                    className="w-full flex items-center justify-between p-2.5 text-left hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 font-semibold text-slate-200">
                      {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      <span>{part.role}</span>
                      <span className="text-[10px] px-1.5 py-0.5 bg-slate-800 rounded text-slate-400 font-mono">
                        {part.partId}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{part.widthTexels}×{part.heightTexels} px</span>
                      <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                        layer: {part.layer}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-3 border-t border-slate-800/80 bg-[#0A0E18] text-slate-300 space-y-2">
                      <input
                        dir="auto"
                        type="text"
                        value={part.pixelLayoutPlan}
                        onChange={(e) => handlePartLayoutChange(idx, e.target.value)}
                        className="w-full bg-[#070B14] border border-slate-800/90 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                        <span>Center: ({part.centerX}, {part.centerY})</span>
                        {part.shapeProfile && <span>Shape: {part.shapeProfile}</span>}
                        {part.colorRole && <span>Color: {part.colorRole}</span>}
                        {part.motionType && <span>Motion: {part.motionType}</span>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Technical JSON View */}
      {(viewMode === 'both' || viewMode === 'json') && (
        <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-3.5 space-y-2">
          <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
            <Code2 className="w-4 h-4 text-indigo-400" />
            <span>Technical Manifest Specification (JSON)</span>
          </div>
          <pre className="text-[11px] font-mono text-indigo-300 bg-[#070B14] border border-slate-800 rounded-lg p-3 overflow-x-auto max-h-[360px]">
            {JSON.stringify(manifest, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
