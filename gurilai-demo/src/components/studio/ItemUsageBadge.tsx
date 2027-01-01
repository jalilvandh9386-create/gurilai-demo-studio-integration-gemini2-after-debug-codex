"use client";
import type { AssetUsageMetrics, TokenPricingSettings } from '@gurilai/shared-types';
import { Clock, Coins, Cpu } from 'lucide-react';
import { calculateAssetCostUsd, formatCostUsd, formatDurationMs } from './usageMetrics';

interface ItemUsageBadgeProps {
  usage?: AssetUsageMetrics;
  pricing: TokenPricingSettings;
  compact?: boolean;
}

export function ItemUsageBadge({ usage, pricing, compact = false }: ItemUsageBadgeProps) {
  if (!usage) return null;

  const cost = calculateAssetCostUsd(usage, pricing);
  const hasBreakdown = Boolean(usage.planning && usage.synthesis);
  const usedModel = usage.synthesis?.model ?? usage.planning?.model;

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-300 bg-[#070B14] border border-slate-800/80 rounded-md px-2 py-1">
        <span
          className="inline-flex items-center gap-1 text-sky-300"
          title={`Input: ${usage.totalInputTokens.toLocaleString()} | Output: ${usage.totalOutputTokens.toLocaleString()}`}
        >
          <Cpu className="w-3 h-3 text-sky-400" />
          <span>{usage.totalTokens.toLocaleString()} tok</span>
        </span>
        <span className="text-slate-600">·</span>
        <span className="inline-flex items-center gap-1 text-emerald-300" title="Total build time">
          <Clock className="w-3 h-3 text-emerald-400" />
          <span>{formatDurationMs(usage.totalDurationMs)}</span>
        </span>
        <span className="text-slate-600">·</span>
        <span className="inline-flex items-center gap-1 text-amber-300" title="Estimated cost at current token rate">
          <Coins className="w-3 h-3 text-amber-400" />
          <span>{formatCostUsd(cost)}</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] bg-[#070B14] border border-slate-800/90 rounded-lg px-2.5 py-1.5 font-mono">
      {usedModel && (
        <span className="text-[10px] text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 rounded px-1.5 py-0.5">
          {usedModel}
        </span>
      )}

      <div
        className="inline-flex items-center gap-1.5 text-sky-300"
        title={
          hasBreakdown
            ? `Plan: ${usage.planning!.totalTokens.toLocaleString()} tok | Build: ${usage.synthesis!.totalTokens.toLocaleString()} tok`
            : undefined
        }
      >
        <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span>
          {usage.totalTokens.toLocaleString()} tok
        </span>
        <span className="text-[10px] text-slate-500">
          ({usage.totalInputTokens.toLocaleString()} in / {usage.totalOutputTokens.toLocaleString()} out)
        </span>
      </div>

      <div
        className="inline-flex items-center gap-1.5 text-emerald-300"
        title={
          hasBreakdown
            ? `Plan: ${formatDurationMs(usage.planning!.durationMs)} + Build: ${formatDurationMs(usage.synthesis!.durationMs)}`
            : undefined
        }
      >
        <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>{formatDurationMs(usage.totalDurationMs)}</span>
        {hasBreakdown && (
          <span className="text-[10px] text-slate-500">
            (Plan {formatDurationMs(usage.planning!.durationMs)} + Build {formatDurationMs(usage.synthesis!.durationMs)})
          </span>
        )}
      </div>

      <div className="inline-flex items-center gap-1.5 text-amber-300 ml-auto">
        <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>{formatCostUsd(cost)}</span>
      </div>
    </div>
  );
}
