import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import type {
  ChatErrorCode,
  ChatErrorResponse,
  ChatReply,
  ChatTurn,
  RoleConfig,
} from "@/lib/gorilai/types";
import {
  buildRoleSystemPrompt,
  toLocalRoleInfo,
  type LocalRoleInfo,
} from "@/lib/gorilai/chat/localEngine";
import {
  deriveCharacterMeta,
  isAffectionateMessage,
  isSexualProfanity,
  normalizeCharacterMeta,
  resolveAnimation,
} from "@/lib/gorilai/chat/emotion";
import {
  buildExtremeTraitReminder,
  computeOpenAITemperature,
  derivePersonalityIntensity,
} from "@/lib/gorilai/chat/personality";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPSTREAM_TIMEOUT_MS = 25_000;
const DEFAULT_GEMINI_MODEL = "gemini-helium";
const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

const ALLOWED_EMOTIONS = [
  "neutral",
  "happy",
  "sad",
  "angry",
  "offended",
  "surprised",
  "playful",
  "thinking",
  "laughing",
  "dancing",
  "listening",
  "waving",
  "affectionate",
];

interface ModelContent {
  reply?: unknown;
  character?: unknown;
}

class ChatApiError extends Error {
  readonly status: number;
  readonly code: ChatErrorCode;
  readonly logMessage: string;

  constructor(
    status: number,
    code: ChatErrorCode,
    message: string,
    logMessage: string,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.logMessage = logMessage;
  }
}

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is ChatTurn =>
        !!item &&
        typeof item === "object" &&
        ((item as ChatTurn).role === "user" ||
          (item as ChatTurn).role === "assistant") &&
        typeof (item as ChatTurn).content === "string",
    )
    .slice(-10)
    .map((item) => ({
      role: item.role,
      content: item.content.slice(0, 2000),
    }));
}

function stripFences(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function parseModelReply(
  rawContent: string,
  role: LocalRoleInfo,
  userMessage: string,
  providerLabel: "Gemini" | "OpenAI",
): ChatReply {
  const cleaned = stripFences(rawContent);
  if (!cleaned) {
    throw new ChatApiError(
      502,
      "INVALID_RESPONSE",
      "پاسخ دریافتی از سرویس هوش مصنوعی خالی بود. لطفاً دوباره تلاش کنید.",
      `${providerLabel} response content was empty after stripping markdown fences`,
    );
  }

  let parsed: ModelContent | null = null;
  try {
    parsed = JSON.parse(cleaned) as ModelContent;
  } catch {
    parsed = null;
  }

  let reply = "";
  if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
    reply = parsed.reply.trim().slice(0, 4000);
  } else if (cleaned && !cleaned.startsWith("{")) {
    // Model returned plain text instead of JSON; accept non-empty prose safely.
    reply = cleaned.slice(0, 4000);
  }

  if (!reply) {
    throw new ChatApiError(
      502,
      "INVALID_RESPONSE",
      "ساختار پاسخ سرویس هوش مصنوعی معتبر نبود. لطفاً دوباره تلاش کنید.",
      `${providerLabel} JSON response lacked a non-empty reply field`,
    );
  }

  let baseMeta = parsed?.character
    ? normalizeCharacterMeta(parsed.character, role.animations)
    : deriveCharacterMeta(userMessage, reply, {
        animations: role.animations,
        character: {
          base: "gorilla",
          outfit: "none",
          accessories: [],
          personality: role.personality,
        } as RoleConfig["character"],
      });

  if (isSexualProfanity(userMessage)) {
    baseMeta = {
      emotion: "offended",
      animation: "middle_finger",
      intensity: 1,
    };
  } else if (
    isAffectionateMessage(userMessage) &&
    role.animations.includes("kiss_heart") &&
    baseMeta.animation !== "dance"
  ) {
    baseMeta = {
      emotion: "affectionate",
      animation: resolveAnimation("kiss_heart", "affectionate", role.animations),
      intensity: Math.max(baseMeta.intensity, 0.85),
    };
  } else if (
    role.personality.humor >= 0.85 &&
    (baseMeta.emotion === "neutral" || baseMeta.emotion === "thinking")
  ) {
    const humorAnim = role.animations.includes("laughing")
      ? "laughing"
      : role.animations.includes("tongue_out")
        ? "tongue_out"
        : baseMeta.animation;
    const humorEmotion = humorAnim === "tongue_out" ? "playful" : "laughing";
    baseMeta = {
      emotion: humorEmotion,
      animation: resolveAnimation(humorAnim, humorEmotion, role.animations),
      intensity: Math.max(baseMeta.intensity, 0.85),
    };
  }

  const character = {
    ...baseMeta,
    intensity: derivePersonalityIntensity(
      baseMeta.intensity,
      role.personality,
      baseMeta.emotion,
    ),
  };

  return { reply, character };
}

