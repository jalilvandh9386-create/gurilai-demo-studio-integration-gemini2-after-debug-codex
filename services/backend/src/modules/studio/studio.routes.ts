import crypto from "node:crypto";
import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { consumeRateLimit } from "../../db/rateLimiter.js";
import { getSettingBoolean, getSettingNumber, getSettingString } from "../../db/settings.js";
import {
  optionalAuth,
  requireAdmin,
  requireAuthenticatedActor,
  type AuthenticatedRequest,
} from "../../middleware/auth.middleware.js";
import { callAIGateway } from "../gateway-client/gatewayClient.js";
import { commitTokens, refundTokens, reserveTokens } from "../tokens/token.service.js";

export const studioRouter = Router();

const StudioCompletionSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(1).max(30_000),
      }),
    )
    .min(1)
    .max(30),
  model: z.string().trim().min(2).max(80).optional(),
  temperature: z.number().min(0).max(1.5).optional().default(0.45),
  maxOutputTokens: z.number().int().min(32).max(1200).optional(),
  jsonMode: z.boolean().optional().default(true),
  endpointLabel: z.string().trim().max(60).optional(),
});

function parseAllowedProviders(raw: string): Array<"openai" | "gemini"> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (p): p is "openai" | "gemini" => p === "openai" || p === "gemini",
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // keep default
  }
  return ["openai", "gemini"];
}

function parseAllowedModels(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((m): m is string => typeof m === "string" && m.trim().length >= 2);
    }
  } catch {
    // ignore
  }
  return [];
}

function inferProvider(model: string): "openai" | "gemini" {
  return /^gemini-/i.test(model) ? "gemini" : "openai";
}

function estimateMessagesTokens(messages: Array<{ content: string }>): number {
  return messages.reduce((sum, m) => sum + Math.max(1, Math.ceil(m.content.length / 3)), 0);
}

async function resolvePolicyForStudio(
  mode: "character" | "chat",
  requestedModel?: string,
): Promise<
  | { ok: true; provider: "openai" | "gemini"; model: string; maxOutputTokens: number }
  | { ok: false; status: number; error: string }
> {
  const providerKey = mode === "character" ? "character_ai_provider" : "default_ai_provider";
  const modelKey = mode === "character" ? "character_ai_model" : "default_ai_model";

  const [rawDefaultProvider, rawDefaultModel, rawAllowedProviders, rawAllowedModels, configuredMax] =
    await Promise.all([
      getSettingString(providerKey, "openai"),
      getSettingString(modelKey, "gpt-4o-mini"),
      getSettingString("allowed_providers_json", '["openai","gemini"]'),
      getSettingString("allowed_models_json", "[]"),
      getSettingNumber("chat_max_output_tokens", 1000),
    ]);

  const allowedProviders = parseAllowedProviders(rawAllowedProviders);
  const allowedModels = parseAllowedModels(rawAllowedModels);
  const maxOutputTokens = Math.min(1200, Math.max(128, configuredMax));

  if (requestedModel && requestedModel.trim()) {
    const candidate = requestedModel.trim();
    if (!/^[a-zA-Z0-9._:/-]{2,80}$/.test(candidate)) {
      return { ok: false, status: 400, error: "نام مدل انتخاب‌شده نامعتبر است." };
    }
    const candidateProvider = inferProvider(candidate);
    if (!allowedProviders.includes(candidateProvider)) {
      return {
        ok: false,
        status: 403,
        error: `پروایدر ${candidateProvider} در تنظیمات پنل ادمین غیرفعال است.`,
      };
    }
    if (allowedModels.length > 0 && !allowedModels.includes(candidate)) {
      return {
        ok: false,
        status: 403,
        error: `مدل "${candidate}" در لیست مدل‌های مجاز پنل ادمین نیست.`,
      };
    }
    return { ok: true, provider: candidateProvider, model: candidate, maxOutputTokens };
  }

  const desiredProvider: "openai" | "gemini" =
    rawDefaultProvider.toLowerCase() === "gemini" ? "gemini" : "openai";
  const provider: "openai" | "gemini" = allowedProviders.includes(desiredProvider)
    ? desiredProvider
    : allowedProviders[0];
  let model =
    (provider === "gemini") === /^gemini-/i.test(rawDefaultModel)
      ? rawDefaultModel
      : provider === "gemini"
        ? "gemini-3.5-flash-lite"
        : "gpt-4o-mini";

  if (allowedModels.length > 0 && !allowedModels.includes(model)) {
    const matching = allowedModels.find((m) => inferProvider(m) === provider);
    if (matching) {
      model = matching;
    } else {
      const firstAllowed = allowedModels[0];
      const inferred = inferProvider(firstAllowed);
      if (allowedProviders.includes(inferred)) {
        return { ok: true, provider: inferred, model: firstAllowed, maxOutputTokens };
      }
      return { ok: false, status: 403, error: "هیچ مدل مجازی برای پروایدر فعال تعریف نشده است." };
    }
  }

  return { ok: true, provider, model, maxOutputTokens };
}

