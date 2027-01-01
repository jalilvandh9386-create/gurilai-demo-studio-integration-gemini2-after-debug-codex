import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  AI_GATEWAY_PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  AI_GATEWAY_HOST: z.string().default("127.0.0.1"),
  AI_GATEWAY_INTERNAL_SECRET: z.string().default(""),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  GEMINI_API_KEY: z.string().default(""),
  AI_ALLOWED_MODELS: z
    .string()
    .default("gpt-4o-mini,gpt-4o,gemini-2.5-flash,gemini-3.5-flash-lite"),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(64).max(8192).default(1200),
  AI_MAX_INPUT_CHARS: z.coerce.number().int().min(200).max(50000).default(12000),
  AI_MAX_CONCURRENT_REQUESTS: z.coerce.number().int().min(1).max(200).default(25),
  AI_UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(2000).max(120000).default(30000),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("[AI-Gateway] Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

if (raw.NODE_ENV === "production" && raw.AI_GATEWAY_INTERNAL_SECRET.length < 32) {
  console.error("[AI-Gateway] AI_GATEWAY_INTERNAL_SECRET must be >= 32 chars in production.");
  process.exit(1);
}

export const config = {
  ...raw,
  allowedModels: new Set(
    raw.AI_ALLOWED_MODELS.split(",")
      .map((m) => m.trim())
      .filter(Boolean),
  ),
  hasOpenAI: raw.OPENAI_API_KEY.trim().length > 0,
  hasGemini: raw.GEMINI_API_KEY.trim().length > 0,
};