function mapUpstreamStatusToError(
  status: number,
  providerLabel: "Gemini" | "OpenAI",
): ChatApiError {
  if (status === 401 || status === 403) {
    return new ChatApiError(
      502,
      "AUTH_ERROR",
      "احراز هویت سرویس هوش مصنوعی ناموفق بود. لطفاً اعتبار کلید API سرور را در بخش Settings > Secrets بررسی کنید.",
      `${providerLabel} authentication failed with upstream HTTP ${status}`,
    );
  }
  if (status === 429) {
    return new ChatApiError(
      429,
      "RATE_LIMIT",
      "تعداد درخواست‌ها به سرویس هوش مصنوعی بیش از حد مجاز است. چند لحظه صبر کنید و دوباره تلاش کنید.",
      `${providerLabel} API rate limit exceeded (HTTP 429)`,
    );
  }
  if (status >= 500) {
    return new ChatApiError(
      502,
      "UPSTREAM_ERROR",
      "سرویس هوش مصنوعی موقتاً در دسترس نیست. لطفاً چند لحظه بعد دوباره تلاش کنید.",
      `${providerLabel} upstream server error (HTTP ${status})`,
    );
  }
  return new ChatApiError(
    502,
    "INVALID_RESPONSE",
    "درخواست توسط سرویس هوش مصنوعی رد شد. لطفاً دوباره تلاش کنید.",
    `${providerLabel} rejected request with HTTP ${status}`,
  );
}

function classifyThrownError(
  error: unknown,
  clientAborted: boolean,
  providerLabel: "Gemini" | "OpenAI" = "Gemini",
): ChatApiError {
  if (error instanceof ChatApiError) return error;

  if (clientAborted) {
    return new ChatApiError(
      499,
      "CANCELLED",
      "درخواست توسط کاربر متوقف شد.",
      "Client aborted chat request",
    );
  }

  if (
    error instanceof DOMException &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  ) {
    return new ChatApiError(
      504,
      "TIMEOUT",
      "زمان انتظار برای پاسخ هوش مصنوعی به پایان رسید. لطفاً دوباره تلاش کنید.",
      `Upstream request timed out (${error.name})`,
    );
  }

  if (error instanceof Error && error.name === "TimeoutError") {
    return new ChatApiError(
      504,
      "TIMEOUT",
      "زمان انتظار برای پاسخ هوش مصنوعی به پایان رسید. لطفاً دوباره تلاش کنید.",
      "Upstream request timed out (TimeoutError)",
    );
  }

  const maybeErr = error as { status?: number; statusCode?: number; message?: string };
  const status = maybeErr?.status ?? maybeErr?.statusCode;
  const msg = error instanceof Error ? error.message : String(error ?? "");

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED|invalid_api_key|unauthorized/i.test(msg)
  ) {
    return new ChatApiError(
      502,
      "AUTH_ERROR",
      "احراز هویت سرویس هوش مصنوعی ناموفق بود. لطفاً کلید API را در بخش Settings > Secrets بررسی کنید.",
      `${providerLabel} authentication failed: ${msg.slice(0, 240)}`,
    );
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|rate_limit|quota/i.test(msg)) {
    return new ChatApiError(
      429,
      "RATE_LIMIT",
      "سهمیه یا محدودیت نرخ سرویس هوش مصنوعی پر شده است. لطفاً کمی بعد دوباره تلاش کنید.",
      `${providerLabel} quota/rate limit exceeded: ${msg.slice(0, 240)}`,
    );
  }

  if (status === 404 || /NOT_FOUND/i.test(msg)) {
    return new ChatApiError(
      502,
      "UPSTREAM_ERROR",
      "مدل هوش مصنوعی انتخاب‌شده در دسترس نبود. لطفاً دوباره تلاش کنید.",
      `${providerLabel} model not found: ${msg.slice(0, 240)}`,
    );
  }

  const reason = error instanceof Error ? error.message : "Unknown network error";
  return new ChatApiError(
    503,
    "NETWORK_ERROR",
    "امکان اتصال به سرویس هوش مصنوعی وجود ندارد. لطفاً دوباره تلاش کنید.",
    `Network failure contacting ${providerLabel} upstream: ${reason}`,
  );
}

