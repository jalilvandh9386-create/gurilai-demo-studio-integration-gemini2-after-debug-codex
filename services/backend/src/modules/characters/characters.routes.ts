import crypto from "node:crypto";
import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { consumeRateLimit } from "../../db/rateLimiter.js";
import { getSettingBoolean, getSettingNumber, getSettingString } from "../../db/settings.js";
import {
  optionalAuth,
  requireAuth,
  requireAuthenticatedActor,
  type AuthenticatedRequest,
} from "../../middleware/auth.middleware.js";
import { callAIGateway } from "../gateway-client/gatewayClient.js";
import { commitTokens, refundTokens, reserveTokens } from "../tokens/token.service.js";

export const charactersRouter = Router();

function isCallerAdmin(req: AuthenticatedRequest): boolean {
  return Boolean(req.isPasscodeAdmin || req.user?.role === "admin");
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    return typeof raw === "string" ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function mapCharacterSummary(r: RowDataPacket) {
  const snapshot = safeJsonParse<Record<string, unknown>>(r.snapshot_json, {});
  const outfit =
    snapshot.outfit && typeof snapshot.outfit === "object"
      ? (snapshot.outfit as Record<string, unknown>)
      : null;
  const outfitName = typeof outfit?.name === "string" ? outfit.name : undefined;
  const accessories = Array.isArray(snapshot.accessories) ? snapshot.accessories : [];
  const objects = Array.isArray(snapshot.objects) ? snapshot.objects : [];
  const linkedId = r.linked_agent_id ? String(r.linked_agent_id) : undefined;
  return {
    id: String(r.id),
    name: String(r.name),
    category: String(r.category) as "base" | "admin" | "user",
    ownerUserId: r.owner_user_id !== null && r.owner_user_id !== undefined ? Number(r.owner_user_id) : null,
    linkedAgentId: linkedId ?? null,
    linkedRoleId: linkedId,
    isPublic: Boolean(r.is_public),
    version: Number(r.version ?? 1),
    versionCount: Number(r.version ?? 1),
    outfitName,
    accessoryCount: accessories.length,
    objectCount: objects.length,
    thumbnailDataUrl: r.thumbnail_data_url ? String(r.thumbnail_data_url) : undefined,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
    updatedAt: r.updated_at ? new Date(r.updated_at).getTime() : Date.now(),
  };
}

function mapCharacterRecord(r: RowDataPacket) {
  const summary = mapCharacterSummary(r);
  const snapshot = safeJsonParse<Record<string, unknown>>(r.snapshot_json, {});
  return {
    ...summary,
    snapshot,
    character: snapshot,
    assets: safeJsonParse<unknown[]>(r.assets_json, []),
    motionHistory: safeJsonParse<unknown[]>(r.motion_history_json, []),
    versionHistory: [],
  };
}

const SaveCharacterSchema = z
  .object({
    id: z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9_-]+$/).optional(),
    name: z.string().trim().min(1).max(140),
    category: z.enum(["admin", "user"]).optional().default("user"),
    linkedAgentId: z.string().trim().max(100).nullable().optional(),
    linkedRoleId: z.string().trim().max(100).nullable().optional(),
    isPublic: z.boolean().optional().default(false),
    snapshot: z.record(z.unknown()).optional(),
    character: z.record(z.unknown()).optional(),
    assets: z.array(z.unknown()).optional().default([]),
    motionHistory: z.array(z.unknown()).optional().default([]),
    thumbnailDataUrl: z.string().max(450_000).nullable().optional(),
  })
  .refine((v) => Boolean(v.snapshot || v.character), {
    message: "snapshot or character payload is required",
  });

charactersRouter.get("/", optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  const isAdmin = isCallerAdmin(req);
  let rows: RowDataPacket[];
  if (isAdmin) {
    [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, name, category, owner_user_id, linked_agent_id, is_public, version,
              snapshot_json, thumbnail_data_url, created_at, updated_at
       FROM characters
       ORDER BY updated_at DESC
       LIMIT 200`,
    );
  } else if (req.user) {
    [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, name, category, owner_user_id, linked_agent_id, is_public, version,
              snapshot_json, thumbnail_data_url, created_at, updated_at
       FROM characters
       WHERE is_public = 1 OR category IN ('base', 'admin') OR owner_user_id = ?
       ORDER BY updated_at DESC
       LIMIT 150`,
      [req.user.id],
    );
  } else {
    [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, name, category, owner_user_id, linked_agent_id, is_public, version,
              snapshot_json, thumbnail_data_url, created_at, updated_at
       FROM characters
       WHERE is_public = 1 OR category IN ('base', 'admin')
       ORDER BY updated_at DESC
       LIMIT 150`,
    );
  }
  res.json({ ok: true, characters: rows.map(mapCharacterSummary) });
});

charactersRouter.get("/:id", optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM characters WHERE id = ? LIMIT 1`,
    [String(req.params.id)],
  );
  if (!rows.length) {
    res.status(404).json({ error: "کاراکتر یافت نشد." });
    return;
  }
  const r = rows[0];
  const isAdmin = isCallerAdmin(req);
  const isOwner = Boolean(req.user && r.owner_user_id !== null && Number(r.owner_user_id) === req.user.id);
  const isReadable = Boolean(r.is_public) || r.category === "base" || r.category === "admin" || isAdmin || isOwner;
  if (!isReadable) {
    res.status(403).json({ error: "شما به این کاراکتر خصوصی دسترسی ندارید." });
    return;
  }

  res.json({
    ok: true,
    character: mapCharacterRecord(r),
  });
});

