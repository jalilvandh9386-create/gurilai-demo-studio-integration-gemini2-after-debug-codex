import type {
  AssetStageUsage,
  AssetUsageMetrics,
  ModelPricingConfig,
  TaskCostSummary,
  TokenPricingSettings,
} from '@gurilai/shared-types';
import {
  getCachedPreferences,
  savePreferencePatch,
  subscribePreferences,
} from '@/lib/preferences/dbPreferences';

let cachedSelectedModel: string | null = null;
let cachedTokenPricing: TokenPricingSettings | null = null;

subscribePreferences((prefs) => {
  const settings = prefs.studioSettings;
  if (!settings) {
    cachedSelectedModel = null;
    cachedTokenPricing = null;
    return;
  }
  cachedSelectedModel =
    typeof settings.selectedModel === 'string'
      ? sanitizeSelectableModel(settings.selectedModel)
      : null;
  if (settings.tokenPricing) {
    cachedTokenPricing = {
      mode: settings.tokenPricing.mode === 'custom' ? 'custom' : 'model_default',
      inputPer1MTokensUsd: Math.max(
        0,
        Number(settings.tokenPricing.inputPer1MTokensUsd) || DEFAULT_TOKEN_PRICING.inputPer1MTokensUsd,
      ),
      outputPer1MTokensUsd: Math.max(
        0,
        Number(settings.tokenPricing.outputPer1MTokensUsd) || DEFAULT_TOKEN_PRICING.outputPer1MTokensUsd,
      ),
    };
  }
});

export const DEPRECATED_MODEL_IDS = new Set([
  'gpt-5',
  'gpt-5-mini',
  'gpt-5-nano',
  'o4-mini',
  'o3-mini',
  'gpt-4.1-nano',
  'gemini-2.5-flash',
]);

export function sanitizeSelectableModel(model: string): string {
  const trimmed = model.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'gemini-2.5-flash') {
    return 'gemini-3.5-flash-lite';
  }
  if (lower === 'gpt-5-mini' || lower === 'gpt-5' || lower === 'gpt-5-nano') {
    return lower === 'gpt-5' ? 'gpt-5.5' : 'gpt-4o-mini';
  }
  if (DEPRECATED_MODEL_IDS.has(lower)) {
    return 'gpt-4o-mini';
  }
  return trimmed;
}

export const OPENAI_MODEL_PRESETS: Array<{ id: string; label: string }> = [
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Google Gemini Flash-Lite)' },
  { id: 'gemini-helium', label: 'gemini-helium (Google Gemini Flash)' },
  { id: 'gemini-4-neon', label: 'gemini-4-neon (Google Gemini Pro)' },
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Google Gemini High)' },
  { id: 'gpt-6.3-astra', label: 'gpt-6.3-astra (OpenAI GPT-6.3 Pro)' },
  { id: 'gpt-6-astra', label: 'gpt-6-astra (OpenAI GPT-6)' },
  { id: 'gpt-5.5', label: 'gpt-5.5 (OpenAI GPT-5.5 Flagship)' },
  { id: 'gpt-5.4', label: 'gpt-5.4 (OpenAI GPT-5.4)' },
  { id: 'gpt-5.4-mini', label: 'gpt-5.4-mini (OpenAI GPT-5 Fast)' },
  { id: 'gpt-4.1', label: 'gpt-4.1 (OpenAI Pro)' },
  { id: 'gpt-4o', label: 'gpt-4o (OpenAI High Detail)' },
  { id: 'gpt-4o-mini', label: 'gpt-4o-mini (OpenAI Fast)' },
];

export function loadSavedSelectedModel(): string {
  if (cachedSelectedModel !== null) return cachedSelectedModel;
  const fromPrefs = getCachedPreferences().studioSettings?.selectedModel;
  if (typeof fromPrefs === 'string' && fromPrefs.trim()) {
    const sanitized = sanitizeSelectableModel(fromPrefs);
    cachedSelectedModel = sanitized;
    return sanitized;
  }
  return '';
}

export function saveSelectedModel(model: string): void {
  const sanitized = sanitizeSelectableModel(model);
  cachedSelectedModel = sanitized;
  savePreferencePatch({
    studioSettings: { selectedModel: sanitized },
  });
}

export const DEFAULT_TOKEN_PRICING: TokenPricingSettings = {
  mode: 'model_default',
  inputPer1MTokensUsd: 0.15,
  outputPer1MTokensUsd: 0.6,
};

