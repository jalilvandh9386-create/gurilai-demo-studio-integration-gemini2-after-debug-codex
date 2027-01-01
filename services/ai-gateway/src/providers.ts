import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { config } from "./config.js";
import { approximateTokens, estimateCostUsd } from "./pricing.js";

export type ProviderName = "openai" | "gemini";

export interface GatewayMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionInput {
  provider: ProviderName;
  model: string;
  messages: GatewayMessage[];
  temperature: number;
  maxOutputTokens: number;
  jsonMode?: boolean;
  signal: AbortSignal;
}

export interface ChatCompletionResult {
  provider: ProviderName;
  model: string;
  text: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
}

let openaiClient: OpenAI | null = null;
let geminiClient: GoogleGenAI | null = null;

function getOpenAI(): OpenAI {
  if (!config.hasOpenAI) {
    throw Object.assign(new Error("OpenAI provider is not configured on AI Gateway."), {
      httpStatus: 503,
      code: "PROVIDER_UNAVAILABLE",
    });
  }
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: config.OPENAI_API_KEY,
      baseURL: config.OPENAI_BASE_URL,
      timeout: config.AI_UPSTREAM_TIMEOUT_MS,
      maxRetries: 1,
    });
  }
  return openaiClient;
}

function getGemini(): GoogleGenAI {
  if (!config.hasGemini) {
    throw Object.assign(new Error("Gemini provider is not configured on AI Gateway."), {
      httpStatus: 503,
      code: "PROVIDER_UNAVAILABLE",
    });
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
  }
  return geminiClient;
}

export function resolveProviderForModel(model: string, requested?: ProviderName): ProviderName {
  const isGeminiModel = /^gemini-/i.test(model);
  if (requested && (requested === "gemini") !== isGeminiModel) {
    throw Object.assign(
      new Error(`Model "${model}" does not belong to provider "${requested}".`),
      { httpStatus: 400, code: "PROVIDER_MODEL_MISMATCH" },
    );
  }
  return isGeminiModel ? "gemini" : "openai";
}

export async function runChatCompletion(input: ChatCompletionInput): Promise<ChatCompletionResult> {
  const safeMaxTokens = Math.min(input.maxOutputTokens, config.AI_MAX_OUTPUT_TOKENS);
  const inputTextSize = input.messages.map((m) => m.content).join("\n");

  if (input.provider === "openai") {
    const client = getOpenAI();
    const completion = await client.chat.completions.create(
      {
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        max_tokens: safeMaxTokens,
        ...(input.jsonMode ? { response_format: { type: "json_object" } } : {}),
      },
      { signal: input.signal },
    );

    const text = completion.choices[0]?.message?.content ?? "";
    const promptTokens = completion.usage?.prompt_tokens ?? approximateTokens(inputTextSize);
    const completionTokens = completion.usage?.completion_tokens ?? approximateTokens(text);
    const totalTokens = completion.usage?.total_tokens ?? promptTokens + completionTokens;

    return {
      provider: "openai",
      model: input.model,
      text,
      promptTokens,
      completionTokens,
      totalTokens,
      costUsd: estimateCostUsd(input.model, promptTokens, completionTokens),
    };
  }

  // Gemini adapter
  const client = getGemini();
  const systemParts = input.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const conversation = input.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const response = await client.models.generateContent({
    model: input.model,
    contents: conversation,
    config: {
      temperature: input.temperature,
      maxOutputTokens: safeMaxTokens,
      ...(systemParts ? { systemInstruction: systemParts } : {}),
      ...(input.jsonMode ? { responseMimeType: "application/json" } : {}),
      abortSignal: input.signal,
    },
  });

  const text = response.text ?? "";
  const usage = response.usageMetadata;
  const promptTokens = usage?.promptTokenCount ?? approximateTokens(inputTextSize);
  const completionTokens = usage?.candidatesTokenCount ?? approximateTokens(text);
  const totalTokens = usage?.totalTokenCount ?? promptTokens + completionTokens;

  return {
    provider: "gemini",
    model: input.model,
    text,
    promptTokens,
    completionTokens,
    totalTokens,
    costUsd: estimateCostUsd(input.model, promptTokens, completionTokens),
  };
}