charactersRouter.post("/", requireAuthenticatedActor, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = SaveCharacterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "اطلاعات کاراکتر نامعتبر است." });
    return;
  }
  const d = parsed.data;
  const isAdmin = isCallerAdmin(req);
  const actorUserId = req.user?.id ?? null;

  if (d.category === "admin" && !isAdmin) {
    res.status(403).json({ error: "ثبت کاراکتر پیش‌فرض فقط برای ادمین مجاز است." });
    return;
  }

  const rl = await consumeRateLimit(`char:write:${actorUserId ?? "admin"}`, 40, 600);
  if (!rl.allowed) {
    res.status(429).json({ error: "تعداد ذخیره کاراکتر بیش از حد مجاز است." });
    return;
  }

  const id = d.id || `char_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (id === "base-gorilla") {
    res.status(403).json({ error: "کاراکتر پایه قابل تغییر نیست." });
    return;
  }

  const [existingRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, category, owner_user_id FROM characters WHERE id = ? LIMIT 1`,
    [id],
  );
  if (existingRows.length && !isAdmin) {
    const existing = existingRows[0];
    const owns =
      existing.category === "user" &&
      actorUserId !== null &&
      existing.owner_user_id !== null &&
      Number(existing.owner_user_id) === actorUserId;
    if (!owns) {
      res.status(403).json({ error: "شما مجوز ویرایش این کاراکتر را ندارید." });
      return;
    }
  }

  const targetAgentId = (d.linkedAgentId ?? d.linkedRoleId ?? null) || null;
  const effectiveCategory = isAdmin ? d.category : "user";
  const snapshotPayload = d.snapshot ?? d.character ?? {};

  await pool.execute(
    `INSERT INTO characters (
      id, name, category, owner_user_id, linked_agent_id, is_public, version,
      snapshot_json, assets_json, motion_history_json, thumbnail_data_url
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      name = VALUES(name),
      linked_agent_id = VALUES(linked_agent_id),
      is_public = VALUES(is_public),
      version = version + 1,
      snapshot_json = VALUES(snapshot_json),
      assets_json = VALUES(assets_json),
      motion_history_json = VALUES(motion_history_json),
      thumbnail_data_url = COALESCE(VALUES(thumbnail_data_url), thumbnail_data_url)`,
    [
      id,
      d.name,
      effectiveCategory,
      actorUserId,
      targetAgentId,
      effectiveCategory === "admin" || d.isPublic ? 1 : 0,
      JSON.stringify(snapshotPayload),
      JSON.stringify(d.assets),
      JSON.stringify(d.motionHistory),
      d.thumbnailDataUrl ?? null,
    ],
  );

  if (targetAgentId) {
    if (isAdmin) {
      await pool.execute(`UPDATE agents SET linked_character_id = ? WHERE id = ?`, [id, targetAgentId]);
    } else if (actorUserId !== null) {
      await pool.execute(
        `UPDATE agents SET linked_character_id = ? WHERE id = ? AND is_preset = 0 AND created_by = ?`,
        [id, targetAgentId, actorUserId],
      );
    }
  }

  const [savedRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM characters WHERE id = ? LIMIT 1`,
    [id],
  );
  res.json({
    ok: true,
    id,
    character: savedRows[0] ? mapCharacterRecord(savedRows[0]) : undefined,
  });
});

charactersRouter.delete("/:id", requireAuthenticatedActor, async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  if (id === "base-gorilla") {
    res.status(403).json({ error: "کاراکتر پایه قابل حذف نیست." });
    return;
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, category, owner_user_id FROM characters WHERE id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) {
    res.status(404).json({ error: "کاراکتر یافت نشد." });
    return;
  }
  const existing = rows[0];
  const isAdmin = isCallerAdmin(req);
  const owns =
    existing.category === "user" &&
    req.user &&
    existing.owner_user_id !== null &&
    Number(existing.owner_user_id) === req.user.id;
  if (!isAdmin && !owns) {
    res.status(403).json({ error: "شما مجوز حذف این کاراکتر را ندارید." });
    return;
  }
  await pool.execute(`DELETE FROM characters WHERE id = ?`, [id]);
  res.json({ ok: true, id });
});

const GenerateCharacterSchema = z.object({
  prompt: z.string().trim().min(3).max(1500),
});

// Enforces admin-selected character_ai_provider, character_ai_model, rate limits, and token wallet
charactersRouter.post("/generate", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.status(401).json({ error: "برای ساخت کاراکتر لطفاً وارد حساب کاربری شوید." });
    return;
  }

  const parsed = GenerateCharacterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "توضیح ساخت گوریل نامعتبر است." });
    return;
  }

  const killSwitch = await getSettingBoolean("ai_kill_switch", false);
  if (killSwitch) {
    res.status(503).json({ error: "سرویس هوش مصنوعی موقتاً متوقف شده است." });
    return;
  }

  const rl = await consumeRateLimit(`char:gen:${req.user.id}`, 10, 600);
  if (!rl.allowed) {
    res.status(429).json({
      error: "تعداد درخواست‌های ساخت کاراکتر بیش از حد مجاز است.",
      retryAfterSec: rl.retryAfterSec,
    });
    return;
  }

  const rawProvider = (await getSettingString("character_ai_provider", "openai")).toLowerCase();
  const rawModel = await getSettingString("character_ai_model", "gpt-4o-mini");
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

  const desiredProvider: "openai" | "gemini" = rawProvider === "gemini" ? "gemini" : "openai";
  const provider: "openai" | "gemini" = allowedProviders.includes(desiredProvider)
    ? desiredProvider
    : allowedProviders[0];
  const model =
    (provider === "gemini") === /^gemini-/i.test(rawModel)
      ? rawModel
      : provider === "gemini"
        ? "gemini-3.5-flash-lite"
        : "gpt-4o-mini";

  const maxOutputTokens = await getSettingNumber("chat_max_output_tokens", 900);
  const requestId = `char_${crypto.randomUUID()}`;
  const estimatedTokens = Math.max(1, Math.ceil(parsed.data.prompt.length / 3)) + maxOutputTokens;

  try {
    await reserveTokens({
      userId: req.user.id,
      estimatedTokens,
      requestId,
      conversationId: "character-studio",
    });
  } catch (err) {
    const e = err as { httpStatus?: number; message?: string };
    res.status(e.httpStatus || 402).json({ error: e.message || "موجودی توکن برای ساخت گوریل کافی نیست." });
    return;
  }

  try {
    const gw = await callAIGateway({
      requestId,
      userId: req.user.id,
      provider,
      model,
      messages: [
        {
          role: "system",
          content:
            "You are a Gurilai character appearance planner. Return valid JSON only with fields: {\"name\":string,\"outfit\":string,\"accessories\":string[],\"mood\":string,\"description\":string}.",
        },
        { role: "user", content: parsed.data.prompt },
      ],
      maxOutputTokens,
      jsonMode: true,
    });

    const wallet = await commitTokens({
      userId: req.user.id,
      reservedAmount: estimatedTokens,
      actualTokens: gw.usage.totalTokens,
      costUsd: gw.usage.costUsd,
      provider: gw.provider,
      model: gw.model,
      requestId,
      conversationId: "character-studio",
    });

    await pool.execute(
      `INSERT INTO ai_gateway_logs (
        request_id, user_id, endpoint, provider, model, status, http_status,
        prompt_tokens, completion_tokens, total_tokens, cost_usd, latency_ms
      ) VALUES (?, ?, '/characters/generate', ?, ?, 'ok', 200, ?, ?, ?, ?, ?)`,
      [
        requestId,
        req.user.id,
        gw.provider,
        gw.model,
        gw.usage.promptTokens,
        gw.usage.completionTokens,
        gw.usage.totalTokens,
        gw.usage.costUsd,
        gw.latencyMs,
      ],
    );

    res.json({
      ok: true,
      requestId,
      provider: gw.provider,
      model: gw.model,
      spec: gw.text,
      usage: gw.usage,
      wallet,
    });
  } catch (err) {
    const e = err as { httpStatus?: number; code?: string };
    await refundTokens({
      userId: req.user.id,
      reservedAmount: estimatedTokens,
      requestId,
      conversationId: "character-studio",
      reason: e.code || "CHARACTER_GEN_ERROR",
    });
    res.status(e.httpStatus || 502).json({
      error: "ساخت مشخصات گوریل ناموفق بود. توکن رزروشده برگشت داده شد.",
      code: e.code || "GATEWAY_ERROR",
    });
  }
});
