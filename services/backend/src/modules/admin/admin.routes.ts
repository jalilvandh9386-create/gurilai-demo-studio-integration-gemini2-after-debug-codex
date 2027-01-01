import { Router, type Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { checkDatabaseHealth, pool, withTransaction } from "../../db/pool.js";
import { getAllSettings, getSettingNumber, getSettingString, invalidateSettingsCache } from "../../db/settings.js";
import { requireAdmin, type AuthenticatedRequest } from "../../middleware/auth.middleware.js";
import { normalizeIranPhone, revokeAllUserSessions } from "../auth/auth.service.js";
import { hashAdminPassword, validateAdminPasswordStrength } from "../auth/password.js";
import { checkAIGatewayHealth } from "../gateway-client/gatewayClient.js";
import { adminAdjustWallet } from "../tokens/token.service.js";
import { scanProjectRootThemes } from "../ui/themeScanner.js";
import { DEFAULT_UI_REGISTRY, isSafeUiUrl, parseUiRegistry, type RegisteredUi } from "../ui/ui.routes.js";

export const adminRouter = Router();

adminRouter.use(requireAdmin);

// 1. Overview dashboard metrics
adminRouter.get("/overview", async (_req: AuthenticatedRequest, res: Response) => {
  const [userStats] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS total_users,
            SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users,
            SUM(CASE WHEN last_login_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS active_24h
     FROM users`,
  );
  const [chatStats] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS total_conversations,
            COALESCE(SUM(message_count), 0) AS total_messages,
            COALESCE(SUM(total_tokens), 0) AS total_tokens,
            COALESCE(SUM(total_cost_usd), 0) AS total_cost_usd
     FROM conversations`,
  );
  const [gwStats] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS requests_24h,
            SUM(CASE WHEN status = 'error' OR status = 'timeout' THEN 1 ELSE 0 END) AS errors_24h,
            SUM(CASE WHEN status = 'blocked' OR status = 'rate_limited' THEN 1 ELSE 0 END) AS blocked_24h
     FROM ai_gateway_logs
     WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 24 HOUR)`,
  );

  const [dbHealth, gwHealth] = await Promise.all([checkDatabaseHealth(), checkAIGatewayHealth()]);

  res.json({
    ok: true,
    metrics: {
      users: userStats[0],
      chats: chatStats[0],
      gateway24h: gwStats[0],
    },
    health: {
      mariadb: dbHealth,
      aiGateway: gwHealth,
    },
  });
});

// 2. Users + Wallets list with search
adminRouter.get("/users", async (req: AuthenticatedRequest, res: Response) => {
  const search = String(req.query.q ?? "").trim();
  const params: (string | number)[] = [];
  let where = "";
  if (search) {
    where = "WHERE u.phone LIKE ? OR u.name LIKE ?";
    const pattern = `%${search}%`;
    params.push(pattern, pattern);
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT u.id, u.phone, u.name, u.role, u.is_active, u.last_login_at, u.created_at,
            (u.admin_password_hash IS NOT NULL) AS has_admin_password,
            w.total_quota, w.used_tokens, w.reserved_tokens,
            GREATEST(0, w.total_quota - w.used_tokens - w.reserved_tokens) AS available_tokens,
            w.daily_limit, w.daily_used, w.monthly_limit, w.monthly_used,
            w.is_frozen, w.frozen_reason
     FROM users u
     LEFT JOIN user_token_wallets w ON w.user_id = u.id
     ${where}
     ORDER BY u.created_at DESC
     LIMIT 200`,
    params,
  );

  res.json({ ok: true, users: rows });
});

const CreateUserSchema = z.object({
  phone: z.string().min(10).max(20),
  name: z.string().trim().min(2).max(120),
  role: z.enum(["user", "admin"]).default("admin"),
  adminPassword: z.string().max(128).optional(),
  totalQuota: z.number().int().min(0).max(100_000_000).optional(),
});

