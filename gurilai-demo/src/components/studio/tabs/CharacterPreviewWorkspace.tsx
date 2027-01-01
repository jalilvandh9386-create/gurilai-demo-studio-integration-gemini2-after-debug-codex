"use client";
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  MotionHistoryRecord,
  StudioTabId,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import {
  Clock,
  Coins,
  Cpu,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Package,
  Shirt,
  Sparkles,
} from 'lucide-react';
import { CharacterViewport } from '../CharacterViewport';
import { ItemUsageBadge } from '../ItemUsageBadge';
import { LiveVFXGeneratorBar } from '../LiveVFXGeneratorBar';
import {
  calculateAssetCostUsd,
  formatCostUsd,
  formatDurationMs,
} from '../usageMetrics';

interface CharacterPreviewWorkspaceProps {
  character: GurilaiCharacterHandle;
  assets: WorkspaceAssetRecord[];
  motionHistory: MotionHistoryRecord[];
  pricing: TokenPricingSettings;
  selectedModel: string;
  defaultServerModel: string;
  onSelectModel: (model: string) => void;
  authToken?: string;
  onNavigateTab: (tab: StudioTabId) => void;
  onSelectForInspection: (id: string) => void;
}

export function CharacterPreviewWorkspace({
  character,
  assets,
  motionHistory,
  pricing,
  selectedModel,
  defaultServerModel,
  onSelectModel,
  authToken,
  onNavigateTab,
  onSelectForInspection: _onSelectForInspection,
}: CharacterPreviewWorkspaceProps) {
  const { state } = character;

  const findAsset = (id: string, category: WorkspaceAssetRecord['category'], name: string) =>
    assets.find((a) => a.id === id) ??
    assets.find((a) => a.category === category && a.name === name);

  const activeOutfitAsset = state.outfit
    ? findAsset(state.outfit.id, 'clothing', state.outfit.name)
    : undefined;
  const activeBgAsset = state.scene
    ? findAsset(state.scene.id, 'background', state.scene.name)
    : undefined;

  const trackedUsages = [
    ...assets.map((a) => a.usage),
    ...motionHistory.map((m) => m.usage),
  ].filter(Boolean);
  const totalTokens = trackedUsages.reduce((acc, u) => acc + (u?.totalTokens ?? 0), 0);
  const totalDurationMs = trackedUsages.reduce((acc, u) => acc + (u?.totalDurationMs ?? 0), 0);
  const totalCostUsd = trackedUsages.reduce(
    (acc, u) => acc + (calculateAssetCostUsd(u, pricing) ?? 0),
    0
  );

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Viewport */}
      <div className="flex-1 min-h-[460px]">
        <CharacterViewport character={character} />
      </div>

      {/* Always-accessible Live Custom VFX Generator */}
      <LiveVFXGeneratorBar
        character={character}
        selectedModel={selectedModel}
        defaultServerModel={defaultServerModel}
        onSelectModel={onSelectModel}
        authToken={authToken}
      />

      {/* Active Equipment & Rig Layers Summary Strip */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <Layers className="w-4 h-4 text-sky-400" />
            <span>Currently Active Character Layers &amp; Equipped Items</span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono">
            {totalTokens > 0 && (
              <div className="flex items-center gap-2 text-slate-300 bg-[#0B111E] border border-slate-800 rounded-md px-2 py-0.5">
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Cpu className="w-3 h-3 text-sky-400" />
                  {totalTokens.toLocaleString()} tok
                </span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <Clock className="w-3 h-3 text-emerald-400" />
                  {formatDurationMs(totalDurationMs)}
                </span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Coins className="w-3 h-3 text-amber-400" />
                  {formatCostUsd(totalCostUsd)}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => character.reset()}
              className="text-[11px] font-sans text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Reset All
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {/* Active Clothing */}
          <div className="bg-[#0B111E] border border-slate-800 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Shirt className="w-3.5 h-3.5 text-sky-400" />
                <span>Clothing</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('clothing')}
                className="text-sky-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Edit</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </div>
            {state.outfit ? (
              <div className="space-y-1.5">
                <div className="text-slate-200 font-medium truncate">
                  {state.outfit.name} ({state.outfit.styleTag})
                </div>
                <ItemUsageBadge usage={activeOutfitAsset?.usage} pricing={pricing} compact />
              </div>
            ) : (
              <div className="text-slate-500 italic">No custom clothing equipped</div>
            )}
          </div>

          {/* Active Accessories */}
          <div className="bg-[#0B111E] border border-slate-800 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Accessories ({state.accessories.length})</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('accessories')}
                className="text-amber-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Add</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </div>
            {state.accessories.length > 0 ? (
              <div className="space-y-1.5">
                {state.accessories.map((a) => {
                  const matched = findAsset(a.id, 'accessory', a.name);
                  return (
                    <div key={a.id} className="space-y-1">
                      <div className="text-[11px] text-slate-200 truncate">
                        {a.name} <span className="text-slate-500">({a.socket})</span>
                      </div>
                      <ItemUsageBadge usage={matched?.usage} pricing={pricing} compact />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-slate-500 italic">No accessories equipped</div>
            )}
          </div>

          {/* Active Objects */}
          <div className="bg-[#0B111E] border border-slate-800 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-emerald-400" />
                <span>Props &amp; Vehicles ({state.objects.length})</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('objects')}
                className="text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Add</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </div>
            {state.objects.length > 0 ? (
              <div className="space-y-1.5">
                {state.objects.map((o) => {
                  const matched = findAsset(o.id, 'object', o.name);
                  return (
                    <div key={o.id} className="space-y-1">
                      <div className="text-[11px] text-slate-200 truncate">
                        {o.name} <span className="text-slate-500">({o.socket})</span>
                      </div>
                      <ItemUsageBadge usage={matched?.usage} pricing={pricing} compact />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-slate-500 italic">No objects in scene</div>
            )}
          </div>

          {/* Active Background */}
          <div className="bg-[#0B111E] border border-slate-800 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-violet-400" />
                <span>Background</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('background')}
                className="text-violet-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>Edit</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </div>
            {state.scene ? (
              <div className="space-y-1.5">
                <div className="text-slate-200 font-medium truncate">
                  {state.scene.name}
                </div>
                <ItemUsageBadge usage={activeBgAsset?.usage} pricing={pricing} compact />
              </div>
            ) : (
              <div className="text-slate-500 italic">No custom background applied</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
