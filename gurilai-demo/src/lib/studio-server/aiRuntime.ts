import { z } from "zod";
import { CostCalculator, UsageTracker } from "../../../packages/character-ai/src/index";
import { GeminiServerProvider } from "../../../packages/character-ai/src/GeminiServerProvider";
import { OpenAIServerProvider } from "../../../packages/character-ai/src/OpenAIServerProvider";
import { NextResponse } from "next/server";
import type { GatewayCompletionTransport } from "@/lib/studio-server/gatewayRelay";

// Singleton server-side usage ledger & AI providers across route invocations
const globalForStudio = globalThis as typeof globalThis & {
  __gurilaiStudioCostCalc?: CostCalculator;
  __gurilaiStudioUsageTracker?: UsageTracker;
  __gurilaiStudioOpenAI?: OpenAIServerProvider;
  __gurilaiStudioGemini?: GeminiServerProvider;
};

export const costCalculator =
  globalForStudio.__gurilaiStudioCostCalc ?? (globalForStudio.__gurilaiStudioCostCalc = new CostCalculator());
export const usageTracker =
  globalForStudio.__gurilaiStudioUsageTracker ?? (globalForStudio.__gurilaiStudioUsageTracker = new UsageTracker(costCalculator));
export const openAIProvider =
  globalForStudio.__gurilaiStudioOpenAI ?? (globalForStudio.__gurilaiStudioOpenAI = new OpenAIServerProvider({ usageTracker }));
export const geminiProvider =
  globalForStudio.__gurilaiStudioGemini ?? (globalForStudio.__gurilaiStudioGemini = new GeminiServerProvider({ usageTracker }));

export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === "object" && err !== null) {
    const e = err as Record<string, unknown>;
    if (e.status === 429 || e.statusCode === 429) return true;
    if (e.code === "insufficient_quota") return true;
    if (typeof e.error === "object" && e.error !== null) {
      const inner = e.error as Record<string, unknown>;
      if (inner.code === "insufficient_quota" || inner.type === "insufficient_quota") return true;
    }
  }
  const message = err instanceof Error ? err.message : String(err);
  return /429|credits remaining|insufficient_quota|billing|quota exceeded|exceeded your current quota|rate_limit_exceeded|RESOURCE_EXHAUSTED/i.test(
    message,
  );
}

export function getProviderForModel(requestedModel?: string) {
  const trimmed = typeof requestedModel === "string" ? requestedModel.trim() : "";
  if (trimmed.length > 0) {
    if (/^gemini-/i.test(trimmed)) {
      if (!geminiProvider.isConfigured()) {
        throw new Error(
          `Model "${trimmed}" requires Google Gemini, but GEMINI_API_KEY is not configured on the server.`,
        );
      }
      return geminiProvider;
    }
    if (!openAIProvider.isConfigured()) {
      throw new Error(
        `Model "${trimmed}" requires OpenAI, but OPENAI_API_KEY is not configured on the server.`,
      );
    }
    return openAIProvider;
  }
  if (geminiProvider.isConfigured()) return geminiProvider;
  if (openAIProvider.isConfigured()) return openAIProvider;
  return null;
}

export function getDefaultConfiguredProvider() {
  if (geminiProvider.isConfigured()) return geminiProvider;
  if (openAIProvider.isConfigured()) return openAIProvider;
  return null;
}

function extractExecutedModel(result: unknown, fallbackModel: string): string {
  if (result && typeof result === "object") {
    const r = result as {
      usageSummary?: { operations?: Array<{ model?: string; status?: string }> };
      executedModel?: string;
    };
    const ops = r.usageSummary?.operations;
    if (Array.isArray(ops) && ops.length > 0) {
      const lastSuccess = [...ops].reverse().find((op) => op.status === "success" && op.model);
      if (lastSuccess?.model) return lastSuccess.model;
      const firstModel = ops.find((op) => op.model)?.model;
      if (firstModel) return firstModel;
    }
    if (typeof r.executedModel === "string" && r.executedModel.trim()) {
      return r.executedModel;
    }
  }
  return fallbackModel;
}