// Create a new user or promote an existing user directly by phone (all persisted in MariaDB)
adminRouter.post("/users", async (req: AuthenticatedRequest, res: Response) => {
  const parsed = CreateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "اطلاعات کاربر نامعتبر است (نام حداقل ۲ حرف و شماره موبایل معتبر لازم است)." });
    return;
  }

  const phone = normalizeIranPhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: "فرمت شماره موبایل صحیح نیست (مثال: 09123456789)." });
    return;
  }

  let pwHash: string | null = null;
  if (parsed.data.role === "admin") {
    const incomingPw = parsed.data.adminPassword?.trim() || "";
    const strength = validateAdminPasswordStrength(incomingPw);
    if (!strength.ok) {
      res.status(400).json({ error: strength.error });
      return;
    }
    pwHash = await hashAdminPassword(incomingPw);
  }

  const defaultQuota =
    parsed.data.totalQuota ?? (await getSettingNumber("default_user_total_quota", 50_000));
  const defaultDaily = await getSettingNumber("default_user_daily_limit", 10_000);
  const defaultMonthly = await getSettingNumber("default_user_monthly_limit", 100_000);
  const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const ip = (req.ip || "").slice(0, 45);

  const savedUser = await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO users (phone, name, role, admin_password_hash, is_active)
       VALUES (?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         role = VALUES(role),
         admin_password_hash = CASE WHEN VALUES(role) = 'admin' THEN VALUES(admin_password_hash) ELSE NULL END,
         is_active = 1`,
      [phone, parsed.data.name, parsed.data.role, pwHash],
    );
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT id, phone, name, role, is_active, (admin_password_hash IS NOT NULL) AS has_admin_password
       FROM users WHERE phone = ? LIMIT 1`,
      [phone],
    );
    const userRow = rows[0];
    if (userRow) {
      await conn.execute(
        `INSERT IGNORE INTO user_token_wallets
          (user_id, total_quota, used_tokens, reserved_tokens, daily_limit, monthly_limit, daily_reset_at, monthly_reset_at)
         VALUES (?, ?, 0, 0, ?, ?, ?, ?)`,
        [Number(userRow.id), defaultQuota, defaultDaily, defaultMonthly, nextDay, nextMonth],
      );
      await conn.execute(
        `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, details_json, ip_address)
         VALUES (?, 'user.upsert_admin', 'user', ?, ?, ?)`,
        [
          req.user?.id ?? null,
          String(userRow.id),
          JSON.stringify({ phone, role: parsed.data.role }),
          ip,
        ],
      );
    }
    return userRow;
  });

  res.json({ ok: true, user: savedUser });
});

const AdjustWalletSchema = z.object({
  quotaDelta: z.number().int().min(-10_000_000).max(10_000_000).optional(),
  dailyLimit: z.number().int().min(0).max(10_000_000).optional(),
  monthlyLimit: z.number().int().min(0).max(100_000_000).optional(),
  isFrozen: z.boolean().optional(),
  frozenReason: z.string().max(255).nullable().optional(),
  note: z.string().trim().min(2).max(255).default("تنظیم توسط ادمین"),
});

