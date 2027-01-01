import {
  ATTACHMENT_SOCKETS,
  ArticulatedAssetSpecSchema,
  BONE_IDS,
  FACIAL_EXPRESSION_NAMES,
  HAND_POSE_NAMES,
  MOTION_ACTION_VERBS,
  type AIInterpretationResult,
  type ArticulatedAssetSpec,
  type AssetSpatialManifest,
  type CharacterState,
  type HandPoseName,
  type ModelPricingConfig,
  type OperationType,
  type TaskCostSummary,
  type UsageOperationRecord,
} from '../../shared-types/src/index';
import { inferExplicitRigTargetFromText } from './AssetManifestCompiler';
export {
  ASSET_MANIFEST_PROMPT,
  SKELETAL_COUPLED_ARCHETYPES,
  applyAssetCustomizationPatch,
  buildManifestDrivenCustomFallback,
  compileManifestToArticulatedSpec,
  hasExplicitCustomizationRequest,
  inferArchetypeFromText,
  inferExplicitRigTargetFromText,
  inferVFXManifestFromText,
  inferVFXManifestsFromText,
  isSkeletalCoupledArchetype,
  normalizeAssetSpatialManifest,
  sanitizeVFXManifestFromAI,
  sanitizeVFXManifestListFromAI,
  splitVFXPromptClauses,
  tintHex,
  type AssetCustomizationPatch,
} from './AssetManifestCompiler';
export {
  hydrateSpecSvgParts,
  rasterizeSvgToPixelOp,
  type PixelGridOp,
} from './SvgToPixelArt';

/**
 * Configurable pricing table (USD).
 * Models absent from this table report costBasis: 'unavailable' and costUsd: null
 * rather than inventing numbers.
 */
export const DEFAULT_MODEL_PRICING_CONFIG: ModelPricingConfig = {
  textModels: {
    'gpt-4o-mini': { inputPer1MTokensUsd: 0.15, outputPer1MTokensUsd: 0.6 },
    'gpt-4o': { inputPer1MTokensUsd: 2.5, outputPer1MTokensUsd: 10.0 },
    'gpt-4.1-mini': { inputPer1MTokensUsd: 0.4, outputPer1MTokensUsd: 1.6 },
    'gpt-4.1': { inputPer1MTokensUsd: 2.0, outputPer1MTokensUsd: 8.0 },
    'gpt-4.1-nano': { inputPer1MTokensUsd: 0.1, outputPer1MTokensUsd: 0.4 },
    'o3-mini': { inputPer1MTokensUsd: 1.1, outputPer1MTokensUsd: 4.4 },
    'o4-mini': { inputPer1MTokensUsd: 1.1, outputPer1MTokensUsd: 4.4 },
    'gpt-5-mini': { inputPer1MTokensUsd: 0.25, outputPer1MTokensUsd: 2.0 },
    'gpt-5': { inputPer1MTokensUsd: 1.25, outputPer1MTokensUsd: 10.0 },
    'gpt-5.1': { inputPer1MTokensUsd: 1.25, outputPer1MTokensUsd: 10.0 },
    'gpt-5.2': { inputPer1MTokensUsd: 1.75, outputPer1MTokensUsd: 14.0 },
    'gpt-5.4': { inputPer1MTokensUsd: 2.0, outputPer1MTokensUsd: 12.0 },
    'gpt-5.4-mini': { inputPer1MTokensUsd: 0.4, outputPer1MTokensUsd: 1.6 },
    'gpt-5.5': { inputPer1MTokensUsd: 2.5, outputPer1MTokensUsd: 15.0 },
    'gpt-5.6-luna': { inputPer1MTokensUsd: 2.5, outputPer1MTokensUsd: 15.0 },
    'gpt-6-astra': { inputPer1MTokensUsd: 3.0, outputPer1MTokensUsd: 15.0 },
    'gpt-6-luna': { inputPer1MTokensUsd: 2.0, outputPer1MTokensUsd: 10.0 },
    'gpt-6-sol': { inputPer1MTokensUsd: 1.5, outputPer1MTokensUsd: 8.0 },
    'gpt-6.1-sol': { inputPer1MTokensUsd: 1.5, outputPer1MTokensUsd: 8.0 },
    'gpt-6.2-astra': { inputPer1MTokensUsd: 3.0, outputPer1MTokensUsd: 15.0 },
    'gpt-6.3-astra': { inputPer1MTokensUsd: 3.0, outputPer1MTokensUsd: 15.0 },
    'gemini-2.5-flash': { inputPer1MTokensUsd: 0.15, outputPer1MTokensUsd: 0.6 },
    'gemini-3.5-flash-lite': { inputPer1MTokensUsd: 0.1, outputPer1MTokensUsd: 0.4 },
    'gemini-helium': { inputPer1MTokensUsd: 0.15, outputPer1MTokensUsd: 0.6 },
    'gemini-4-neon': { inputPer1MTokensUsd: 1.25, outputPer1MTokensUsd: 5.0 },
    'gemini-4-hydrogen': { inputPer1MTokensUsd: 0.5, outputPer1MTokensUsd: 2.0 },
  },
  imageModels: {
    'gpt-image-1': {
      '1024x1024:low': 0.011,
      '1024x1024:medium': 0.042,
      '1024x1024:high': 0.167,
      '1024x1536:medium': 0.063,
      '1536x1024:medium': 0.063,
    },
    'dall-e-3': {
      '1024x1024:standard': 0.04,
      '1024x1024:hd': 0.08,
    },
  },
};

export class CostCalculator {
  private config: ModelPricingConfig;
  private customTokenRates: { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number } | null = null;

  constructor(customConfig?: Partial<ModelPricingConfig>) {
    this.config = {
      textModels: {
        ...DEFAULT_MODEL_PRICING_CONFIG.textModels,
        ...(customConfig?.textModels ?? {}),
      },
      imageModels: {
        ...DEFAULT_MODEL_PRICING_CONFIG.imageModels,
        ...(customConfig?.imageModels ?? {}),
      },
    };
  }

  public getConfig(): ModelPricingConfig {
    return this.config;
  }

  public getCustomTokenRates(): { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number } | null {
    return this.customTokenRates;
  }

  public setCustomTokenRates(
    rates: { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number } | null
  ): void {
    if (!rates) {
      this.customTokenRates = null;
      return;
    }
    this.customTokenRates = {
      inputPer1MTokensUsd: Math.max(0, Number(rates.inputPer1MTokensUsd) || 0),
      outputPer1MTokensUsd: Math.max(0, Number(rates.outputPer1MTokensUsd) || 0),
    };
  }

  public calculateTextCost(
    model: string,
    inputTokens: number,
    outputTokens: number
  ): { costUsd: number | null; costBasis: 'configured_table' | 'unavailable' } {
    if (this.customTokenRates) {
      const cost =
        (Math.max(0, inputTokens) / 1_000_000) * this.customTokenRates.inputPer1MTokensUsd +
        (Math.max(0, outputTokens) / 1_000_000) * this.customTokenRates.outputPer1MTokensUsd;
      return { costUsd: Number(cost.toFixed(6)), costBasis: 'configured_table' };
    }
    const normalized = this.matchTextModelKey(model);
    if (!normalized) {
      return { costUsd: null, costBasis: 'unavailable' };
    }
    const rates = this.config.textModels[normalized];
    const cost =
      (Math.max(0, inputTokens) / 1_000_000) * rates.inputPer1MTokensUsd +
      (Math.max(0, outputTokens) / 1_000_000) * rates.outputPer1MTokensUsd;
    return { costUsd: Number(cost.toFixed(6)), costBasis: 'configured_table' };
  }

  public calculateImageCost(
    model: string,
    imageCount: number,
    size = '1024x1024',
    quality = 'medium'
  ): { costUsd: number | null; costBasis: 'configured_table' | 'unavailable' } {
    const modelRates = this.config.imageModels[model];
    if (!modelRates) {
      return { costUsd: null, costBasis: 'unavailable' };
    }
    const key = `${size}:${quality}`;
    const perImage = modelRates[key];
    if (typeof perImage !== 'number') {
      return { costUsd: null, costBasis: 'unavailable' };
    }
    return {
      costUsd: Number((perImage * Math.max(0, imageCount)).toFixed(6)),
      costBasis: 'configured_table',
    };
  }

  private matchTextModelKey(model: string): string | null {
    if (this.config.textModels[model]) return model;
    // Match versioned snapshot like gpt-4o-mini-2024-07-18 -> gpt-4o-mini
    const keys = Object.keys(this.config.textModels).sort((a, b) => b.length - a.length);
    for (const k of keys) {
      if (model.startsWith(k)) return k;
    }
    return null;
  }
}

export class UsageTracker {
  private recordsById = new Map<string, UsageOperationRecord>();
  private taskPrompts = new Map<string, { prompt: string; createdAt: number }>();
  private calculator: CostCalculator;

  constructor(calculator = new CostCalculator()) {
    this.calculator = calculator;
  }

  public startTask(taskId: string, prompt: string): void {
    if (!this.taskPrompts.has(taskId)) {
      this.taskPrompts.set(taskId, { prompt, createdAt: Date.now() });
    }
  }

  public recordTextOperation(input: {
    id: string;
    taskId: string;
    operation: OperationType;
    label: string;
    provider?: 'openai' | 'gemini' | 'custom';
    model: string;
    status: 'success' | 'failed' | 'retry';
    inputTokens: number;
    outputTokens: number;
    totalTokens?: number;
    durationMs?: number;
    errorMessage?: string;
  }): UsageOperationRecord {
    // Prevent double-counting identical operation IDs
    if (this.recordsById.has(input.id)) {
      return this.recordsById.get(input.id)!;
    }

    const pricing = this.calculator.calculateTextCost(
      input.model,
      input.inputTokens,
      input.outputTokens
    );

    const record: UsageOperationRecord = {
      id: input.id,
      taskId: input.taskId,
      operation: input.operation,
      label: input.label,
      provider: input.provider ?? 'openai',
      model: input.model,
      kind: 'text',
      status: input.status,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      totalTokens: input.totalTokens ?? input.inputTokens + input.outputTokens,
      imageCount: 0,
      costUsd: pricing.costUsd,
      costBasis: pricing.costBasis,
      errorMessage: input.errorMessage,
      durationMs: input.durationMs,
      timestamp: Date.now(),
    };

    this.recordsById.set(record.id, record);
    return record;
  }

  public recordImageOperation(input: {
    id: string;
    taskId: string;
    operation: OperationType;
    label: string;
    model: string;
    status: 'success' | 'failed' | 'retry';
    imageCount: number;
    imageSize: string;
    imageQuality: string;
    durationMs?: number;
    errorMessage?: string;
  }): UsageOperationRecord {
    if (this.recordsById.has(input.id)) {
      return this.recordsById.get(input.id)!;
    }

    const pricing = this.calculator.calculateImageCost(
      input.model,
      input.status === 'success' ? input.imageCount : 0,
      input.imageSize,
      input.imageQuality
    );

    const record: UsageOperationRecord = {
      id: input.id,
      taskId: input.taskId,
      operation: input.operation,
      label: input.label,
      provider: 'openai',
      model: input.model,
      kind: 'image',
      status: input.status,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      imageCount: input.status === 'success' ? input.imageCount : 0,
      imageSize: input.imageSize,
      imageQuality: input.imageQuality,
      costUsd: pricing.costUsd,
      costBasis: pricing.costBasis,
      errorMessage: input.errorMessage,
      durationMs: input.durationMs,
      timestamp: Date.now(),
    };

    this.recordsById.set(record.id, record);
    return record;
  }

  public getTaskSummary(taskId: string): TaskCostSummary {
    const meta = this.taskPrompts.get(taskId) ?? { prompt: '', createdAt: Date.now() };
    const ops = Array.from(this.recordsById.values()).filter((r) => r.taskId === taskId);

    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalImages = 0;
    let totalKnownCostUsd = 0;
    let hasUnavailablePricing = false;
    let allOperationsSucceeded = ops.length > 0;
    let maxTimestamp = meta.createdAt;
    let summedOpDurationMs = 0;

    for (const op of ops) {
      totalInputTokens += op.inputTokens;
      totalOutputTokens += op.outputTokens;
      totalImages += op.imageCount;
      if (op.costUsd === null) {
        hasUnavailablePricing = true;
      } else {
        totalKnownCostUsd += op.costUsd;
      }
      if (op.status !== 'success') {
        allOperationsSucceeded = false;
      }
      if (op.timestamp > maxTimestamp) {
        maxTimestamp = op.timestamp;
      }
      if (typeof op.durationMs === 'number' && Number.isFinite(op.durationMs)) {
        summedOpDurationMs += op.durationMs;
      }
    }

    const wallSpanMs = Math.max(0, maxTimestamp - meta.createdAt);
    const totalDurationMs = wallSpanMs > 0 ? wallSpanMs : summedOpDurationMs;

    return {
      taskId,
      prompt: meta.prompt,
      createdAt: meta.createdAt,
      completedAt: maxTimestamp,
      totalDurationMs,
      operations: ops,
      totalInputTokens,
      totalOutputTokens,
      totalImages,
      totalKnownCostUsd: Number(totalKnownCostUsd.toFixed(6)),
      hasUnavailablePricing,
      allOperationsSucceeded,
    };
  }

  public getAllTaskSummaries(): TaskCostSummary[] {
    const ids = new Set<string>(this.taskPrompts.keys());
    for (const r of this.recordsById.values()) {
      ids.add(r.taskId);
    }
    return Array.from(ids)
      .map((id) => this.getTaskSummary(id))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  public clear(): void {
    this.recordsById.clear();
    this.taskPrompts.clear();
  }
}

export interface GeneratedAssetArtifact {
  category: 'outfit' | 'accessory' | 'object' | 'environment';
  name: string;
  imageUrl?: string;
  articulatedAsset?: ArticulatedAssetSpec;
  manifest?: AssetSpatialManifest;
  manifestSource?: 'ai' | 'fallback';
  manifestDiagnostic?: string;
  cacheKey: string;
}

export function buildCanonicalAssetCacheKey(
  category: 'outfit' | 'accessory' | 'object' | 'environment',
  descriptor: string,
  colorHint = ''
): string {
  const norm = `${category}:${descriptor.trim().toLowerCase()}:${colorHint.trim().toLowerCase()}`;
  return norm.replace(/\s+/g, '_');
}

export interface AIInterpretRequest {
  taskId: string;
  prompt: string;
  model?: string;
  generateImages?: boolean;
  currentState: Pick<
    CharacterState,
    'role' | 'expression' | 'outfit' | 'accessories' | 'objects' | 'scene'
  >;
  cachedKeys?: string[];
  freshRegenerate?: boolean;
  variationNonce?: string;
}

export interface PlannedManifestArtifact {
  category: 'outfit' | 'accessory' | 'object' | 'environment';
  name: string;
  socket?: string;
  physicsMode?: string;
  manifest: AssetSpatialManifest;
  manifestSource: 'ai' | 'fallback';
  manifestDiagnostic?: string;
  usageSummary?: TaskCostSummary;
}

export interface AIInterpretResponse {
  taskId: string;
  interpretation: AIInterpretationResult;
  generatedAssets: GeneratedAssetArtifact[];
  plannedManifests?: PlannedManifestArtifact[];
  usageSummary: TaskCostSummary;
}

export interface AIAssetGenerateRequest {
  taskId: string;
  category: 'outfit' | 'accessory' | 'object' | 'environment';
  name: string;
  imagePrompt: string;
  model?: string;
  description?: string;
  socket?: string;
  physicsMode?: string;
  currentAction?: string;
  primaryColor?: string;
  secondaryColor?: string;
  manifest?: AssetSpatialManifest;
  preferDynamicSynthesis?: boolean;
  sceneContext?: string;
  freshRegenerate?: boolean;
}

export interface AIAssetGenerateResponse {
  taskId: string;
  imageUrl?: string;
  articulatedAsset?: ArticulatedAssetSpec;
  manifest?: AssetSpatialManifest;
  manifestSource?: 'ai' | 'fallback';
  manifestDiagnostic?: string;
  usageSummary: TaskCostSummary;
}

/**
 * Provider-agnostic AI interface so OpenAI can be swapped for any backend
 * without rewriting the character animation, face, or rendering engines.
 */
export interface AIProvider {
  readonly providerName: string;
  interpretPrompt(request: AIInterpretRequest): Promise<AIInterpretResponse>;
  generateAssetImage(request: AIAssetGenerateRequest): Promise<AIAssetGenerateResponse>;
  planVFXManifest?(prompt: string, model?: string): Promise<import('../../shared-types/src/index').VFXManifest>;
  planVFXManifests?(prompt: string, model?: string): Promise<import('../../shared-types/src/index').VFXManifest[]>;
}

/**
 * Browser-safe HTTP provider that delegates to secure server-side endpoints.
 */
export class HttpAIProvider implements AIProvider {
  public readonly providerName = 'http-server-proxy';
  private baseUrl: string;
  private authToken?: string | (() => string | undefined);

