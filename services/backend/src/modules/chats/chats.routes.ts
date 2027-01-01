import crypto from "node:crypto";
import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { consumeRateLimit } from "../../db/rateLimiter.js";
import { getSettingBoolean, getSettingNumber, getSettingString } from "../../db/settings.js";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.middleware.js";
import { callAIGateway } from "../gateway-client/gatewayClient.js";
import { commitTokens, refundTokens, reserveTokens } from "../tokens/token.service.js";

export const chatsRouter = Router();

const SendMessageSchema = z.object({
  conversationId: z.string().trim().min(4).max(64).optional(),
  agentId: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(4000),
  requestId: z.string().trim().min(8).max(80).optional(),
});

function estimateInputTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 3));
}

function safeParseModelJson(raw: string): { reply: string; emotion: string; animation: string; intensity: number } {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as {
      reply?: unknown;
      character?: { emotion?: unknown; animation?: unknown; intensity?: unknown };
    };
    if (typeof parsed.reply === "string" && parsed.reply.trim()) {
      return {
        reply: parsed.reply.trim().slice(0, 4000),
        emotion: typeof parsed.character?.emotion === "string" ? parsed.character.emotion : "happy",
        animation: typeof parsed.character?.animation === "string" ? parsed.character.animation : "happy",
        intensity:
          typeof parsed.character?.intensity === "number"
            ? Math.min(1, Math.max(0.1, parsed.character.intensity))
            : 0.7,
      };
    }
  } catch {
    // Plain prose fallback
  }
  return {
    reply: cleaned.slice(0, 4000) || "پاسخی دریافت نشد.",
    emotion: "happy",
    animation: "happy",
    intensity: 0.65,
  };
}

// List authenticated user's conversations (optionally filtered by agentId)
chatsRouter.get("/conversations", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const agentId = typeof req.query.agentId === "string" ? req.query.agentId.trim() : "";
  const params: (string | number)[] = [req.user!.id];
  const agentFilter = agentId ? "AND c.agent_id = ?" : "";
  if (agentId) params.push(agentId);

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT c.id, c.agent_id, a.name AS agent_name, c.title, c.message_count, c.total_tokens, c.total_cost_usd,
            c.last_message_at, c.updated_at
     FROM conversations c
     INNER JOIN agents a ON a.id = c.agent_id
     WHERE c.user_id = ? AND c.is_archived = 0 ${agentFilter}
     ORDER BY c.updated_at DESC
     LIMIT 100`,
    params,
  );
  res.json({ ok: true, conversations: rows });
});

// Read messages inside one conversation (strict owner check)
chatsRouter.get("/conversations/:id/messages", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const convId = String(req.params.id);
  const [convRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM conversations WHERE id = ? AND user_id = ? LIMIT 1`,
    [convId, req.user!.id],
  );
  if (!convRows.length) {
    res.status(404).json({ error: "گفتگو یافت نشد." });
    return;
  }

  const [messages] = await pool.execute<RowDataPacket[]>(
    `SELECT id, role, content, emotion, animation, intensity, provider, model,
            prompt_tokens, completion_tokens, total_tokens, cost_usd, created_at
     FROM messages
     WHERE conversation_id = ?
     ORDER BY created_at ASC
     LIMIT 200`,
    [convId],
  );
  res.json({ ok: true, messages });
});