adminRouter.patch("/users/:id/wallet", async (req: AuthenticatedRequest, res: Response) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: "شناسه کاربر نامعتبر است." });
    return;
  }
  const parsed = AdjustWalletSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "مقادیر کیف پول نامعتبر است." });
    return;
  }
  try {
    const wallet = await adminAdjustWallet({
      adminUserId: req.user?.id ?? null,
      targetUserId: userId,
      ...parsed.data,
    });
    await pool.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, details_json, ip_address)
       VALUES (?, 'wallet.adjust', 'user', ?, ?, ?)`,
      [req.user?.id ?? null, String(userId), JSON.stringify(parsed.data), (req.ip || "").slice(0, 45)],
    );
    res.json({ ok: true, wallet });
  } catch (err) {
    const e = err as { httpStatus?: number; message?: string };
    res.status(e.httpStatus || 500).json({ error: e.message || "خطا در ویرایش توکن کاربر." });
  }
});

adminRouter.post("/users/:id/revoke-sessions", async (req: AuthenticatedRequest, res: Response) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(400).json({ error: "شناسه کاربر نامعتبر است." });
    return;
  }
  await revokeAllUserSessions(userId);
  res.json({ ok: true });
});

adminRouter.patch("/users/:id/status", async (req: AuthenticatedRequest, res: Response) => {
  const userId = Number(req.params.id);
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!Number.isInteger(userId) || userId <= 0 || !parsed.success) {
    res.status(400).json({ error: "درخواست نامعتبر است." });
    return;
  }
  await pool.execute(`UPDATE users SET is_active = ? WHERE id = ?`, [parsed.data.isActive ? 1 : 0, userId]);
  if (!parsed.data.isActive) await revokeAllUserSessions(userId);
  res.json({ ok: true });
});

const ChangeRoleSchema = z.object({
  role: z.enum(["user", "admin"]),
  adminPassword: z.string().max(128).optional(),
});

// Role management: every admin account MUST have a strong scrypt-hashed admin password
adminRouter.patch("/users/:id/role", async (req: AuthenticatedRequest, res: Response) => {
  const userId = Number(req.params.id);
  const parsed = ChangeRoleSchema.safeParse(req.body);
  if (!Number.isInteger(userId) || userId <= 0 || !parsed.success) {
    res.status(400).json({ error: "درخواست تغییر نقش نامعتبر است." });
    return;
  }

  const [targetRows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, role, is_active, (admin_password_hash IS NOT NULL) AS has_pw FROM users WHERE id = ? LIMIT 1`,
    [userId],
  );
  const target = targetRows[0];
  if (!target) {
    res.status(404).json({ error: "کاربر یافت نشد." });
    return;
  }

  const nextRole = parsed.data.role;
  const ip = (req.ip || "").slice(0, 45);

  if (nextRole === "user") {
    if (req.user?.id === userId) {
      res.status(400).json({ error: "ادمین نمی‌تواند نقش خودش را به کاربر عادی کاهش دهد." });
      return;
    }
    if (target.role === "admin" && target.is_active) {
      const [adminCountRows] = await pool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = 1`,
      );
      if (Number(adminCountRows[0]?.cnt ?? 0) <= 1) {
        res.status(400).json({ error: "حداقل یک ادمین فعال باید در سیستم باقی بماند." });
        return;
      }
    }
    await pool.execute(
      `UPDATE users SET role = 'user', admin_password_hash = NULL WHERE id = ?`,
      [userId],
    );
    await revokeAllUserSessions(userId);
    await pool.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, details_json, ip_address)
       VALUES (?, 'user.role_change', 'user', ?, ?, ?)`,
      [req.user?.id ?? null, String(userId), JSON.stringify({ role: "user" }), ip],
    );
    res.json({ ok: true, role: "user", hasAdminPassword: false });
    return;
  }

  // Promoting to admin (or keeping admin): MUST have a strong admin password
  const incomingPassword = parsed.data.adminPassword?.trim() || "";
  if (!incomingPassword && !Boolean(target.has_pw)) {
    res.status(400).json({
      error: "برای ارتقای کاربر به ادمین، تعیین رمز ادمین قوی (حداقل ۸ کاراکتر شامل حرف و عدد) الزامی است.",
    });
    return;
  }

  if (incomingPassword) {
    const strength = validateAdminPasswordStrength(incomingPassword);
    if (!strength.ok) {
      res.status(400).json({ error: strength.error });
      return;
    }
    const pwHash = await hashAdminPassword(incomingPassword);
    await pool.execute(
      `UPDATE users SET role = 'admin', admin_password_hash = ? WHERE id = ?`,
      [pwHash, userId],
    );
  } else {
    await pool.execute(`UPDATE users SET role = 'admin' WHERE id = ?`, [userId]);
  }

  await pool.execute(
    `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, details_json, ip_address)
     VALUES (?, 'user.role_change', 'user', ?, ?, ?)`,
    [req.user?.id ?? null, String(userId), JSON.stringify({ role: "admin", passwordUpdated: Boolean(incomingPassword) }), ip],
  );
  res.json({ ok: true, role: "admin", hasAdminPassword: true });
});

adminRouter.post("/users/:id/admin-password", async (req: AuthenticatedRequest, res: Response) => {
  const userId = Number(req.params.id);
  const parsed = z.object({ password: z.string().max(128) }).safeParse(req.body);
  if (!Number.isInteger(userId) || userId <= 0 || !parsed.success) {
    res.status(400).json({ error: "درخواست تغییر رمز نامعتبر است." });
    return;
  }
  const strength = validateAdminPasswordStrength(parsed.data.password);
  if (!strength.ok) {
    res.status(400).json({ error: strength.error });
    return;
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT id, role FROM users WHERE id = ? LIMIT 1`,
    [userId],
  );
  if (!rows.length || rows[0].role !== "admin") {
    res.status(400).json({ error: "رمز ادمین فقط برای حساب‌های با نقش ادمین قابل تنظیم است." });
    return;
  }

  const pwHash = await hashAdminPassword(parsed.data.password);
  await pool.execute(`UPDATE users SET admin_password_hash = ? WHERE id = ?`, [pwHash, userId]);
  await revokeAllUserSessions(userId);
  await pool.execute(
    `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, ip_address)
     VALUES (?, 'user.admin_password_reset', 'user', ?, ?)`,
    [req.user?.id ?? null, String(userId), (req.ip || "").slice(0, 45)],
  );
  res.json({ ok: true });
});

// 3. Token ledger
adminRouter.get("/token-transactions", async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.query.userId ? Number(req.query.userId) : null;
  const params: (string | number)[] = [];
  const where = userId && Number.isInteger(userId) ? "WHERE t.user_id = ?" : "";
  if (userId !== null && where) params.push(userId);

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT t.*, u.phone, u.name
     FROM token_transactions t
     INNER JOIN users u ON u.id = t.user_id
     ${where}
     ORDER BY t.created_at DESC
     LIMIT 200`,
    params,
  );
  res.json({ ok: true, transactions: rows });
});