export async function executeWithSelectedModel<T>(
  requestedModel: string | undefined,
  opName: string,
  fn: (provider: OpenAIServerProvider | GeminiServerProvider, modelToUse: string) => Promise<T>,
  gatewayTransport?: GatewayCompletionTransport,
): Promise<{
  data: T;
  executedProvider: "openai" | "gemini";
  requestedModel: string;
  executedModel: string;
  fallbackUsed: false;
}> {
  let primaryProvider: OpenAIServerProvider | GeminiServerProvider | null = null;
  if (gatewayTransport) {
    const trimmed = typeof requestedModel === "string" ? requestedModel.trim() : "";
    primaryProvider = /^gemini-/i.test(trimmed)
      ? new GeminiServerProvider({ usageTracker, gatewayTransport, textModel: trimmed || undefined })
      : new OpenAIServerProvider({ usageTracker, gatewayTransport, textModel: trimmed || undefined });
  } else {
    primaryProvider = getProviderForModel(requestedModel);
  }

  if (!primaryProvider) {
    const err = new Error(
      "No AI provider API key is configured on the server. Connect services/backend + services/ai-gateway or set GEMINI_API_KEY / OPENAI_API_KEY.",
    ) as Error & { httpStatus?: number };
    err.httpStatus = 503;
    throw err;
  }

  const resolvedModel = requestedModel?.trim() || primaryProvider.getConfiguredModels().textModel;
  console.info(
    `[Studio AI] ${opName} -> via=${gatewayTransport ? "ai-gateway" : "direct"} provider=${primaryProvider.providerName} model=${resolvedModel}`,
  );

  try {
    const data = await fn(primaryProvider, resolvedModel);
    const executedModel = extractExecutedModel(data, resolvedModel);
    return {
      data,
      executedProvider: primaryProvider.providerName as "openai" | "gemini",
      requestedModel: resolvedModel,
      executedModel,
      fallbackUsed: false,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const quotaHit = isQuotaError(err);
    const status = quotaHit ? 429 : 502;
    const message = quotaHit
      ? `Selected model "${resolvedModel}" (${primaryProvider.providerName}) hit rate/quota limits (${raw}).`
      : `Selected model "${resolvedModel}" (${primaryProvider.providerName}) failed: ${raw}`;
    const wrapped = new Error(message) as Error & {
      httpStatus?: number;
      provider?: string;
      requestedModel?: string;
    };
    wrapped.httpStatus = status;
    wrapped.provider = primaryProvider.providerName;
    wrapped.requestedModel = resolvedModel;
    throw wrapped;
  }
}

export function attachMeta<T>(execResult: {
  data: T;
  executedProvider: "openai" | "gemini";
  requestedModel: string;
  executedModel: string;
  fallbackUsed: false;
}) {
  if (execResult.data && typeof execResult.data === "object" && !Array.isArray(execResult.data)) {
    return {
      ...(execResult.data as Record<string, unknown>),
      executedProvider: execResult.executedProvider,
      requestedModel: execResult.requestedModel,
      executedModel: execResult.executedModel,
      fallbackUsed: execResult.fallbackUsed,
    };
  }
  return execResult.data;
}

export function aiErrorResponse(err: unknown, fallbackMessage: string, taskId?: string) {
  const e = err as { httpStatus?: number; provider?: string; requestedModel?: string; message?: string };
  const status = typeof e?.httpStatus === "number" ? e.httpStatus : 502;
  const message = err instanceof Error ? err.message : fallbackMessage;
  return NextResponse.json(
    {
      error: message,
      ...(e?.provider ? { provider: e.provider } : {}),
      ...(e?.requestedModel ? { requestedModel: e.requestedModel } : {}),
      ...(taskId ? { usageSummary: usageTracker.getTaskSummary(taskId) } : {}),
    },
    { status },
  );
}

export function combineUsageSummaries(
  base: { totalInputTokens?: number; totalOutputTokens?: number; totalKnownCostUsd?: number; totalDurationMs?: number; operations?: unknown[] } | undefined,
  extras: Array<{ totalInputTokens?: number; totalOutputTokens?: number; totalKnownCostUsd?: number; totalDurationMs?: number; operations?: unknown[] } | undefined>,
) {
  const validExtras = extras.filter(Boolean);
  const ops = [...(base?.operations ?? [])];
  let input = base?.totalInputTokens ?? 0;
  let output = base?.totalOutputTokens ?? 0;
  let cost = base?.totalKnownCostUsd ?? 0;
  let duration = base?.totalDurationMs ?? 0;
  for (const ex of validExtras) {
    if (!ex) continue;
    ops.push(...(ex.operations ?? []));
    input += ex.totalInputTokens ?? 0;
    output += ex.totalOutputTokens ?? 0;
    cost += ex.totalKnownCostUsd ?? 0;
    duration += ex.totalDurationMs ?? 0;
  }
  return {
    ...(base ?? {}),
    operations: ops,
    totalInputTokens: input,
    totalOutputTokens: output,
    totalKnownCostUsd: Number(cost.toFixed(6)),
    totalDurationMs: duration,
  };
}

export const ModelOverrideSchema = z.preprocess(
  (v) => (typeof v === "string" && !v.trim() ? undefined : v),
  z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-zA-Z0-9._:/-]+$/)
    .optional(),
);