// Send message -> Rate limit -> Token reservation -> Isolated AI Gateway -> Commit/Refund -> MariaDB persist
chatsRouter.post("/send", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = SendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "پیام یا شناسه دستیار نامعتبر است." });
    return;
  }

  const killSwitch = await getSettingBoolean("ai_kill_switch", false);
  if (killSwitch) {
    res.status(503).json({ error: "سرویس هوش مصنوعی موقتاً توسط مدیریت متوقف شده است." });
    return;
  }

  const maxChars = await getSettingNumber("chat_max_input_chars", 2000);
  if (parsed.data.message.length > maxChars) {
    res.status(400).json({ error: `حداکثر طول پیام ${maxChars} کاراکتر است.` });
    return;
  }

  const rateLimitPerMin = await getSettingNumber("rate_limit_chat_per_minute", 12);
  const rl = await consumeRateLimit(`chat:user:${req.user!.id}`, rateLimitPerMin, 60);
  if (!rl.allowed) {
    res.status(429).json({
      error: "تعداد پیام‌های ارسالی در دقیقه بیش از حد مجاز است.",
      retryAfterSec: rl.retryAfterSec,
    });
    return;
  }

  const userId = req.user!.id;
  const requestId = parsed.data.requestId || `req_${crypto.randomUUID()}`;
  const conversationId = parsed.data.conversationId || `conv_${crypto.randomUUID()}`;

  // Load agent config from DB
  const [agentRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM agents WHERE id = ? AND is_active = 1 LIMIT 1`,
    [parsed.data.agentId],
  );
  if (!agentRows.length) {
    res.status(404).json({ error: "دستیار انتخاب‌شده یافت نشد." });
    return;
  }
  const agent = agentRows[0];
  const isAgentPreset = Boolean(agent.is_preset);
  const isAgentOwner = agent.created_by !== null && Number(agent.created_by) === userId;
  if (!isAgentPreset && !isAgentOwner && req.user?.role !== "admin") {
    res.status(403).json({ error: "شما مجوز استفاده از این دستیار خصوصی را ندارید." });
    return;
  }

  // Ensure conversation exists & belongs to user
  const [convExisting] = await pool.execute<RowDataPacket[]>(
    `SELECT id, user_id FROM conversations WHERE id = ? LIMIT 1`,
    [conversationId],
  );
  if (convExisting.length && Number(convExisting[0].user_id) !== userId) {
    res.status(403).json({ error: "شما به این گفتگو دسترسی ندارید." });
    return;
  }
  if (!convExisting.length) {
    await pool.execute(
      `INSERT INTO conversations (id, user_id, agent_id, title, last_message_at)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))`,
      [conversationId, userId, String(agent.id), parsed.data.message.slice(0, 60)],
    );
  }

  // Idempotency check
  const [dupRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM messages WHERE request_id = ? AND role = 'assistant' LIMIT 1`,
    [requestId],
  );
  if (dupRows.length) {
    res.status(409).json({ error: "این درخواست قبلاً پردازش شده است." });
    return;
  }

  // Recent history from DB (never trust client-supplied history for billing/security)
  const [historyRows] = await pool.execute<RowDataPacket[]>(
    `SELECT role, content FROM messages
     WHERE conversation_id = ? AND role IN ('user', 'assistant')
     ORDER BY created_at DESC
     LIMIT 10`,
    [conversationId],
  );
  const recentHistory = historyRows
    .reverse()
    .map((h) => ({ role: h.role as "user" | "assistant", content: String(h.content) }));

  const rawProvider = (await getSettingString("default_ai_provider", "openai")).toLowerCase();
  const defaultModel = await getSettingString("default_ai_model", "gpt-4o-mini");
  const allowedProvidersRaw = await getSettingString("allowed_providers_json", '["openai","gemini"]');
  let allowedProviders: Array<"openai" | "gemini"> = ["openai", "gemini"];
  try {
    const list = JSON.parse(allowedProvidersRaw) as unknown;
    if (Array.isArray(list)) {
      const valid = list.filter((p): p is "openai" | "gemini" => p === "openai" || p === "gemini");
      if (valid.length > 0) allowedProviders = valid;
    }
  } catch {
    // keep default
  }

  const maxOutputTokens = await getSettingNumber("chat_max_output_tokens", 900);
  const selectedModel = agent.model_override ? String(agent.model_override) : defaultModel;
  const derivedProvider: "openai" | "gemini" = /^gemini-/i.test(selectedModel)
    ? "gemini"
    : rawProvider === "gemini"
      ? "gemini"
      : "openai";

  const provider: "openai" | "gemini" = allowedProviders.includes(derivedProvider)
    ? derivedProvider
    : allowedProviders[0];
  const model =
    (provider === "gemini") === /^gemini-/i.test(selectedModel)
      ? selectedModel
      : provider === "gemini"
        ? "gemini-3.5-flash-lite"
        : "gpt-4o-mini";

  const systemPrompt = `${String(agent.system_prompt)}\n\nخروجی را فقط به صورت JSON معتبر برگردان: {"reply":"متن پاسخ فارسی","character":{"emotion":"happy","animation":"happy","intensity":0.7}}`;

  const gatewayMessages = [
    { role: "system" as const, content: systemPrompt },
    ...recentHistory,
    { role: "user" as const, content: parsed.data.message },
  ];

  // Reserve estimated upper-bound tokens BEFORE calling AI Gateway
  const estimatedTokens =
    gatewayMessages.reduce((sum, m) => sum + estimateInputTokens(m.content), 0) + maxOutputTokens;

  try {
    await reserveTokens({ userId, estimatedTokens, requestId, conversationId });
  } catch (err) {
    const e = err as { httpStatus?: number; message?: string };
    res.status(e.httpStatus || 402).json({ error: e.message || "موجودی توکن کافی نیست." });
    return;
  }

  // Save user message
  await pool.execute(
    `INSERT INTO messages (conversation_id, user_id, agent_id, request_id, role, content)
     VALUES (?, ?, ?, ?, 'user', ?)`,
    [conversationId, userId, String(agent.id), requestId, parsed.data.message],
  );

  try {
    const gwResult = await callAIGateway({
      requestId,
      userId,
      agentId: String(agent.id),
      provider,
      model,
      messages: gatewayMessages,
      maxOutputTokens,
      jsonMode: true,
    });

    const parsedReply = safeParseModelJson(gwResult.text);
    const walletAfter = await commitTokens({
      userId,
      reservedAmount: estimatedTokens,
      actualTokens: gwResult.usage.totalTokens,
      costUsd: gwResult.usage.costUsd,
      provider: gwResult.provider,
      model: gwResult.model,
      requestId,
      conversationId,
    });

    await pool.execute(
      `INSERT INTO messages (
        conversation_id, user_id, agent_id, request_id, role, content,
        emotion, animation, intensity, provider, model,
        prompt_tokens, completion_tokens, total_tokens, cost_usd, latency_ms
      ) VALUES (?, ?, ?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        conversationId,
        userId,
        String(agent.id),
        requestId,
        parsedReply.reply,
        parsedReply.emotion,
        parsedReply.animation,
        parsedReply.intensity,
        gwResult.provider,
        gwResult.model,
        gwResult.usage.promptTokens,
        gwResult.usage.completionTokens,
        gwResult.usage.totalTokens,
        gwResult.usage.costUsd,
        gwResult.latencyMs,
      ],
    );

    await pool.execute(
      `UPDATE conversations
       SET message_count = message_count + 2,
           total_tokens = total_tokens + ?,
           total_cost_usd = total_cost_usd + ?,
           last_message_at = UTC_TIMESTAMP(3)
       WHERE id = ?`,
      [gwResult.usage.totalTokens, gwResult.usage.costUsd, conversationId],
    );

    await pool.execute(
      `INSERT INTO ai_gateway_logs (
        request_id, user_id, agent_id, endpoint, provider, model, status, http_status,
        prompt_tokens, completion_tokens, total_tokens, cost_usd, latency_ms
      ) VALUES (?, ?, ?, '/v1/chat/completions', ?, ?, 'ok', 200, ?, ?, ?, ?, ?)`,
      [
        requestId,
        userId,
        String(agent.id),
        gwResult.provider,
        gwResult.model,
        gwResult.usage.promptTokens,
        gwResult.usage.completionTokens,
        gwResult.usage.totalTokens,
        gwResult.usage.costUsd,
        gwResult.latencyMs,
      ],
    );

    res.json({
      ok: true,
      requestId,
      conversationId,
      reply: parsedReply.reply,
      character: {
        emotion: parsedReply.emotion,
        animation: parsedReply.animation,
        intensity: parsedReply.intensity,
      },
      usage: gwResult.usage,
      wallet: walletAfter,
    });
  } catch (err) {
    const e = err as { httpStatus?: number; code?: string; message?: string };
    await refundTokens({
      userId,
      reservedAmount: estimatedTokens,
      requestId,
      conversationId,
      reason: e.code || "AI_GATEWAY_ERROR",
    });

    await pool.execute(
      `INSERT INTO ai_gateway_logs (
        request_id, user_id, agent_id, endpoint, provider, model, status, http_status, error_code
      ) VALUES (?, ?, ?, '/v1/chat/completions', 'gateway', ?, 'error', ?, ?)`,
      [requestId, userId, String(agent.id), model, e.httpStatus || 502, e.code || "GATEWAY_ERROR"],
    );

    res.status(e.httpStatus || 502).json({
      error: "ارتباط با سرویس هوش مصنوعی با خطا مواجه شد. توکن رزروشده برگشت داده شد.",
      code: e.code || "GATEWAY_ERROR",
    });
  }
});