  constructor(baseUrl = '/api/ai', authToken?: string | (() => string | undefined)) {
    this.baseUrl = baseUrl;
    this.authToken = authToken;
  }

  private getAuthHeader(): Record<string, string> {
    const resolved =
      typeof this.authToken === 'function' ? this.authToken() : this.authToken;
    const token = typeof resolved === 'string' ? resolved.trim() : '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  private async postJsonWithWarmupRetry(
    url: string,
    payload: unknown,
    fallbackLabel: string
  ): Promise<Record<string, unknown>> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(url, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Cache-Control': 'no-cache, no-store',
          ...this.getAuthHeader(),
        },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      const trimmed = rawText.replace(/^\uFEFF/, '').trim();
      const contentType = res.headers.get('content-type') ?? '';
      const isHtml = contentType.includes('text/html') || trimmed.startsWith('<');

      if (isHtml && attempt === 0) {
        // Container/proxy may have just woken up from sleep; retry once after a short delay
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }

      let data: Record<string, unknown> = {};
      try {
        data = trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
      } catch {
        if (!res.ok) {
          throw new Error(`${fallbackLabel} failed (${res.status}).`);
        }
        if (isHtml) {
          const titleMatch = trimmed.match(/<title>([^<]{1,80})<\/title>/i);
          const hint = titleMatch?.[1] ? ` [${titleMatch[1].trim()}]` : '';
          throw new Error(
            `${fallbackLabel} received HTML instead of JSON (${res.status})${hint}. Please refresh the page or verify the server is running.`
          );
        }
        throw new Error(
          `${fallbackLabel} received truncated or non-JSON data (${res.status}, ${rawText.length} bytes).`
        );
      }

      if (!res.ok) {
        const baseErr =
          (typeof data.error === 'string' && data.error) || `${fallbackLabel} failed (${res.status}).`;
        const detailStr =
          Array.isArray(data.details) && data.details.length > 0
            ? ` (${data.details.slice(0, 3).join('; ')})`
            : '';
        throw new Error(`${baseErr}${detailStr}`);
      }

      return data;
    }

    throw new Error(`${fallbackLabel} did not receive a valid JSON response.`);
  }

  public async interpretPrompt(request: AIInterpretRequest): Promise<AIInterpretResponse> {
    const data = await this.postJsonWithWarmupRetry(
      `${this.baseUrl}/interpret`,
      request,
      'AI interpretation request'
    );

    if (!data.interpretation || typeof data.interpretation !== 'object') {
      throw new Error('AI response was missing interpretation data.');
    }

    return {
      ...(data as unknown as AIInterpretResponse),
      generatedAssets: Array.isArray(data.generatedAssets) ? data.generatedAssets : [],
    };
  }

  public async generateAssetImage(request: AIAssetGenerateRequest): Promise<AIAssetGenerateResponse> {
    const data = await this.postJsonWithWarmupRetry(
      `${this.baseUrl}/generate-asset`,
      request,
      'AI asset generation'
    );
    return data as unknown as AIAssetGenerateResponse;
  }

  public async planManifest(
    request: Omit<AIAssetGenerateRequest, 'manifest' | 'preferDynamicSynthesis'>
  ): Promise<{
    manifest: AssetSpatialManifest;
    manifestSource: 'ai' | 'fallback';
    manifestDiagnostic?: string;
    usageSummary?: TaskCostSummary;
  }> {
    const data = await this.postJsonWithWarmupRetry(
      `${this.baseUrl}/plan-manifest`,
      request,
      'AI manifest planning'
    );
    return data as unknown as {
      manifest: AssetSpatialManifest;
      manifestSource: 'ai' | 'fallback';
      manifestDiagnostic?: string;
      usageSummary?: TaskCostSummary;
    };
  }

  public async planDomain(
    domain: 'clothing' | 'objects' | 'accessories' | 'background' | 'motion' | 'vfx',
    request: { taskId: string; prompt: string; model?: string; currentState?: unknown }
  ): Promise<AIInterpretResponse> {
    const data = await this.postJsonWithWarmupRetry(
      `${this.baseUrl}/${domain}`,
      request,
      `${domain} manifest planning`
    );
    return {
      ...(data as unknown as AIInterpretResponse),
      generatedAssets: Array.isArray(data.generatedAssets) ? (data.generatedAssets as unknown[]) : [],
      plannedManifests: Array.isArray(data.plannedManifests)
        ? (data.plannedManifests as PlannedManifestArtifact[])
        : undefined,
    } as AIInterpretResponse;
  }

  public async planAll(request: {
    taskId: string;
    prompt: string;
    model?: string;
    domains: {
      clothing: boolean;
      objects: boolean;
      accessories: boolean;
      background: boolean;
      animation: boolean;
    };
    currentState?: unknown;
  }): Promise<AIInterpretResponse> {
    const data = await this.postJsonWithWarmupRetry(
      `${this.baseUrl}/all`,
      request,
      'all-in-one manifest planning'
    );
    return {
      ...(data as unknown as AIInterpretResponse),
      generatedAssets: Array.isArray(data.generatedAssets) ? (data.generatedAssets as unknown[]) : [],
      plannedManifests: Array.isArray(data.plannedManifests)
        ? (data.plannedManifests as PlannedManifestArtifact[])
        : undefined,
    } as AIInterpretResponse;
  }
}

const VALID_ACTIONS = new Set<string>(MOTION_ACTION_VERBS);
const VALID_SOCKETS = new Set<string>(ATTACHMENT_SOCKETS);
const VALID_EXPRESSIONS = new Set<string>(FACIAL_EXPRESSION_NAMES);
const VALID_HAND_POSES = new Set<string>(HAND_POSE_NAMES);

const HAND_POSE_ALIAS_MAP: Record<string, string> = {
  fist: 'closed',
  close: 'closed',
  closed_fist: 'closed',
  grasp: 'grip',
  grab: 'grip',
  hold: 'grip',
  palm: 'clap',
  flat: 'clap',
  pointing: 'point',
  index: 'point',
  victory: 'peace',
  peace_sign: 'peace',
  v_sign: 'peace',
  thumb_up: 'thumbs_up',
  thumbsup: 'thumbs_up',
  like: 'thumbs_up',
  flip_off: 'middle_finger',
  fuck: 'middle_finger',
  fuck_off: 'middle_finger',
  ok: 'pinch',
};

const EXPRESSION_ALIAS_MAP: Record<string, string> = {
  joy: 'happy',
  joyful: 'happy',
  cheerful: 'happy',
  glad: 'happy',
  giggle: 'laughing',
  chuckle: 'laughing',
  lol: 'laughing',
  gasp: 'surprised',
  shocked: 'surprised',
  amazed: 'surprised',
  weep: 'crying',
  sobbing: 'crying',
  tears: 'crying',
  upset: 'sad',
  unhappy: 'sad',
  mad: 'angry',
  furious: 'angry',
  concentrating: 'focused',
  focus: 'focused',
  curious: 'thinking',
  hmm: 'thinking',
  cheeky: 'playful_tongue',
  tongue: 'playful_tongue',
  thrilled: 'excited',
};

const SOCKET_ALIAS_MAP: Record<string, string> = {
  pelvis: 'waist',
  hip: 'waist',
  hips: 'waist',
  waist_belt: 'waist',
  belt: 'waist',
  belly: 'waist',
  torso_waist: 'waist',
  collar: 'neck',
  neck_center: 'neck',
  throat: 'neck',
  chest: 'chest_center',
  torso: 'chest_center',
  back: 'back_wings',
  wings: 'back_wings',
  head: 'head_top',
  top_head: 'head_top',
  eyes: 'eyes_bridge',
  nose: 'eyes_bridge',
  mouth: 'mouth_target',
  wrist: 'right_wrist',
  right_arm: 'right_wrist',
  left_arm: 'left_wrist',
  hand: 'right_hand_grip',
  right_hand: 'right_hand_grip',
  left_hand: 'left_hand_grip',
  ground: 'ground_front',
  floor: 'ground_front',
  seat: 'scene_seat',
};

export function normalizeSocket(raw: unknown, fallback = 'ground_front'): string {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
  if (VALID_SOCKETS.has(s)) return s;
  if (SOCKET_ALIAS_MAP[s]) return SOCKET_ALIAS_MAP[s];
  return VALID_SOCKETS.has(fallback) ? fallback : 'ground_front';
}

function normalizeExpressionName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_EXPRESSIONS.has(s)) return s;
  if (EXPRESSION_ALIAS_MAP[s]) return EXPRESSION_ALIAS_MAP[s];
  return undefined;
}

const CHOREOGRAPHY_KEYFRAME_PRESETS: Record<
  string,
  Array<{
    at: number;
    boneRotations?: Record<string, number>;
    boneOffsets?: Record<string, { x: number; y: number }>;
    boneScales?: Record<string, { x: number; y: number }>;
    handGripClosed?: 'left' | 'right' | 'both' | null;
    leftHandPose?: HandPoseName;
    rightHandPose?: HandPoseName;
  }>
> = {
  bow: [
    { at: 0, boneRotations: { spine: 0, chest: 0, head: 0 } },
    { at: 0.45, boneRotations: { spine: 0.28, chest: 0.32, head: 0.25, left_upper_arm: 0.25, right_upper_arm: -0.25 } },
    { at: 1, boneRotations: { spine: 0, chest: 0, head: 0 } },
  ],
  salute: [
    { at: 0, boneRotations: { right_upper_arm: -0.2, right_forearm: 0 } },
    { at: 0.35, boneRotations: { right_upper_arm: -1.65, right_forearm: -1.35, chest: -0.04 }, rightHandPose: 'clap' },
    { at: 0.85, boneRotations: { right_upper_arm: -1.65, right_forearm: -1.35, chest: -0.04 }, rightHandPose: 'clap' },
    { at: 1, boneRotations: { right_upper_arm: -0.2, right_forearm: 0 } },
  ],
  clap: [
    { at: 0, boneRotations: { left_upper_arm: 0.9, left_forearm: 0.7, right_upper_arm: -0.9, right_forearm: -0.7 } },
    { at: 0.5, boneRotations: { left_upper_arm: 1.15, left_forearm: 1.45, right_upper_arm: -1.15, right_forearm: -1.45 } },
    { at: 1, boneRotations: { left_upper_arm: 0.9, left_forearm: 0.7, right_upper_arm: -0.9, right_forearm: -0.7 } },
  ],
  punch: [
    { at: 0, boneRotations: { right_upper_arm: -0.8, right_forearm: -1.2, chest: 0.12 }, handGripClosed: 'both' },
    { at: 0.4, boneRotations: { right_upper_arm: -1.55, right_forearm: -0.1, chest: -0.16, left_upper_arm: 0.6, left_forearm: 1.1 }, handGripClosed: 'both' },
    { at: 0.75, boneRotations: { left_upper_arm: 1.55, left_forearm: 0.1, chest: 0.16, right_upper_arm: -0.6, right_forearm: -1.1 }, handGripClosed: 'both' },
    { at: 1, boneRotations: { right_upper_arm: -0.8, right_forearm: -1.2, chest: 0.08 }, handGripClosed: 'both' },
  ],
  shrug: [
    { at: 0, boneRotations: { left_upper_arm: 0.2, right_upper_arm: -0.2, head: 0 } },
    { at: 0.5, boneRotations: { left_shoulder: -0.22, right_shoulder: 0.22, left_upper_arm: 0.85, left_forearm: 1.0, right_upper_arm: -0.85, right_forearm: -1.0, head: 0.15 } },
    { at: 1, boneRotations: { left_upper_arm: 0.2, right_upper_arm: -0.2, head: 0 } },
  ],
  stretch: [
    { at: 0, boneRotations: { left_upper_arm: 0.2, right_upper_arm: -0.2 } },
    { at: 0.5, boneRotations: { left_upper_arm: 2.5, right_upper_arm: -2.5, left_forearm: 0.15, right_forearm: -0.15 }, boneOffsets: { root: { x: 0, y: -6 } } },
    { at: 1, boneRotations: { left_upper_arm: 0.2, right_upper_arm: -0.2 } },
  ],
  dab: [
    { at: 0, boneRotations: { left_upper_arm: 0, right_upper_arm: 0, head: 0 } },
    { at: 0.5, boneRotations: { left_upper_arm: 1.95, left_forearm: 1.2, right_upper_arm: -2.25, right_forearm: -0.1, head: 0.35, chest: -0.14 } },
    { at: 1, boneRotations: { left_upper_arm: 0, right_upper_arm: 0, head: 0 } },
  ],
  belly_dance: [
    {
      at: 0,
      boneOffsets: { pelvis: { x: -8, y: 2 } },
      boneRotations: {
        pelvis: -0.16,
        waist: 0.14,
        spine: 0.1,
        chest: 0.12,
        head: -0.06,
        left_shoulder: 0.14,
        right_shoulder: -0.14,
        left_upper_arm: 1.55,
        left_forearm: 0.92,
        left_wrist: -0.35,
        right_upper_arm: -1.1,
        right_forearm: -1.15,
        right_wrist: 0.4,
        left_thigh: 0.14,
        left_lower_leg: -0.18,
        right_thigh: -0.06,
      },
    },
    {
      at: 0.25,
      boneOffsets: { pelvis: { x: 0, y: 6 } },
      boneRotations: {
        pelvis: 0.03,
        waist: -0.03,
        spine: -0.03,
        chest: 0.05,
        head: 0.04,
        left_upper_arm: 1.95,
        left_forearm: 0.72,
        left_wrist: 0.25,
        right_upper_arm: -1.95,
        right_forearm: -0.72,
        right_wrist: -0.25,
        left_thigh: 0.1,
        right_thigh: -0.1,
      },
    },
    {
      at: 0.5,
      boneOffsets: { pelvis: { x: 8, y: 2 } },
      boneRotations: {
        pelvis: 0.16,
        waist: -0.14,
        spine: -0.1,
        chest: -0.12,
        head: 0.06,
        left_shoulder: 0.14,
        right_shoulder: -0.14,
        left_upper_arm: 1.1,
        left_forearm: 1.15,
        left_wrist: -0.4,
        right_upper_arm: -1.55,
        right_forearm: -0.92,
        right_wrist: 0.35,
        left_thigh: 0.06,
        right_thigh: -0.14,
        right_lower_leg: 0.18,
      },
    },
    {
      at: 0.75,
      boneOffsets: { pelvis: { x: 0, y: 6 } },
      boneRotations: {
        pelvis: -0.03,
        waist: 0.03,
        spine: 0.03,
        chest: -0.05,
        head: -0.04,
        left_upper_arm: 1.75,
        left_forearm: 0.85,
        left_wrist: 0.25,
        right_upper_arm: -1.75,
        right_forearm: -0.85,
        right_wrist: -0.25,
        left_thigh: 0.1,
        right_thigh: -0.1,
      },
    },
    {
      at: 1,
      boneOffsets: { pelvis: { x: -8, y: 2 } },
      boneRotations: {
        pelvis: -0.16,
        waist: 0.14,
        spine: 0.1,
        chest: 0.12,
        head: -0.06,
        left_shoulder: 0.14,
        right_shoulder: -0.14,
        left_upper_arm: 1.55,
        left_forearm: 0.92,
        left_wrist: -0.35,
        right_upper_arm: -1.1,
        right_forearm: -1.15,
        right_wrist: 0.4,
        left_thigh: 0.14,
        left_lower_leg: -0.18,
        right_thigh: -0.06,
      },
    },
  ],
  ballet: [
    {
      at: 0,
      boneOffsets: { root: { x: 0, y: -4 } },
      boneRotations: {
        chest: -0.05,
        left_upper_arm: 1.95,
        left_forearm: 0.65,
        right_upper_arm: -1.95,
        right_forearm: -0.65,
        right_thigh: -0.28,
        right_lower_leg: 0.35,
      },
    },
    {
      at: 0.5,
      boneOffsets: { root: { x: 0, y: -18 } },
      boneRotations: {
        chest: 0.05,
        head: -0.08,
        left_upper_arm: 2.65,
        left_forearm: 0.35,
        right_upper_arm: -1.4,
        right_forearm: -0.9,
        left_thigh: 0.32,
        left_lower_leg: -0.45,
      },
    },
    {
      at: 1,
      boneOffsets: { root: { x: 0, y: -4 } },
      boneRotations: {
        chest: -0.05,
        left_upper_arm: 1.95,
        left_forearm: 0.65,
        right_upper_arm: -1.95,
        right_forearm: -0.65,
        right_thigh: -0.28,
        right_lower_leg: 0.35,
      },
    },
  ],
};

