import { NextResponse, type NextRequest } from "next/server";
import { isRequestAdmin, verifySameOriginForCookieMutation } from "@/lib/studio-server/auth";

export type StudioAuthMode = "admin" | "user_or_admin";

export interface StudioAuthContext {
  ok: true;
  /** "backend" means route AI calls through services/backend -> services/ai-gateway. */
  transport: "backend" | "local_preview";
  token: string | null;
  role: "admin" | "user";
}

export interface StudioGatewayCompletionParams {
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  endpointLabel?: string;
}

export interface StudioGatewayCompletionResult {
  text: string;
  provider: "openai" | "gemini";
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
}

const rawPublicUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const BACKEND_BASE_URL = (
  process.env.BACKEND_INTERNAL_API_URL ||
  (rawPublicUrl && /^https?:\/\//i.test(rawPublicUrl) ? rawPublicUrl : "") ||
  "http://127.0.0.1:4000/api/v1"
).replace(/\/$/, "");

// Lightweight in-memory first-line rate limit on the Next.js edge/server layer
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkLocalRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets) {
        if (now >= v.resetAt) rateBuckets.delete(k);
      }
    }
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local"
  ).slice(0, 64);
}

export function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  return header.slice(7).trim() || null;
}

function isPreviewOtpToken(token: string): boolean {
  return token.startsWith("dev_otp_");
}

function isLocalSignedAdminToken(token: string): boolean {
  // Local studio tokens produced by src/lib/studio-server/auth.ts start with "admin:<ms>.<hmac>"
  return /^admin:\d+\.[0-9a-f]{64}$/i.test(token);
}

/**
 * Authorizes Studio & AI reaction endpoints before any AI call is allowed.
 * - Backend Bearer tokens are verified against services/backend (and routed through ai-gateway).
 * - Local Next.js signed admin cookies/tokens are accepted only in standalone preview mode.
 * - Preview dev_otp_ tokens are unconditionally rejected.
 */
