import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Preview/test OTP fallback is intentionally disabled.
 * All users must authenticate and register directly against MariaDB via services/backend.
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "ورود آزمایشی غیرفعال است. لطفاً سرور مرکزی (services/backend) و دیتابیس MariaDB را روشن کنید تا ورود و ثبت‌نام واقعی انجام شود.",
    },
    { status: 410 },
  );
}
