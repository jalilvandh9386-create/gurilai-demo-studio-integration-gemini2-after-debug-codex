"use client";
import type {
  MotionHistoryRecord,
  TaskCostSummary,
  TokenPricingSettings,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import { Coins, Cpu, Clock, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { CostPanel } from './CostPanel';
import {
  calculateAssetCostUsd,
  formatCostUsd,
  formatDurationMs,
  formatPerTokenUsd,
} from './usageMetrics';

interface TokenPricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  pricing: TokenPricingSettings;
  modelDefaultRates: { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number };
  activeTextModel: string;
  onUpdatePricing: (next: TokenPricingSettings) => void;
  assets: WorkspaceAssetRecord[];
  motionHistory: MotionHistoryRecord[];
  usageHistory: TaskCostSummary[];
  onClearHistory: () => void;
}

export function TokenPricingModal({
  isOpen,
  onClose,
  pricing,
  modelDefaultRates,
  activeTextModel,
  onUpdatePricing,
  assets,
  motionHistory,
  usageHistory,
  onClearHistory,
}: TokenPricingModalProps) {
  const [unitMode, setUnitMode] = useState<'per_1m' | 'per_token'>('per_1m');

  if (!isOpen) return null;

  const allTrackedUsages = [
    ...assets.map((a) => ({ label: `[${a.category}] ${a.name}`, usage: a.usage })),
    ...motionHistory.map((m) => ({ label: `[motion] ${m.summary}`, usage: m.usage })),
  ].filter((item) => Boolean(item.usage));

  const totalTokens = allTrackedUsages.reduce((acc, i) => acc + (i.usage?.totalTokens ?? 0), 0);
  const totalInput = allTrackedUsages.reduce((acc, i) => acc + (i.usage?.totalInputTokens ?? 0), 0);
  const totalOutput = allTrackedUsages.reduce((acc, i) => acc + (i.usage?.totalOutputTokens ?? 0), 0);
  const totalDurationMs = allTrackedUsages.reduce((acc, i) => acc + (i.usage?.totalDurationMs ?? 0), 0);
  const totalCostUsd = allTrackedUsages.reduce((acc, i) => {
    const c = calculateAssetCostUsd(i.usage, pricing);
    return acc + (c ?? 0);
  }, 0);

  const handleInputChange = (rawVal: string) => {
    const n = Math.max(0, Number(rawVal) || 0);
    const per1M = unitMode === 'per_1m' ? n : n * 1_000_000;
    onUpdatePricing({
      ...pricing,
      mode: 'custom',
      inputPer1MTokensUsd: Number(per1M.toFixed(6)),
    });
  };

  const handleOutputChange = (rawVal: string) => {
    const n = Math.max(0, Number(rawVal) || 0);
    const per1M = unitMode === 'per_1m' ? n : n * 1_000_000;
    onUpdatePricing({
      ...pricing,
      mode: 'custom',
      outputPer1MTokensUsd: Number(per1M.toFixed(6)),
    });
  };

  const displayInputValue =
    unitMode === 'per_1m'
      ? pricing.inputPer1MTokensUsd
      : Number((pricing.inputPer1MTokensUsd / 1_000_000).toFixed(8));
  const displayOutputValue =
    unitMode === 'per_1m'
      ? pricing.outputPer1MTokensUsd
      : Number((pricing.outputPer1MTokensUsd / 1_000_000).toFixed(8));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#0D121C] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                Token Pricing &amp; Usage Accounting
              </h2>
              <p className="text-[11px] text-slate-400">
                Set per-token rate (applied across all tabs) &amp; inspect total tokens, cost, and build duration
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 bg-slate-800/80 hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Token Price Configuration */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-slate-200">Per-Token Price Setting</div>
                <div className="text-[11px] text-slate-400">
                  Active model: <span className="font-mono text-sky-300">{activeTextModel}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex bg-[#070B14] border border-slate-800 rounded-lg p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setUnitMode('per_1m')}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      unitMode === 'per_1m'
                        ? 'bg-sky-500/20 text-sky-300 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    $ / 1M Tokens
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnitMode('per_token')}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      unitMode === 'per_token'
                        ? 'bg-sky-500/20 text-sky-300 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    $ / 1 Token
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePricing({
                      mode: 'model_default',
                      inputPer1MTokensUsd: modelDefaultRates.inputPer1MTokensUsd,
                      outputPer1MTokensUsd: modelDefaultRates.outputPer1MTokensUsd,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] cursor-pointer"
                  title="Reset to model default pricing"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Default</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>
                    Input Token Price ({unitMode === 'per_1m' ? 'USD per 1M' : 'USD per 1 token'})
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {formatPerTokenUsd(pricing.inputPer1MTokensUsd)}
                  </span>
                </label>
                <input
                  type="number"
                  min="0"
                  step={unitMode === 'per_1m' ? '0.01' : '0.00000001'}
                  value={displayInputValue}
                  onChange={(e) => handleInputChange(e.target.value)}
                  className="w-full bg-[#070B14] border border-slate-700/80 focus:border-amber-500 focus:outline-none rounded-lg px-3 py-2 font-mono text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>
                    Output Token Price ({unitMode === 'per_1m' ? 'USD per 1M' : 'USD per 1 token'})
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {formatPerTokenUsd(pricing.outputPer1MTokensUsd)}
                  </span>
                </label>
                <input
                  type="number"
                  min="0"
                  step={unitMode === 'per_1m' ? '0.01' : '0.00000001'}
                  value={displayOutputValue}
                  onChange={(e) => handleOutputChange(e.target.value)}
                  className="w-full bg-[#070B14] border border-slate-700/80 focus:border-amber-500 focus:outline-none rounded-lg px-3 py-2 font-mono text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-slate-500 mr-1">Quick Presets:</span>
              {[
                { label: 'Flash ($0.15 / $0.60)', in1M: 0.15, out1M: 0.6, mode: 'model_default' as const },
                { label: 'Pro ($1.25 / $5.00)', in1M: 1.25, out1M: 5.0, mode: 'custom' as const },
                { label: 'GPT-4o ($2.50 / $10.00)', in1M: 2.5, out1M: 10.0, mode: 'custom' as const },
                { label: 'Uniform ($1.00 / 1M)', in1M: 1.0, out1M: 1.0, mode: 'custom' as const },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onUpdatePricing({
                      mode: preset.mode,
                      inputPer1MTokensUsd: preset.in1M,
                      outputPer1MTokensUsd: preset.out1M,
                    })
                  }
                  className="px-2 py-1 text-[11px] bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded text-slate-300 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Per-Studio Totals Summary */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-sky-400" />
                <span>Studio Items Tokens</span>
              </div>
              <div className="text-base font-bold font-mono text-slate-100 mt-1">
                {totalTokens.toLocaleString()}
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {totalInput.toLocaleString()} in / {totalOutput.toLocaleString()} out
              </div>
            </div>

            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Total Build Time</span>
              </div>
              <div className="text-base font-bold font-mono text-emerald-300 mt-1">
                {formatDurationMs(totalDurationMs)}
              </div>
              <div className="text-[10px] text-slate-500">
                Across {allTrackedUsages.length} generated items
              </div>
            </div>

            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>Calculated Cost</span>
              </div>
              <div className="text-base font-bold font-mono text-amber-300 mt-1">
                {formatCostUsd(totalCostUsd)}
              </div>
              <div className="text-[10px] text-slate-500">
                {pricing.mode === 'custom' ? 'Custom token rate' : 'Model default rate'}
              </div>
            </div>
          </div>

          {/* Detailed API Log from Server */}
          <CostPanel tasks={usageHistory} onClearHistory={onClearHistory} />
        </div>
      </div>
    </div>
  );
}