// 4. Conversations browser + admin message viewer
adminRouter.get("/conversations", async (_req: AuthenticatedRequest, res: Response) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT c.*, u.phone, u.name AS user_name, a.name AS agent_name
     FROM conversations c
     INNER JOIN users u ON u.id = c.user_id
     INNER JOIN agents a ON a.id = c.agent_id
     ORDER BY c.updated_at DESC
     LIMIT 150`,
  );
  res.json({ ok: true, conversations: rows });
});

adminRouter.get("/conversations/:id/messages", async (req: AuthenticatedRequest, res: Response) => {
  const convId = String(req.params.id);
  const [convRows] = await pool.execute<RowDataPacket[]>(
    `SELECT c.id, c.title, c.agent_id, a.name AS agent_name, u.name AS user_name, u.phone
     FROM conversations c
     INNER JOIN users u ON u.id = c.user_id
     INNER JOIN agents a ON a.id = c.agent_id
     WHERE c.id = ?
     LIMIT 1`,
    [convId],
  );
  if (!convRows.length) {
    res.status(404).json({ error: "گفتگو یافت نشد." });
    return;
  }
  const [messages] = await pool.execute<RowDataPacket[]>(
    `SELECT id, role, content, emotion, animation, intensity, provider, model,
            prompt_tokens, completion_tokens, total_tokens, cost_usd, latency_ms, created_at
     FROM messages
     WHERE conversation_id = ?
     ORDER BY created_at ASC
     LIMIT 300`,
    [convId],
  );
  res.json({ ok: true, conversation: convRows[0], messages });
});

function parseAdminJson<T>(raw: unknown, fallback: T): T {
  try {
    return typeof raw === "string" ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// 4b. Admin view of ALL agents (presets + user-created with creator & character image) + user character gallery
adminRouter.get("/agents", async (_req: AuthenticatedRequest, res: Response) => {
  const [agentRows] = await pool.execute<RowDataPacket[]>(
    `SELECT a.*,
            u.phone AS creator_phone, u.name AS creator_name, u.role AS creator_role,
            c.name AS char_name, c.category AS char_category, c.version AS char_version,
            c.thumbnail_data_url AS char_thumbnail, c.snapshot_json AS char_snapshot_json
     FROM agents a
     LEFT JOIN users u ON u.id = a.created_by
     LEFT JOIN characters c ON c.id = a.linked_character_id
     WHERE a.is_active = 1
     ORDER BY a.is_preset DESC, a.updated_at DESC
     LIMIT 300`,
  );

  const [charRows] = await pool.execute<RowDataPacket[]>(
    `SELECT c.id, c.name, c.category, c.owner_user_id, c.linked_agent_id, c.is_public,
            c.version, c.snapshot_json, c.thumbnail_data_url, c.created_at, c.updated_at,
            u.phone AS owner_phone, u.name AS owner_name,
            a.name AS linked_agent_name
     FROM characters c
     LEFT JOIN users u ON u.id = c.owner_user_id
     LEFT JOIN agents a ON a.id = c.linked_agent_id
     WHERE c.category IN ('user', 'admin')
     ORDER BY c.updated_at DESC
     LIMIT 200`,
  );

  const agents = agentRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    profession: String(row.profession),
    tagline: String(row.tagline ?? ""),
    greeting: String(row.greeting),
    systemPrompt: String(row.system_prompt),
    character: {
      base: "gorilla" as const,
      outfit: String(row.outfit ?? "none"),
      accessories: parseAdminJson<string[]>(row.accessories_json, []),
      personality: parseAdminJson<Record<string, number>>(row.personality_json, {}),
    },
    animations: parseAdminJson<string[]>(row.allowed_animations_json, ["idle"]),
    linkedCharacterId: row.linked_character_id ? String(row.linked_character_id) : null,
    modelOverride: row.model_override ? String(row.model_override) : null,
    isPreset: Boolean(row.is_preset),
    isActive: Boolean(row.is_active),
    sortOrder: Number(row.sort_order ?? 0),
    createdBy: row.created_by !== null && row.created_by !== undefined ? Number(row.created_by) : null,
    creator: row.created_by
      ? {
          id: Number(row.created_by),
          phone: String(row.creator_phone ?? ""),
          name: String(row.creator_name ?? ""),
          role: String(row.creator_role ?? "user"),
        }
      : null,
    linkedCharacter: row.linked_character_id
      ? {
          id: String(row.linked_character_id),
          name: String(row.char_name ?? ""),
          category: String(row.char_category ?? "user"),
          version: Number(row.char_version ?? 1),
          thumbnailDataUrl: row.char_thumbnail ? String(row.char_thumbnail) : null,
          snapshot: parseAdminJson<Record<string, unknown>>(row.char_snapshot_json, {}),
        }
      : null,
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
  }));

  const userCharacters = charRows.map((c) => {
    const snap = parseAdminJson<Record<string, unknown>>(c.snapshot_json, {});
    const outfitObj = snap.outfit && typeof snap.outfit === "object" ? (snap.outfit as Record<string, unknown>) : null;
    return {
      id: String(c.id),
      name: String(c.name),
      category: String(c.category),
      ownerUserId: c.owner_user_id !== null && c.owner_user_id !== undefined ? Number(c.owner_user_id) : null,
      ownerPhone: c.owner_phone ? String(c.owner_phone) : null,
      ownerName: c.owner_name ? String(c.owner_name) : null,
      linkedAgentId: c.linked_agent_id ? String(c.linked_agent_id) : null,
      linkedAgentName: c.linked_agent_name ? String(c.linked_agent_name) : null,
      version: Number(c.version ?? 1),
      outfitName: typeof outfitObj?.name === "string" ? outfitObj.name : null,
      thumbnailDataUrl: c.thumbnail_data_url ? String(c.thumbnail_data_url) : null,
      updatedAt: c.updated_at ? new Date(c.updated_at).getTime() : Date.now(),
    };
  });

  res.json({ ok: true, agents, userCharacters });
});

// 5. AI Gateway logs & DB rate limits
adminRouter.get("/gateway-logs", async (_req: AuthenticatedRequest, res: Response) => {
  const [logs] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM ai_gateway_logs ORDER BY created_at DESC LIMIT 200`,
  );
  const [rateLimits] = await pool.execute<RowDataPacket[]>(
    `SELECT bucket_key, window_start, hit_count, expires_at
     FROM rate_limits
     WHERE expires_at > UTC_TIMESTAMP()
     ORDER BY hit_count DESC
     LIMIT 100`,
  );
  res.json({ ok: true, logs, rateLimits });
});

