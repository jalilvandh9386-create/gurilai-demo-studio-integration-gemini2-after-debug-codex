import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { consumeRateLimit } from "../../db/rateLimiter.js";
import {
  optionalAuth,
  requireAuthenticatedActor,
  type AuthenticatedRequest,
} from "../../middleware/auth.middleware.js";

export const agentsRouter = Router();

const MAX_USER_CUSTOM_AGENTS = 20;

const AgentBodySchema = z.object({
  id: z.string().trim().min(2).max(100).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(1).max(120),
  profession: z.string().trim().min(1).max(60).default("general"),
  tagline: z.string().max(160).default(""),
  greeting: z.string().min(1).max(1000),
  systemPrompt: z.string().min(1).max(12000),
  outfit: z.string().max(60).default("none"),
  accessories: z.array(z.string().max(60)).default([]),
  personality: z.object({
    friendliness: z.number().min(0).max(1),
    humor: z.number().min(0).max(1),
    formality: z.number().min(0).max(1),
    energy: z.number().min(0).max(1),
    creativity: z.number().min(0).max(1),
    empathy: z.number().min(0).max(1),
  }),
  allowedAnimations: z.array(z.string().max(60)).default(["idle"]),
  linkedCharacterId: z.string().max(120).nullable().optional(),
  modelOverride: z.string().max(80).nullable().optional(),
  isPreset: z.boolean().optional(),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

function isCallerAdmin(req: AuthenticatedRequest): boolean {
  return Boolean(req.isPasscodeAdmin || req.user?.role === "admin");
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  try {
    return typeof raw === "string" ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function mapAgentRow(row: RowDataPacket) {
  return {
    id: String(row.id),
    name: String(row.name),
    profession: String(row.profession),
    tagline: String(row.tagline ?? ""),
    greeting: String(row.greeting),
    systemPrompt: String(row.system_prompt),
    character: {
      base: "gorilla" as const,
      outfit: String(row.outfit ?? "none"),
      accessories: safeParseJson<string[]>(row.accessories_json, []),
      personality: safeParseJson<Record<string, number>>(row.personality_json, {}),
    },
    animations: safeParseJson<string[]>(row.allowed_animations_json, ["idle"]),
    linkedCharacterId: row.linked_character_id ? String(row.linked_character_id) : null,
    modelOverride: row.model_override ? String(row.model_override) : null,
    isPreset: Boolean(row.is_preset),
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order ?? 0),
    createdBy: row.created_by !== null && row.created_by !== undefined ? Number(row.created_by) : null,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  };
}

// Public presets + authenticated user's own custom agents (admins see all active)
agentsRouter.get("/", optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (isCallerAdmin(req)) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT * FROM agents WHERE is_active = 1 ORDER BY is_preset DESC, sort_order ASC, created_at ASC`,
    );
    res.json({ ok: true, agents: rows.map(mapAgentRow) });
    return;
  }

  if (req.user) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT * FROM agents
       WHERE is_active = 1 AND (is_preset = 1 OR created_by = ?)
       ORDER BY is_preset DESC, sort_order ASC, created_at ASC`,
      [req.user.id],
    );
    res.json({ ok: true, agents: rows.map(mapAgentRow) });
    return;
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM agents
     WHERE is_active = 1 AND is_preset = 1
     ORDER BY sort_order ASC, created_at ASC`,
  );
  res.json({ ok: true, agents: rows.map(mapAgentRow) });
});

agentsRouter.get("/:id", optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM agents WHERE id = ? AND is_active = 1 LIMIT 1`,
    [String(req.params.id)],
  );
  if (!rows.length) {
    res.status(404).json({ error: "دستیار یافت نشد." });
    return;
  }
  const row = rows[0];
  const isPreset = Boolean(row.is_preset);
  const isOwner = req.user && row.created_by !== null && Number(row.created_by) === req.user.id;
  if (!isPreset && !isCallerAdmin(req) && !isOwner) {
    res.status(403).json({ error: "شما به این دستیار دسترسی ندارید." });
    return;
  }
  res.json({ ok: true, agent: mapAgentRow(row) });
});

