import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { config } from "../../config/env.js";
import { pool } from "../../db/pool.js";
import { consumeRateLimit } from "../../db/rateLimiter.js";
import { getSettingNumber } from "../../db/settings.js";
import {
  createPasscodeAdminToken,
  requireAuth,
  type AuthenticatedRequest,
} from "../../middleware/auth.middleware.js";
import {
  canRequestOtp,
  createSessionForUser,
  generateOtpCode,
  normalizeIranPhone,
  revokeSession,
  storeOtpCode,
  verifyOtpAndCreateSession,
} from "./auth.service.js";
import { verifyAdminPassword } from "./password.js";
import { sendKavenegarOtp } from "./kavenegar.js";
import type { RowDataPacket } from "mysql2/promise";

export const authRouter = Router();

const OtpRequestSchema = z.object({
  phone: z.string().min(10).max(20),
});

const OtpVerifySchema = z.object({
  phone: z.string().min(10).max(20),
  code: z.string().regex(/^\d{6}$/),
  name: z.string().trim().min(1).max(120).optional(),
});

const UpdateMeSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

const AdminPasscodeSchema = z.object({
  passcode: z.string().min(4).max(128),
});

authRouter.post("/otp/request", async (req: Request, res: Response) => {
  const parsed = OtpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "شماره موبایل معتبر وارد کنید." });
    return;
  }

  const phone = normalizeIranPhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: "فرمت شماره موبایل صحیح نیست (مثال: 09123456789)." });
    return;
  }

  const ip = (req.ip || req.socket.remoteAddress || "unknown").slice(0, 45);
  const ipLimit = await getSettingNumber("rate_limit_otp_per_10min_ip", 8);
  const phoneLimit = await getSettingNumber("rate_limit_otp_per_10min_phone", 3);

  const ipCheck = await consumeRateLimit(`otp:ip:${ip}`, ipLimit, 600);
  if (!ipCheck.allowed) {
    res.status(429).json({
      error: "درخواست‌های OTP از این IP بیش از حد مجاز است.",
      retryAfterSec: ipCheck.retryAfterSec,
    });
    return;
  }

  const phoneCheck = await consumeRateLimit(`otp:phone:${phone}`, phoneLimit, 600);
  if (!phoneCheck.allowed) {
    res.status(429).json({
      error: "برای این شماره بیش از حد مجاز کد درخواست شده است.",
      retryAfterSec: phoneCheck.retryAfterSec,
    });
    return;
  }

  const cooldown = await canRequestOtp(phone);
  if (!cooldown.ok) {
    res.status(429).json({
      error: `لطفاً ${cooldown.retryAfterSec} ثانیه دیگر دوباره تلاش کنید.`,
      retryAfterSec: cooldown.retryAfterSec,
    });
    return;
  }

  const code = generateOtpCode();
  const expiresAt = await storeOtpCode(phone, code, ip, "login");
  const dispatch = await sendKavenegarOtp(phone, code);

  const exposeDevCode = dispatch.mode === "dev" && config.NODE_ENV !== "production";

  res.json({
    ok: true,
    phone,
    mode: dispatch.mode,
    expiresAt: expiresAt.toISOString(),
    ...(exposeDevCode ? { devCode: code } : {}),
    message: exposeDevCode
      ? "حالت تست فعال است (کاوه‌نگار متصل نیست)؛ کد تایید زیر را وارد کنید."
      : dispatch.mode === "dev"
        ? "کد تایید در لاگ سرور ثبت شد."
        : "کد تایید پیامک شد.",
  });
});

authRouter.post("/otp/verify", async (req: Request, res: Response) => {
  const parsed = OtpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "شماره موبایل یا کد ۶ رقمی نامعتبر است." });
    return;
  }

  const phone = normalizeIranPhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: "شماره موبایل نامعتبر است." });
    return;
  }

  try {
    const result = await verifyOtpAndCreateSession({
      phone,
      code: parsed.data.code,
      name: parsed.data.name,
      userAgent: req.header("user-agent") ?? "",
      ipAddress: req.ip || req.socket.remoteAddress || "",
    });
    res.json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt.toISOString(),
      user: result.user,
    });
  } catch (err) {
    const e = err as { httpStatus?: number; message?: string };
    res.status(e.httpStatus || 500).json({ error: e.message || "خطا در تایید کد." });
  }
});

authRouter.get("/me", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const [walletRows] = await pool.execute<RowDataPacket[]>(
    `SELECT total_quota, used_tokens, reserved_tokens, daily_limit, daily_used, monthly_limit, monthly_used, is_frozen
     FROM user_token_wallets WHERE user_id = ? LIMIT 1`,
    [req.user!.id],
  );
  const w = walletRows[0];
  res.json({
    ok: true,
    user: req.user,
    wallet: w
      ? {
          totalQuota: Number(w.total_quota),
          usedTokens: Number(w.used_tokens),
          reservedTokens: Number(w.reserved_tokens),
          availableTokens: Math.max(0, Number(w.total_quota) - Number(w.used_tokens) - Number(w.reserved_tokens)),
          dailyLimit: Number(w.daily_limit),
          dailyUsed: Number(w.daily_used),
          monthlyLimit: Number(w.monthly_limit),
          monthlyUsed: Number(w.monthly_used),
          isFrozen: Boolean(w.is_frozen),
        }
      : null,
  });
});

