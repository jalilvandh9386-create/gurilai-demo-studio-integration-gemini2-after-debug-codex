import type { RowDataPacket } from "mysql2/promise";
import { withTransaction } from "../../db/pool.js";

export interface WalletSnapshot {
  userId: number;
  totalQuota: number;
  usedTokens: number;
  reservedTokens: number;
  availableTokens: number;
  dailyLimit: number;
  dailyUsed: number;
  monthlyLimit: number;
  monthlyUsed: number;
  isFrozen: boolean;
  frozenReason: string | null;
}

function mapWallet(row: RowDataPacket): WalletSnapshot {
  const totalQuota = Number(row.total_quota);
  const usedTokens = Number(row.used_tokens);
  const reservedTokens = Number(row.reserved_tokens);
  return {
    userId: Number(row.user_id),
    totalQuota,
    usedTokens,
    reservedTokens,
    availableTokens: Math.max(0, totalQuota - usedTokens - reservedTokens),
    dailyLimit: Number(row.daily_limit),
    dailyUsed: Number(row.daily_used),
    monthlyLimit: Number(row.monthly_limit),
    monthlyUsed: Number(row.monthly_used),
    isFrozen: Boolean(row.is_frozen),
    frozenReason: row.frozen_reason ? String(row.frozen_reason) : null,
  };
}

/**
 * Step 1 of anti-abuse token protocol:
 * Atomically locks wallet row, performs daily/monthly rollover reset, checks limits,
 * and reserves estimated tokens BEFORE calling the isolated AI Gateway.
 */
export async function reserveTokens(params: {
  userId: number;
  estimatedTokens: number;
  requestId: string;
  conversationId: string;
}): Promise<WalletSnapshot> {
  const reserveAmount = Math.max(1, Math.ceil(params.estimatedTokens));

  return withTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT * FROM user_token_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE`,
      [params.userId],
    );
    if (!rows.length) {
      throw Object.assign(new Error("کیف پول توکن کاربر یافت نشد."), { httpStatus: 403 });
    }

    const row = rows[0];
    if (row.is_frozen) {
      throw Object.assign(new Error("مصرف توکن این حساب موقتاً مسدود شده است."), { httpStatus: 403 });
    }

    const now = Date.now();
    let dailyUsed = Number(row.daily_used);
    let monthlyUsed = Number(row.monthly_used);
    let dailyResetAt = new Date(row.daily_reset_at);
    let monthlyResetAt = new Date(row.monthly_reset_at);

    if (dailyResetAt.getTime() <= now) {
      dailyUsed = 0;
      dailyResetAt = new Date(now + 24 * 60 * 60 * 1000);
    }
    if (monthlyResetAt.getTime() <= now) {
      monthlyUsed = 0;
      monthlyResetAt = new Date(now + 30 * 24 * 60 * 60 * 1000);
    }

    const totalQuota = Number(row.total_quota);
    const usedTokens = Number(row.used_tokens);
    const reservedTokens = Number(row.reserved_tokens);
    const available = totalQuota - usedTokens - reservedTokens;
    const dailyLimit = Number(row.daily_limit);
    const monthlyLimit = Number(row.monthly_limit);

    if (available < reserveAmount) {
      throw Object.assign(new Error("موجودی توکن شما کافی نیست."), { httpStatus: 402 });
    }
    if (dailyUsed + reserveAmount > dailyLimit) {
      throw Object.assign(new Error("سقف مصرف روزانه توکن شما پر شده است."), { httpStatus: 429 });
    }
    if (monthlyUsed + reserveAmount > monthlyLimit) {
      throw Object.assign(new Error("سقف مصرف ماهانه توکن شما پر شده است."), { httpStatus: 429 });
    }

    const nextReserved = reservedTokens + reserveAmount;
    await conn.execute(
      `UPDATE user_token_wallets
       SET reserved_tokens = ?, daily_used = ?, monthly_used = ?, daily_reset_at = ?, monthly_reset_at = ?
       WHERE user_id = ?`,
      [nextReserved, dailyUsed, monthlyUsed, dailyResetAt, monthlyResetAt, params.userId],
    );

    const availableAfter = totalQuota - usedTokens - nextReserved;
    await conn.execute(
      `INSERT INTO token_transactions (user_id, tx_type, amount, available_after, request_id, conversation_id, note)
       VALUES (?, 'reserve', ?, ?, ?, ?, 'رزرو پیش از تماس با هوش مصنوعی')`,
      [params.userId, -reserveAmount, availableAfter, params.requestId, params.conversationId],
    );

    return {
      userId: params.userId,
      totalQuota,
      usedTokens,
      reservedTokens: nextReserved,
      availableTokens: Math.max(0, availableAfter),
      dailyLimit,
      dailyUsed,
      monthlyLimit,
      monthlyUsed,
      isFrozen: false,
      frozenReason: null,
    };
  });
}

/**
 * Step 2a: Reconciles exact provider-reported tokens from AI Gateway (never client values).
 */
export async function commitTokens(params: {
  userId: number;
  reservedAmount: number;
  actualTokens: number;
  costUsd: number;
  provider: string;
  model: string;
  requestId: string;
  conversationId: string;
}): Promise<WalletSnapshot> {
  const actual = Math.max(0, Math.ceil(params.actualTokens));
  const reserved = Math.max(0, Math.ceil(params.reservedAmount));

  return withTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT * FROM user_token_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE`,
      [params.userId],
    );
    const row = rows[0];
    const totalQuota = Number(row.total_quota);
    const nextUsed = Number(row.used_tokens) + actual;
    const nextReserved = Math.max(0, Number(row.reserved_tokens) - reserved);
    const nextDailyUsed = Number(row.daily_used) + actual;
    const nextMonthlyUsed = Number(row.monthly_used) + actual;

    await conn.execute(
      `UPDATE user_token_wallets
       SET used_tokens = ?, reserved_tokens = ?, daily_used = ?, monthly_used = ?
       WHERE user_id = ?`,
      [nextUsed, nextReserved, nextDailyUsed, nextMonthlyUsed, params.userId],
    );

    const availableAfter = Math.max(0, totalQuota - nextUsed - nextReserved);
    await conn.execute(
      `INSERT INTO token_transactions
         (user_id, tx_type, amount, available_after, request_id, conversation_id, provider, model, cost_usd, note)
       VALUES (?, 'commit', ?, ?, ?, ?, ?, ?, ?, 'مصرف قطعی گزارش‌شده توسط AI Gateway')`,
      [
        params.userId,
        reserved - actual,
        availableAfter,
        params.requestId,
        params.conversationId,
        params.provider,
        params.model,
        params.costUsd,
      ],
    );

    return mapWallet({
      ...row,
      used_tokens: nextUsed,
      reserved_tokens: nextReserved,
      daily_used: nextDailyUsed,
      monthly_used: nextMonthlyUsed,
    });
  });
}

