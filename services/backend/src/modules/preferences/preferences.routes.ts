import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { consumeRateLimit } from "../../db/rateLimiter.js";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.middleware.js";

export const preferencesRouter = Router();

const PreferencesPatchSchema = z.object({
  themeMode: z.enum(["auto", "morning", "noon", "afternoon", "night"]).optional(),
  islandVolume: z.number().min(0).max(1).optional(),
  activeAgentId: z.string().trim().min(1).max(100).nullable().optional(),
  roomAgentIds: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  studioSettings: z
    .object({
      selectedModel: z.string().max(80).optional(),
      tokenPricing: z
        .object({
          mode: z.enum(["model_default", "custom"]),
          inputPer1MTokensUsd: z.number().min(0).max(1000),
          outputPer1MTokensUsd: z.number().min(0).max(1000),
        })
        .optional(),
    })
    .optional(),
});

function safeParseJson<T>(raw: unknown, fallback: T): T {
  try {
    return typeof raw === "string" && raw.trim() ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

preferencesRouter.get("/", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.json({
      ok: true,
      preferences: {
        themeMode: "auto",
        islandVolume: 1,
        activeAgentId: null,
        roomAgentIds: [],
        studioSettings: null,
      },
    });
    return;
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT theme_mode, island_volume, active_agent_id, room_agent_ids_json, studio_settings_json
     FROM user_preferences
     WHERE user_id = ?
     LIMIT 1`,
    [req.user.id],
  );

  const row = rows[0];
  res.json({
    ok: true,
    preferences: {
      themeMode: row ? String(row.theme_mode) : "auto",
      islandVolume: row ? Math.max(0, Math.min(1, Number(row.island_volume))) : 1,
      activeAgentId: row?.active_agent_id ? String(row.active_agent_id) : null,
      roomAgentIds: row ? safeParseJson<string[]>(row.room_agent_ids_json, []) : [],
      studioSettings: row
        ? safeParseJson<Record<string, unknown> | null>(row.studio_settings_json, null)
        : null,
    },
  });
});

preferencesRouter.patch("/", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    res.status(403).json({ error: "ذخیره تنظیمات نیازمند ورود با حساب کاربری است." });
    return;
  }

  const parsed = PreferencesPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "تنظیمات ارسالی نامعتبر است." });
    return;
  }

  const rl = await consumeRateLimit(`prefs:write:${req.user.id}`, 60, 60);
  if (!rl.allowed) {
    res.status(429).json({
      error: "تعداد درخواست‌های ذخیره تنظیمات بیش از حد مجاز است.",
      retryAfterSec: rl.retryAfterSec,
    });
    return;
  }

  const userId = req.user.id;
  const d = parsed.data;

  // Read existing row so partial PATCH merges cleanly
  const [existingRows] = await pool.execute<RowDataPacket[]>(
    `SELECT theme_mode, island_volume, active_agent_id, room_agent_ids_json, studio_settings_json
     FROM user_preferences
     WHERE user_id = ?
     LIMIT 1`,
    [userId],
  );
  const current = existingRows[0];

  const themeMode = d.themeMode ?? (current ? String(current.theme_mode) : "auto");
  const islandVolume =
    d.islandVolume !== undefined
      ? d.islandVolume
      : current
        ? Math.max(0, Math.min(1, Number(current.island_volume)))
        : 1;
  const activeAgentId =
    d.activeAgentId !== undefined
      ? d.activeAgentId
      : current?.active_agent_id
        ? String(current.active_agent_id)
        : null;
  const roomAgentIdsJson =
    d.roomAgentIds !== undefined
      ? JSON.stringify(d.roomAgentIds)
      : current?.room_agent_ids_json
        ? String(current.room_agent_ids_json)
        : null;

  const existingStudio = safeParseJson<Record<string, unknown>>(current?.studio_settings_json, {});
  const nextStudioJson =
    d.studioSettings !== undefined
      ? JSON.stringify({ ...existingStudio, ...d.studioSettings })
      : current?.studio_settings_json
        ? String(current.studio_settings_json)
        : null;

  await pool.execute(
    `INSERT INTO user_preferences (
      user_id, theme_mode, island_volume, active_agent_id, room_agent_ids_json, studio_settings_json
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      theme_mode = VALUES(theme_mode),
      island_volume = VALUES(island_volume),
      active_agent_id = VALUES(active_agent_id),
      room_agent_ids_json = VALUES(room_agent_ids_json),
      studio_settings_json = VALUES(studio_settings_json)`,
    [userId, themeMode, islandVolume, activeAgentId, roomAgentIdsJson, nextStudioJson],
  );

  res.json({
    ok: true,
    preferences: {
      themeMode,
      islandVolume,
      activeAgentId,
      roomAgentIds: safeParseJson<string[]>(roomAgentIdsJson, []),
      studioSettings: safeParseJson<Record<string, unknown> | null>(nextStudioJson, null),
    },
  });
});