export async function authorizeStudioAiRequest(
  req: NextRequest,
  mode: StudioAuthMode,
  bucket = "studio-ai",
): Promise<StudioAuthContext | NextResponse> {
  if (!verifySameOriginForCookieMutation(req)) {
    return NextResponse.json({ error: "درخواست غیرمجاز (عدم تطابق مبدا)." }, { status: 403 });
  }

  const ip = getClientIp(req);
  const limit = mode === "admin" ? 60 : 40;
  if (!checkLocalRateLimit(`${bucket}:${ip}`, limit, 60_000)) {
    return NextResponse.json(
      { error: "تعداد درخواست‌های هوش مصنوعی بیش از حد مجاز است. کمی صبر کنید." },
      { status: 429 },
    );
  }

  const bearer = extractBearerToken(req);

  // 1. Local Next.js signed admin session (cookie or bearer) for standalone preview Studio
  if (bearer && isLocalSignedAdminToken(bearer)) {
    if (!isRequestAdmin(req)) {
      return NextResponse.json({ error: "نشست ادمین نامعتبر یا منقضی است." }, { status: 401 });
    }
    return { ok: true, transport: "local_preview", token: bearer, role: "admin" };
  }

  // 2. Fake/preview dev_otp_ tokens are unconditionally rejected
  if (bearer && isPreviewOtpToken(bearer)) {
    return NextResponse.json(
      { error: "نشست آزمایشی غیرفعال است. لطفاً با حساب واقعی ثبت‌شده در دیتابیس وارد شوید." },
      { status: 401 },
    );
  }

  // 3. Real backend Bearer token -> verify against services/backend (strict)
  if (bearer) {
    const verifyPath = mode === "admin" ? "/admin/settings" : "/auth/me";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const checkRes = await fetch(`${BACKEND_BASE_URL}${verifyPath}`, {
        method: "GET",
        cache: "no-store",
        headers: { Authorization: `Bearer ${bearer}` },
        signal: controller.signal,
      });
      if (checkRes.status === 401) {
        return NextResponse.json({ error: "نشست شما نامعتبر یا منقضی است." }, { status: 401 });
      }
      if (checkRes.status === 403) {
        return NextResponse.json({ error: "شما مجوز استفاده از این ابزار را ندارید." }, { status: 403 });
      }
      if (!checkRes.ok) {
        return NextResponse.json(
          { error: "بررسی مجوز در بک‌اند ناموفق بود." },
          { status: 502 },
        );
      }
      const checkData = (await checkRes.json().catch(() => ({}))) as {
        user?: { role?: string };
      };
      return {
        ok: true,
        transport: "backend",
        token: bearer,
        role: mode === "admin" || checkData.user?.role === "admin" ? "admin" : "user",
      };
    } catch {
      return NextResponse.json(
        { error: "بک‌اند مرکزی برای تایید نشست و عبور از AI Gateway در دسترس نیست." },
        { status: 503 },
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // 4. Signed HttpOnly admin cookie (standalone preview fallback when no Bearer header sent)
  if (isRequestAdmin(req)) {
    return { ok: true, transport: "local_preview", token: null, role: "admin" };
  }

  return NextResponse.json(
    {
      error:
        mode === "admin"
          ? "برای استفاده از هوش مصنوعی استودیو باید با حساب ادمین وارد شوید."
          : "برای دریافت واکنش هوشمند لطفاً وارد حساب کاربری شوید.",
    },
    { status: 401 },
  );
}

/**
 * Calls services/backend -> services/ai-gateway with the caller's verified Bearer token.
 * No OpenAI/Gemini API keys are read or exposed inside gurilai-demo.
 */
export async function callBackendGatewayCompletion(
  auth: StudioAuthContext,
  endpoint: "completions" | "character-interpret" | "reaction",
  params: StudioGatewayCompletionParams,
): Promise<StudioGatewayCompletionResult> {
  if (!auth.token) {
    throw Object.assign(new Error("توکن احراز هویت برای اتصال به AI Gateway موجود نیست."), {
      httpStatus: 401,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 32_000);
  try {
    const res = await fetch(`${BACKEND_BASE_URL}/studio/ai/${endpoint}`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify(params),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      code?: string;
      provider?: "openai" | "gemini";
      model?: string;
      text?: string;
      usage?: {
        promptTokens?: number;
        completionTokens?: number;
        totalTokens?: number;
        costUsd?: number;
      };
    };

    if (!res.ok || !data.ok) {
      throw Object.assign(new Error(data.error || `AI Gateway relay failed (${res.status})`), {
        httpStatus: res.status,
        code: data.code || "GATEWAY_RELAY_ERROR",
      });
    }

    const promptTokens = Number(data.usage?.promptTokens ?? 0);
    const completionTokens = Number(data.usage?.completionTokens ?? 0);
    return {
      text: String(data.text ?? ""),
      provider: data.provider === "gemini" ? "gemini" : "openai",
      model: String(data.model ?? params.model ?? "gpt-4o-mini"),
      promptTokens,
      completionTokens,
      totalTokens: Number(data.usage?.totalTokens ?? promptTokens + completionTokens),
      costUsd: Number(data.usage?.costUsd ?? 0),
    };
  } finally {
    clearTimeout(timer);
  }
}

export type GatewayCompletionTransport = (
  params: StudioGatewayCompletionParams,
) => Promise<StudioGatewayCompletionResult>;

export function buildGatewayTransport(
  auth: StudioAuthContext,
  endpoint: "completions" | "character-interpret" | "reaction",
  endpointLabel?: string,
): GatewayCompletionTransport | undefined {
  if (auth.transport !== "backend") return undefined;
  return (params) =>
    callBackendGatewayCompletion(auth, endpoint, {
      ...params,
      endpointLabel: endpointLabel ?? params.endpointLabel,
    });
}