// 6. Dynamic system settings (strictly allowlisted + cross-field validated)
adminRouter.get("/settings", async (_req: AuthenticatedRequest, res: Response) => {
  const settings = await getAllSettings();
  res.json({ ok: true, settings });
});

const ALLOWED_SETTING_KEYS = new Set([
  "ai_kill_switch",
  "default_user_total_quota",
  "default_user_daily_limit",
  "default_user_monthly_limit",
  "chat_max_input_chars",
  "chat_max_output_tokens",
  "rate_limit_chat_per_minute",
  "rate_limit_otp_per_10min_phone",
  "rate_limit_otp_per_10min_ip",
  "default_ai_provider",
  "default_ai_model",
  "character_ai_provider",
  "character_ai_model",
  "allowed_providers_json",
  "allowed_models_json",
  "active_ui_id",
  "ui_registry_json",
]);

const BOUNDED_INT_SETTINGS: Record<string, { min: number; max: number; label: string }> = {
  default_user_total_quota: { min: 0, max: 100_000_000, label: "سهمیه کل پیش‌فرض" },
  default_user_daily_limit: { min: 0, max: 10_000_000, label: "سقف روزانه پیش‌فرض" },
  default_user_monthly_limit: { min: 0, max: 100_000_000, label: "سقف ماهانه پیش‌فرض" },
  chat_max_input_chars: { min: 100, max: 12_000, label: "حداکثر طول پیام ورودی" },
  chat_max_output_tokens: { min: 64, max: 1200, label: "حداکثر توکن خروجی" },
  rate_limit_chat_per_minute: { min: 1, max: 300, label: "محدودیت پیام در دقیقه" },
  rate_limit_otp_per_10min_phone: { min: 1, max: 50, label: "محدودیت OTP برای شماره" },
  rate_limit_otp_per_10min_ip: { min: 1, max: 200, label: "محدودیت OTP برای IP" },
};

