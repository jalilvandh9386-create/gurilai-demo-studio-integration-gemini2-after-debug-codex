import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getBackendBaseUrl(): string {
  const rawPublic = process.env.NEXT_PUBLIC_BACKEND_API_URL;
  return (
    process.env.BACKEND_INTERNAL_API_URL ||
    (rawPublic && /^https?:\/\//i.test(rawPublic) ? rawPublic : "") ||
    "http://127.0.0.1:4000/api/v1"
  ).replace(/\/$/, "");
}

/**
 * Same-origin proxy that streams static files for registered root-folder themes
 * from services/backend (/api/v1/ui/themes/:id/*).
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; asset?: string[] }> },
) {
  const { id, asset } = await context.params;
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(id || "")) {
    return NextResponse.json({ error: "شناسه تم نامعتبر است." }, { status: 400 });
  }

  const parts = Array.isArray(asset) ? asset : [];
  if (parts.some((p) => !p || p === ".." || p.startsWith("."))) {
    return NextResponse.json({ error: "مسیر فایل تم نامعتبر است." }, { status: 400 });
  }

  const encodedPath = parts.map((p) => encodeURIComponent(p)).join("/");
  const upstreamUrl = `${getBackendBaseUrl()}/ui/themes/${encodeURIComponent(id)}${
    encodedPath ? `/${encodedPath}` : ""
  }${req.nextUrl.search}`;

  try {
    const upstream = await fetch(upstreamUrl, {
      method: "GET",
      cache: "no-store",
    });
    const headers = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) headers.set("Content-Type", ct);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", "no-store");
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "سرویس مرکزی برای بارگذاری فایل‌های تم دوم در دسترس نیست." },
      { status: 503 },
    );
  }
}
