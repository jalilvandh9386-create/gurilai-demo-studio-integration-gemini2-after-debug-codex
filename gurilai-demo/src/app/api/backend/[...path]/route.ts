import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rawPublicBackend = process.env.NEXT_PUBLIC_BACKEND_API_URL;
const UPSTREAM_BASE = (
  process.env.BACKEND_INTERNAL_API_URL ||
  (rawPublicBackend && /^https?:\/\//i.test(rawPublicBackend) ? rawPublicBackend : "") ||
  "http://127.0.0.1:4000/api/v1"
).replace(/\/$/, "");

const SAFE_SEGMENT = /^[a-zA-Z0-9._:@-]+$/;
const SESSION_COOKIE = "gurilai_session";

async function proxyToBackend(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  if (!Array.isArray(path) || path.length === 0 || path.some((s) => !SAFE_SEGMENT.test(s) || s === "..")) {
    return NextResponse.json({ error: "مسیر درخواست نامعتبر است." }, { status: 400 });
  }

  const targetUrl = `${UPSTREAM_BASE}/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const auth = req.headers.get("authorization");
  if (auth) headers.set("authorization", auth);
  const reqId = req.headers.get("x-request-id");
  if (reqId) headers.set("x-request-id", reqId);
  const ua = req.headers.get("user-agent");
  if (ua) headers.set("user-agent", ua);
  const xff = req.headers.get("x-forwarded-for");
  if (xff) headers.set("x-forwarded-for", xff);

  const method = req.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 40_000);

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: controller.signal,
    });

    const resHeaders = new Headers();
    const resContentType = upstream.headers.get("content-type");
    if (resContentType) resHeaders.set("content-type", resContentType);
    resHeaders.set("cache-control", "no-store, no-cache, must-revalidate");

    const responseBuffer = await upstream.arrayBuffer();
    const response = new NextResponse(responseBuffer, {
      status: upstream.status,
      headers: resHeaders,
    });
    const route = path.join("/");
    if (route === "auth/logout") {
      response.cookies.delete(SESSION_COOKIE);
    } else if (upstream.ok && (route === "auth/otp/verify" || route === "auth/admin-login")) {
      try {
        const payload = JSON.parse(new TextDecoder().decode(responseBuffer)) as { token?: string; expiresAt?: string };
        if (payload.token) {
          const expiresAt = payload.expiresAt ? Date.parse(payload.expiresAt) : NaN;
          response.cookies.set(SESSION_COOKIE, payload.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: Number.isFinite(expiresAt) ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)) : 7 * 24 * 60 * 60,
          });
        }
      } catch {
        // Keep the upstream response if it is not JSON.
      }
    }
    return response;
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    const failure = NextResponse.json(
      {
        ok: false,
        backendUnavailable: true,
        error: isAbort
          ? "پاسخ از سرور بک‌اند (MariaDB) طولانی شد. لطفاً وضعیت سرویس‌ها را بررسی کنید."
          : "اتصال به سرور مرکزی (services/backend) و MariaDB برقرار نیست. لطفاً مطمئن شوید سرویس backend روی پورت 4000 روشن است.",
      },
      { status: isAbort ? 504 : 503 },
    );
    if (path.join("/") === "auth/logout") failure.cookies.delete(SESSION_COOKIE);
    return failure;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyToBackend(req, context);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyToBackend(req, context);
}

export async function PUT(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyToBackend(req, context);
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyToBackend(req, context);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyToBackend(req, context);
}