const UpdateSettingsSchema = z.record(z.string().min(1).max(80), z.string().max(16000));

adminRouter.put("/settings", async (req: AuthenticatedRequest, res: Response) => {
  const parsed = UpdateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "فرمت تنظیمات نامعتبر است." });
    return;
  }

  // Reject any unknown setting keys (defense against arbitrary config injection)
  const unknownKeys = Object.keys(parsed.data).filter((k) => !ALLOWED_SETTING_KEYS.has(k));
  if (unknownKeys.length > 0) {
    res.status(400).json({
      error: `کلید تنظیمات غیرمجاز است: ${unknownKeys.join(", ")}`,
    });
    return;
  }

  const currentSettings = await getAllSettings();
  const merged = { ...currentSettings, ...parsed.data };

  if (parsed.data.ai_kill_switch !== undefined) {
    if (parsed.data.ai_kill_switch !== "true" && parsed.data.ai_kill_switch !== "false") {
      res.status(400).json({ error: "مقدار ai_kill_switch فقط می‌تواند true یا false باشد." });
      return;
    }
  }

  let effectiveUiIds = new Set<string>();
  try {
    const rawUi = merged.ui_registry_json || "[]";
    const list = JSON.parse(rawUi) as unknown;
    if (!Array.isArray(list) || list.length === 0) {
      res.status(400).json({ error: "فهرست رابط‌های کاربری باید حداقل یک مورد معتبر داشته باشد." });
      return;
    }
    for (const item of list) {
      const obj = item as Record<string, unknown>;
      const id = typeof obj?.id === "string" ? obj.id.trim() : "";
      const name = typeof obj?.name === "string" ? obj.name.trim() : "";
      const url = typeof obj?.url === "string" ? obj.url.trim() : "";
      if (!/^[a-zA-Z0-9_-]{2,64}$/.test(id) || !name || !isSafeUiUrl(url)) {
        res.status(400).json({
          error: "شناسه یا آدرس یکی از UIها نامعتبر است (فقط مسیر نسبی / یا آدرس http/https مجاز است).",
        });
        return;
      }
      effectiveUiIds.add(id);
    }
  } catch {
    res.status(400).json({ error: "ساختار JSON فهرست رابط‌های کاربری معتبر نیست." });
    return;
  }

  const activeUiId = (merged.active_ui_id || "").trim();
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(activeUiId)) {
    res.status(400).json({ error: "شناسه رابط کاربری فعال نامعتبر است." });
    return;
  }
  if (effectiveUiIds.size > 0 && !effectiveUiIds.has(activeUiId)) {
    res.status(400).json({ error: "شناسه رابط کاربری فعال در فهرست UIهای ثبت‌شده وجود ندارد." });
    return;
  }

  // Validate AI provider routing rules
  const validProviders = new Set(["openai", "gemini"]);
  for (const key of ["default_ai_provider", "character_ai_provider"] as const) {
    const val = parsed.data[key];
    if (val !== undefined && !validProviders.has(val.trim().toLowerCase())) {
      res.status(400).json({ error: `مقدار ${key} فقط می‌تواند openai یا gemini باشد.` });
      return;
    }
  }

  let effectiveAllowedProviders: string[] = [];
  try {
    const rawProviders = merged.allowed_providers_json || '["openai","gemini"]';
    const list = JSON.parse(rawProviders) as unknown;
    if (
      !Array.isArray(list) ||
      list.length === 0 ||
      list.some((p) => typeof p !== "string" || !validProviders.has(p))
    ) {
      res.status(400).json({ error: "حداقل یک پروایدر معتبر (openai یا gemini) باید فعال بماند." });
      return;
    }
    effectiveAllowedProviders = list;
  } catch {
    res.status(400).json({ error: "فرمت JSON پروایدرهای فعال نامعتبر است." });
    return;
  }

  if (parsed.data.allowed_models_json !== undefined) {
    try {
      const list = JSON.parse(parsed.data.allowed_models_json) as unknown;
      if (
        !Array.isArray(list) ||
        list.length === 0 ||
        list.some((m) => typeof m !== "string" || !/^[a-zA-Z0-9._-]{2,80}$/.test(m.trim()))
      ) {
        res.status(400).json({ error: "فهرست مدل‌های مجاز (allowed_models_json) نامعتبر یا خالی است." });
        return;
      }
    } catch {
      res.status(400).json({ error: "فرمت JSON مدل‌های مجاز نامعتبر است." });
      return;
    }
  }

  for (const key of ["default_ai_model", "character_ai_model"] as const) {
    const val = parsed.data[key];
    if (val !== undefined && !/^[a-zA-Z0-9._-]{2,80}$/.test(val.trim())) {
      res.status(400).json({ error: `نام مدل در ${key} نامعتبر است.` });
      return;
    }
  }

  for (const [key, bounds] of Object.entries(BOUNDED_INT_SETTINGS)) {
    const val = parsed.data[key];
    if (val !== undefined) {
      const num = Number(val);
      if (!Number.isInteger(num) || num < bounds.min || num > bounds.max) {
        res.status(400).json({
          error: `مقدار عددی ${bounds.label} باید بین ${bounds.min} تا ${bounds.max} باشد.`,
        });
        return;
      }
    }
  }

  // Prevent mismatched provider + model or disabled provider after partial updates
  const effectiveChatProvider = (merged.default_ai_provider ?? "openai").trim().toLowerCase();
  const effectiveChatModel = (merged.default_ai_model ?? "gpt-4o-mini").trim().toLowerCase();
  if (!effectiveAllowedProviders.includes(effectiveChatProvider)) {
    res.status(400).json({ error: "پروایدر انتخاب‌شده برای چت در لیست پروایدرهای مجاز فعال نیست." });
    return;
  }
  if ((effectiveChatProvider === "gemini") !== effectiveChatModel.startsWith("gemini-")) {
    res.status(400).json({ error: "مدل انتخابی چت با پروایدر چت هم‌خوانی ندارد." });
    return;
  }

  const effectiveCharProvider = (merged.character_ai_provider ?? "openai").trim().toLowerCase();
  const effectiveCharModel = (merged.character_ai_model ?? "gpt-4o-mini").trim().toLowerCase();
  if (!effectiveAllowedProviders.includes(effectiveCharProvider)) {
    res.status(400).json({ error: "پروایدر انتخاب‌شده برای ساخت گوریل در لیست پروایدرهای مجاز فعال نیست." });
    return;
  }
  if ((effectiveCharProvider === "gemini") !== effectiveCharModel.startsWith("gemini-")) {
    res.status(400).json({ error: "مدل انتخابی ساخت گوریل با پروایدر ساخت گوریل هم‌خوانی ندارد." });
    return;
  }

  for (const [key, value] of Object.entries(parsed.data)) {
    await pool.execute(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [key, value, req.user?.id ?? null],
    );
  }
  invalidateSettingsCache();
  await pool.execute(
    `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, details_json, ip_address)
     VALUES (?, 'settings.update', 'system', ?, ?)`,
    [req.user?.id ?? null, JSON.stringify(Object.keys(parsed.data)), (req.ip || "").slice(0, 45)],
  );

  res.json({ ok: true });
});

