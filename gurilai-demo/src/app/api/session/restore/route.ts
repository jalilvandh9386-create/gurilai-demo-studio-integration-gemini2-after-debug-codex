import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const BACKEND = (process.env.BACKEND_INTERNAL_API_URL || "http://127.0.0.1:4000/api/v1").replace(/\/$/, "");

export async function GET(req: NextRequest) {
  const token = req.cookies.get("gurilai_session")?.value;
  if (!token) return NextResponse.json({ ok: false }, { status: 401 });

  try {
    const master = token.startsWith("adm_");
    const res = await fetch(`${BACKEND}/${master ? "admin/overview" : "auth/me"}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const response = NextResponse.json({ ok: false }, { status: 401 });
      if (res.status === 401 || res.status === 403) response.cookies.delete("gurilai_session");
      return response;
    }
    if (master) {
      return NextResponse.json({ ok: true, token, user: { id: 0, phone: "", name: "Admin", role: "admin" }, wallet: null });
    }
    const data = await res.json();
    return NextResponse.json({ ok: true, token, user: data.user, wallet: data.wallet });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