export function loadSavedTokenPricing(): TokenPricingSettings {
  if (cachedTokenPricing) return cachedTokenPricing;
  const parsed = getCachedPreferences().studioSettings?.tokenPricing;
  if (!parsed) return DEFAULT_TOKEN_PRICING;
  const normalized: TokenPricingSettings = {
    mode: parsed.mode === 'custom' ? 'custom' : 'model_default',
    inputPer1MTokensUsd: Math.max(0, Number(parsed.inputPer1MTokensUsd) || DEFAULT_TOKEN_PRICING.inputPer1MTokensUsd),
    outputPer1MTokensUsd: Math.max(0, Number(parsed.outputPer1MTokensUsd) || DEFAULT_TOKEN_PRICING.outputPer1MTokensUsd),
  };
  cachedTokenPricing = normalized;
  return normalized;
}

export function saveTokenPricing(settings: TokenPricingSettings): void {
  cachedTokenPricing = settings;
  savePreferencePatch({
    studioSettings: { tokenPricing: settings },
  });
}

export function resolveModelDefaultRates(
  model: string,
  pricingConfig?: ModelPricingConfig
): { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number } {
  const table = pricingConfig?.textModels;
  if (table) {
    if (table[model]) return table[model];
    const keys = Object.keys(table).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      if (model.startsWith(k)) return table[k];
    }
  }
  return {
    inputPer1MTokensUsd: DEFAULT_TOKEN_PRICING.inputPer1MTokensUsd,
    outputPer1MTokensUsd: DEFAULT_TOKEN_PRICING.outputPer1MTokensUsd,
  };
}

export function stageUsageFromTaskSummary(
  summary: TaskCostSummary | undefined,
  fallbackDurationMs = 0
): AssetStageUsage | undefined {
  if (!summary) {
    if (fallbackDurationMs <= 0) return undefined;
    return {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: Math.max(1, Math.round(fallbackDurationMs)),
      costUsd: 0,
      completedAt: Date.now(),
    };
  }
  const inputTokens = Math.max(0, summary.totalInputTokens ?? 0);
  const outputTokens = Math.max(0, summary.totalOutputTokens ?? 0);
  const opsDuration = (summary.operations ?? []).reduce(
    (acc, op) => acc + (typeof op.durationMs === 'number' && Number.isFinite(op.durationMs) ? op.durationMs : 0),
    0
  );
  const durationMs =
    typeof summary.totalDurationMs === 'number' && summary.totalDurationMs > 0
      ? summary.totalDurationMs
      : opsDuration > 0
        ? opsDuration
        : Math.max(1, Math.round(fallbackDurationMs));

  const primaryModel = summary.operations?.[0]?.model;
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    durationMs,
    costUsd: summary.hasUnavailablePricing ? null : summary.totalKnownCostUsd ?? 0,
    model: primaryModel,
    completedAt: summary.completedAt ?? Date.now(),
  };
}

export function combineStageUsages(
  a?: AssetStageUsage,
  b?: AssetStageUsage
): AssetStageUsage | undefined {
  if (!a && !b) return undefined;
  if (!a) return b;
  if (!b) return a;
  const inputTokens = a.inputTokens + b.inputTokens;
  const outputTokens = a.outputTokens + b.outputTokens;
  const costUsd =
    a.costUsd === null || b.costUsd === null
      ? null
      : Number(((a.costUsd ?? 0) + (b.costUsd ?? 0)).toFixed(6));
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    durationMs: a.durationMs + b.durationMs,
    costUsd,
    model: b.model ?? a.model,
    completedAt: b.completedAt ?? a.completedAt,
  };
}

export function extractDomainItemUsage(
  interpretOrCombinedSummary: TaskCostSummary | undefined,
  itemPlanSummary: TaskCostSummary | undefined,
  itemCount: number,
  fallbackElapsedMs: number
): AssetUsageMetrics | undefined {
  // When server returns combined summary + per-item plan summary for 1 item, res.usageSummary already sums both.
  if (itemCount <= 1 && interpretOrCombinedSummary) {
    const planning = stageUsageFromTaskSummary(interpretOrCombinedSummary, fallbackElapsedMs);
    return buildAssetUsageMetrics(planning, undefined);
  }
  if (itemPlanSummary) {
    const planning = stageUsageFromTaskSummary(itemPlanSummary, fallbackElapsedMs);
    return buildAssetUsageMetrics(planning, undefined);
  }
  const planning = stageUsageFromTaskSummary(interpretOrCombinedSummary, fallbackElapsedMs);
  return buildAssetUsageMetrics(planning, undefined);
}

