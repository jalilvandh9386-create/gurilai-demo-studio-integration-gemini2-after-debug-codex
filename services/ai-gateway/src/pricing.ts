export interface ModelRate {
  inputPer1MTokensUsd: number;
  outputPer1MTokensUsd: number;
}

const MODEL_RATES: Record<string, ModelRate> = {
  "gpt-4o-mini": { inputPer1MTokensUsd: 0.15, outputPer1MTokensUsd: 0.6 },
  "gpt-4o": { inputPer1MTokensUsd: 2.5, outputPer1MTokensUsd: 10.0 },
  "gemini-2.5-flash": { inputPer1MTokensUsd: 0.15, outputPer1MTokensUsd: 0.6 },
  "gemini-3.5-flash-lite": { inputPer1MTokensUsd: 0.1, outputPer1MTokensUsd: 0.4 },
};

export function estimateCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const rate = MODEL_RATES[model] ?? { inputPer1MTokensUsd: 0.5, outputPer1MTokensUsd: 1.5 };
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * rate.inputPer1MTokensUsd +
    (Math.max(0, completionTokens) / 1_000_000) * rate.outputPer1MTokensUsd;
  return Number(cost.toFixed(6));
}

export function approximateTokens(text: string): number {
  // Conservative estimate for Persian + English mixed text (~3 chars/token)
  return Math.max(1, Math.ceil(text.trim().length / 3));
}