export const InterpretBodySchema = z.object({
  taskId: z.string().min(1).max(128),
  prompt: z.string().min(1).max(4000),
  model: ModelOverrideSchema,
  generateImages: z.boolean().optional().default(true),
  currentState: z
    .object({
      role: z.string().optional().default("default"),
      expression: z.any().optional().default("happy"),
      outfit: z.any().nullable().optional().default(null),
      accessories: z.array(z.any()).optional().default([]),
      objects: z.array(z.any()).optional().default([]),
      scene: z.any().nullable().optional().default(null),
    })
    .optional()
    .default({
      role: "default",
      expression: "happy",
      outfit: null,
      accessories: [],
      objects: [],
      scene: null,
    }),
  cachedKeys: z.array(z.string()).optional(),
  freshRegenerate: z.boolean().optional(),
  variationNonce: z.string().max(128).optional(),
});

const OptionalTrimmedString = (maxLen: number) =>
  z.preprocess(
    (v) => (v === null || (typeof v === "string" && !v.trim()) ? undefined : v),
    z.string().max(maxLen).optional(),
  );

export const GenerateAssetBodySchema = z.object({
  taskId: z.string().min(1).max(128),
  category: z.enum(["outfit", "accessory", "object", "environment"]),
  name: z.string().trim().min(1).max(400),
  imagePrompt: z.string().trim().min(1).max(12000),
  model: ModelOverrideSchema,
  description: OptionalTrimmedString(6000),
  socket: OptionalTrimmedString(64),
  physicsMode: OptionalTrimmedString(64),
  currentAction: OptionalTrimmedString(128),
  primaryColor: OptionalTrimmedString(64),
  secondaryColor: OptionalTrimmedString(64),
  manifest: z.any().optional(),
  preferDynamicSynthesis: z.boolean().optional(),
});

export const PlanManifestBodySchema = z.object({
  taskId: z.string().min(1).max(128),
  category: z.enum(["outfit", "accessory", "object", "environment"]),
  name: z.string().trim().min(1).max(400),
  imagePrompt: z.string().trim().min(1).max(12000),
  model: ModelOverrideSchema,
  description: OptionalTrimmedString(6000),
  socket: OptionalTrimmedString(64),
  physicsMode: OptionalTrimmedString(64),
  currentAction: OptionalTrimmedString(128),
  primaryColor: OptionalTrimmedString(64),
  secondaryColor: OptionalTrimmedString(64),
});
