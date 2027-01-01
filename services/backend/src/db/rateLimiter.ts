import type { RowDataPacket } from "mysql2/promise";
import { pool } from "./pool.js";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSec: number;
}

/**
 * Pure MariaDB atomic fixed-window rate limiter (NO Redis).
 * Uses INSERT ... ON DUPLICATE KEY UPDATE on composite primary key (bucket_key, window_start).
 */
export async function consumeRateLimit(
  bucketKey: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const safeLimit = Math.max(1, limit);
  const safeWindow = Math.max(1, windowSec);
  const nowSec = Math.floor(Date.now() / 1000);
  const windowStartSec = Math.floor(nowSec / safeWindow) * safeWindow;
  const expiresSec = windowStartSec + safeWindow;

  const windowStart = new Date(windowStartSec * 1000);
  const expiresAt = new Date(expiresSec * 1000);

  await pool.execute(
    `INSERT INTO rate_limits (bucket_key, window_start, hit_count, expires_at)
     VALUES (?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE hit_count = hit_count + 1`,
    [bucketKey.slice(0, 160), windowStart, expiresAt],
  );

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT hit_count FROM rate_limits WHERE bucket_key = ? AND window_start = ? LIMIT 1`,
    [bucketKey.slice(0, 160), windowStart],
  );

  const count = Number(rows[0]?.hit_count ?? 1);
  return {
    allowed: count <= safeLimit,
    count,
    limit: safeLimit,
    retryAfterSec: Math.max(1, expiresSec - nowSec),
  };
}