function createUpstreamSignal(requestSignal: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([requestSignal, timeoutSignal]);
  }
  return timeoutSignal;
}

/**
 * Extract partial `"reply": "..."` string progress from an accumulating JSON
 * stream so the UI can stream tokens cleanly without exposing JSON syntax.
 */
function extractPartialJsonReply(buffer: string): string | null {
  const keyMatch = /"reply"\s*:\s*"/.exec(buffer);
  if (!keyMatch) return null;
  let i = keyMatch.index + keyMatch[0].length;
  let out = "";
  while (i < buffer.length) {
    const ch = buffer[i];
    if (ch === '"') return out;
    if (ch === "\\") {
      if (i + 1 >= buffer.length) break;
      const next = buffer[i + 1];
      if (next === "n") out += "\n";
      else if (next === "t") out += "\t";
      else if (next === "r") out += "\r";
      else if (next === '"' || next === "\\" || next === "/") out += next;
      else if (next === "u" && i + 5 < buffer.length) {
        const codePoint = Number.parseInt(buffer.slice(i + 2, i + 6), 16);
        if (!Number.isNaN(codePoint)) out += String.fromCharCode(codePoint);
        i += 4;
      }
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function resolveModelName(raw: string | undefined, fallback: string): string {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed.length < 2 || !/^[a-zA-Z0-9._:/-]+$/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function resolveOpenAIBaseUrl(raw: string | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_OPENAI_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      console.warn(
        "[gorilai/chat] Invalid OPENAI_BASE_URL protocol; falling back to default OpenAI base URL",
      );
      return DEFAULT_OPENAI_BASE_URL;
    }
    return trimmed.replace(/\/+$/, "");
  } catch {
    console.warn(
      "[gorilai/chat] Invalid OPENAI_BASE_URL value; falling back to default OpenAI base URL",
    );
    return DEFAULT_OPENAI_BASE_URL;
  }
}

function buildGeminiSystemInstruction(role: LocalRoleInfo): string {
  const extremeReminder = buildExtremeTraitReminder(role.personality);
  return extremeReminder
    ? `${buildRoleSystemPrompt(role)}\n\n${extremeReminder}`
    : buildRoleSystemPrompt(role);
}

function buildGeminiInput(history: ChatTurn[], message: string): string {
  if (history.length === 0) return message;
  const lines = ["تاریخچه گفتگوی اخیر:"];
  for (const turn of history) {
    lines.push(`${turn.role === "user" ? "کاربر" : "دستیار"}: ${turn.content}`);
  }
  lines.push("", "پیام جدید کاربر:", message);
  return lines.join("\n");
}

function buildGeminiSchema(role: LocalRoleInfo) {
  return {
    type: "object",
    properties: {
      reply: {
        type: "string",
        description: "پاسخ کوتاه و طبیعی فارسی برای کاربر",
      },
      character: {
        type: "object",
        properties: {
          emotion: { type: "string", enum: ALLOWED_EMOTIONS },
          animation: {
            type: "string",
            enum: role.animations.length > 0 ? role.animations : ["idle"],
          },
          intensity: { type: "number" },
        },
        required: ["emotion", "animation", "intensity"],
      },
    },
    required: ["reply", "character"],
  };
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function buildGeminiGenerationConfig(model: string) {
  if (model === "gemini-helium" || model === "gemini-3.5-flash-lite") {
    return { thinking_level: "minimal" as const };
  }
  return undefined;
}

async function callGeminiJson(
  apiKey: string,
  role: LocalRoleInfo,
  message: string,
  history: ChatTurn[],
): Promise<ChatReply> {
  const ai = createGeminiClient(apiKey);
  const model = resolveModelName(process.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
  const generationConfig = buildGeminiGenerationConfig(model);
  const interaction = await ai.interactions.create({
    model,
    system_instruction: buildGeminiSystemInstruction(role),
    input: buildGeminiInput(history, message),
    store: false,
    ...(generationConfig ? { generation_config: generationConfig } : {}),
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: buildGeminiSchema(role),
    },
  });

  const content = interaction.output_text?.trim() ?? "";
  return parseModelReply(content, role, message, "Gemini");
}

async function createGeminiStreamResponse(
  apiKey: string,
  role: LocalRoleInfo,
  message: string,
  history: ChatTurn[],
  requestSignal: AbortSignal,
): Promise<Response> {
  const ai = createGeminiClient(apiKey);
  const model = resolveModelName(process.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
  const generationConfig = buildGeminiGenerationConfig(model);
  const stream = await ai.interactions.create({
    model,
    system_instruction: buildGeminiSystemInstruction(role),
    input: buildGeminiInput(history, message),
    store: false,
    stream: true,
    ...(generationConfig ? { generation_config: generationConfig } : {}),
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: buildGeminiSchema(role),
    },
  });

  const encoder = new TextEncoder();
  const sseEvent = (data: unknown) =>
    encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      let contentBuffer = "";
      let lastPartial = "";
      try {
        for await (const event of stream) {
          if (requestSignal.aborted) break;
          if (
            event.event_type === "step.delta" &&
            event.delta.type === "text" &&
            event.delta.text
          ) {
            contentBuffer += event.delta.text;
            const partial = extractPartialJsonReply(contentBuffer);
            if (partial && partial !== lastPartial) {
              lastPartial = partial;
              controller.enqueue(sseEvent({ type: "partial", text: partial }));
            }
          }
        }

        if (requestSignal.aborted) return;

        const result = parseModelReply(contentBuffer, role, message, "Gemini");
        controller.enqueue(
          sseEvent({
            type: "done",
            reply: result.reply,
            character: result.character,
          }),
        );
      } catch (error) {
        if (!requestSignal.aborted) {
          const classified = classifyThrownError(error, false, "Gemini");
          console.error(
            `[gorilai/chat] Gemini stream error [${classified.code}]: ${classified.logMessage}`,
          );
          controller.enqueue(
            sseEvent({
              type: "error",
              code: classified.code,
              error: classified.message,
            }),
          );
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "x-gorilai-source": "gemini-stream",
    },
  });
}

async function fetchOpenAI(
  apiKey: string,
  role: LocalRoleInfo,
  message: string,
  history: ChatTurn[],
  stream: boolean,
  requestSignal: AbortSignal,
): Promise<Response> {
  const baseUrl = resolveOpenAIBaseUrl(process.env.OPENAI_BASE_URL);
  const model = resolveModelName(process.env.OPENAI_MODEL, DEFAULT_OPENAI_MODEL);

  const extremeReminder = buildExtremeTraitReminder(role.personality);
  const messagesPayload: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: buildRoleSystemPrompt(role) },
    ...history,
    ...(extremeReminder
      ? [{ role: "system" as const, content: extremeReminder }]
      : []),
    { role: "user", content: message },
  ];

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: computeOpenAITemperature(role.personality),
      stream,
      response_format: { type: "json_object" },
      messages: messagesPayload,
    }),
    signal: createUpstreamSignal(requestSignal),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(
      `[gorilai/chat] OpenAI HTTP ${response.status}: ${detail.slice(0, 300)}`,
    );
    throw mapUpstreamStatusToError(response.status, "OpenAI");
  }

  return response;
}

