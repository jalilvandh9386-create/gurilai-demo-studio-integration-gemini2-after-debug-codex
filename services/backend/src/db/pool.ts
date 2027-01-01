import mysql, { type Pool, type PoolConnection } from "mysql2/promise";
import { config } from "../config/env.js";

/**
 * MariaDB connection pool tuned for WAMP and 200+ concurrent initial users:
 * - connectionLimit=20 prevents exhausting default WAMP max_connections (151)
 * - queueLimit=100 sheds extreme bursts cleanly instead of crashing Node memory
 * - utf8mb4 ensures full Persian + emoji safety
 */
export const pool: Pool = mysql.createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  charset: "utf8mb4",
  waitForConnections: true,
  connectionLimit: config.DB_POOL_LIMIT,
  maxIdle: Math.min(10, config.DB_POOL_LIMIT),
  idleTimeout: 60_000,
  queueLimit: 100,
  connectTimeout: 5_000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  timezone: "Z",
});

export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await pool.execute("SELECT 1 AS ok");
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

/**
 * Periodic housekeeping for DB-backed rate limits, expired OTPs, and expired sessions.
 * Keeps MariaDB hot indexes lean without needing Redis or external cron.
 */
export function startMaintenanceCleanup(): NodeJS.Timeout {
  const timer = setInterval(async () => {
    try {
      await pool.execute("DELETE FROM rate_limits WHERE expires_at < UTC_TIMESTAMP() LIMIT 500");
      await pool.execute(
        "DELETE FROM otp_codes WHERE expires_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 HOUR) LIMIT 500",
      );
      await pool.execute(
        "DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP(3) OR (revoked_at IS NOT NULL AND revoked_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 7 DAY)) LIMIT 500",
      );
    } catch {
      // Non-fatal during transient DB restart
    }
  }, 5 * 60_000);
  timer.unref();
  return timer;
}
