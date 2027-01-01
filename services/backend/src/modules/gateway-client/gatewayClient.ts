import crypto from "node:crypto";
import { config } from "../../config/env.js";

export interface GatewayChatPayload {
  requestId: string;
  userId?: number;
  agentId?: string;
  provider?: "openai" | "gemini";
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
}

export interface GatewayChatResponse {
  ok: true;
  requestId: string;
  provider: "openai" | "gemini";
  model: string;
  text: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
  };
  latencyMs: number;
}

/**
 * Signed internal client communicating exclusively with the isolated AI Gateway.
 */
export async function callAIGateway(payload: GatewayChatPayload): Promise<GatewayChatResponse> {
  const path = "/v1/chat/completions";
  const url = `${config.AI_GATEWAY_URL.replace(/\/$/, "")}${path}`;
  const rawBody = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const nonce = crypto.randomBytes(16).toString("hex");
  const bodyHash = crypto.createHash("sha256").update(rawBody, "utf8").digest("hex");
  const canonical = `${timestamp}.${nonce}.POST.${path}.${bodyHash}`;
  const signature = crypto
    .createHmac("sha256", config.AI_GATEWAY_INTERNAL_SECRET)
    .update(canonical, "utf8")
    .digest("hex");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.AI_GATEWAY_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Gateway-Timestamp": timestamp,
        "X-Gateway-Nonce": nonce,
        "X-Gateway-Signature": signature,
      },
      body: rawBody,
      signal: controller.signal,
    });
    const data = (await res.json()) as GatewayChatResponse & { error?: string; code?: string };
    if (!res.ok || !data.ok) {
      throw Object.assign(new Error(data.error || `AI Gateway returned HTTP ${res.status}`), {
        httpStatus: res.status,
        code: data.code || "GATEWAY_ERROR",
      });
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAIGatewayHealth(): Promise<{ ok: boolean; providers?: Record<string, boolean>; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  try {
    const res = await fetch(`${config.AI_GATEWAY_URL.replace(/\/$/, "")}/health`, {
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as { ok: boolean; providers?: Record<string, boolean> };
    return { ok: Boolean(data.ok), providers: data.providers };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gateway unreachable" };
  } finally {
    clearTimeout(timer);
  }
}
