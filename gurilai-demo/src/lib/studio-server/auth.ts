import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { NextRequest } from "next/server";

const DATA_DIR = path.resolve(process.cwd(), "data");
const AUTH_FILE = path.resolve(DATA_DIR, "admin-auth.json");

const SECRET_FILE = path.resolve(DATA_DIR, ".session-secret");

// Persisted local signing key fallback when SESSION_SECRET env var is unset
let cachedLocalSecret: string | null = null;
function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (cachedLocalSecret) return cachedLocalSecret;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, "utf8").trim();
      if (existing.length >= 32) {
        cachedLocalSecret = existing;
        return existing;
      }
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SECRET_FILE, generated, { encoding: "utf8", mode: 0o600 });
    cachedLocalSecret = generated;
    return generated;
  } catch {
    cachedLocalSecret = crypto.randomBytes(32).toString("hex");
    return cachedLocalSecret;
  }
}

export const ADMIN_COOKIE_NAME = "gurilai_admin_session";
export const OWNER_COOKIE_NAME = "gurilai_owner_id";

interface StoredAdminAuth {
  salt: string;
  hash: string;
  claimedAt: number;
}

function readStoredAdminAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, "utf8").trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAdminAuth;
    if (typeof parsed.salt === "string" && typeof parsed.hash === "string") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredAdminAuth(record: StoredAdminAuth): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${AUTH_FILE}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(record), "utf8");
  fs.renameSync(tmp, AUTH_FILE);
}

export function hashPasscode(passcode: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash: derived };
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getAdminAuthStatus(): {
  envConfigured: boolean;
  claimed: boolean;
  needsSetup: boolean;
} {
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const claimed = Boolean(readStoredAdminAuth());
  return {
    envConfigured,
    claimed,
    needsSetup: !envConfigured && !claimed,
  };
}

export function claimFirstRunAdminPasscode(passcode: string): boolean {
  const status = getAdminAuthStatus();
  if (!status.needsSetup) return false;
  const { salt, hash } = hashPasscode(passcode);
  writeStoredAdminAuth({ salt, hash, claimedAt: Date.now() });
  return true;
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeEqualHex(
      crypto.createHash("sha256").update(passcode).digest("hex"),
      crypto.createHash("sha256").update(envPass).digest("hex"),
    );
  }
  const stored = readStoredAdminAuth();
  if (!stored) return false;
  const candidate = hashPasscode(passcode, stored.salt).hash;
  return safeEqualHex(candidate, stored.hash);
}

function signPayload(payload: string): string {
  const hmac = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
  return `${payload}.${hmac}`;
}

function verifySignedToken(token: string | undefined | null): string | null {
  if (!token || typeof token !== "string") return null;
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
  if (!safeEqualHex(sig, expectedSig)) return null;
  return payload;
}

export function createAdminSessionToken(): string {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  return signPayload(`admin:${expiresAt}`);
}

export function createOwnerSessionToken(ownerId?: string): { ownerId: string; token: string } {
  const id = ownerId || `user_${crypto.randomBytes(12).toString("hex")}`;
  return { ownerId: id, token: signPayload(`owner:${id}`) };
}

export function isRequestAdmin(req: NextRequest): boolean {
  // Check Bearer header first
  const authHeader = req.headers.get("authorization") || "";
  let candidateToken: string | undefined;
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    candidateToken = authHeader.slice(7).trim();
  }
  if (!candidateToken) {
    candidateToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  }
  const payload = verifySignedToken(candidateToken);
  if (!payload || !payload.startsWith("admin:")) return false;
  const expiresAt = Number(payload.slice("admin:".length));
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

export function getRequestOwnerId(req: NextRequest): string | null {
  const ownerHeader = req.headers.get("x-gurilai-owner-token");
  const token = ownerHeader || req.cookies.get(OWNER_COOKIE_NAME)?.value;
  const payload = verifySignedToken(token);
  if (!payload || !payload.startsWith("owner:")) return null;
  const id = payload.slice("owner:".length);
  return /^[a-zA-Z0-9_-]{4,64}$/.test(id) ? id : null;
}

export function verifySameOriginForCookieMutation(req: NextRequest): boolean {
  // Non-cookie Authorization Bearer requests are not CSRF-prone
  if (req.headers.get("authorization")?.toLowerCase().startsWith("bearer ")) {
    return true;
  }
  if (req.headers.get("x-requested-with")) {
    return true;
  }
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const rawHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const host = rawHost?.split(",")[0]?.trim();
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export function isRequestHttps(req: NextRequest): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto) return forwardedProto === "https";
  return req.nextUrl.protocol === "https:";
}

export function buildCookieHeader(
  name: string,
  value: string,
  maxAgeSec: number,
  isSecure = true,
): string {
  const attrs = isSecure
    ? "HttpOnly; Secure; SameSite=None; Partitioned"
    : "HttpOnly; SameSite=Lax";
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSec}; ${attrs}`;
}