async function logGatewayAudit(params: {
  requestId: string;
  userId: number | null;
  endpoint: string;
  provider: string;
  model: string;
  status: "ok" | "blocked" | "rate_limited" | "error" | "timeout";
  httpStatus: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  costUsd?: number;
  latencyMs?: number;
  errorCode?: string | null;
}): Promise<void> {
  try {
    await pool.execute(
      `INSERT INTO ai_gateway_logs (
        request_id, user_id, endpoint, provider, model, status, http_status,
        prompt_tokens, completion_tokens, total_tokens, cost_usd, latency_ms, error_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.requestId,
        params.userId,
        params.endpoint,
        params.provider,
        params.model,
        params.status,
        params.httpStatus,
        params.promptTokens ?? 0,
        params.completionTokens ?? 0,
        params.totalTokens ?? 0,
        params.costUsd ?? 0,
        params.latencyMs ?? 0,
        params.errorCode ?? null,
      ],
    );
  } catch (err) {
    console.error("[Studio] Failed to write ai_gateway_logs:", err instanceof Error ? err.message : err);
  }
}

async function handleStudioRelay(
  req: AuthenticatedRequest,
  res: Response,
  mode: "character" | "chat",
  endpointPath: string,
  rateBucketPrefix: string,
  rateLimitPerMin: number,
  options: { reserveWalletForUsers?: boolean; checkWalletStatus?: boolean } = {},
): Promise<void> {
  const parsed = StudioCompletionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "ساختار درخواست استودیو نامعتبر است." });
    return;
  }

  const userId = req.user?.id ?? null;
  const isRegularUser = Boolean(req.user && req.user.role !== "admin");
  const actorKey = userId !== null ? String(userId) : "passcode-admin";
  const requestId = `st_${crypto.randomUUID()}`;

  const killSwitch = await getSettingBoolean("ai_kill_switch", false);
  if (killSwitch) {
    await logGatewayAudit({
      requestId,
      userId,
      endpoint: endpointPath,
      provider: "policy",
      model: parsed.data.model || "default",
      status: "blocked",
      httpStatus: 503,
      errorCode: "AI_KILL_SWITCH",
    });
    res.status(503).json({ error: "سرویس هوش مصنوعی موقتاً توسط ادمین متوقف شده است." });
    return;
  }

  const rl = await consumeRateLimit(`${rateBucketPrefix}:${actorKey}`, rateLimitPerMin, 60);
  if (!rl.allowed) {
    await logGatewayAudit({
      requestId,
      userId,
      endpoint: endpointPath,
      provider: "policy",
      model: parsed.data.model || "default",
      status: "rate_limited",
      httpStatus: 429,
      errorCode: "RATE_LIMITED",
    });
    res.status(429).json({
      error: "تعداد درخواست‌های استودیو بیش از حد مجاز است.",
      retryAfterSec: rl.retryAfterSec,
    });
    return;
  }

  // Admin-configured policy; regular users cannot override model outside admin defaults
  const requestedModel = isRegularUser ? undefined : parsed.data.model;
  const policy = await resolvePolicyForStudio(mode, requestedModel);
  if (!policy.ok) {
    await logGatewayAudit({
      requestId,
      userId,
      endpoint: endpointPath,
      provider: requestedModel ? inferProvider(requestedModel) : "policy",
      model: requestedModel || "default",
      status: "blocked",
      httpStatus: policy.status,
      errorCode: "POLICY_REJECTED",
    });
    res.status(policy.status).json({ error: policy.error });
    return;
  }

  const maxOutputTokens = Math.min(
    parsed.data.maxOutputTokens ?? policy.maxOutputTokens,
    policy.maxOutputTokens,
  );

  let reservedTokensAmount = 0;
  const shouldChargeWallet = Boolean(options.reserveWalletForUsers && isRegularUser && userId !== null);

  if (shouldChargeWallet && userId !== null) {
    const estimated = estimateMessagesTokens(parsed.data.messages) + maxOutputTokens;
    try {
      await reserveTokens({
        userId,
        estimatedTokens: estimated,
        requestId,
        conversationId: "character-studio",
      });
      reservedTokensAmount = estimated;
    } catch (err) {
      const e = err as { httpStatus?: number; message?: string };
      await logGatewayAudit({
        requestId,
        userId,
        endpoint: endpointPath,
        provider: policy.provider,
        model: policy.model,
        status: "blocked",
        httpStatus: e.httpStatus || 402,
        errorCode: "WALLET_BLOCKED",
      });
      res.status(e.httpStatus || 402).json({
        error: e.message || "موجودی توکن برای ساخت گوریل کافی نیست.",
      });
      return;
    }
  } else if (options.checkWalletStatus && isRegularUser && userId !== null) {
    const [walletRows] = await pool.execute<RowDataPacket[]>(
      `SELECT total_quota, used_tokens, reserved_tokens, is_frozen
       FROM user_token_wallets WHERE user_id = ? LIMIT 1`,
      [userId],
    );
    const w = walletRows[0];
    const available = w ? Number(w.total_quota) - Number(w.used_tokens) - Number(w.reserved_tokens) : 0;
    if (!w || Boolean(w.is_frozen) || available <= 0) {
      res.status(w?.is_frozen ? 403 : 402).json({
        error: w?.is_frozen
          ? "حساب توکن شما موقتاً مسدود است."
          : "موجودی توکن شما به پایان رسیده است.",
      });
      return;
    }
  }

  const startedAt = Date.now();

  try {
    const gw = await callAIGateway({
      requestId,
      userId: userId ?? undefined,
      provider: policy.provider,
      model: policy.model,
      messages: parsed.data.messages,
      temperature: parsed.data.temperature,
      maxOutputTokens,
      jsonMode: parsed.data.jsonMode,
    });

    if (reservedTokensAmount > 0 && userId !== null) {
      await commitTokens({
        userId,
        reservedAmount: reservedTokensAmount,
        actualTokens: gw.usage.totalTokens,
        costUsd: gw.usage.costUsd,
        provider: gw.provider,
        model: gw.model,
        requestId,
        conversationId: "character-studio",
      });
    }

    await logGatewayAudit({
      requestId,
      userId,
      endpoint: parsed.data.endpointLabel
        ? `${endpointPath}:${parsed.data.endpointLabel.replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 80)
        : endpointPath,
      provider: gw.provider,
      model: gw.model,
      status: "ok",
      httpStatus: 200,
      promptTokens: gw.usage.promptTokens,
      completionTokens: gw.usage.completionTokens,
      totalTokens: gw.usage.totalTokens,
      costUsd: gw.usage.costUsd,
      latencyMs: gw.latencyMs,
    });

    res.json({
      ok: true,
      requestId,
      provider: gw.provider,
      model: gw.model,
      text: gw.text,
      usage: gw.usage,
      latencyMs: gw.latencyMs,
    });
  } catch (err) {
    const e = err as { httpStatus?: number; code?: string };
    const status = typeof e.httpStatus === "number" ? e.httpStatus : 502;
    const isTimeout = status === 504 || e.code === "UPSTREAM_TIMEOUT";

    if (reservedTokensAmount > 0 && userId !== null) {
      await refundTokens({
        userId,
        reservedAmount: reservedTokensAmount,
        requestId,
        conversationId: "character-studio",
        reason: e.code || "STUDIO_GATEWAY_ERROR",
      });
    }

    await logGatewayAudit({
      requestId,
      userId,
      endpoint: endpointPath,
      provider: policy.provider,
      model: policy.model,
      status: isTimeout ? "timeout" : "error",
      httpStatus: status,
      latencyMs: Date.now() - startedAt,
      errorCode: e.code || "GATEWAY_ERROR",
    });
    res.status(status).json({
      ok: false,
      error: "ارتباط با AI Gateway ناموفق بود.",
      code: e.code || "GATEWAY_ERROR",
    });
  }
}

// Admin-only full Studio completions (clothing, accessories, objects, background, motion, VFX, manifests)
studioRouter.post(
  "/ai/completions",
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    await handleStudioRelay(req, res, "character", "/studio/ai/completions", "studio:ai", 60);
  },
);

// User & Admin Character Creator interpret endpoint (UserCharacterCreatorModal -> Gateway + Token Wallet)
studioRouter.post(
  "/ai/character-interpret",
  requireAuthenticatedActor,
  async (req: AuthenticatedRequest, res: Response) => {
    await handleStudioRelay(
      req,
      res,
      "character",
      "/studio/ai/character-interpret",
      "studio:char",
      25,
      { reserveWalletForUsers: true },
    );
  },
);

// Authenticated user or admin reaction completions (message-reaction, typing-reaction, live prop synth)
studioRouter.post(
  "/ai/reaction",
  optionalAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user && !req.isPasscodeAdmin) {
      res.status(401).json({ error: "برای دریافت واکنش هوشمند لطفاً وارد حساب کاربری شوید." });
      return;
    }
    await handleStudioRelay(req, res, "chat", "/studio/ai/reaction", "studio:react", 30, {
      checkWalletStatus: true,
    });
  },
);