const ACTION_ALIAS_MAP: Record<string, string> = {
  play_football: 'kick',
  play_soccer: 'kick',
  football: 'kick',
  soccer: 'kick',
  kick_ball: 'kick',
  fire: 'shoot',
  fire_gun: 'shoot',
  shoot_gun: 'shoot',
  gunshot: 'shoot',
  blast: 'shoot',
  cast_spell: 'shoot',
  toss: 'throw',
  pitch: 'throw',
  fling: 'throw',
  hurl: 'throw',
  throw_ball: 'throw',
  throw_object: 'throw',
  launch_ball: 'throw',
  juggle: 'juggle_ball',
  juggle_football: 'juggle_ball',
  keepy_uppy: 'juggle_ball',
  type: 'type_laptop',
  typing: 'type_laptop',
  use_laptop: 'type_laptop',
  work_on_laptop: 'type_laptop',
  code: 'type_laptop',
  dribble: 'walk_in_place',
  run: 'walk_in_place',
  walk: 'walk_in_place',
  smile: 'set_expression',
  laugh: 'set_expression',
  frown: 'set_expression',
  cry: 'set_expression',
  weep: 'set_expression',
  raise_hand: 'raise_arms',
  raise_hands: 'raise_arms',
  raise_arm: 'raise_arms',
  lift_arm: 'raise_arms',
  hands_up: 'raise_arms',
  arms_up: 'raise_arms',
  lower_hand: 'lower_arms',
  lower_hands: 'lower_arms',
  arms_down: 'lower_arms',
  raise_leg: 'lift_leg',
  raise_legs: 'lift_leg',
  lift_legs: 'lift_leg',
  leg_up: 'lift_leg',
  legs_up: 'lift_leg',
  high_knees: 'lift_leg',
  knee_lift: 'lift_leg',
  march: 'lift_leg',
  marching: 'lift_leg',
  پا_بالا: 'lift_leg',
  پاها_بالا: 'lift_leg',
  بالا_بردن_پا: 'lift_leg',
  بالا_آوردن_پا: 'lift_leg',
  بالا_آوردن_پاها: 'lift_leg',
  پاهاتو_بالا_بیار: 'lift_leg',
  پاهاشو_بالا_بیار: 'lift_leg',
  پاشو_بالا_بیار: 'lift_leg',
  زانو_بالا: 'lift_leg',
  pickup: 'pick_up',
  grab: 'pick_up',
  grab_object: 'pick_up',
  pick_up_object: 'pick_up',
  برداشتن: 'pick_up',
  بردار: 'pick_up',
  بگیر: 'pick_up',
  sit_down: 'sit',
  crouch: 'sit',
  squat: 'sit',
  نشستن: 'sit',
  بشین: 'sit',
  stand_up: 'stand',
  بلند_شو: 'stand',
  بایست: 'stand',
  eat_banana: 'eat',
  bite: 'eat',
  drink: 'eat',
  sip: 'eat',
  بخور: 'eat',
  خوردن: 'eat',
  بنوش: 'eat',
  nod_head: 'nod',
  سر_تکون: 'nod',
  shake: 'shake_head',
  shake_no: 'shake_head',
  lower_arms: 'lower_arms',
  pose: 'custom_pose',
  bow: 'custom_pose',
  salute: 'custom_pose',
  clap: 'clap',
  applaud: 'clap',
  applause: 'clap',
  clapping: 'clap',
  cheer_clap: 'clap',
  middle_finger: 'hand_gesture',
  flip_off: 'hand_gesture',
  fuck: 'hand_gesture',
  fuck_off: 'hand_gesture',
  peace: 'hand_gesture',
  peace_sign: 'hand_gesture',
  victory: 'hand_gesture',
  thumbs_up: 'hand_gesture',
  thumbsup: 'hand_gesture',
  like: 'hand_gesture',
  point: 'hand_gesture',
  pointing: 'hand_gesture',
  finger_gun: 'hand_gesture',
  pinch: 'hand_gesture',
  ok_pinch: 'hand_gesture',
  gesture: 'hand_gesture',
  hold_both: 'hold',
  grab_both: 'hold',
  hug_hold: 'hold',
  punch: 'custom_pose',
  box: 'custom_pose',
  boxing: 'custom_pose',
  shrug: 'custom_pose',
  stretch: 'custom_pose',
  dab: 'custom_pose',
  belly_dance: 'custom_pose',
  bellydance: 'custom_pose',
  arabic_dance: 'custom_pose',
  persian_dance: 'custom_pose',
  oriental_dance: 'custom_pose',
  dance_arabic: 'custom_pose',
  ballet: 'custom_pose',
  hip_sway: 'custom_pose',
  spin: 'rotate',
  turn: 'rotate',
  celebrate: 'cheer',
  balance: 'balance_head',
  head_balance: 'balance_head',
  think: 'think_pose',
  drive: 'steer',
  ride: 'steer',
  ride_bike: 'steer',
  ride_bicycle: 'steer',
  ride_train: 'steer',
  drive_train: 'steer',
  steer_train: 'steer',
  sail: 'steer',
  ride_boat: 'steer',
  fly_rocket: 'steer',
  ride_horse: 'steer',
  cycling: 'steer',
  pedal: 'steer',
  pedaling: 'steer',
  pilot: 'steer',
  pilot_plane: 'steer',
  fly_plane: 'steer',
  fly_airplane: 'steer',
  ride_plane: 'steer',
  hover: 'fly',
  soar: 'fly',
  flap: 'flap_wings',
  flap_wing: 'flap_wings',
  wings: 'flap_wings',
  dive: 'swim',
  freestyle: 'swim',
  flip: 'backflip',
  back_flip: 'backflip',
  somersault: 'backflip',
  front_flip: 'frontflip',
  hand_stand: 'handstand',
  cart_wheel: 'cartwheel',
  splits: 'split',
  whistle: 'whistle',
  whistling: 'whistle',
  blow_whistle: 'whistle',
  سوت: 'whistle',
  سوت_بزن: 'whistle',
  سوت_زدن: 'whistle',
  stick_tongue: 'stick_tongue',
  stick_out_tongue: 'stick_tongue',
  tongue: 'stick_tongue',
  tongue_out: 'stick_tongue',
  blep: 'stick_tongue',
  show_tongue: 'stick_tongue',
  lick: 'stick_tongue',
  زبون: 'stick_tongue',
  زبون_درازی: 'stick_tongue',
  زبان_درازی: 'stick_tongue',
  put_on: 'wear',
  put_on_glasses: 'wear',
  put_on_sunglasses: 'wear',
  wear_glasses: 'wear',
  wear_sunglasses: 'wear',
  adjust_glasses: 'wear',
  fix_glasses: 'wear',
  take_off: 'remove_wearable',
  take_off_glasses: 'remove_wearable',
  remove_glasses: 'remove_wearable',
  remove_hat: 'remove_wearable',
  blow_kiss: 'blow_kiss',
  kiss: 'blow_kiss',
  send_kiss: 'blow_kiss',
  flying_kiss: 'blow_kiss',
  air_kiss: 'blow_kiss',
  mwah: 'blow_kiss',
  بوس: 'blow_kiss',
  بوسه: 'blow_kiss',
  بوس_بفرست: 'blow_kiss',
  بوسه_بفرست: 'blow_kiss',
  بوسیدن: 'blow_kiss',
  بوس_بده: 'blow_kiss',
  دست_بالا: 'raise_arms',
  دستا_بالا: 'raise_arms',
  دستها_بالا: 'raise_arms',
  دست_ها_بالا: 'raise_arms',
  دستاتو_ببر_بالا: 'raise_arms',
  دست_هاتو_ببر_بالا: 'raise_arms',
  دستاتو_بیار_بالا: 'raise_arms',
  بالا_بردن_دست: 'raise_arms',
  repair: 'repair',
  repair_car: 'repair',
  repair_motor: 'repair',
  fix: 'repair',
  fix_car: 'repair',
  fix_motor: 'repair',
  wrench: 'repair',
  wrenching: 'repair',
  tighten: 'repair',
  tighten_bolt: 'repair',
  mechanic: 'repair',
  mechanic_work: 'repair',
  tinker: 'repair',
  تعمیر: 'repair',
  تعمیر_کن: 'repair',
  تعمیر_کردن: 'repair',
  درست_کن: 'repair',
  آچار: 'repair',
  اچار: 'repair',
  آچار_بزن: 'repair',
  اچار_بزن: 'repair',
  مکانیک: 'repair',
};

function stripNullValues(val: unknown): unknown {
  if (val === null) return undefined;
  if (Array.isArray(val)) {
    return val.map(stripNullValues).filter((v) => v !== undefined);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === null) continue;
      const cleaned = stripNullValues(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return val;
}

const VALID_BONE_ID_SET = new Set<string>(BONE_IDS);

function coerceFiniteNumber(val: unknown, depth = 0): number | undefined {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : undefined;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : undefined;
  }
  if (depth < 2 && val && typeof val === 'object' && !Array.isArray(val)) {
    const rec = val as Record<string, unknown>;
    for (const key of ['angle', 'rotation', 'rot', 'rad', 'radians', 'value', 'val', 'amount', 'z', 'y', 'x']) {
      if (rec[key] !== undefined) {
        const inner = coerceFiniteNumber(rec[key], depth + 1);
        if (inner !== undefined) return inner;
      }
    }
  }
  return undefined;
}

function filterBoneRotations(rec: unknown): Record<string, number> | undefined {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec as Record<string, unknown>)) {
    if (!VALID_BONE_ID_SET.has(k)) continue;
    const n = coerceFiniteNumber(v);
    if (n !== undefined) {
      out[k] = Math.max(-6.4, Math.min(6.4, n));
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function coerceVec2(
  val: unknown,
  min: number,
  max: number,
  fallbackX: number,
  fallbackY: number
): { x: number; y: number } | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) {
    const c = Math.max(min, Math.min(max, val));
    return { x: c, y: c };
  }
  if (Array.isArray(val) && val.length >= 2) {
    const nx = coerceFiniteNumber(val[0]);
    const ny = coerceFiniteNumber(val[1]);
    if (nx !== undefined || ny !== undefined) {
      return {
        x: Math.max(min, Math.min(max, nx ?? fallbackX)),
        y: Math.max(min, Math.min(max, ny ?? fallbackY)),
      };
    }
  }
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const rec = val as Record<string, unknown>;
    const nx = coerceFiniteNumber(rec.x ?? rec.dx ?? rec.offsetX ?? rec.scaleX);
    const ny = coerceFiniteNumber(rec.y ?? rec.dy ?? rec.offsetY ?? rec.scaleY);
    if (nx !== undefined || ny !== undefined) {
      return {
        x: Math.max(min, Math.min(max, nx ?? fallbackX)),
        y: Math.max(min, Math.min(max, ny ?? fallbackY)),
      };
    }
  }
  return undefined;
}

const STRUCTURAL_OUTFIT_BONES = new Set<string>([
  'root',
  'body_pivot',
  'pelvis',
  'waist',
  'spine',
  'chest',
  'neck',
  'head',
  'left_shoulder',
  'right_shoulder',
  'left_upper_arm',
  'right_upper_arm',
  'left_forearm',
  'right_forearm',
  'left_lower_leg',
  'right_lower_leg',
  'left_foot',
  'right_foot',
]);

function filterBoneVec2(
  rec: unknown,
  min: number,
  max: number,
  fallbackX: number,
  fallbackY: number,
  clampStructuralScale = false
): Record<string, { x: number; y: number }> | undefined {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return undefined;
  const out: Record<string, { x: number; y: number }> = {};
  for (const [k, v] of Object.entries(rec as Record<string, unknown>)) {
    if (!VALID_BONE_ID_SET.has(k)) continue;
    const effMin = clampStructuralScale && STRUCTURAL_OUTFIT_BONES.has(k) ? Math.max(min, 0.85) : min;
    const effMax = clampStructuralScale && STRUCTURAL_OUTFIT_BONES.has(k) ? Math.min(max, 1.15) : max;
    const vec = coerceVec2(v, effMin, effMax, fallbackX, fallbackY);
    if (vec) {
      out[k] = vec;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeHandGrip(val: unknown): 'left' | 'right' | 'both' | undefined {
  if (val === 'left' || val === 'right' || val === 'both') return val;
  if (val === true) return 'both';
  return undefined;
}

function sanitizeHandPose(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_HAND_POSES.has(s)) return s;
  if (HAND_POSE_ALIAS_MAP[s]) return HAND_POSE_ALIAS_MAP[s];
  return undefined;
}

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  const n = coerceFiniteNumber(val);
  if (n === undefined) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizePixelSprite(raw: unknown): {
  width: number;
  height: number;
  rows: string[];
  palette: Record<string, string>;
} | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.rows) || rec.rows.length < 4 || !rec.palette || typeof rec.palette !== 'object') {
    return undefined;
  }
  const cleanRows = rec.rows
    .filter((r): r is string => typeof r === 'string' && r.length >= 4)
    .slice(0, 32);
  if (cleanRows.length < 4) return undefined;
  const targetW = Math.min(32, Math.max(4, Math.max(...cleanRows.map((r) => r.length))));
  const normalizedRows = cleanRows.map((r) => r.slice(0, targetW).padEnd(targetW, '.'));
  const cleanPalette: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec.palette as Record<string, unknown>)) {
    if (k.length !== 1 || k === '.' || typeof v !== 'string') continue;
    const trimmed = v.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
      cleanPalette[k] = trimmed;
    }
  }
  if (Object.keys(cleanPalette).length === 0) return undefined;
  return {
    width: targetW,
    height: normalizedRows.length,
    rows: normalizedRows,
    palette: cleanPalette,
  };
}

function sanitizeHexColor(val: unknown, fallback = '#94A3B8'): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return fallback;
}