async function callOpenAIJson(
  apiKey: string,
  role: LocalRoleInfo,
  message: string,
  history: ChatTurn[],
  requestSignal: AbortSignal,
): Promise<ChatReply> {
  const response = await fetchOpenAI(
    apiKey,
    role,
    message,
    history,
    false,
    requestSignal,
  );

  let payload: { choices?: { message?: { content?: string } }[] };
  try {
    payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
  } catch {
    throw new ChatApiError(
      502,
      "INVALID_RESPONSE",
      "پاسخ دریافتی از سرویس هوش مصنوعی قابل خواندن نبود. لطفاً دوباره تلاش کنید.",
      "Failed to parse OpenAI JSON response body",
    );
  }

  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new ChatApiError(
      502,
      "INVALID_RESPONSE",
      "سرویس هوش مصنوعی پاسخی برنگرداند. لطفاً دوباره تلاش کنید.",
      "OpenAI choices[0].message.content was empty",
    );
  }

  return parseModelReply(content, role, message, "OpenAI");
}

function createOpenAIStreamResponse(
  upstream: Response,
  role: LocalRoleInfo,
  message: string,
  requestSignal: AbortSignal,
): Response {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const sseEvent = (data: unknown) =>
    encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      const body = upstream.body;
      if (!body) {
        controller.enqueue(
          sseEvent({
            type: "error",
            code: "INVALID_RESPONSE",
            error: "جریان پاسخ از سرویس هوش مصنوعی در دسترس نبود.",
          }),
        );
        controller.close();
        return;
      }

      const reader = body.getReader();
      let sseBuffer = "";
      let contentBuffer = "";
      let lastPartial = "";
      let sawDone = false;

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split("\n");
          sseBuffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (payload === "[DONE]") {
              sawDone = true;
              continue;
            }

            let parsedChunk: {
              choices?: { delta?: { content?: string } }[];
              error?: { message?: string };
            };
            try {
              parsedChunk = JSON.parse(payload);
            } catch {
              continue;
            }

            if (parsedChunk.error) {
              throw new ChatApiError(
                502,
                "STREAM_INTERRUPTED",
                "ارتباط در میانه‌ی تولید پاسخ قطع شد. لطفاً دوباره تلاش کنید.",
                `OpenAI stream chunk reported error: ${parsedChunk.error.message ?? "unknown"}`,
              );
            }

            const delta = parsedChunk.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta.length > 0) {
              contentBuffer += delta;
              const partial = extractPartialJsonReply(contentBuffer);
              if (partial && partial !== lastPartial) {
                lastPartial = partial;
                controller.enqueue(sseEvent({ type: "partial", text: partial }));
              }
            }
          }
        }

        if (!sawDone) {
          throw new ChatApiError(
            502,
            "STREAM_INTERRUPTED",
            "جریان دریافت پاسخ پیش از تکمیل قطع شد. لطفاً دوباره تلاش کنید.",
            "OpenAI SSE stream closed before receiving [DONE] marker",
          );
        }

        const result = parseModelReply(contentBuffer, role, message, "OpenAI");
        controller.enqueue(
          sseEvent({
            type: "done",
            reply: result.reply,
            character: result.character,
          }),
        );
      } catch (error) {
        if (!requestSignal.aborted) {
          const classified = classifyThrownError(error, false, "OpenAI");
          console.error(
            `[gorilai/chat] Stream error [${classified.code}]: ${classified.logMessage}`,
          );
          controller.enqueue(
            sseEvent({
              type: "error",
              code: classified.code,
              error: classified.message,
            }),
          );
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore
        }
        controller.close();
      }
    },
  });

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "x-gorilai-source": "openai-stream",
    },
  });
}