// 7. Project-root theme discovery, registration & activation (all persisted in MariaDB)
adminRouter.get("/themes/scan", async (_req: AuthenticatedRequest, res: Response) => {
  const [activeIdRaw, registryRaw] = await Promise.all([
    getSettingString("active_ui_id", "tropical-web"),
    getSettingString("ui_registry_json", JSON.stringify(DEFAULT_UI_REGISTRY)),
  ]);
  const registry = parseUiRegistry(registryRaw);
  const { projectRoot, themes } = scanProjectRootThemes();
  const enriched = themes.map((theme) => {
    const reg = registry.find((r) => r.id === theme.id);
    return {
      ...theme,
      isRegistered: Boolean(reg),
      isActive: activeIdRaw.trim() === theme.id,
      registeredUrl: reg?.url ?? null,
    };
  });
  res.json({
    ok: true,
    projectRoot,
    activeUiId: activeIdRaw.trim() || "tropical-web",
    themes: enriched,
    registeredUis: registry,
  });
});

const RegisterThemeSchema = z.object({
  id: z.string().trim().min(2).max(64).optional(),
  folderName: z.string().trim().min(1).max(100).optional(),
  relativePath: z.string().trim().min(1).max(140).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(240).optional(),
  activate: z.boolean().optional(),
});