authRouter.patch("/me", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = UpdateMeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "نام وارد شده معتبر نیست." });
    return;
  }
  await pool.execute(`UPDATE users SET name = ? WHERE id = ?`, [parsed.data.name, req.user!.id]);
  res.json({ ok: true, user: { ...req.user!, name: parsed.data.name } });
});

authRouter.post("/logout", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (req.rawToken) {
    await revokeSession(req.rawToken);
  }
  res.json({ ok: true });
});

const AdminCredentialsSchema = z.object({
  phone: z.string().min(10).max(20),
  password: z.string().min(1).max(128),
});

authRouter.post("/admin-login", async (req: Request, res: Response) => {
  const ip = (req.ip || req.socket.remoteAddress || "unknown").slice(0, 45);
  const rl = await consumeRateLimit(`admin-login:${ip}`, 10, 600);
  if (!rl.allowed) {
    res.status(429).json({ error: "تلاش‌های ورود ادمین بیش از حد مجاز است." });
    return;
  }

  // Mode 1: Admin user login via phone + scrypt-hashed admin_password_hash
  if (req.body && typeof req.body.phone === "string" && typeof req.body.password === "string") {
    const parsedCreds = AdminCredentialsSchema.safeParse(req.body);
    if (!parsedCreds.success) {
      res.status(400).json({ error: "شماره موبایل یا رمز ادمین نامعتبر است." });
      return;
    }
    const phone = normalizeIranPhone(parsedCreds.data.phone);
    if (!phone) {
      res.status(400).json({ error: "فرمت شماره موبایل صحیح نیست." });
      return;
    }
    const phoneRl = await consumeRateLimit(`admin-login:phone:${phone}`, 8, 600);
    if (!phoneRl.allowed) {
      res.status(429).json({ error: "تعداد تلاش ورود برای این حساب بیش از حد مجاز است." });
      return;
    }

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, phone, name, role, is_active, admin_password_hash
       FROM users
       WHERE TRIM(phone) = ?
       LIMIT 1`,
      [phone],
    );
    const row = rows[0];
    if (!row || !row.is_active || row.role !== "admin" || !row.admin_password_hash) {
      // Constant-ish delay against timing enumeration
      await verifyAdminPassword(parsedCreds.data.password, "scrypt$00000000000000000000000000000000$" + "0".repeat(128));
      res.status(401).json({ error: "شماره موبایل یا رمز مدیریت اشتباه است." });
      return;
    }

    const storedHash = String(row.admin_password_hash).trim();
    if (!storedHash.startsWith("scrypt$")) {
      await verifyAdminPassword(parsedCreds.data.password, "scrypt$00000000000000000000000000000000$" + "0".repeat(128));
      res.status(401).json({
        error:
          config.NODE_ENV !== "production"
            ? "مقدار ستون admin_password_hash در MariaDB به‌صورت متن ساده ذخیره شده و فرمت scrypt ندارد. برای هش کردن رمز، در پوشه services/backend دستور npm run set-admin را اجرا کنید."
            : "شماره موبایل یا رمز مدیریت اشتباه است.",
      });
      return;
    }

    const ok = await verifyAdminPassword(parsedCreds.data.password, storedHash);
    if (!ok) {
      res.status(401).json({ error: "شماره موبایل یا رمز مدیریت اشتباه است." });
      return;
    }

    await pool.execute(`UPDATE users SET last_login_at = UTC_TIMESTAMP(3) WHERE id = ?`, [row.id]);
    const defaultQuota = await getSettingNumber("default_user_total_quota", 50_000);
    const defaultDaily = await getSettingNumber("default_user_daily_limit", 10_000);
    const defaultMonthly = await getSettingNumber("default_user_monthly_limit", 100_000);
    const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await pool.execute(
      `INSERT IGNORE INTO user_token_wallets
        (user_id, total_quota, used_tokens, reserved_tokens, daily_limit, monthly_limit, daily_reset_at, monthly_reset_at)
       VALUES (?, ?, 0, 0, ?, ?, ?, ?)`,
      [Number(row.id), defaultQuota, defaultDaily, defaultMonthly, nextDay, nextMonth],
    );

    const session = await createSessionForUser({
      userId: Number(row.id),
      userAgent: req.header("user-agent") ?? "",
      ipAddress: ip,
    });
    await pool.execute(
      `INSERT INTO admin_audit_logs (admin_user_id, action, target_type, target_id, ip_address)
       VALUES (?, 'admin.login', 'user', ?, ?)`,
      [Number(row.id), String(row.id), ip],
    );

    res.json({
      ok: true,
      isAdmin: true,
      token: session.token,
      expiresAt: session.expiresAt.toISOString(),
      user: {
        id: Number(row.id),
        phone: String(row.phone).trim(),
        name: String(row.name),
        role: "admin",
        isActive: true,
      },
    });
    return;
  }

  // Mode 2: Master bootstrap passcode from server environment
  const configured = config.ADMIN_PASSCODE.trim();
  if (!configured) {
    res.status(503).json({
      error: "رمز مستر سرور (ADMIN_PASSCODE) تنظیم نشده است. با شماره موبایل و رمز ادمین وارد شوید.",
    });
    return;
  }

  const parsed = AdminPasscodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "رمز ادمین نامعتبر است." });
    return;
  }

  const a = crypto.createHash("sha256").update(parsed.data.passcode, "utf8").digest();
  const b = crypto.createHash("sha256").update(configured, "utf8").digest();
  if (!crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: "رمز مدیریت اشتباه است." });
    return;
  }

  res.json({
    ok: true,
    isAdmin: true,
    token: createPasscodeAdminToken(),
  });
});
