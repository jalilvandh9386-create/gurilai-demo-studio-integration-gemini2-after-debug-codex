import express, { type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { verifyInternalGatewayAuth, type SignedRequest } from "./auth.js";
import { ConcurrencyBulkhead } from "./bulkhead.js";
import { config } from "./config.js";
import { resolveProviderForModel, runChatCompletion } from "./providers.js";

const app = express();
app.disable("x-powered-by");

// Capture rawBody strictly for HMAC-SHA256 verification before JSON parsing
app.use(
  express.json({
    limit: "256kb",
    verify: (req, _res, buf) => {
      (req as SignedRequest).rawBody = buf.toString("utf8");
    },
  }),
);

// Defensive security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  next();
});

const bulkhead = new ConcurrencyBulkhead(config.AI_MAX_CONCURRENT_REQUESTS);

const ChatRequestSchema = z.object({
  requestId: z.string().min(8).max(80),
  userId: z.union([z.string(), z.number()]).optional(),
  agentId: z.string().max(100).optional(),
  provider: z.enum(["openai", "gemini"]).optional(),
  model: z.string().min(2).max(80),
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(1).max(config.AI_MAX_INPUT_CHARS),
      }),
    )
    .min(1)
    .max(30),
  temperature: z.number().min(0).max(1.5).optional().default(0.7),
  maxOutputTokens: z.number().int().min(32).max(config.AI_MAX_OUTPUT_TOKENS).optional().default(800),
  jsonMode: z.boolean().optional().default(true),
});

// Public minimal liveness probe (no secrets or provider keys exposed)
app.get("/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "gurilai-ai-gateway",
    providers: {
      openai: config.hasOpenAI,
      gemini: config.hasGemini,
    },
    allowedModels: Array.from(config.allowedModels),
    inFlight: bulkhead.inFlight,
    maxConcurrent: config.AI_MAX_CONCURRENT_REQUESTS,
  });
});

// All inference routes require internal HMAC-SHA256 signature + anti-replay nonce
app.post(
  "/v1/chat/completions",
  verifyInternalGatewayAuth,
  async (req: Request, res: Response) => {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid AI gateway request payload.",
        code: "VALIDATION_ERROR",
        issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      });
      return;
    }

    const input = parsed.data;

    // Enforce strict model allowlist
    if (!config.allowedModels.has(input.model)) {
      res.status(403).json({
        error: `Model "${input.model}" is not permitted by AI Gateway policy.`,
        code: "MODEL_NOT_ALLOWED",
      });
      return;
    }

    // Enforce total prompt character ceiling
    const totalChars = input.messages.reduce((sum, m) => sum + m.content.length, 0);
    if (totalChars > config.AI_MAX_INPUT_CHARS * 2) {
      res.status(413).json({
        error: "Combined prompt exceeds AI Gateway limit.",
        code: "PROMPT_TOO_LARGE",
      });
      return;
    }

    if (!bulkhead.tryAcquire()) {
      res.status(429).json({
        error: "AI Gateway is at peak concurrency. Please retry shortly.",
        code: "GATEWAY_BUSY",
      });
      return;
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.AI_UPSTREAM_TIMEOUT_MS);

    try {
      const provider = resolveProviderForModel(input.model, input.provider);
      const result = await runChatCompletion({
        provider,
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        maxOutputTokens: input.maxOutputTokens,
        jsonMode: input.jsonMode,
        signal: controller.signal,
      });

      res.json({
        ok: true,
        requestId: input.requestId,
        provider: result.provider,
        model: result.model,
        text: result.text,
        usage: {
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.totalTokens,
          costUsd: result.costUsd,
        },
        latencyMs: Date.now() - startedAt,
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      const e = err as { httpStatus?: number; code?: string; message?: string };
      const status = isAbort ? 504 : typeof e.httpStatus === "number" ? e.httpStatus : 502;
      const code = isAbort ? "UPSTREAM_TIMEOUT" : e.code || "UPSTREAM_ERROR";
      // Never leak upstream credentials, Authorization headers, or stack traces
      console.error(`[AI-Gateway] req=${input.requestId} code=${code} status=${status}`);
      res.status(status).json({
        ok: false,
        requestId: input.requestId,
        error: isAbort ? "Upstream AI request timed out." : "AI provider request failed.",
        code,
        latencyMs: Date.now() - startedAt,
      });
    } finally {
      clearTimeout(timeoutId);
      bulkhead.release();
    }
  },
);

// Catch-all error handler (prevents raw stack leakage)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[AI-Gateway] Unhandled middleware error:", err.message);
  res.status(400).json({ error: "Malformed request.", code: "BAD_REQUEST" });
});

app.listen(config.AI_GATEWAY_PORT, config.AI_GATEWAY_HOST, () => {
  console.info(
    `[AI-Gateway] Running isolated on http://${config.AI_GATEWAY_HOST}:${config.AI_GATEWAY_PORT} ` +
      `(openai=${config.hasOpenAI}, gemini=${config.hasGemini}, maxConcurrent=${config.AI_MAX_CONCURRENT_REQUESTS})`,
  );
});