export function buildAssetUsageMetrics(
  planning?: AssetStageUsage,
  synthesis?: AssetStageUsage
): AssetUsageMetrics | undefined {
  if (!planning && !synthesis) return undefined;
  const totalInputTokens = (planning?.inputTokens ?? 0) + (synthesis?.inputTokens ?? 0);
  const totalOutputTokens = (planning?.outputTokens ?? 0) + (synthesis?.outputTokens ?? 0);
  const totalDurationMs = (planning?.durationMs ?? 0) + (synthesis?.durationMs ?? 0);
  const totalCostUsd =
    planning?.costUsd === null || synthesis?.costUsd === null
      ? null
      : Number(((planning?.costUsd ?? 0) + (synthesis?.costUsd ?? 0)).toFixed(6));
  return {
    planning,
    synthesis,
    totalInputTokens,
    totalOutputTokens,
    totalTokens: totalInputTokens + totalOutputTokens,
    totalDurationMs,
    totalCostUsd,
    lastUpdatedAt: synthesis?.completedAt ?? planning?.completedAt ?? Date.now(),
  };
}

export function mergeAssetUsageMetrics(
  existing: AssetUsageMetrics | undefined,
  updates: { planning?: AssetStageUsage; synthesis?: AssetStageUsage }
): AssetUsageMetrics | undefined {
  const nextPlanning = updates.planning ?? existing?.planning;
  const nextSynthesis = updates.synthesis ?? existing?.synthesis;
  return buildAssetUsageMetrics(nextPlanning, nextSynthesis);
}

export function calculateStageCostUsd(
  stage: Pick<AssetStageUsage, 'inputTokens' | 'outputTokens' | 'costUsd'>,
  pricing: TokenPricingSettings
): number | null {
  if (pricing.mode === 'custom') {
    const cost =
      (Math.max(0, stage.inputTokens) / 1_000_000) * pricing.inputPer1MTokensUsd +
      (Math.max(0, stage.outputTokens) / 1_000_000) * pricing.outputPer1MTokensUsd;
    return Number(cost.toFixed(6));
  }
  if (typeof stage.costUsd === 'number') return stage.costUsd;
  const fallbackCost =
    (Math.max(0, stage.inputTokens) / 1_000_000) * pricing.inputPer1MTokensUsd +
    (Math.max(0, stage.outputTokens) / 1_000_000) * pricing.outputPer1MTokensUsd;
  return stage.inputTokens + stage.outputTokens > 0 ? Number(fallbackCost.toFixed(6)) : 0;
}

export function calculateAssetCostUsd(
  usage: AssetUsageMetrics | undefined,
  pricing: TokenPricingSettings
): number | null {
  if (!usage) return null;
  if (pricing.mode === 'custom') {
    const cost =
      (Math.max(0, usage.totalInputTokens) / 1_000_000) * pricing.inputPer1MTokensUsd +
      (Math.max(0, usage.totalOutputTokens) / 1_000_000) * pricing.outputPer1MTokensUsd;
    return Number(cost.toFixed(6));
  }
  if (typeof usage.totalCostUsd === 'number') return usage.totalCostUsd;
  const fallbackCost =
    (Math.max(0, usage.totalInputTokens) / 1_000_000) * pricing.inputPer1MTokensUsd +
    (Math.max(0, usage.totalOutputTokens) / 1_000_000) * pricing.outputPer1MTokensUsd;
  return usage.totalTokens > 0 ? Number(fallbackCost.toFixed(6)) : 0;
}

export function formatDurationMs(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatCostUsd(cost: number | null | undefined): string {
  if (cost === null || cost === undefined || !Number.isFinite(cost)) return '—';
  if (cost === 0) return '$0.00';
  if (cost < 0.0001) return `$${cost.toFixed(6)}`;
  return `$${cost.toFixed(5)}`;
}

export function formatPerTokenUsd(per1M: number): string {
  const perToken = Math.max(0, per1M) / 1_000_000;
  if (perToken === 0) return '$0/tok';
  return `$${perToken.toFixed(8)}/tok`;
}
