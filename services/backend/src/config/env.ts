import crypto from "node:crypto";
import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  BACKEND_HOST: z.string().default("0.0.0.0"),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000,http://127.0.0.1:3000"),

  // WAMP MariaDB defaults
  DB_HOST: z.string().default("127.0.0.1"),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().default("root"),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().default("gurilai_mvp"),
  DB_POOL_LIMIT: z.coerce.number().int().min(5).max(100).default(20),

  // Secrets (in-memory random fallback for dev only; require explicit in prod)
  OTP_HASH_SECRET: z.string().default(""),
  SESSION_SECRET: z.string().default(""),
  ADMIN_PASSCODE: z.string().default(""),

  // Kavenegar OTP
  KAVENEGAR_MODE: z.enum(["dev", "live"]).default("dev"),
  KAVENEGAR_API_KEY: z.string().default(""),
  KAVENEGAR_OTP_TEMPLATE: z.string().default("gurilai-otp"),

  // Isolated AI Gateway
  AI_GATEWAY_URL: z.string().url().default("http://127.0.0.1:4100"),
  AI_GATEWAY_INTERNAL_SECRET: z.string().default(""),
  AI_GATEWAY_TIMEOUT_MS: z.coerce.number().int().min(2000).max(120000).default(32000),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("[Backend] Invalid env configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

if (raw.NODE_ENV === "production") {
  if (raw.OTP_HASH_SECRET.length < 32) {
    console.error("[Backend] OTP_HASH_SECRET must be >= 32 chars in production.");
    process.exit(1);
  }
  if (raw.AI_GATEWAY_INTERNAL_SECRET.length < 32) {
    console.error("[Backend] AI_GATEWAY_INTERNAL_SECRET must be >= 32 chars in production.");
    process.exit(1);
  }
}

export const config = {
  ...raw,
  otpHashSecret: raw.OTP_HASH_SECRET.trim() || crypto.randomBytes(32).toString("hex"),
  sessionSecret: raw.SESSION_SECRET.trim() || crypto.randomBytes(32).toString("hex"),
  allowedOrigins: new Set(
    raw.CORS_ALLOWED_ORIGINS.split(",")
      .map((o) => o.trim().replace(/\/$/, ""))
      .filter(Boolean),
  ),
};
