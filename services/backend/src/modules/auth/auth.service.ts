import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { config } from "../../config/env.js";
import { pool, withTransaction } from "../../db/pool.js";
import { getSettingNumber } from "../../db/settings.js";

export interface AuthUser {
  id: number;
  phone: string;
  name: string;
  role: "user" | "admin";
  isActive: boolean;
}

const SESSION_TTL_DAYS = 30;
const OTP_TTL_SECONDS = 120;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

/**
 * Normalizes Iranian mobile numbers to canonical 09xxxxxxxxx username format.
 */
export function normalizeIranPhone(input: string): string | null {
  const digits = input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");

  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  if (/^09\d{9}$/.test(digits)) return digits;
  return null;
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100_000, 1_000_000));
}

export function hashOtpCode(phone: string, code: string): string {
  return crypto
    .createHmac("sha256", config.otpHashSecret)
    .update(`${phone}:${code}`, "utf8")
    .digest("hex");
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function canRequestOtp(phone: string): Promise<{ ok: boolean; retryAfterSec: number }> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP(3)) AS elapsed_sec
     FROM otp_codes
     WHERE phone = ? AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [phone],
  );
  if (!rows.length) return { ok: true, retryAfterSec: 0 };
  const elapsed = Number(rows[0].elapsed_sec ?? OTP_RESEND_COOLDOWN_SECONDS);
  if (elapsed < OTP_RESEND_COOLDOWN_SECONDS) {
    return { ok: false, retryAfterSec: Math.max(1, OTP_RESEND_COOLDOWN_SECONDS - elapsed) };
  }
  return { ok: true, retryAfterSec: 0 };
}

export async function storeOtpCode(
  phone: string,
  code: string,
  requestIp: string,
  purpose: "login" | "admin_verify" = "login",
): Promise<Date> {
  const codeHash = hashOtpCode(phone, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000);

  await pool.execute(
    `INSERT INTO otp_codes (phone, code_hash, purpose, attempts, max_attempts, request_ip, expires_at)
     VALUES (?, ?, ?, 0, 5, ?, ?)`,
    [phone, codeHash, purpose, requestIp.slice(0, 45), expiresAt],
  );
  return expiresAt;
}

export async function verifyOtpAndCreateSession(params: {
  phone: string;
  code: string;
  name?: string;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ user: AuthUser; token: string; expiresAt: Date }> {
  const candidateHash = hashOtpCode(params.phone, params.code);
  const defaultQuota = await getSettingNumber("default_user_total_quota", 50_000);
  const defaultDaily = await getSettingNumber("default_user_daily_limit", 10_000);
  const defaultMonthly = await getSettingNumber("default_user_monthly_limit", 100_000);

  return withTransaction(async (conn) => {
    const [otpRows] = await conn.execute<RowDataPacket[]>(
      `SELECT id, code_hash, attempts, max_attempts, expires_at
       FROM otp_codes
       WHERE phone = ? AND purpose = 'login' AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [params.phone],
    );

    if (!otpRows.length) {
      throw Object.assign(new Error("کد تایید معتبر یافت نشد یا منقضی شده است."), { httpStatus: 400 });
    }

    const otp = otpRows[0];
    if (new Date(otp.expires_at).getTime() < Date.now()) {
      throw Object.assign(new Error("کد تایید منقضی شده است. دوباره درخواست دهید."), { httpStatus: 400 });
    }

    const attempts = Number(otp.attempts);
    const maxAttempts = Number(otp.max_attempts);
    if (attempts >= maxAttempts) {
      throw Object.assign(new Error("تعداد تلاش مجاز تمام شد. کد جدید دریافت کنید."), { httpStatus: 429 });
    }

    if (!timingSafeEqualHex(String(otp.code_hash), candidateHash)) {
      await conn.execute(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`, [otp.id]);
      throw Object.assign(new Error("کد تایید اشتباه است."), { httpStatus: 401 });
    }

    await conn.execute(`UPDATE otp_codes SET consumed_at = UTC_TIMESTAMP(3) WHERE id = ?`, [otp.id]);

    // Upsert user (phone is canonical username)
    const [existingUsers] = await conn.execute<RowDataPacket[]>(
      `SELECT id, phone, name, role, is_active FROM users WHERE phone = ? LIMIT 1 FOR UPDATE`,
      [params.phone],
    );

    let user: AuthUser;
    if (existingUsers.length > 0) {
      const row = existingUsers[0];
      if (!row.is_active) {
        throw Object.assign(new Error("حساب کاربری شما غیرفعال شده است."), { httpStatus: 403 });
      }
      const nextName = params.name?.trim() ? params.name.trim().slice(0, 120) : String(row.name || "");
      await conn.execute(
        `UPDATE users SET name = ?, last_login_at = UTC_TIMESTAMP(3) WHERE id = ?`,
        [nextName, row.id],
      );
      user = {
        id: Number(row.id),
        phone: String(row.phone),
        name: nextName,
        role: row.role === "admin" ? "admin" : "user",
        isActive: true,
      };
    } else {
      const cleanName = params.name?.trim().slice(0, 120) || "کاربر گوریلای";
      const [insertRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO users (phone, name, role, is_active, last_login_at)
         VALUES (?, ?, 'user', 1, UTC_TIMESTAMP(3))`,
        [params.phone, cleanName],
      );
      const userId = insertRes.insertId;

      // Provision initial token wallet & ledger grant atomically
      const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await conn.execute(
        `INSERT INTO user_token_wallets
          (user_id, total_quota, used_tokens, reserved_tokens, daily_limit, monthly_limit, daily_reset_at, monthly_reset_at)
         VALUES (?, ?, 0, 0, ?, ?, ?, ?)`,
        [userId, defaultQuota, defaultDaily, defaultMonthly, nextDay, nextMonth],
      );
      await conn.execute(
        `INSERT INTO token_transactions (user_id, tx_type, amount, available_after, note)
         VALUES (?, 'grant', ?, ?, 'سهمیه خوش‌آمدگویی اولیه')`,
        [userId, defaultQuota, defaultQuota],
      );

      user = { id: userId, phone: params.phone, name: cleanName, role: "user", isActive: true };
    }

    // Create opaque server-side session token (stored SHA-256 hashed)
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

    await conn.execute(
      `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [user.id, tokenHash, (params.userAgent ?? "").slice(0, 255), (params.ipAddress ?? "").slice(0, 45), expiresAt],
    );

    return { user, token: rawToken, expiresAt };
  });
}

export async function resolveSessionUser(rawToken: string): Promise<AuthUser | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = hashSessionToken(rawToken);
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT u.id, u.phone, u.name, u.role, u.is_active
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [tokenHash],
  );
  if (!rows.length) return null;
  const row = rows[0];
  if (!row.is_active) return null;
  return {
    id: Number(row.id),
    phone: String(row.phone),
    name: String(row.name),
    role: row.role === "admin" ? "admin" : "user",
    isActive: true,
  };
}

export async function createSessionForUser(params: {
  userId: number;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ token: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await pool.execute(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [params.userId, tokenHash, (params.userAgent ?? "").slice(0, 255), (params.ipAddress ?? "").slice(0, 45), expiresAt],
  );
  return { token: rawToken, expiresAt };
}

export async function revokeSession(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await pool.execute(`UPDATE sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE token_hash = ?`, [tokenHash]);
}

export async function revokeAllUserSessions(userId: number): Promise<void> {
  await pool.execute(`UPDATE sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL`, [
    userId,
  ]);
}
