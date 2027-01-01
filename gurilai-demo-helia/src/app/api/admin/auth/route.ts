import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  buildCookieHeader,
  claimFirstRunAdminPasscode,
  createAdminSessionToken,
  getAdminAuthStatus,
  isRequestAdmin,
  verifyAdminPasscode,
  verifySameOriginForCookieMutation,
} from "@/lib/studio-server/auth";

const PasscodeSchema = z.object({
  action: z.enum(["setup", "login", "logout"]),
  passcode: z.string().min(4).max(128).optional(),
});

export async function GET(req: NextRequest) {
  const status = getAdminAuthStatus();
  const isAdmin = isRequestAdmin(req);
  return NextResponse.json({
    ok: true,
    isAdmin,
    ...status,
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginForCookieMutation(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = PasscodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid auth request." }, { status: 400 });
  }

  if (parsed.data.action === "logout") {
    const res = NextResponse.json({ ok: true, isAdmin: false });
    res.headers.append("Set-Cookie", buildCookieHeader(ADMIN_COOKIE_NAME, "", 0));
    return res;
  }

  const passcode = parsed.data.passcode?.trim() || "";
  if (passcode.length < 4) {
    return NextResponse.json({ error: "Passcode must be at least 4 characters." }, { status: 400 });
  }

  if (parsed.data.action === "setup") {
    const claimed = claimFirstRunAdminPasscode(passcode);
    if (!claimed) {
      return NextResponse.json(
        { error: "Admin passcode is already configured. Please sign in instead." },
        { status: 409 },
      );
    }
    const token = createAdminSessionToken();
    const res = NextResponse.json({ ok: true, isAdmin: true, token });
    res.headers.append("Set-Cookie", buildCookieHeader(ADMIN_COOKIE_NAME, token, 60 * 60 * 24 * 7));
    return res;
  }

  if (!verifyAdminPasscode(passcode)) {
    return NextResponse.json({ error: "Incorrect admin passcode." }, { status: 401 });
  }

  const token = createAdminSessionToken();
  const res = NextResponse.json({ ok: true, isAdmin: true, token });
  res.headers.append("Set-Cookie", buildCookieHeader(ADMIN_COOKIE_NAME, token, 60 * 60 * 24 * 7));
  return res;
}