export function sanitizeArticulatedAssetSpec(raw: unknown): ArticulatedAssetSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const cleaned = stripNullValues(structuredClone(raw)) as Record<string, unknown>;
  const candidate =
    cleaned.articulatedAsset && typeof cleaned.articulatedAsset === 'object'
      ? (cleaned.articulatedAsset as Record<string, unknown>)
      : cleaned.asset && typeof cleaned.asset === 'object'
        ? (cleaned.asset as Record<string, unknown>)
        : cleaned.spec && typeof cleaned.spec === 'object'
          ? (cleaned.spec as Record<string, unknown>)
          : cleaned;

  if (!Array.isArray(candidate.parts) || candidate.parts.length === 0) {
    return undefined;
  }

  const normalizeLayer = (val: unknown): 'behind_character' | 'between_legs' | 'with_socket' | 'in_front_of_character' => {
    const s = typeof val === 'string' ? val.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
    if (s === 'behind_character' || s === 'behind' || s === 'back') return 'behind_character';
    if (s === 'between_legs' || s === 'between' || s === 'middle') return 'between_legs';
    if (s === 'with_socket' || s === 'socket' || s === 'attached') return 'with_socket';
    return 'in_front_of_character';
  };

  const normalizeOp = (val: unknown): 'rect' | 'ellipse' | 'line' | 'poly' | 'pixels' | '' => {
    const s = typeof val === 'string' ? val.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
    if (s === 'rect' || s === 'rectangle' || s === 'box' || s === 'square') return 'rect';
    if (s === 'ellipse' || s === 'circle' || s === 'oval' || s === 'ring') return 'ellipse';
    if (s === 'line' || s === 'stroke' || s === 'segment') return 'line';
    if (s === 'poly' || s === 'polygon' || s === 'triangle' || s === 'path') return 'poly';
    if (s === 'pixels' || s === 'pixel_grid' || s === 'bitmap' || s === 'sprite' || s === 'grid') return 'pixels';
    return '';
  };

  const validAnchor = new Set(['ground', 'socket', 'seat']);
  const anchorRaw = typeof candidate.anchorMode === 'string' ? candidate.anchorMode.trim().toLowerCase() : 'ground';
  const anchorMode = (validAnchor.has(anchorRaw) ? anchorRaw : 'ground') as 'ground' | 'socket' | 'seat';

  const validMotionTypes = new Set(['static', 'spin', 'oscillate', 'pedal_orbit', 'flap', 'follow_character_bone']);
  const validChains = new Set(['left_arm', 'right_arm', 'left_leg', 'right_leg']);

  const seenIds = new Set<string>();
  const sanitizedParts: unknown[] = [];

  for (let idx = 0; idx < Math.min(24, candidate.parts.length); idx++) {
    const rawPart = candidate.parts[idx];
    if (!rawPart || typeof rawPart !== 'object' || Array.isArray(rawPart)) continue;
    const p = rawPart as Record<string, unknown>;
    const rawId = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `part_${idx}`;
    const partId = seenIds.has(rawId) ? `${rawId}_${idx}` : rawId;
    seenIds.add(partId);

    if (!Array.isArray(p.shapes) || p.shapes.length === 0) continue;
    const sanitizedShapes: unknown[] = [];
    for (const rawShape of p.shapes.slice(0, 64)) {
      if (!rawShape || typeof rawShape !== 'object' || Array.isArray(rawShape)) continue;
      const sh = rawShape as Record<string, unknown>;
      const op = normalizeOp(sh.op ?? sh.type ?? sh.kind ?? sh.shape ?? (Array.isArray(sh.points) ? 'poly' : Array.isArray(sh.rows) ? 'pixels' : undefined));
      if (!op) continue;

      const shapeOut: Record<string, unknown> = {
        op,
        color: sanitizeHexColor(sh.color ?? sh.fill ?? sh.strokeColor ?? sh.stroke ?? sh.hex, '#94A3B8'),
      };

      if (op === 'rect') {
        shapeOut.x = clampFinite(sh.x, -112, 112, 0);
        shapeOut.y = clampFinite(sh.y, -112, 112, 0);
        shapeOut.w = clampFinite(sh.w ?? sh.width, 1, 112, 4);
        shapeOut.h = clampFinite(sh.h ?? sh.height, 1, 112, 4);
        if (typeof sh.hollow === 'boolean') shapeOut.hollow = sh.hollow;
        if (sh.thickness !== undefined) shapeOut.thickness = clampFinite(sh.thickness, 1, 24, 1);
      } else if (op === 'ellipse') {
        shapeOut.cx = clampFinite(sh.cx ?? sh.x, -112, 112, 8);
        shapeOut.cy = clampFinite(sh.cy ?? sh.y, -112, 112, 8);
        shapeOut.rx = clampFinite(sh.rx ?? sh.r ?? sh.radius, 1, 56, 4);
        shapeOut.ry = clampFinite(sh.ry ?? sh.r ?? sh.radius, 1, 56, 4);
        if (typeof sh.hollow === 'boolean') shapeOut.hollow = sh.hollow;
        else if (typeof sh.type === 'string' && sh.type.toLowerCase() === 'ring') shapeOut.hollow = true;
        if (sh.thickness !== undefined) shapeOut.thickness = clampFinite(sh.thickness, 1, 24, 2);
      } else if (op === 'line') {
        shapeOut.x1 = clampFinite(sh.x1, -112, 112, 0);
        shapeOut.y1 = clampFinite(sh.y1, -112, 112, 0);
        shapeOut.x2 = clampFinite(sh.x2, -112, 112, 8);
        shapeOut.y2 = clampFinite(sh.y2, -112, 112, 8);
        shapeOut.width = clampFinite(sh.width ?? sh.thickness, 1, 16, 1);
      } else if (op === 'poly') {
        const ptsRaw = Array.isArray(sh.points) ? sh.points : [];
        const pts: [number, number][] = [];
        for (const pt of ptsRaw) {
          if (Array.isArray(pt) && pt.length >= 2) {
            pts.push([clampFinite(pt[0], -112, 112, 0), clampFinite(pt[1], -112, 112, 0)]);
          } else if (pt && typeof pt === 'object') {
            const pr = pt as Record<string, unknown>;
            pts.push([clampFinite(pr.x, -112, 112, 0), clampFinite(pr.y, -112, 112, 0)]);
          }
        }
        if (pts.length < 3) continue;
        shapeOut.points = pts;
        if (typeof sh.hollow === 'boolean') shapeOut.hollow = sh.hollow;
        if (sh.thickness !== undefined) shapeOut.thickness = clampFinite(sh.thickness, 1, 24, 1);
      } else if (op === 'pixels') {
        const rows = Array.isArray(sh.rows) ? sh.rows.filter((r): r is string => typeof r === 'string' && r.length > 0) : [];
        if (rows.length === 0) continue;
        const palRaw = sh.palette && typeof sh.palette === 'object' ? (sh.palette as Record<string, unknown>) : {};
        const pal: Record<string, string> = {};
        for (const [pk, pv] of Object.entries(palRaw)) {
          if (pk.length === 1 && pk !== '.') {
            pal[pk] = sanitizeHexColor(pv, '#94A3B8');
          }
        }
        if (Object.keys(pal).length === 0) continue;
        shapeOut.x = clampFinite(sh.x, 0, 112, 0);
        shapeOut.y = clampFinite(sh.y, 0, 112, 0);
        shapeOut.rows = rows.slice(0, 64);
        shapeOut.palette = pal;
      }

      sanitizedShapes.push(shapeOut);
    }

    if (sanitizedShapes.length === 0) continue;

    let cleanMotion: Record<string, unknown> | undefined;
    if (p.motion && typeof p.motion === 'object' && !Array.isArray(p.motion)) {
      const m = p.motion as Record<string, unknown>;
      const mType = typeof m.type === 'string' ? m.type.trim().toLowerCase().replace(/[\s-]+/g, '_') : 'static';
      if (validMotionTypes.has(mType)) {
        cleanMotion = {
          type: mType,
          speed: clampFinite(m.speed, -30, 30, 4),
          amplitude: clampFinite(m.amplitude, -64, 64, 0.3),
          phase: clampFinite(m.phase, -6.4, 6.4, 0),
        };
        if (m.radiusX !== undefined) cleanMotion.radiusX = clampFinite(m.radiusX, 0, 60, 8);
        if (m.radiusY !== undefined) cleanMotion.radiusY = clampFinite(m.radiusY, 0, 60, 11);
        if (typeof m.boneId === 'string' && VALID_BONE_ID_SET.has(m.boneId)) {
          cleanMotion.boneId = m.boneId;
        }
        if (typeof m.syncWithAction === 'boolean') {
          cleanMotion.syncWithAction = m.syncWithAction;
        }
      }
    }

    let cleanGrips: unknown[] | undefined;
    if (Array.isArray(p.ikGrips)) {
      const list: unknown[] = [];
      for (const rawGrip of p.ikGrips.slice(0, 4)) {
        if (!rawGrip || typeof rawGrip !== 'object') continue;
        const g = rawGrip as Record<string, unknown>;
        const chain = typeof g.chain === 'string' ? g.chain.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
        if (!validChains.has(chain)) continue;
        list.push({
          chain,
          offsetX: clampFinite(g.offsetX, -180, 180, 0),
          offsetY: clampFinite(g.offsetY, -180, 180, 0),
          weight: clampFinite(g.weight, 0, 1, 1),
          ...(g.bendDirection === 1 || g.bendDirection === -1 ? { bendDirection: g.bendDirection } : {}),
        });
      }
      if (list.length > 0) cleanGrips = list;
    }

    const partW = Math.round(clampFinite(p.width, 4, 112, 24));
    const partH = Math.round(clampFinite(p.height, 4, 112, 24));
    let finalW = partW;
    let finalH = partH;

    // Auto-add a 1-texel outline gutter when primitives touch outer edges so cel outlines never clip flat
    let minSX = Infinity;
    let minSY = Infinity;
    let maxSX = -Infinity;
    let maxSY = -Infinity;
    for (const s of sanitizedShapes as Array<Record<string, unknown>>) {
      if (s.op === 'rect') {
        const x = Number(s.x);
        const y = Number(s.y);
        const w = Number(s.w);
        const h = Number(s.h);
        minSX = Math.min(minSX, x);
        minSY = Math.min(minSY, y);
        maxSX = Math.max(maxSX, x + w - 1);
        maxSY = Math.max(maxSY, y + h - 1);
      } else if (s.op === 'ellipse') {
        const cx = Number(s.cx);
        const cy = Number(s.cy);
        const rx = Number(s.rx);
        const ry = Number(s.ry);
        minSX = Math.min(minSX, Math.floor(cx - rx));
        minSY = Math.min(minSY, Math.floor(cy - ry));
        maxSX = Math.max(maxSX, Math.ceil(cx + rx));
        maxSY = Math.max(maxSY, Math.ceil(cy + ry));
      } else if (s.op === 'line') {
        minSX = Math.min(minSX, Number(s.x1), Number(s.x2));
        minSY = Math.min(minSY, Number(s.y1), Number(s.y2));
        maxSX = Math.max(maxSX, Number(s.x1), Number(s.x2));
        maxSY = Math.max(maxSY, Number(s.y1), Number(s.y2));
      } else if (s.op === 'poly' && Array.isArray(s.points)) {
        for (const pt of s.points as [number, number][]) {
          minSX = Math.min(minSX, pt[0]);
          minSY = Math.min(minSY, pt[1]);
          maxSX = Math.max(maxSX, pt[0]);
          maxSY = Math.max(maxSY, pt[1]);
        }
      } else if (s.op === 'pixels' && Array.isArray(s.rows)) {
        const ox = Number(s.x ?? 0);
        const oy = Number(s.y ?? 0);
        const rows = s.rows as string[];
        const maxLen = Math.max(...rows.map((r) => r.length));
        minSX = Math.min(minSX, ox);
        minSY = Math.min(minSY, oy);
        maxSX = Math.max(maxSX, ox + maxLen - 1);
        maxSY = Math.max(maxSY, oy + rows.length - 1);
      }
    }

    const needsLeftPad = minSX <= 0;
    const needsTopPad = minSY <= 0;
    const needsRightPad = maxSX >= partW - 1;
    const needsBottomPad = maxSY >= partH - 1;
    if ((needsLeftPad || needsTopPad || needsRightPad || needsBottomPad) && partW <= 110 && partH <= 110) {
      const shiftX = needsLeftPad ? 1 : 0;
      const shiftY = needsTopPad ? 1 : 0;
      finalW = Math.min(112, Math.max(partW, Math.round(maxSX + shiftX + (needsRightPad ? 2 : 1))));
      finalH = Math.min(112, Math.max(partH, Math.round(maxSY + shiftY + (needsBottomPad ? 2 : 1))));
      if (shiftX !== 0 || shiftY !== 0) {
        for (const s of sanitizedShapes as Array<Record<string, unknown>>) {
          if (s.op === 'rect' || s.op === 'pixels') {
            s.x = Number(s.x ?? 0) + shiftX;
            s.y = Number(s.y ?? 0) + shiftY;
          } else if (s.op === 'ellipse') {
            s.cx = Number(s.cx) + shiftX;
            s.cy = Number(s.cy) + shiftY;
          } else if (s.op === 'line') {
            s.x1 = Number(s.x1) + shiftX;
            s.y1 = Number(s.y1) + shiftY;
            s.x2 = Number(s.x2) + shiftX;
            s.y2 = Number(s.y2) + shiftY;
          } else if (s.op === 'poly' && Array.isArray(s.points)) {
            s.points = (s.points as [number, number][]).map(([px, py]) => [px + shiftX, py + shiftY]);
          }
        }
      }
    }

    const normalizedLayer = normalizeLayer(p.layer);
    const effectiveLayer =
      anchorMode === 'ground' && normalizedLayer === 'with_socket'
        ? 'in_front_of_character'
        : normalizedLayer;

    sanitizedParts.push({
      id: partId,
      ...(typeof p.parentPartId === 'string' && p.parentPartId.trim() && p.parentPartId.trim() !== partId
        ? { parentPartId: p.parentPartId.trim() }
        : {}),
      layer: effectiveLayer,
      width: finalW,
      height: finalH,
      pivotX: clampFinite(p.pivotX, 0, 1, 0.5),
      pivotY: clampFinite(p.pivotY, 0, 1, 0.5),
      x: clampFinite(p.x, -480, 480, 0),
      y: clampFinite(p.y, -480, 480, 0),
      rotation: clampFinite(p.rotation, -6.4, 6.4, 0),
      outlineColor: sanitizeHexColor(p.outlineColor, '#0D0C12'),
      outline: typeof p.outline === 'boolean' ? p.outline : true,
      celHighlight: typeof p.celHighlight === 'boolean' ? p.celHighlight : true,
      shapes: sanitizedShapes,
      ...(cleanMotion ? { motion: cleanMotion } : {}),
      ...(cleanGrips ? { ikGrips: cleanGrips } : {}),
    });
  }

  if (sanitizedParts.length === 0) return undefined;

  const partIds = new Set(sanitizedParts.map((sp) => (sp as { id: string }).id));
  for (const sp of sanitizedParts) {
    const rec = sp as { parentPartId?: string };
    if (rec.parentPartId && !partIds.has(rec.parentPartId)) {
      delete rec.parentPartId;
    }
  }

  let seatOffset: { x: number; y: number } | undefined;
  if (candidate.seatOffset && typeof candidate.seatOffset === 'object') {
    const so = candidate.seatOffset as Record<string, unknown>;
    seatOffset = {
      x: clampFinite(so.x, -120, 120, 0),
      y: clampFinite(so.y, -120, 120, 10),
    };
  }

  const parsed = ArticulatedAssetSpecSchema.safeParse({
    version: 1,
    name: typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name.trim() : 'Custom Pixel Asset',
    ...(typeof candidate.description === 'string' && candidate.description.trim()
      ? { description: candidate.description.trim() }
      : {}),
    anchorMode,
    defaultScale: clampFinite(candidate.defaultScale, 0.4, 2.5, 1),
    ...(seatOffset ? { seatOffset } : {}),
    parts: sanitizedParts,
  });

  return parsed.success ? parsed.data : undefined;
}

