import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { config } from "./config.js";

const MAX_CLOCK_SKEW_MS = 30_000;
const NONCE_TTL_MS = 60_000;
const MAX_NONCES = 5_000;

// Bounded in-memory replay protection cache
const seenNonces = new Map<string, number>();

function pruneNonces(now: number): void {
  if (seenNonces.size < MAX_NONCES / 2) return;
  for (const [nonce, expiresAt] of seenNonces) {
    if (expiresAt <= now) seenNonces.delete(nonce);
  }
  if (seenNonces.size > MAX_NONCES) {
    const excess = seenNonces.size - MAX_NONCES;
    let removed = 0;
    for (const key of seenNonces.keys()) {
      seenNonces.delete(key);
      if (++removed >= excess) break;
    }
  }
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SignedRequest extends Request {
  rawBody?: string;
}

/**
 * Verifies internal HMAC-SHA256 signature from Gurilai Backend:
 * signature = HMAC_SHA256(secret, `${timestamp}.${nonce}.${method}.${path}.${sha256(rawBody)}`)
 */
export function verifyInternalGatewayAuth(
  req: SignedRequest,
  res: Response,
  next: NextFunction,
): void {
  const secret = config.AI_GATEWAY_INTERNAL_SECRET.trim();
  if (!secret) {
    res.status(503).json({
      error: "AI Gateway internal secret is not configured.",
      code: "GATEWAY_MISCONFIGURED",
    });
    return;
  }

  const timestamp = String(req.header("x-gateway-timestamp") ?? "");
  const nonce = String(req.header("x-gateway-nonce") ?? "");
  const signature = String(req.header("x-gateway-signature") ?? "");

  if (!timestamp || !nonce || !signature || nonce.length < 16 || nonce.length > 128) {
    res.status(401).json({ error: "Missing or invalid gateway auth headers.", code: "UNAUTHORIZED" });
    return;
  }

  const tsNum = Number(timestamp);
  const now = Date.now();
  if (!Number.isFinite(tsNum) || Math.abs(now - tsNum) > MAX_CLOCK_SKEW_MS) {
    res.status(401).json({ error: "Gateway request timestamp expired.", code: "CLOCK_SKEW" });
    return;
  }

  pruneNonces(now);
  if (seenNonces.has(nonce)) {
    res.status(401).json({ error: "Replay detected.", code: "REPLAY_REJECTED" });
    return;
  }

  const rawBody = req.rawBody ?? "";
  const bodyHash = crypto.createHash("sha256").update(rawBody, "utf8").digest("hex");
  const canonical = `${timestamp}.${nonce}.${req.method.toUpperCase()}.${req.path}.${bodyHash}`;
  const expected = crypto.createHmac("sha256", secret).update(canonical, "utf8").digest("hex");

  if (!safeEqualHex(signature, expected)) {
    res.status(403).json({ error: "Invalid gateway signature.", code: "FORBIDDEN" });
    return;
  }

  seenNonces.set(nonce, now + NONCE_TTL_MS);
  next();
}
