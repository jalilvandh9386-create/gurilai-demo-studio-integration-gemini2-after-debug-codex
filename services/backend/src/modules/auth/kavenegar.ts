import { config } from "../../config/env.js";

export interface OtpDispatchResult {
  delivered: boolean;
  mode: "live" | "dev";
}

/**
 * Sends a 6-digit OTP using Kavenegar Verify Lookup API.
 * In `dev` mode (or when no API key is configured in non-production), logs server-side only.
 * The OTP code is NEVER returned in HTTP responses.
 */
export async function sendKavenegarOtp(phone: string, code: string): Promise<OtpDispatchResult> {
  const apiKey = config.KAVENEGAR_API_KEY.trim();

  if (config.KAVENEGAR_MODE === "dev" || !apiKey) {
    if (config.NODE_ENV === "production" && !apiKey) {
      throw new Error("KAVENEGAR_API_KEY is missing in production.");
    }
    console.info(`[Kavenegar DEV] OTP generated for ${phone}: ${code}`);
    return { delivered: true, mode: "dev" };
  }

  const endpoint = `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`;
  const params = new URLSearchParams({
    receptor: phone,
    token: code,
    template: config.KAVENEGAR_OTP_TEMPLATE,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${endpoint}?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Kavenegar returned HTTP ${response.status}`);
    }
    return { delivered: true, mode: "live" };
  } finally {
    clearTimeout(timer);
  }
}