adminRouter.post("/themes/register", async (req: AuthenticatedRequest, res: Response) => {
  const parsed = RegisterThemeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "اطلاعات تم نامعتبر است." });
    return;
  }

  const { themes } = scanProjectRootThemes();
  const match = themes.find(
    (t) =>
      (parsed.data.id && t.id === parsed.data.id) ||
      (parsed.data.relativePath && t.relativePath === parsed.data.relativePath) ||
      (parsed.data.folderName && t.folderName === parsed.data.folderName),
  );
  if (!match) {
    res.status(404).json({
      error: "پوشه تم در روت پروژه پیدا نشد. مطمئن شوید پوشه در روت پروژه همراه با فایل gurilai-theme.json یا داخل پوشه themes/ قرار دارد.",
    });
    return;
  }
  if (match.mode === "static" && !match.hasIndexHtml) {
    res.status(400).json({
      error: `فایل ورودی (${match.entry}) داخل پوشه ${match.relativePath} یافت نشد.`,
    });
    return;
  }

  const registryRaw = await getSettingString("ui_registry_json", JSON.stringify(DEFAULT_UI_REGISTRY));
  const registry = parseUiRegistry(registryRaw);
  const newItem: RegisteredUi = {
    id: match.id,
    name: parsed.data.name?.trim() || match.name,
    description: parsed.data.description?.trim() ?? match.description,
    url: match.url,
    enabled: true,
    mode: match.mode,
    folderName: match.folderName,
    relativePath: match.relativePath,
    entry: match.entry,
    version: match.version,
  };

  const existingIdx = registry.findIndex((r) => r.id === newItem.id);
  const nextRegistry =
    existingIdx === -1
      ? [...registry, newItem]
      : registry.map((r, i) => (i === existingIdx ? newItem : r));

  await pool.execute(
    `INSERT INTO system_settings (setting_key, setting_value, updated_by)
     VALUES ('ui_registry_json', ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [JSON.stringify(nextRegistry), req.user?.id ?? null],
  );

  let activeUiId = await getSettingString("active_ui_id", "tropical-web");
  if (parsed.data.activate) {
    activeUiId = newItem.id;
    await pool.execute(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by)
       VALUES ('active_ui_id', ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [activeUiId, req.user?.id ?? null],
    );
  }

  invalidateSettingsCache();
  await pool.execute(
    `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, details_json, ip_address)
     VALUES (?, 'ui.theme_register', 'system', ?, ?, ?)`,
    [
      req.user?.id ?? null,
      newItem.id,
      JSON.stringify({ relativePath: match.relativePath, activate: Boolean(parsed.data.activate) }),
      (req.ip || "").slice(0, 45),
    ],
  );

  res.json({ ok: true, theme: newItem, activeUiId, registeredUis: nextRegistry });
});

adminRouter.post("/themes/activate", async (req: AuthenticatedRequest, res: Response) => {
  const parsed = z.object({ id: z.string().trim().regex(/^[a-zA-Z0-9_-]{2,64}$/) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "شناسه تم نامعتبر است." });
    return;
  }

  const registryRaw = await getSettingString("ui_registry_json", JSON.stringify(DEFAULT_UI_REGISTRY));
  const registry = parseUiRegistry(registryRaw);
  const target = registry.find((r) => r.id === parsed.data.id && r.enabled);
  if (!target) {
    res.status(404).json({ error: "این تم در دیتابیس ثبت نشده یا غیرفعال است." });
    return;
  }

  await pool.execute(
    `INSERT INTO system_settings (setting_key, setting_value, updated_by)
     VALUES ('active_ui_id', ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [target.id, req.user?.id ?? null],
  );
  invalidateSettingsCache();
  await pool.execute(
    `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, details_json, ip_address)
     VALUES (?, 'ui.theme_activate', 'system', ?, ?, ?)`,
    [req.user?.id ?? null, target.id, JSON.stringify({ url: target.url, mode: target.mode }), (req.ip || "").slice(0, 45)],
  );

  res.json({ ok: true, activeUiId: target.id, activeUi: target });
});

// 8. Admin audit logs
adminRouter.get("/audit-logs", async (_req: AuthenticatedRequest, res: Response) => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 150`,
  );
  res.json({ ok: true, auditLogs: rows });
});