/**
 * Step 2b: Immediately releases reserved tokens if AI Gateway fails or times out.
 */
export async function refundTokens(params: {
  userId: number;
  reservedAmount: number;
  requestId: string;
  conversationId: string;
  reason: string;
}): Promise<void> {
  const reserved = Math.max(0, Math.ceil(params.reservedAmount));
  await withTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT * FROM user_token_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE`,
      [params.userId],
    );
    if (!rows.length) return;
    const row = rows[0];
    const nextReserved = Math.max(0, Number(row.reserved_tokens) - reserved);
    await conn.execute(`UPDATE user_token_wallets SET reserved_tokens = ? WHERE user_id = ?`, [
      nextReserved,
      params.userId,
    ]);
    const availableAfter = Math.max(0, Number(row.total_quota) - Number(row.used_tokens) - nextReserved);
    await conn.execute(
      `INSERT INTO token_transactions (user_id, tx_type, amount, available_after, request_id, conversation_id, note)
       VALUES (?, 'refund', ?, ?, ?, ?, ?)`,
      [params.userId, reserved, availableAfter, params.requestId, params.conversationId, params.reason.slice(0, 255)],
    );
  });
}

export async function adminAdjustWallet(params: {
  adminUserId: number | null;
  targetUserId: number;
  quotaDelta?: number;
  dailyLimit?: number;
  monthlyLimit?: number;
  isFrozen?: boolean;
  frozenReason?: string | null;
  note: string;
}): Promise<WalletSnapshot> {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT * FROM user_token_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE`,
      [params.targetUserId],
    );
    if (!rows.length) {
      throw Object.assign(new Error("کیف پول کاربر یافت نشد."), { httpStatus: 404 });
    }
    const row = rows[0];
    const delta = Number.isFinite(params.quotaDelta) ? Math.trunc(params.quotaDelta!) : 0;
    const nextTotalQuota = Math.max(0, Number(row.total_quota) + delta);
    const nextDailyLimit =
      typeof params.dailyLimit === "number" ? Math.max(0, Math.trunc(params.dailyLimit)) : Number(row.daily_limit);
    const nextMonthlyLimit =
      typeof params.monthlyLimit === "number"
        ? Math.max(0, Math.trunc(params.monthlyLimit))
        : Number(row.monthly_limit);
    const nextFrozen = typeof params.isFrozen === "boolean" ? (params.isFrozen ? 1 : 0) : Number(row.is_frozen);
    const nextReason =
      params.frozenReason !== undefined ? params.frozenReason : (row.frozen_reason as string | null);

    await conn.execute(
      `UPDATE user_token_wallets
       SET total_quota = ?, daily_limit = ?, monthly_limit = ?, is_frozen = ?, frozen_reason = ?
       WHERE user_id = ?`,
      [nextTotalQuota, nextDailyLimit, nextMonthlyLimit, nextFrozen, nextReason, params.targetUserId],
    );

    const availableAfter = Math.max(0, nextTotalQuota - Number(row.used_tokens) - Number(row.reserved_tokens));
    await conn.execute(
      `INSERT INTO token_transactions (user_id, tx_type, amount, available_after, note, created_by)
       VALUES (?, 'admin_adjust', ?, ?, ?, ?)`,
      [params.targetUserId, delta, availableAfter, params.note.slice(0, 255), params.adminUserId],
    );

    return mapWallet({
      ...row,
      total_quota: nextTotalQuota,
      daily_limit: nextDailyLimit,
      monthly_limit: nextMonthlyLimit,
      is_frozen: nextFrozen,
      frozen_reason: nextReason,
    });
  });
}