export function isArticulatedSpecDegenerate(spec: ArticulatedAssetSpec): boolean {
  let totalShapes = 0;
  let validRichPixelParts = 0;
  let totalNonPixelShapes = 0;
  let blobShapeCount = 0;
  let detailShapeCount = 0;
  let maxShapesInOnePart = 0;
  let hasBrokenPixelPart = false;
  let hasUndersizedVectorPart = false;
  let hasSingleBlobPart = false;

  for (const part of spec.parts) {
    const partW = Math.max(4, Math.round(part.width));
    const partH = Math.max(4, Math.round(part.height));
    const partArea = partW * partH;
    maxShapesInOnePart = Math.max(maxShapesInOnePart, part.shapes.length);

    let partHasValidPixels = false;
    let partHasInvalidPixels = false;
    let partVectorCount = 0;
    let vecMinX = Infinity;
    let vecMinY = Infinity;
    let vecMaxX = -Infinity;
    let vecMaxY = -Infinity;

    for (const s of part.shapes) {
      totalShapes++;
      if (s.op === 'pixels') {
        const rows = s.rows ?? [];
        const palMap = s.palette ?? {};
        const palColors = Object.keys(palMap).length;
        const usedColors = new Set<string>();
        let minR = rows.length;
        let maxR = -1;
        let minC = Infinity;
        let maxC = -1;
        let painted = 0;
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch !== '.') {
              painted++;
              if (palMap[ch]) usedColors.add(palMap[ch]);
              if (r < minR) minR = r;
              if (r > maxR) maxR = r;
              if (c < minC) minC = c;
              if (c > maxC) maxC = c;
            }
          }
        }
        const trimW = maxC >= minC ? maxC - minC + 1 : 0;
        const trimH = maxR >= minR ? maxR - minR + 1 : 0;
        const trimArea = trimW * trimH;
        const density = trimArea > 0 ? painted / trimArea : 0;
        const areaRatio = partArea > 0 ? trimArea / partArea : 0;
        const widthRatio = partW > 0 ? trimW / partW : 0;
        const heightRatio = partH > 0 ? trimH / partH : 0;

        const isFullCanvasBitmap = rows.length >= Math.round(partH * 0.75);
        const spansMajorAxis = widthRatio >= 0.56 || heightRatio >= 0.56;
        const isTinyPatch =
          (partArea >= 400 && areaRatio < 0.12) ||
          (!spansMajorAxis && ((partW >= 32 && widthRatio < 0.45) || (partH >= 32 && heightRatio < 0.42))) ||
          (partArea >= 400 && areaRatio < 0.22 && !spansMajorAxis);
        const isHollowWireframe =
          trimArea >= 36 &&
          part.shapes.length === 1 &&
          ((density < 0.3 && usedColors.size < 2) ||
            (density < 0.26 && !isFullCanvasBitmap) ||
            density < 0.18);

        if (rows.length >= 6 && palColors >= 2 && usedColors.size >= 2 && painted >= 12 && !isTinyPatch && !isHollowWireframe) {
          partHasValidPixels = true;
        } else {
          partHasInvalidPixels = true;
        }
      } else {
        partVectorCount++;
        totalNonPixelShapes++;
        if (s.op === 'ellipse' || s.op === 'poly') {
          blobShapeCount++;
        } else {
          detailShapeCount++;
        }

        if (s.op === 'rect') {
          const x = Number(s.x ?? 0);
          const y = Number(s.y ?? 0);
          const w = Math.max(1, Number(s.w ?? 1));
          const h = Math.max(1, Number(s.h ?? 1));
          vecMinX = Math.min(vecMinX, x);
          vecMinY = Math.min(vecMinY, y);
          vecMaxX = Math.max(vecMaxX, x + w - 1);
          vecMaxY = Math.max(vecMaxY, y + h - 1);
        } else if (s.op === 'ellipse') {
          const cx = Number(s.cx ?? 0);
          const cy = Number(s.cy ?? 0);
          const rx = Math.max(1, Number(s.rx ?? 1));
          const ry = Math.max(1, Number(s.ry ?? 1));
          vecMinX = Math.min(vecMinX, cx - rx);
          vecMinY = Math.min(vecMinY, cy - ry);
          vecMaxX = Math.max(vecMaxX, cx + rx);
          vecMaxY = Math.max(vecMaxY, cy + ry);
        } else if (s.op === 'line') {
          vecMinX = Math.min(vecMinX, Number(s.x1 ?? 0), Number(s.x2 ?? 0));
          vecMinY = Math.min(vecMinY, Number(s.y1 ?? 0), Number(s.y2 ?? 0));
          vecMaxX = Math.max(vecMaxX, Number(s.x1 ?? 0), Number(s.x2 ?? 0));
          vecMaxY = Math.max(vecMaxY, Number(s.y1 ?? 0), Number(s.y2 ?? 0));
        } else if (s.op === 'poly' && Array.isArray(s.points)) {
          for (const pt of s.points) {
            vecMinX = Math.min(vecMinX, Number(pt[0] ?? 0));
            vecMinY = Math.min(vecMinY, Number(pt[1] ?? 0));
            vecMaxX = Math.max(vecMaxX, Number(pt[0] ?? 0));
            vecMaxY = Math.max(vecMaxY, Number(pt[1] ?? 0));
          }
        }
      }
    }

    if (partHasValidPixels) {
      validRichPixelParts++;
    } else {
      if (partHasInvalidPixels && partVectorCount < 3) {
        hasBrokenPixelPart = true;
      }
      if (partVectorCount === 1) {
        hasSingleBlobPart = true;
      }
      if (partVectorCount > 0 && (partW >= 32 || partH >= 32) && vecMaxX >= vecMinX && vecMaxY >= vecMinY) {
        const vecW = vecMaxX - vecMinX + 1;
        const vecH = vecMaxY - vecMinY + 1;
        if (vecW < partW * 0.28 && vecH < partH * 0.28) {
          hasUndersizedVectorPart = true;
        }
      }
    }
  }

  if (hasBrokenPixelPart || hasUndersizedVectorPart) return true;

  // All parts carry valid full-coverage multi-tone pixel bitmaps
  if (validRichPixelParts > 0) {
    if (validRichPixelParts === spec.parts.length) return false;
    if (!hasSingleBlobPart && totalNonPixelShapes >= 3) return false;
    return true;
  }

  // Vector-only specs must have layered detail (never 1-shape blobs or static flat single-layer rectangle stacks)
  if (totalShapes < 4) return true;
  if (maxShapesInOnePart <= 1 && spec.parts.length >= 2 && totalShapes <= 5) return true;
  const uniqueLayers = new Set(spec.parts.map((p) => p.layer));
  const hasRigMotionOrGrips = spec.parts.some((p) => Boolean(p.motion) || Boolean(p.ikGrips?.length));
  if (
    spec.parts.length >= 3 &&
    maxShapesInOnePart < 6 &&
    uniqueLayers.size === 1 &&
    !hasRigMotionOrGrips &&
    totalShapes / spec.parts.length < 3.2
  ) {
    return true;
  }
  if (detailShapeCount === 0 && blobShapeCount >= totalShapes && totalShapes < 7) return true;

  // Eyewear (excluding full-face visor/ski/VR goggles) must NOT draw a single opaque full-width slab covering both eyes & nose gap
  const eyewearLabel = `${spec.name ?? ''} ${spec.parts.map((p) => p.id).join(' ')}`.toLowerCase();
  const isSplitLensEyewear =
    /(glass|sunglass|eyewear|spectacle|reading|aviator|عینک)/i.test(eyewearLabel) &&
    !/(goggle|vr|visor|ski|swim|diving|عینک\s*(?:اسکی|شنا|واقعیت|غواصی))/i.test(eyewearLabel);
  if (isSplitLensEyewear) {
    for (const part of spec.parts) {
      if (part.layer !== 'with_socket' || part.width < 24 || part.height > 20) continue;
      for (const s of part.shapes) {
        if (s.hollow) continue;
        if (s.op === 'rect') {
          if ((s.w ?? 0) >= part.width * 0.68 && (s.h ?? 0) >= part.height * 0.55) {
            return true;
          }
        } else if (s.op === 'poly' && Array.isArray(s.points) && s.points.length >= 3) {
          let pMinX = Infinity;
          let pMaxX = -Infinity;
          let pMinY = Infinity;
          let pMaxY = -Infinity;
          for (const [px, py] of s.points) {
            pMinX = Math.min(pMinX, px);
            pMaxX = Math.max(pMaxX, px);
            pMinY = Math.min(pMinY, py);
            pMaxY = Math.max(pMaxY, py);
          }
          if (pMaxX - pMinX >= part.width * 0.68 && pMaxY - pMinY >= part.height * 0.55) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

/**
 * Enforces strict attachment-socket, layer, coordinate, and pivot consistency on synthesized
 * ArticulatedAssetSpecs so items never float detached from their sockets or render upside-down.
 */
export function enforceRiggedAssetConsistency(
  spec: ArticulatedAssetSpec,
  ctx: {
    category: 'outfit' | 'accessory' | 'object' | 'environment';
    socket?: string;
    name?: string;
  }
): ArticulatedAssetSpec {
  const socket = ctx.socket ?? 'ground_front';
  const isWingSocket =
    socket === 'back_wings' ||
    /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
      `${ctx.name ?? ''} ${spec.name ?? ''}`
    );

  if (ctx.category === 'environment') {
    return {
      ...spec,
      anchorMode: 'ground',
      parts: spec.parts.map((p) => ({
        ...p,
        layer: p.layer === 'in_front_of_character' ? 'in_front_of_character' : 'behind_character',
      })),
    };
  }

  if (ctx.category === 'outfit') {
    return {
      ...spec,
      anchorMode: 'socket',
      parts: spec.parts.map((p) => ({
        ...p,
        layer: 'with_socket',
        x: 0,
        y: 0,
      })),
    };
  }

  if (isWingSocket) {
    return {
      ...spec,
      anchorMode: 'socket',
      parts: spec.parts.map((p) => ({
        ...p,
        layer: 'behind_character',
      })),
    };
  }

  const isSocketItem =
    socket === 'eyes_bridge' ||
    socket === 'head_top' ||
    socket === 'neck' ||
    socket === 'waist' ||
    socket === 'left_wrist' ||
    socket === 'right_wrist' ||
    socket === 'chest_center' ||
    socket === 'right_hand_grip' ||
    socket === 'left_hand_grip';

  if (isSocketItem) {
    const isHandheld = socket === 'right_hand_grip' || socket === 'left_hand_grip';
    const isHeadTop = socket === 'head_top';
    const isNeck = socket === 'neck';
    const canonicalPivotY = isHeadTop ? 0.9 : isHandheld ? 0.76 : isNeck ? 0.16 : 0.5;
    const minPivotY = isHeadTop ? 0.72 : isHandheld ? 0.5 : isNeck ? 0.1 : 0.25;
    const maxPivotY = isHeadTop ? 0.96 : isHandheld ? 0.9 : isNeck ? 0.35 : 0.75;
    return {
      ...spec,
      anchorMode: 'socket',
      parts: spec.parts.map((p, idx) => {
        const rawPy = typeof p.pivotY === 'number' && Number.isFinite(p.pivotY) ? p.pivotY : canonicalPivotY;
        const clampedPy = Math.max(minPivotY, Math.min(maxPivotY, rawPy));
        return {
          ...p,
          layer: 'with_socket',
          ...(idx === 0 || !p.parentPartId
            ? {
                x: Math.max(-10, Math.min(10, p.x)),
                y: Math.max(-8, Math.min(8, p.y)),
                pivotX: 0.5,
                pivotY: clampedPy,
              }
            : {}),
        };
      }),
    };
  }

  return spec;
}

function resolveDancePresetKey(actRaw: string): string | null {
  if (CHOREOGRAPHY_KEYFRAME_PRESETS[actRaw]) return actRaw;
  if (actRaw === 'box' || actRaw === 'boxing') return 'punch';
  if (
    actRaw === 'bellydance' ||
    actRaw === 'arabic_dance' ||
    actRaw === 'persian_dance' ||
    actRaw === 'oriental_dance' ||
    actRaw === 'dance_arabic' ||
    actRaw === 'hip_sway'
  ) {
    return 'belly_dance';
  }
  return null;
}

/**
 * Normalizes LLM-emitted JSON before strict Zod validation:
 * - Recursively strips null values so optional schema keys parse cleanly
 * - Normalizes expression, socket, outfit topStyle/bottomStyle, and numeric ranges
 * - Maps common action verb synonyms to validated rig verbs / choreography keyframes
 * - Sanitizes keyframe grip flags and bone maps so minor LLM quirks don't fail parsing
 * - Converts unsupported step actions into polite unsupportedNotes rather than 502 crashes
 */
const CLAUSE_COLOR_MATCHERS: Array<{ re: RegExp; hex: string; label: string }> = [
  { re: /\b(orange|tangerine|amber)\b|نارنجی|نارنجب|نارنج(?!\s*و)|پرتقالی/i, hex: '#F97316', label: 'orange' },
  { re: /\b(red|crimson|scarlet)\b|قرمز|سرخ/i, hex: '#DC2626', label: 'red' },
  { re: /\b(blue|navy|azure|cobalt)\b|آبی|سرمه‌ای|سرمه\s*ای/i, hex: '#2563EB', label: 'blue' },
  { re: /\b(green|emerald|lime)\b|سبز/i, hex: '#16A34A', label: 'green' },
  { re: /\b(yellow|gold|golden)\b|زرد|طلایی/i, hex: '#FACC15', label: 'yellow' },
  { re: /\b(white|pearl|ivory)\b|سفید/i, hex: '#F8FAFC', label: 'white' },
  { re: /\b(silver|chrome)\b|نقره‌ای|نقره\s*ای/i, hex: '#CBD5E1', label: 'silver' },
  { re: /\b(black|charcoal)\b|مشکی|سیاه/i, hex: '#1E293B', label: 'black' },
  { re: /\b(pink|rose|magenta)\b|صورتی/i, hex: '#EC4899', label: 'pink' },
  { re: /\b(purple|violet)\b|بنفش/i, hex: '#9333EA', label: 'purple' },
  { re: /\b(brown|wood|wooden|tan|chestnut)\b|قهوه|چوبی/i, hex: '#92400E', label: 'brown' },
  { re: /\b(gray|grey)\b|خاکستری|طوسی/i, hex: '#64748B', label: 'gray' },
];

function extractColorFromClause(clause: string): { hex: string; label: string } | null {
  for (const m of CLAUSE_COLOR_MATCHERS) {
    if (m.re.test(clause)) return { hex: m.hex, label: m.label };
  }
  return null;
}

function resolveClauseColorForItem(
  itemName: string,
  itemDesc: string,
  promptAndIntent: string
): { hex: string; label: string } | null {
  const direct = extractColorFromClause(`${itemName} ${itemDesc}`);
  if (direct) return direct;
  const clauses = promptAndIntent
    .split(/[\n،,]|(?:\s+و\s+)/)
    .map((c) => c.trim())
    .filter(Boolean);
  const itemText = `${itemName} ${itemDesc}`.toLowerCase();
  const isTruckOrVehicle = /truck|car|benz|mercedes|ambulance|bus|train|motorcycle|bike|bicycle|airplane|helicopter|کامیون|بنز|ماشین|خودرو|وانت|اتوبوس|آمبولانس|قطار|دوچرخه|موتور|هواپیما/.test(itemText);
  const isNeckwear = /scarf|neckerchief|tie|bandana|yazdi|دستمال|شال|چفیه|کراوات|یزدی/.test(itemText);

  const tokens = itemText
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  for (const clause of clauses) {
    const cl = clause.toLowerCase();
    const matchesByToken = tokens.some((tok) => cl.includes(tok));
    const matchesByCategory =
      (isTruckOrVehicle && /truck|car|benz|mercedes|vehicle|کامیون|بنز|ماشین|خودرو|وانت|اتوبوس|قطار|موتور|دوچرخه|هواپیما/.test(cl)) ||
      (isNeckwear && /scarf|neckerchief|tie|yazdi|دستمال|شال|چفیه|کراوات|گردن|یزدی/.test(cl));
    if (matchesByToken || matchesByCategory) {
      const c = extractColorFromClause(clause);
      if (c) return c;
    }
  }
  return null;
}

export const RIG_KINEMATICS_GUIDE = `
GURILAI ${BONE_IDS.length}-BONE RIG KINEMATICS & ROTATION SIGN GUIDE (CRITICAL FOR ACCURATE MOTION):
- Coordinate System (stage pixels, 1 texel = 3 stage px):
  * Origin (0, 0) = ground center between feet. **-Y is UP**, +Y is DOWN, -X is LEFT, +X is RIGHT.
  * Floor: y=0 | Feet: x=±32, y=0 | Knees: x=±24, y=-42 | Pelvis/Hip: x=0, y=-70 | Waist: y=-96
  * Chest: y=-147 | Shoulders: x=±57, y=-144 | Neck: y=-185 | Mouth: y=-215 | Eyes: y=-236 | Head top: y=-300
- Rotation Sign Convention (radians, 0 = rest pose, downward limb):
  * **POSITIVE (+) rotates a downward limb LEFT (-X)**; **NEGATIVE (-) rotates it RIGHT (+X)**!
  * body_pivot: whole-body flip/tilt around center (-6.283 backflip, +6.283 frontflip, 3.1416 handstand, ±6.283 cartwheel).
  * waist / spine / chest / head: ±0.15..±0.65 for lean, bow, look left/right, crunch.
  * left_upper_arm: +1.57 horizontal OUT left, +2.75..+2.95 straight OVERHEAD; -0.4..-0.8 swings back/across.
  * right_upper_arm: -1.57 horizontal OUT right, -2.75..-2.95 straight OVERHEAD; +0.4..+0.8 swings back/across.
  * left_forearm: +0.3..+1.6 bends elbow cleanly UP/INWARD; right_forearm: -0.3..-1.6 bends elbow cleanly UP/INWARD.
  * left_thigh: +0.9..+1.25 lifts LEFT leg OUT/UP (+ pair with left_lower_leg: -1.1..-1.45 & left_hip offset {x:0,y:-12} + left_thigh scale {x:1.05,y:0.56} for crisp front-view knee lift!).
  * right_thigh: -0.9..-1.25 lifts RIGHT leg OUT/UP (+ pair with right_lower_leg: +1.1..+1.45 & right_hip offset {x:0,y:-12} + right_thigh scale {x:1.05,y:0.56}!).
  * left_ankle / right_ankle / left_toe / right_toe: ±0.15..±0.5 for pointing/flexing feet.
  * 10 finger bones (left_thumb..left_pinky, right_thumb..right_pinky): curl with boneScales={x:1.05,y:0.38} & boneOffsets={x:0,y:-3.5}, OR set leftHandPose / rightHandPose directly.
- STRICT RULE: EVERY value in "boneRotations" MUST be a single plain number (radians). ONLY "boneOffsets" and "boneScales" use { "x": number, "y": number }.
- Action Examples (prefer built-in verbs when exact match, OR combine them in sequence/parallel, OR synthesize custom_pose keyframes for ANY novel movement):
  * Lift leg(s): { "type": "motion", "action": "lift_leg", "target": "both"|"left"|"right", "durationMs": 2200, "loop": true }
  * Throw object: { "type": "interaction", "action": "throw", "target": "<object name>", "effect": "throw_arc", "durationMs": 1700, "loop": false }
  * Pick up object: { "type": "interaction", "action": "pick_up", "target": "<object name>", "durationMs": 1400, "loop": false }
  * Wear / remove accessory: { "type": "interaction", "action": "wear"|"remove_wearable", "target": "<accessory name or sunglasses/hat/scarf/watch/belt>", "durationMs": 1800, "loop": false }
  * Custom pose/choreography (ANY movement like kung-fu, salute, yoga, stretch, wave sword, high-kick, etc.):
    { "type": "pose", "action": "custom_pose", "durationMs": 2200, "loop": true, "keyframes": [
      { "at": 0, "boneRotations": { "right_upper_arm": -1.5, "right_forearm": -0.8, "left_thigh": 0.9, "left_lower_leg": -1.2 }, "boneOffsets": { "pelvis": { "x": -6, "y": -8 } }, "boneScales": { "left_thigh": { "x": 1.05, "y": 0.6 } }, "rightHandPose": "closed" },
      { "at": 0.5, "boneRotations": { "right_upper_arm": -2.4, "right_forearm": -0.2, "left_thigh": 0.1, "left_lower_leg": 0 }, "rightHandPose": "open" },
      { "at": 1, "boneRotations": { "right_upper_arm": -1.5, "right_forearm": -0.8, "left_thigh": 0.9, "left_lower_leg": -1.2 }, "rightHandPose": "closed" }
    ] }
`.trim();

export const INTERPRETATION_JSON_SCHEMA = `
RETURN VALID JSON ONLY matching this exact TypeScript structure (NEVER invent keys like "choreography" or omit motionPlan.sequence/parallel):
{
  "intentSummary": string,
  "role": string (optional),
  "updateFlags": {
    "updateRole": boolean,
    "updateOutfit": boolean,
    "updateAccessories": boolean,
    "updateObjects": boolean,
    "updateScene": boolean,
    "updateExpression": boolean,
    "updateMotion": boolean
  },
  "outfitSpec": {
    "name": string,
    "description": string,
    "primaryColor": "#hex",
    "secondaryColor": "#hex",
    "accentColor": "#hex",
    "styleTag": string,
    "topStyle": "full"|"crop"|"sleeveless"|"tank" (optional),
    "bottomStyle": "pants"|"shorts"|"skirt"|"dress"|"none" (optional),
    "includeHeadwear": boolean,
    "headwearLabel": string,
    "footwearColor": "#hex",
    "generateVisualAsset": false
  } (optional),
  "accessoriesToAdd": [{ "name": string, "description": string, "socket": socket, "proceduralKind": string, "primaryColor": "#hex", "generateVisualAsset": true }],
  "accessoriesToRemove": [string],
  "objectsToAdd": [{ "name": string, "description": string, "socket": socket, "physicsMode": "attached"|"head_balance"|"ground"|"floating"|"juggle", "proceduralKind": string, "primaryColor": "#hex", "secondaryColor": "#hex", "generateVisualAsset": boolean }],
  "objectsToRemove": [string],
  "sceneSpec": {
    "name": string,
    "description": string,
    "mood": "day"|"stadium"|"cockpit"|"clinic"|"office"|"night"|"custom",
    "proceduralKind": string,
    "foregroundOverlayKind": "cockpit_frame"|"none",
    "palette": { "skyTop": "#hex", "skyBottom": "#hex", "midground": "#hex", "ground": "#hex", "accent": "#hex" },
    "generateVisualAsset": false
  } (optional),
  "expression": expression (optional),
  "facialOverrides": {
    "eyeOpenness": number (0..1.2),
    "eyebrowPosition": number (-1..1),
    "eyebrowTilt": number (-1..1),
    "eyeDirectionX": number (-1..1),
    "eyeDirectionY": number (-1..1),
    "jawOpening": number (0..1),
    "smileIntensity": number (0..1),
    "frownIntensity": number (0..1),
    "tongueVisibility": number (0..1),
    "tearIntensity": number (0..1),
    "headTilt": number (-0.5..0.5)
  } (optional),
  "motionPlan": {
    "id": string,
    "summary": string,
    "expression": expression (optional),
    "facialOverrides": { same keys as top-level facialOverrides } (optional),
    "expressionBlendMs": number,
    "sequence": [{
      "type": "motion"|"pose"|"interaction"|"expression"|"ik",
      "action": actionVerb,
      "target": string (optional),
      "effect": "auto"|"muzzle_flash"|"throw_arc"|"magic_burst"|"slash_arc"|"flame_thrust"|"splash"|"sparkle"|"music_notes"|"heart"|"explosion"|"smoke"|"flame"|"confetti"|"rain"|"snow" (optional),
      "durationMs": number,
      "repetitions": number,
      "loop": boolean,
      "speed": number (0.25..3, optional),
      "intensity": number (0.1..2, optional),
      "blendMs": number (optional),
      "leftHandPose": handPose (optional),
      "rightHandPose": handPose (optional),
      "facialOverrides": { same keys as top-level facialOverrides } (optional),
      "boneRotations": { "<boneId>": radians } (optional),
      "boneOffsets": { "<boneId>": { "x": number, "y": number } } (optional),
      "boneScales": { "<boneId>": { "x": number, "y": number } } (optional),
      "keyframes": [{ "at": 0..1, "boneRotations": { "<boneId>": radians }, "boneOffsets": { "<boneId>": { "x": number, "y": number } }, "boneScales": { "<boneId>": { "x": number, "y": number } }, "ikTargets": [{ "chain": "left_arm"|"right_arm"|"left_leg"|"right_leg", "offsetX": number, "offsetY": number, "weight": number }], "handGripClosed": "left"|"right"|"both", "leftHandPose": handPose, "rightHandPose": handPose, "expression": expression, "facialOverrides": { same keys as top-level facialOverrides } }] (optional),
      "ikTarget": { "chain": "left_arm"|"right_arm"|"left_leg"|"right_leg", "offsetX": number, "offsetY": number } (optional)
    }],
    "parallel": [{ same step fields as sequence }],
    "interruptCurrent": boolean,
    "returnToIdle": boolean
  } (optional),
  "unsupportedNotes": [string]
}`.trim();

const resolveLegTargetFromHint = (hint: string): string => {
  if (/پاها|پاهات|پاش\s*ها|هر\s*دو\s*پا|جفت\s*پا|\bboth\b|\blegs\b|high\s*knees|\bmarch\b/i.test(hint)) {
    return 'both';
  }
  if (/چپ|\bleft\b/i.test(hint)) return 'left';
  if (/راست|\bright\b/i.test(hint)) return 'right';
  return 'both';
};

export const MOTION_CANDIDATE_PATTERNS: Array<[
  RegExp,
  string,
  boolean,
  (string | ((hint: string) => string))?,
  string?
]> = [
  [/\bback\s*flip|somersault\b|پشتک/, 'backflip', false],
  [/\bfront\s*flip\b|جلوک|معلق به جلو/, 'frontflip', false],
  [/\bhand\s*stand\b|روی دست|بالانس روی دست/, 'handstand', true],
  [/\bcart\s*wheel\b|چرخ و فلک|چرخوفلک/, 'cartwheel', false],
  [/\bsplits?\b|اسپلیت|باز کردن پا/, 'split', true],
  [/\b(blow.*kiss|send.*kiss|flying\s*kiss|air\s*kiss|\bkiss\b)\b|بوس\s*(?:بفرست|بده|کن)|بوسه|\bبوس\b/i, 'blow_kiss', true, undefined, 'heart'],
  [/\b(stick.*tongue|tongue\s*out|blep)\b|زبون|زبان.*در|در.*زبان/i, 'stick_tongue', true],
  [/\b(put\s*on|wear).*(glass|sunglass|mask|hat|cap|crown|wig|scarf|tie|watch|belt)\b|(عینک|ماسک|کلاه|تاج|شال|دستمال|ساعت|کمربند).*(بزار|بذار|بزن|بپوش)/i, 'wear', false, (hint: string) => /glass|sunglass|عینک|mask|ماسک/i.test(hint) ? 'sunglasses' : /scarf|tie|شال|دستمال|کراوات/i.test(hint) ? 'scarf' : /watch|ساعت|دستبند/i.test(hint) ? 'watch' : /belt|کمربند/i.test(hint) ? 'belt' : 'hat'],
  [/\b(take\s*off|remove).*(glass|sunglass|mask|hat|cap|crown|wig|scarf|tie|watch|belt)\b|(عینک|ماسک|کلاه|تاج|شال|دستمال|ساعت|کمربند).*(بردار|در.?بیار|بکش)/i, 'remove_wearable', false, (hint: string) => /glass|sunglass|عینک|mask|ماسک/i.test(hint) ? 'sunglasses' : /scarf|tie|شال|دستمال|کراوات/i.test(hint) ? 'scarf' : /watch|ساعت|دستبند/i.test(hint) ? 'watch' : /belt|کمربند/i.test(hint) ? 'belt' : 'hat'],
  [/\bclap(?:ping)?|applaud(?:ing)?|applause\b|دست بزن|دست زدن|تشویق|کف بزن/, 'clap', true],
  [/\bwhistl(?:e|ing)\b|(?:^|[\s،,.])سوت(?:\s*(?:بزن|زدن|کشیدن))?(?:[\s،,.]|$)/i, 'whistle', true, undefined, 'music_notes'],
  [/فاک|انگشت وسط|middle.?finger|flip.?off/, 'hand_gesture', true, 'right:middle_finger'],
  [/لایک|شست بالا|thumbs?.?up/, 'hand_gesture', true, 'right:thumbs_up'],
  [/صلح|پیروزی|\bpeace\b|\bvictory\b/, 'hand_gesture', true, 'right:peace'],
  [/اشاره|\bpoint(?:ing)?\b/, 'hand_gesture', true, 'right:point'],
  [/\brepair|fix|wrench|tighten|mechanic|tinker\b|تعمیر|آچار|اچار|درست\s*کن/i, 'repair', true, undefined, 'sparkle'],
  [/\bjuggle|keepy.?uppy\b|روپایی/, 'juggle_ball', true],
  [/\blaptop|typing|\btype\b|لپ/, 'type_laptop', true],
  [/\bflap.*wing|wing.*flap\b|(?:^|[\s،,.])بال(?:\s*بزن|\s*زدن|\s*(?:فرشته|اژدها|پرنده)|ها|های|‌ها|[\s،,.]|$)/i, 'flap_wings', true],
  [/\bswim|swimming\b|شنا/, 'swim', true],
  [/\bfly|flying|hover\b|پرواز/, 'fly', true],
  [/\bdance|dancing\b|رقص|برقص/, 'dance', true],
  [/\braise.*arm|arms?\s*up|hands?\s*up\b|دست(?:ا|ها|ان|ت|هات|ات)?\s*(?:رو\s*)?بالا|بالا\s*(?:ببر|بیار)\s*دست|دست\s*بالا/i, 'raise_arms', true],
  [/\blower.*arm|arms?\s*down|hands?\s*down\b|دست(?:ا|ها|ت|هات)?\s*(?:رو\s*)?پایین/i, 'lower_arms', false],
  [/\b(lift|raise).*legs?\b|\blegs?\s*up\b|\bhigh\s*knees\b|\bmarch(?:ing)?\b|(?:پا(?:ها|ت|هات|شو|هاشو|را|رو)?\s*(?:رو\s*)?بالا)|(?:بالا\s*(?:آوردن|بردن|بیار|ببر)\s*پا)|(?:زانو(?:ها|ت)?\s*(?:رو\s*)?بالا)/i, 'lift_leg', true, resolveLegTargetFromHint],
  [/\bpick\s*up|grab\b|بردار|بر\s*دار|بلند\s*کن/i, 'pick_up', false],
  [/\bsit\s*down|\bcrouch|\bsquat\b|بشین|بشینه|نشستن|چمباتمه/i, 'sit', true],
  [/\bstand\s*up\b|بلند\s*شو|بایست|پاشو/i, 'stand', false],
  [/\beat|eating|bite|drink|sip\b|بخور|بخوره|بنوش|غذا/i, 'eat', true],
  [/\bwalk|march|stroll|jog|run\b|راه\s*برو|قدم\s*بزن|بدو/i, 'walk_in_place', true],
  [/\bnod\b|سر.*تکون.*مثبت|تایید/i, 'nod', true],
  [/\bshake\s*head\b|سر.*تکون.*منفی|نه\s*بگو/i, 'shake_head', true],
  [/\bthink(?:ing)?\b|فکر\s*کن/i, 'think_pose', true],
  [/\bcheer|celebrate\b|هورا|شادی\s*کن/i, 'cheer', true],
  [/\bspin|rotate|turn\s*around\b|بچرخ|چرخش|دور\s*بزن/i, 'rotate', false],
  [/\bjump|jumping\b|بپر/, 'jump', false],
  [/\bwave|waving\b|دست تکون/, 'wave', true],
  [/\bshoot|shooting|fire_?gun|gunshot|blast\b|شلیک|تیر\s*بزن|تیراندازی/, 'shoot', false, undefined, 'muzzle_flash'],
  [/\bthrow|throwing|toss|fling|hurl\b|پرتاب|پرت\s*کن|بنداز/, 'throw', false, undefined, 'throw_arc'],
  [/\bkick|kicking\b|شوت/, 'kick', false],
];

export function normalizeAIPlanPayload(raw: unknown, userPrompt?: string): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = stripNullValues(structuredClone(raw)) as Record<string, unknown>;
  const notes: string[] = Array.isArray(obj.unsupportedNotes)
    ? obj.unsupportedNotes.filter((n): n is string => typeof n === 'string')
    : [];

  if (typeof obj.intentSummary !== 'string' || !obj.intentSummary.trim()) {
    obj.intentSummary = 'Applied character update';
  }

  const promptAndIntent = `${userPrompt ?? ''} ${typeof obj.intentSummary === 'string' ? obj.intentSummary : ''}`.trim();

  if (obj.expression !== undefined) {
    const normExp = normalizeExpressionName(obj.expression);
    if (normExp) obj.expression = normExp;
    else delete obj.expression;
  }

  const sanitizeFacialOverrides = (raw: unknown): Record<string, number> | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const f = raw as Record<string, unknown>;
    const bounds: Record<string, [number, number]> = {
      eyeOpenness: [0, 1.2],
      eyebrowPosition: [-1, 1],
      eyebrowTilt: [-1, 1],
      eyeDirectionX: [-1, 1],
      eyeDirectionY: [-1, 1],
      jawOpening: [0, 1],
      smileIntensity: [0, 1],
      frownIntensity: [0, 1],
      tongueVisibility: [0, 1],
      tearIntensity: [0, 1],
      headTilt: [-0.5, 0.5],
    };
    const out: Record<string, number> = {};
    for (const [key, [min, max]] of Object.entries(bounds)) {
      if (f[key] !== undefined) {
        const n = coerceFiniteNumber(f[key]);
        if (n !== undefined) {
          out[key] = Math.max(min, Math.min(max, n));
        }
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  };

  if (obj.facialOverrides !== undefined) {
    const cleaned = sanitizeFacialOverrides(obj.facialOverrides);
    if (cleaned) obj.facialOverrides = cleaned;
    else delete obj.facialOverrides;
  }

  if (obj.outfitSpec && typeof obj.outfitSpec === 'object') {
    const o = obj.outfitSpec as Record<string, unknown>;
    o.name = typeof o.name === 'string' && o.name.trim() ? o.name : 'Custom Outfit';
    o.description = typeof o.description === 'string' && o.description.trim() ? o.description : String(o.name);
    const outfitText = `${String(o.name)} ${String(o.description)} ${String(o.styleTag ?? '')} ${String(obj.intentSummary ?? '')}`.toLowerCase();
    const isBridalOrGown =
      /\b(wedding|bridal|bride|gown|dress|princess)\b|عروس|عروش|مجلسی|پرنسس/.test(outfitText);
    o.primaryColor =
      isBridalOrGown && (!o.primaryColor || /^#(1d4ed8|000000|111827|8b5cf6|9333ea|7c3aed)$/i.test(String(o.primaryColor)))
        ? '#FFFFFF'
        : typeof o.primaryColor === 'string' && o.primaryColor.trim()
          ? o.primaryColor
          : '#1D4ED8';
    o.secondaryColor = typeof o.secondaryColor === 'string' && o.secondaryColor.trim() ? o.secondaryColor : '#F8FAFC';
    o.styleTag =
      isBridalOrGown && (!o.styleTag || o.styleTag === 'casual')
        ? 'wedding_gown'
        : typeof o.styleTag === 'string' && o.styleTag.trim()
          ? o.styleTag
          : 'casual';
    const ts = typeof o.topStyle === 'string' ? o.topStyle.trim().toLowerCase() : undefined;
    if (ts && ['full', 'crop', 'sleeveless', 'tank'].includes(ts)) {
      o.topStyle = ts;
    } else if (ts) {
      delete o.topStyle;
    }
    const bs = typeof o.bottomStyle === 'string' ? o.bottomStyle.trim().toLowerCase() : undefined;
    if (isBridalOrGown && (!bs || bs === 'pants')) {
      o.bottomStyle = 'skirt';
    } else if (bs && ['pants', 'shorts', 'skirt', 'dress', 'none'].includes(bs)) {
      o.bottomStyle = bs;
    } else if (bs) {
      delete o.bottomStyle;
    }
  }

  const isNeckwearText = (txt: string): boolean => {
    const hasWaist = /\bwaist\b|کمر/i.test(txt);
    if (hasWaist) return false;
    return (
      /\b(neckerchief|necktie|cravat|scarf|bandana|bow.?tie|choker)\b/i.test(txt) ||
      /دستمال\s*یزدی|دستمال\s*گردن|شال\s*گردن|شالگردن|چفیه|کراوات|پاپیون|دور\s*گردن|گردنبند/.test(txt)
    );
  };

  if (Array.isArray(obj.accessoriesToAdd)) {
    obj.accessoriesToAdd = obj.accessoriesToAdd
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => {
        const pixelSprite = sanitizePixelSprite(a.pixelSprite);
        const articulatedAsset = sanitizeArticulatedAssetSpec(a.articulatedAsset);
        const nameStr = typeof a.name === 'string' && a.name.trim() ? a.name : 'Accessory';
        const descStr =
          typeof a.description === 'string' && a.description.trim() ? a.description : nameStr;
        const nameAndDesc = `${nameStr} ${descStr} ${String(a.proceduralKind ?? '')}`;
        const isWing =
          /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
            nameAndDesc
          );
        const isNeck = !isWing && isNeckwearText(nameAndDesc);
        const clauseColor = resolveClauseColorForItem(nameStr, descStr, promptAndIntent);
        const resolvedPrimaryColor =
          clauseColor?.hex ?? (typeof a.primaryColor === 'string' && a.primaryColor.trim() ? a.primaryColor : undefined);
        const enrichedDesc =
          clauseColor && !descStr.toLowerCase().includes(clauseColor.label)
            ? `${descStr} (${clauseColor.label})`
            : descStr;

        const explicitRig = inferExplicitRigTargetFromText(`${nameStr} ${descStr}`);
        const resolvedAccSocket = isWing
          ? 'back_wings'
          : explicitRig
            ? explicitRig.socket
            : isNeck
              ? 'neck'
              : normalizeSocket(a.socket, 'head_top');
        const resolvedAccBone =
          typeof a.boneId === 'string' && VALID_BONE_ID_SET.has(a.boneId)
            ? a.boneId
            : explicitRig?.boneId;

        return {
          ...a,
          name: nameStr,
          description: enrichedDesc,
          socket: resolvedAccSocket,
          ...(resolvedAccBone ? { boneId: resolvedAccBone } : {}),
          ...(resolvedPrimaryColor ? { primaryColor: resolvedPrimaryColor } : {}),
          generateVisualAsset: true,
          ...(pixelSprite ? { pixelSprite } : {}),
          ...(articulatedAsset ? { articulatedAsset } : {}),
        };
      });
  }

  if (Array.isArray(obj.objectsToAdd)) {
    obj.objectsToAdd = obj.objectsToAdd
      .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
      .map((o) => {
        const nameStr = typeof o.name === 'string' && o.name.trim() ? o.name : 'Prop';
        const descStr =
          typeof o.description === 'string' && o.description.trim() ? o.description : nameStr;
        const nameLower = nameStr.toLowerCase();
        const kindLower = String(o.proceduralKind ?? '').toLowerCase();
        const isConsumableBanana =
          kindLower === 'banana' || /\bbanana\b/.test(nameLower) || nameLower.includes('موز');
        const isNeck = isNeckwearText(`${nameStr} ${descStr} ${kindLower}`);
        const isExplicitHandheld =
          /\b(in\s+(?:his|her|the)?\s*hand|holding|hold\s+(?:the|a|an))\b|در\s*دست|تو\s*دست|بگیرد|نگه\s*دارد/i.test(
            `${descStr} ${nameStr}`
          );
        const promptMentionsDeskAndNoHand =
          /\b(desk|table|tabletop|on\s+it|workspace)\b|روی\s*(?:میز|اون|آن)|رویش|بالای\s*میز/i.test(
            promptAndIntent
          ) &&
          !/\b(in\s+(?:his|her|the)?\s*hand|holding|hold\s+(?:the|a|an))\b|در\s*دست|تو\s*دست|بگیرد|نگه\s*دارد/i.test(
            promptAndIntent
          );
        const isTabletopOrWorkspaceObj =
          !isExplicitHandheld &&
          (/\b(desk|table|tabletop|desktop|on\s+(?:the\s+|a\s+)?(?:desk|table|it|surface))\b|روی\s*(?:میز|اون|آن)|رویش|بالای\s*میز/i.test(
            descStr
          ) ||
            promptMentionsDeskAndNoHand);
        const isGroundOrAirVehicle =
          !isNeck &&
          (['car', 'truck', 'ambulance', 'bicycle', 'motorcycle', 'airplane', 'helicopter', 'train', 'boat', 'rocket', 'desk', 'table', 'chair', 'sofa', 'throne', 'piano', 'monitor'].includes(kindLower) ||
            /\b(car|vehicle|convertible|truck|ambulance|paramedic|fire\s*truck|police\s*car|auto|jeep|taxi|racecar|van|bus|bicycle|bike|motorcycle|motorbike|scooter|airplane|plane|aircraft|jet|helicopter|train|locomotive|subway|tram|boat|ship|rocket|spaceship|desk|table|chair|armchair|sofa|couch|throne|piano|monitor)\b/i.test(nameLower) ||
            /(ماشین|خودرو|کامیون|وانت|اتوبوس|امبولانس|آمبولانس|اورژانس|دوچرخه|موتور|اسکوتر|هواپیما|جت|هلیکوپتر|قطار|لوکوموتیو|مترو|کشتی|قایق|موشک|میز|صندلی|مبل|کاناپه|تخت|پیانو|مانیتور)/.test(nameLower));
        const explicitObjRig = inferExplicitRigTargetFromText(`${nameStr} ${descStr}`);
        const explicitObjBone =
          typeof o.boneId === 'string' && VALID_BONE_ID_SET.has(o.boneId)
            ? o.boneId
            : explicitObjRig?.boneId;
        const isHandheldInstrumentOrProp =
          !isNeck &&
          !isGroundOrAirVehicle &&
          !isTabletopOrWorkspaceObj &&
          (/\b(guitar|violin|ukulele|banjo|sword|katana|wand|mic|microphone|bouquet|rose|flower|cup|mug|wine|glass|goblet|bottle|coffee|tea|phone|smartphone|camera|umbrella|wrench|hammer|gun|pistol|rifle|syringe|serum|book|trophy|banana|apple|flashlight|torch|marker|pen|pencil|bat|racket|axe|hammer)\b/i.test(
            `${nameStr} ${kindLower}`
          ) ||
            /(گیتار|ویولن|شمشیر|چوب\s*دستی|میکروفون|دسته\s*گل|گل\s*رز|لیوان|فنجان|شراب|بطری|قهوه|چای|گوشی|موبایل|دوربین|چتر|آچار|اچار|تفنگ|کلت|اسلحه|آمپول|سرنگ|سرم|کتاب|جام|موز|سیب|چراغ|ماژیک|خودکار|تبر|چکش)/.test(
              `${nameStr} ${descStr}`
            ));
        const normalizedSocket = normalizeSocket(
          o.socket,
          isHandheldInstrumentOrProp ? 'right_hand_grip' : 'ground_front'
        );
        const hasGroundSocket =
          normalizedSocket === 'ground_front' ||
          normalizedSocket === 'ground_left' ||
          normalizedSocket === 'ground_right' ||
          normalizedSocket === 'scene_foreground';
        const socket = explicitObjRig
          ? explicitObjRig.socket
          : isGroundOrAirVehicle && !explicitObjBone
            ? 'ground_front'
            : isNeck
              ? 'neck'
              : isHandheldInstrumentOrProp && !explicitObjBone
                ? normalizedSocket === 'left_hand_grip'
                  ? 'left_hand_grip'
                  : 'right_hand_grip'
                : isTabletopOrWorkspaceObj && !hasGroundSocket && !explicitObjBone
                  ? 'ground_front'
                  : normalizedSocket;
        const isGroundPlacementSocket =
          socket === 'ground_front' ||
          socket === 'ground_left' ||
          socket === 'ground_right' ||
          socket === 'scene_foreground' ||
          socket === 'scene_seat';
        const validPhysics = new Set(['attached', 'head_balance', 'ground', 'floating', 'juggle']);
        const rawPhys = typeof o.physicsMode === 'string' && validPhysics.has(o.physicsMode) ? o.physicsMode : '';
        const phys = explicitObjRig
          ? explicitObjRig.physicsMode
          : explicitObjBone
            ? 'attached'
            : isGroundOrAirVehicle || (isGroundPlacementSocket && (!rawPhys || rawPhys === 'attached'))
              ? 'ground'
              : isHandheldInstrumentOrProp &&
                  (socket === 'right_hand_grip' || socket === 'left_hand_grip') &&
                  (!rawPhys || rawPhys === 'ground')
                ? 'attached'
                : rawPhys
                  ? rawPhys
                  : socket === 'head_top'
                    ? 'head_balance'
                    : 'attached';
        const clauseColor = resolveClauseColorForItem(nameStr, descStr, promptAndIntent);
        const resolvedPrimaryColor =
          clauseColor?.hex ?? (typeof o.primaryColor === 'string' && o.primaryColor.trim() ? o.primaryColor : undefined);
        const enrichedDesc =
          clauseColor && !descStr.toLowerCase().includes(clauseColor.label)
            ? `${descStr} (${clauseColor.label})`
            : descStr;
        const pixelSprite = sanitizePixelSprite(o.pixelSprite);
        const articulatedAsset = sanitizeArticulatedAssetSpec(o.articulatedAsset);
        return {
          ...o,
          name: nameStr,
          description: enrichedDesc,
          socket,
          ...(explicitObjBone ? { boneId: explicitObjBone } : {}),
          physicsMode: phys,
          ...(resolvedPrimaryColor ? { primaryColor: resolvedPrimaryColor } : {}),
          generateVisualAsset: true,
          ...(pixelSprite ? { pixelSprite } : {}),
          ...(articulatedAsset ? { articulatedAsset } : {}),
        };
      });
  }

  if (obj.sceneSpec && typeof obj.sceneSpec === 'object') {
    const sc = obj.sceneSpec as Record<string, unknown>;
    sc.name = typeof sc.name === 'string' && sc.name.trim() ? sc.name : 'Custom Scene';
    sc.description = typeof sc.description === 'string' && sc.description.trim() ? sc.description : String(sc.name);
    const validMoods = new Set(['day', 'stadium', 'cockpit', 'clinic', 'office', 'night', 'custom']);
    sc.mood = typeof sc.mood === 'string' && validMoods.has(sc.mood) ? sc.mood : 'custom';
    const pal = sc.palette && typeof sc.palette === 'object' ? (sc.palette as Record<string, unknown>) : {};
    sc.palette = {
      skyTop: typeof pal.skyTop === 'string' && pal.skyTop ? pal.skyTop : '#0F172A',
      skyBottom: typeof pal.skyBottom === 'string' && pal.skyBottom ? pal.skyBottom : '#1E293B',
      midground: typeof pal.midground === 'string' && pal.midground ? pal.midground : '#334155',
      ground: typeof pal.ground === 'string' && pal.ground ? pal.ground : '#1F2937',
      accent: typeof pal.accent === 'string' && pal.accent ? pal.accent : '#38BDF8',
    };
  }

  const wantsWhistle =
    /\bwhistl(?:e|ing)\b|(?:^|[\s،,.])سوت(?:\s*(?:بزن|زدن|کشیدن))?(?:[\s،,.]|$)/i.test(promptAndIntent);
  const wantsExplicitGesture =
    /صلح|\bpeace\b|لایک|thumbs?.?up|انگشت\s*وسط|فاک|middle.?finger|اشاره|\bpoint(?:ing)?\b|نیشگون|\bpinch\b/i.test(
      promptAndIntent
    );
  const wantsAnyMotionCandidate =
    MOTION_CANDIDATE_PATTERNS.some(([re]) => re.test(promptAndIntent)) ||
    /\b(belly|arabic|oriental|persian)\b|عربی/i.test(promptAndIntent);

  if (!obj.motionPlan && (wantsWhistle || wantsAnyMotionCandidate)) {
    obj.motionPlan = {
      id: `plan_${Date.now()}`,
      summary: typeof obj.intentSummary === 'string' && obj.intentSummary.trim() ? obj.intentSummary : 'Character motion',
      sequence: [],
      parallel: [],
    };
  }

  const plan = obj.motionPlan;
  if (plan && typeof plan === 'object') {
    const p = plan as Record<string, unknown>;
    p.id = typeof p.id === 'string' && p.id.trim() ? p.id : `plan_${Date.now()}`;
    p.summary = typeof p.summary === 'string' && p.summary.trim() ? p.summary : String(obj.intentSummary);
    if (p.expressionBlendMs !== undefined) {
      p.expressionBlendMs = clampFinite(p.expressionBlendMs, 50, 2000, 300);
    }
    if (p.expression !== undefined) {
      const normPlanExp = normalizeExpressionName(p.expression);
      if (normPlanExp) p.expression = normPlanExp;
      else delete p.expression;
    }
    if (p.facialOverrides !== undefined) {
      const cleanedPlanFacial = sanitizeFacialOverrides(p.facialOverrides);
      if (cleanedPlanFacial) p.facialOverrides = cleanedPlanFacial;
      else delete p.facialOverrides;
    }

    const validIKChains = new Set(['left_arm', 'right_arm', 'left_leg', 'right_leg']);
    const sanitizeIKEntry = (rawIk: unknown) => {
      if (!rawIk || typeof rawIk !== 'object') return undefined;
      const ik = rawIk as Record<string, unknown>;
      const chain = typeof ik.chain === 'string' ? ik.chain.trim().toLowerCase() : '';
      if (!validIKChains.has(chain)) return undefined;
      const out: Record<string, unknown> = {
        chain,
        offsetX: clampFinite(ik.offsetX, -360, 360, 0),
        offsetY: clampFinite(ik.offsetY, -360, 360, -120),
      };
      if (ik.weight !== undefined) {
        out.weight = clampFinite(ik.weight, 0, 1, 1);
      }
      return out;
    };

    const normalizeSteps = (list: unknown): unknown[] => {
      if (!Array.isArray(list)) return [];
      const out: unknown[] = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const step = item as Record<string, unknown>;
        const actRaw = typeof step.action === 'string' ? step.action.toLowerCase().trim().replace(/[\s-]+/g, '_') : '';

        if (step.durationMs !== undefined) {
          step.durationMs = clampFinite(step.durationMs, 150, 20000, 1400);
        }
        if (step.repetitions !== undefined) {
          step.repetitions = Math.round(clampFinite(step.repetitions, 1, 20, 1));
        }
        if (step.speed !== undefined) {
          step.speed = clampFinite(step.speed, 0.25, 3, 1);
        }
        if (step.intensity !== undefined) {
          step.intensity = clampFinite(step.intensity, 0.1, 2, 1);
        }
        if (step.blendMs !== undefined) {
          step.blendMs = clampFinite(step.blendMs, 50, 1500, 220);
        }
        if (step.angle !== undefined) {
          step.angle = clampFinite(step.angle, -720, 720, 360);
        }

        if (step.boneRotations !== undefined) {
          step.boneRotations = filterBoneRotations(step.boneRotations);
        }
        if (step.boneOffsets !== undefined) {
          step.boneOffsets = filterBoneVec2(step.boneOffsets, -120, 120, 0, 0);
        }
        if (step.boneScales !== undefined) {
          step.boneScales = filterBoneVec2(step.boneScales, 0.25, 1.6, 1, 1, true);
        }
        if (step.ikTarget !== undefined) {
          const cleanedIk = sanitizeIKEntry(step.ikTarget);
          if (cleanedIk) {
            delete cleanedIk.weight;
            step.ikTarget = cleanedIk;
          } else {
            delete step.ikTarget;
          }
        }

        const stepLeftPose = sanitizeHandPose(step.leftHandPose);
        if (stepLeftPose) step.leftHandPose = stepLeftPose;
        else delete step.leftHandPose;

        const stepRightPose = sanitizeHandPose(step.rightHandPose);
        if (stepRightPose) step.rightHandPose = stepRightPose;
        else delete step.rightHandPose;

        if (step.facialOverrides !== undefined) {
          const cleanedStepFacial = sanitizeFacialOverrides(step.facialOverrides);
          if (cleanedStepFacial) step.facialOverrides = cleanedStepFacial;
          else delete step.facialOverrides;
        }

        if (typeof step.effect === 'string') {
          const eff = step.effect.trim().toLowerCase().replace(/[\s-]+/g, '_');
          if (
            [
              'auto',
              'muzzle_flash',
              'throw_arc',
              'magic_burst',
              'slash_arc',
              'flame_thrust',
              'splash',
              'sparkle',
              'music_notes',
              'heart',
              'explosion',
              'smoke',
              'flame',
              'confetti',
              'rain',
              'snow',
            ].includes(eff)
          ) {
            step.effect = eff;
          } else {
            delete step.effect;
          }
        } else {
          delete step.effect;
        }

        if (Array.isArray(step.keyframes)) {
          step.keyframes = step.keyframes
            .filter((kf): kf is Record<string, unknown> => Boolean(kf && typeof kf === 'object'))
            .map((kf) => {
              const cleaned: Record<string, unknown> = {
                ...kf,
                at: clampFinite(kf.at, 0, 1, 0),
              };
              const grip = sanitizeHandGrip(kf.handGripClosed);
              if (grip) {
                cleaned.handGripClosed = grip;
              } else {
                delete cleaned.handGripClosed;
              }
              const kfLeftPose = sanitizeHandPose(kf.leftHandPose);
              if (kfLeftPose) cleaned.leftHandPose = kfLeftPose;
              else delete cleaned.leftHandPose;
              const kfRightPose = sanitizeHandPose(kf.rightHandPose);
              if (kfRightPose) cleaned.rightHandPose = kfRightPose;
              else delete cleaned.rightHandPose;
              if (Array.isArray(kf.ikTargets)) {
                const cleanedIks = kf.ikTargets
                  .map(sanitizeIKEntry)
                  .filter((ik): ik is Record<string, unknown> => Boolean(ik));
                if (cleanedIks.length > 0) cleaned.ikTargets = cleanedIks;
                else delete cleaned.ikTargets;
              }
              if (kf.expression !== undefined) {
                const kfExp = normalizeExpressionName(kf.expression);
                if (kfExp) cleaned.expression = kfExp;
                else delete cleaned.expression;
              }
              if (kf.facialOverrides !== undefined) {
                const kfFacial = sanitizeFacialOverrides(kf.facialOverrides);
                if (kfFacial) cleaned.facialOverrides = kfFacial;
                else delete cleaned.facialOverrides;
              }
              if (kf.boneRotations !== undefined) {
                const br = filterBoneRotations(kf.boneRotations);
                if (br) cleaned.boneRotations = br;
                else delete cleaned.boneRotations;
              }
              if (kf.boneOffsets !== undefined) {
                const bo = filterBoneVec2(kf.boneOffsets, -120, 120, 0, 0);
                if (bo) cleaned.boneOffsets = bo;
                else delete cleaned.boneOffsets;
              }
              if (kf.boneScales !== undefined) {
                const bs = filterBoneVec2(kf.boneScales, 0.25, 1.6, 1, 1, true);
                if (bs) cleaned.boneScales = bs;
                else delete cleaned.boneScales;
              }
              return cleaned;
            })
            .sort((a, b) => Number(a.at) - Number(b.at));
        }

        const presetKey = resolveDancePresetKey(actRaw);
        const resolvedAction = VALID_ACTIONS.has(actRaw) ? actRaw : ACTION_ALIAS_MAP[actRaw];
        if (resolvedAction) {
          if (resolvedAction === 'custom_pose' && !step.boneRotations && !Array.isArray(step.keyframes) && !step.ikTarget) {
            if (presetKey && CHOREOGRAPHY_KEYFRAME_PRESETS[presetKey]) {
              step.keyframes = CHOREOGRAPHY_KEYFRAME_PRESETS[presetKey];
            } else {
              step.boneRotations = { right_upper_arm: -2.2 };
            }
          } else if (resolvedAction === 'hand_gesture') {
            const poseFromAlias = sanitizeHandPose(actRaw) ?? 'peace';
            if (typeof step.target !== 'string' || !step.target.trim()) {
              step.target = `right:${poseFromAlias}`;
            }
          } else if ((actRaw === 'hold_both' || actRaw === 'grab_both' || actRaw === 'hug_hold') && !step.target) {
            step.target = 'both';
          } else if (resolvedAction === 'whistle' && !step.effect) {
            step.effect = 'music_notes';
          } else if (resolvedAction === 'blow_kiss' && !step.effect) {
            step.effect = 'heart';
          }
          // Sustained hold/gesture/steer/whistle/tongue/kiss/repair poses shouldn't immediately vanish after 150ms
          if (
            ['hold', 'hand_gesture', 'steer', 'type_laptop', 'clap', 'whistle', 'stick_tongue', 'blow_kiss', 'repair', 'raise_arms'].includes(resolvedAction) &&
            !step.loop &&
            (typeof step.durationMs !== 'number' || step.durationMs < 900)
          ) {
            step.loop = true;
            step.durationMs = 2400;
          }
          if (resolvedAction === 'repair' && !step.effect) {
            step.effect = 'sparkle';
          }
          if (resolvedAction === 'throw' && !step.effect) {
            step.effect = 'throw_arc';
          }
          if (resolvedAction === 'lift_leg') {
            if (typeof step.target !== 'string' || !step.target.trim()) {
              step.target = resolveLegTargetFromHint(promptAndIntent);
            }
            if (!step.loop && (typeof step.durationMs !== 'number' || step.durationMs < 1200)) {
              step.loop = true;
              step.durationMs = 2200;
            }
          }
          step.action = resolvedAction;
          out.push(step);
        } else if (actRaw) {
          if (step.boneRotations || (Array.isArray(step.keyframes) && step.keyframes.length > 0) || step.ikTarget) {
            step.action = 'custom_pose';
            out.push(step);
          } else {
            notes.push(`Action "${actRaw}" is not supported by this 2D rig.`);
          }
        }
      }
      return out;
    };

    let seq = normalizeSteps(p.sequence);
    let par = normalizeSteps(p.parallel);

    if (wantsWhistle) {
      if (!wantsExplicitGesture) {
        seq = seq.filter((s) => (s as Record<string, unknown>).action !== 'hand_gesture');
        par = par.filter((s) => (s as Record<string, unknown>).action !== 'hand_gesture');
      }
      const hasWhistle =
        seq.some((s) => (s as Record<string, unknown>).action === 'whistle') ||
        par.some((s) => (s as Record<string, unknown>).action === 'whistle');
      if (!hasWhistle) {
        par.push({
          type: 'motion',
          action: 'whistle',
          effect: 'music_notes',
          durationMs: 2400,
          repetitions: 1,
          loop: true,
          speed: 1,
          intensity: 1,
          blendMs: 220,
        });
      }
    }

    const flags = obj.updateFlags as Record<string, unknown> | undefined;
    const wantsMotionChoreography = Boolean(flags?.updateMotion || wantsAnyMotionCandidate || wantsWhistle);
    if (wantsMotionChoreography && seq.length === 0 && par.length === 0 && notes.length === 0) {
      const hint = `${typeof p.id === 'string' ? p.id : ''} ${typeof p.summary === 'string' ? p.summary : ''} ${promptAndIntent}`.toLowerCase();
      if (/\b(belly|arabic|oriental|persian)\b|عربی/i.test(hint)) {
        par.push({
          type: 'motion',
          action: 'custom_pose',
          durationMs: 2200,
          repetitions: 1,
          loop: true,
          speed: 1,
          intensity: 1,
          blendMs: 250,
          keyframes: CHOREOGRAPHY_KEYFRAME_PRESETS.belly_dance,
        });
        if (flags) {
          flags.updateMotion = true;
        }
      } else {
        for (const [re, action, loop, target, effect] of MOTION_CANDIDATE_PATTERNS) {
          if (re.test(hint)) {
            const resolvedTarget = typeof target === 'function' ? target(hint) : target;
            par.push({
              type: 'motion',
              action,
              ...(resolvedTarget ? { target: resolvedTarget } : {}),
              ...(effect ? { effect } : {}),
              durationMs: 2400,
              repetitions: 1,
              loop,
              speed: 1,
              intensity: 1,
              blendMs: 250,
            });
            if (flags) {
              flags.updateMotion = true;
            }
            break;
          }
        }
      }
    }

    p.sequence = seq;
    p.parallel = par;
  }

  if (obj.sceneSpec && typeof obj.sceneSpec === 'object') {
    const sc = obj.sceneSpec as Record<string, unknown>;
    sc.name = typeof sc.name === 'string' && sc.name.trim() ? sc.name : 'Custom Pixel Scene';
    sc.description = typeof sc.description === 'string' && sc.description.trim() ? sc.description : String(sc.name);
    const rawMood = typeof sc.mood === 'string' ? sc.mood.trim().toLowerCase() : 'custom';
    sc.mood = ['day', 'stadium', 'cockpit', 'clinic', 'office', 'night', 'custom'].includes(rawMood)
      ? rawMood
      : /night|neon|space|cyber|dark|moon|شب/.test(`${sc.name} ${sc.description}`.toLowerCase())
        ? 'night'
        : 'custom';
    sc.foregroundOverlayKind = sc.foregroundOverlayKind === 'cockpit_frame' ? 'cockpit_frame' : 'none';
    const rawPalette = sc.palette && typeof sc.palette === 'object' ? (sc.palette as Record<string, unknown>) : {};
    sc.palette = {
      skyTop: typeof rawPalette.skyTop === 'string' && rawPalette.skyTop.trim() ? rawPalette.skyTop : sc.mood === 'night' ? '#0F172A' : '#38BDF8',
      skyBottom: typeof rawPalette.skyBottom === 'string' && rawPalette.skyBottom.trim() ? rawPalette.skyBottom : sc.mood === 'night' ? '#312E81' : '#BAE6FD',
      midground: typeof rawPalette.midground === 'string' && rawPalette.midground.trim() ? rawPalette.midground : sc.mood === 'night' ? '#1E293B' : '#475569',
      ground: typeof rawPalette.ground === 'string' && rawPalette.ground.trim() ? rawPalette.ground : sc.mood === 'night' ? '#020617' : '#334155',
      accent: typeof rawPalette.accent === 'string' && rawPalette.accent.trim() ? rawPalette.accent : '#A855F7',
    };
  }

  if (!Array.isArray(obj.accessoriesToAdd)) obj.accessoriesToAdd = [];
  if (!Array.isArray(obj.accessoriesToRemove)) obj.accessoriesToRemove = [];
  if (!Array.isArray(obj.objectsToAdd)) obj.objectsToAdd = [];
  if (!Array.isArray(obj.objectsToRemove)) obj.objectsToRemove = [];

  // Ensure updateFlags always exists and stays consistent when LLM emits concrete sections
  if (!obj.updateFlags || typeof obj.updateFlags !== 'object' || Array.isArray(obj.updateFlags)) {
    obj.updateFlags = {
      updateRole: false,
      updateOutfit: false,
      updateAccessories: false,
      updateObjects: false,
      updateScene: false,
      updateExpression: false,
      updateMotion: false,
    };
  }
  const flags = obj.updateFlags as Record<string, unknown>;
  if (obj.outfitSpec) flags.updateOutfit = true;
  if (
    (Array.isArray(obj.accessoriesToAdd) && obj.accessoriesToAdd.length > 0) ||
    (Array.isArray(obj.accessoriesToRemove) && obj.accessoriesToRemove.length > 0)
  ) {
    flags.updateAccessories = true;
  }
  if (
    (Array.isArray(obj.objectsToAdd) && obj.objectsToAdd.length > 0) ||
    (Array.isArray(obj.objectsToRemove) && obj.objectsToRemove.length > 0)
  ) {
    flags.updateObjects = true;
  }
  if (obj.sceneSpec) flags.updateScene = true;
  if (obj.expression || obj.facialOverrides) flags.updateExpression = true;
  if (obj.motionPlan && typeof obj.motionPlan === 'object') {
    const mp = obj.motionPlan as Record<string, unknown>;
    const hasSteps =
      (Array.isArray(mp.sequence) && mp.sequence.length > 0) ||
      (Array.isArray(mp.parallel) && mp.parallel.length > 0);
    if (hasSteps) flags.updateMotion = true;
  }

  obj.unsupportedNotes = notes;
  return obj;
}
