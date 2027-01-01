import { pool, withTransaction } from "../db/pool.js";
import { getSettingNumber } from "../db/settings.js";
import { normalizeIranPhone } from "../modules/auth/auth.service.js";
import { hashAdminPassword, validateAdminPasswordStrength } from "../modules/auth/password.js";

async function main() {
  const [, , rawPhone, rawPassword, rawName] = process.argv;

  if (!rawPhone || !rawPassword) {
    console.error('Usage: npm run set-admin -- <phone> "<password>" "[name]"');
    process.exit(1);
  }

  const phone = normalizeIranPhone(rawPhone);
  if (!phone) {
    console.error("Error: Invalid Iranian mobile number (expected e.g. 09123456789).");
    process.exit(1);
  }

  const strength = validateAdminPasswordStrength(rawPassword);
  if (!strength.ok) {
    console.error(`Error: ${strength.error}`);
    process.exit(1);
  }

  const pwHash = await hashAdminPassword(rawPassword);
  const cleanName = rawName?.trim().slice(0, 120) || "مدیر سیستم";
  const defaultQuota = await getSettingNumber("default_user_total_quota", 50_000);
  const defaultDaily = await getSettingNumber("default_user_daily_limit", 10_000);
  const defaultMonthly = await getSettingNumber("default_user_monthly_limit", 100_000);

  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO users (phone, name, role, admin_password_hash, is_active)
       VALUES (?, ?, 'admin', ?, 1)
       ON DUPLICATE KEY UPDATE
         name = COALESCE(NULLIF(?, ''), name),
         role = 'admin',
         admin_password_hash = VALUES(admin_password_hash),
         is_active = 1`,
      [phone, cleanName, pwHash, rawName?.trim() || ""],
    );

    const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await conn.execute(
      `INSERT IGNORE INTO user_token_wallets
        (user_id, total_quota, used_tokens, reserved_tokens, daily_limit, monthly_limit, daily_reset_at, monthly_reset_at)
       SELECT id, ?, 0, 0, ?, ?, ?, ?
       FROM users WHERE phone = ? LIMIT 1`,
      [defaultQuota, defaultDaily, defaultMonthly, nextDay, nextMonth, phone],
    );
  });

  console.info(`[Admin] Account ${phone} (${cleanName}) is active with role=admin and scrypt password hash.`);
  await pool.end();
}

main().catch(async (err) => {
  console.error("[Admin] Failed:", err instanceof Error ? err.message : err);
  await pool.end().catch(() => {});
  process.exit(1);
});
