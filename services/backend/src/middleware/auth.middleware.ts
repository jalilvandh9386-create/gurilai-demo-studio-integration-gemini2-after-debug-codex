import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { config } from "../config/env.js";
import { resolveSessionUser, type AuthUser } from "../modules/auth/auth.service.js";

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  rawToken?: string;
  isPasscodeAdmin?: boolean;
}

function extractBearer(req: Request): string | null {
  const header = req.header("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  return header.slice(7).trim() || null;
}

function isPasscodeAdminToken(token: string): boolean {
  const passcode = config.ADMIN_PASSCODE.trim();
  if (!passcode || !token.startsWith("adm_")) return false;
  const expected = crypto
    .createHmac("sha256", config.sessionSecret)
    .update(`admin:${passcode}`, "utf8")
    .digest("hex");
  const candidate = token.slice(4);
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createPasscodeAdminToken(): string {
  const passcode = config.ADMIN_PASSCODE.trim();
  const sig = crypto
    .createHmac("sha256", config.sessionSecret)
    .update(`admin:${passcode}`, "utf8")
    .digest("hex");
  return `adm_${sig}`;
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: "برای ادامه لطفاً وارد حساب کاربری شوید." });
    return;
  }
  const user = await resolveSessionUser(token);
  if (!user) {
    res.status(401).json({ error: "نشست شما منقضی یا لغو شده است." });
    return;
  }
  req.user = user;
  req.rawToken = token;
  next();
}

export async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: "دسترسی ادمین نیازمند ورود است." });
    return;
  }
  if (isPasscodeAdminToken(token)) {
    req.isPasscodeAdmin = true;
    req.rawToken = token;
    next();
    return;
  }
  const user = await resolveSessionUser(token);
  if (!user) {
    res.status(401).json({ error: "نشست ادمین نامعتبر است." });
    return;
  }
  if (user.role !== "admin") {
    res.status(403).json({ error: "شما مجوز دسترسی به پنل مدیریت را ندارید." });
    return;
  }
  req.user = user;
  req.rawToken = token;
  next();
}

export async function requireAuthenticatedActor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: "برای ادامه لطفاً وارد حساب کاربری شوید." });
    return;
  }
  if (isPasscodeAdminToken(token)) {
    req.isPasscodeAdmin = true;
    req.rawToken = token;
    next();
    return;
  }
  const user = await resolveSessionUser(token);
  if (!user) {
    res.status(401).json({ error: "نشست شما منقضی یا لغو شده است." });
    return;
  }
  req.user = user;
  req.rawToken = token;
  next();
}

export async function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    next();
    return;
  }
  if (isPasscodeAdminToken(token)) {
    req.isPasscodeAdmin = true;
    req.rawToken = token;
    next();
    return;
  }
  const user = await resolveSessionUser(token);
  if (user) {
    req.user = user;
    req.rawToken = token;
  }
  next();
}