function errorJson(err: ChatApiError): NextResponse<ChatErrorResponse> {
  return NextResponse.json(
    { error: err.message, code: err.code },
    { status: err.status },
  );
}

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch (error) {
    console.error("[gorilai/chat] Invalid JSON payload received in POST /api/chat", error);
    return errorJson(
      new ChatApiError(
        400,
        "BAD_REQUEST",
        "بدنه‌ی درخواست معتبر نیست.",
        "Invalid JSON request body",
      ),
    );
  }

  const body =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 3000) : "";

  if (!message) {
    console.warn("[gorilai/chat] Empty user message received in POST /api/chat");
    return errorJson(
      new ChatApiError(
        400,
        "BAD_REQUEST",
        "پیام نمی‌تواند خالی باشد.",
        "Empty user message",
      ),
    );
  }

  const role = toLocalRoleInfo(body.role);
  const history = sanitizeHistory(body.history);
  const wantStream = body.stream === true;

  const placeholderKeys = new Set([
    "MY_GEMINI_API_KEY",
    "MY_OPENAI_API_KEY",
    "YOUR_GEMINI_API_KEY",
    "YOUR_OPENAI_API_KEY",
    "YOUR_API_KEY",
    "GEMINI_API_KEY",
    "OPENAI_API_KEY",
  ]);
  const isUsableApiKey = (raw: string | undefined): raw is string => {
    if (!raw) return false;
    if (raw.length < 10 || /\s/.test(raw)) return false;
    if (/^[_*.-]+$/.test(raw) || /^<.*>$/.test(raw)) return false;
    return !placeholderKeys.has(raw.toUpperCase());
  };

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGemini = isUsableApiKey(geminiKey);
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const hasOpenAI = isUsableApiKey(openaiKey);

  if (!hasGemini && !hasOpenAI) {
    console.error("[gorilai/chat] Neither GEMINI_API_KEY nor OPENAI_API_KEY is configured with a valid key");
    return errorJson(
      new ChatApiError(
        503,
        "SERVICE_UNAVAILABLE",
        "اتصال به سرویس هوش مصنوعی برقرار نیست. لطفاً یک کلید معتبر GEMINI_API_KEY یا OPENAI_API_KEY در بخش Settings > Secrets قرار دهید.",
        "Missing or placeholder GEMINI_API_KEY and OPENAI_API_KEY environment variables",
      ),
    );
  }

  // Prefer Gemini (matches typing-reaction and aiRuntime) so an invalid/expired OPENAI_API_KEY never blocks chat.
  if (hasGemini && geminiKey) {
    try {
      if (wantStream) {
        return await createGeminiStreamResponse(
          geminiKey,
          role,
          message,
          history,
          request.signal,
        );
      }
      const remote = await callGeminiJson(geminiKey, role, message, history);
      return NextResponse.json(remote, {
        headers: { "x-gorilai-source": "gemini" },
      });
    } catch (error) {
      const classified = classifyThrownError(error, request.signal.aborted, "Gemini");
      if (!hasOpenAI || request.signal.aborted) {
        console.error(
          `[gorilai/chat] Request failed [${classified.code}] (HTTP ${classified.status}): ${classified.logMessage}`,
        );
        return errorJson(classified);
      }
      console.warn(
        `[gorilai/chat] Gemini failed [${classified.code}], trying OpenAI fallback`,
      );
    }
  }

  try {
    if (wantStream) {
      const upstream = await fetchOpenAI(
        openaiKey!,
        role,
        message,
        history,
        true,
        request.signal,
      );
      return createOpenAIStreamResponse(
        upstream,
        role,
        message,
        request.signal,
      );
    }

    const remote = await callOpenAIJson(
      openaiKey!,
      role,
      message,
      history,
      request.signal,
    );
    return NextResponse.json(remote, {
      headers: { "x-gorilai-source": "openai" },
    });
  } catch (error) {
    const classified = classifyThrownError(error, request.signal.aborted, "OpenAI");
    console.error(
      `[gorilai/chat] Request failed [${classified.code}] (HTTP ${classified.status}): ${classified.logMessage}`,
    );
    return errorJson(classified);
  }
}