// Admin manages global presets (incl. modelOverride); signed-in users manage only their own private agents
agentsRouter.post("/", requireAuthenticatedActor, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = AgentBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "اطلاعات دستیار نامعتبر است.", details: parsed.error.issues });
    return;
  }

  const admin = isCallerAdmin(req);
  const userId = req.user?.id ?? null;
  const d = parsed.data;

  // Rate limit mutations in MariaDB
  const rl = await consumeRateLimit(`agents:write:${userId ?? "admin"}`, 30, 600);
  if (!rl.allowed) {
    res.status(429).json({
      error: "تعداد درخواست‌های ذخیره دستیار بیش از حد مجاز است.",
      retryAfterSec: rl.retryAfterSec,
    });
    return;
  }

  const [existingRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, is_preset, created_by FROM agents WHERE id = ? LIMIT 1`,
    [d.id],
  );
  const existing = existingRows[0];

  if (!admin) {
    if (existing) {
      const ownsExisting =
        !Boolean(existing.is_preset) &&
        existing.created_by !== null &&
        Number(existing.created_by) === userId;
      if (!ownsExisting) {
        res.status(403).json({ error: "شما فقط می‌توانید دستیارهای شخصی خودتان را ویرایش کنید." });
        return;
      }
    } else if (userId !== null) {
      const [countRows] = await pool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM agents WHERE created_by = ? AND is_preset = 0 AND is_active = 1`,
        [userId],
      );
      if (Number(countRows[0]?.cnt ?? 0) >= MAX_USER_CUSTOM_AGENTS) {
        res.status(403).json({
          error: `سقف مجاز ساخت دستیار شخصی (${MAX_USER_CUSTOM_AGENTS} عدد) تکمیل شده است.`,
        });
        return;
      }
    }
  }

  // Strictly block regular users from choosing AI models or publishing global presets
  const isPresetVal = admin ? (d.isPreset === false ? 0 : 1) : 0;
  const modelOverrideVal = admin ? (d.modelOverride ?? null) : null;
  const sortOrderVal = admin ? d.sortOrder : 100;
  const isActiveVal = d.isActive ? 1 : 0;

  if (d.linkedCharacterId) {
    const [characterRows] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM characters WHERE id = ? LIMIT 1",
      [d.linkedCharacterId],
    );
    if (!characterRows.length) {
      res.status(400).json({ error: "Linked character does not exist.", code: "CHARACTER_NOT_FOUND" });
      return;
    }
  }

  await pool.execute(
    `INSERT INTO agents (
      id, name, profession, tagline, greeting, system_prompt,
      outfit, accessories_json, personality_json, allowed_animations_json,
      linked_character_id, model_override, is_preset, is_active, sort_order, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      name = VALUES(name),
      profession = VALUES(profession),
      tagline = VALUES(tagline),
      greeting = VALUES(greeting),
      system_prompt = VALUES(system_prompt),
      outfit = VALUES(outfit),
      accessories_json = VALUES(accessories_json),
      personality_json = VALUES(personality_json),
      allowed_animations_json = VALUES(allowed_animations_json),
      linked_character_id = VALUES(linked_character_id),
      model_override = IF(? = 1, VALUES(model_override), model_override),
      is_preset = IF(? = 1, VALUES(is_preset), is_preset),
      is_active = VALUES(is_active),
      sort_order = IF(? = 1, VALUES(sort_order), sort_order)`,
    [
      d.id,
      d.name,
      d.profession,
      d.tagline,
      d.greeting,
      d.systemPrompt,
      d.outfit,
      JSON.stringify(d.accessories),
      JSON.stringify(d.personality),
      JSON.stringify(d.allowedAnimations),
      d.linkedCharacterId ?? null,
      modelOverrideVal,
      isPresetVal,
      isActiveVal,
      sortOrderVal,
      userId,
      admin ? 1 : 0,
      admin ? 1 : 0,
      admin ? 1 : 0,
    ],
  );

  if (admin) {
    await pool.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, ip_address)
       VALUES (?, 'agent.upsert', 'agent', ?, ?)`,
      [userId, d.id, (req.ip || "").slice(0, 45)],
    );
  }

  res.json({
    ok: true,
    id: d.id,
    isPreset: Boolean(isPresetVal),
  });
});

agentsRouter.delete("/:id", requireAuthenticatedActor, async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const admin = isCallerAdmin(req);
  const userId = req.user?.id ?? null;

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, is_preset, created_by FROM agents WHERE id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) {
    res.status(404).json({ error: "دستیار یافت نشد." });
    return;
  }

  const row = rows[0];
  const owns =
    !Boolean(row.is_preset) &&
    row.created_by !== null &&
    Number(row.created_by) === userId;
  if (!admin && !owns) {
    res.status(403).json({ error: "شما مجوز حذف این دستیار را ندارید." });
    return;
  }

  await pool.execute(`UPDATE agents SET is_active = 0 WHERE id = ?`, [id]);

  if (admin) {
    await pool.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, ip_address)
       VALUES (?, 'agent.deactivate', 'agent', ?, ?)`,
      [userId, id, (req.ip || "").slice(0, 45)],
    );
  }

  res.json({ ok: true, id });
});
