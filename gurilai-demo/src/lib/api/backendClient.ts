/**
 * UI-agnostic client connecting Gurilai Web UI (or any React UI)
 * to the standalone Gurilai Backend API (`services/backend`).
 */

export const BACKEND_BASE_URL = (
  process.env.NEXT_PUBLIC_BACKEND_API_URL || "/api/backend"
).replace(/\/$/, "");

export interface BackendUser {
  id: number;
  phone: string;
  name: string;
  role: "user" | "admin";
  isActive?: boolean;
}

export interface BackendWallet {
  totalQuota: number;
  usedTokens: number;
  reservedTokens: number;
  availableTokens: number;
  dailyLimit: number;
  dailyUsed: number;
  monthlyLimit: number;
  monthlyUsed: number;
  isFrozen: boolean;
}

export async function backendFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${BACKEND_BASE_URL}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    backendUnavailable?: boolean;
  };
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (HTTP ${res.status})`) as Error & {
      status?: number;
      backendUnavailable?: boolean;
    };
    err.status = res.status;
    err.backendUnavailable = Boolean(data.backendUnavailable) || res.status === 503;
    throw err;
  }
  return data;
}

export function isPreviewOtpToken(token: string | null | undefined): boolean {
  return typeof token === "string" && token.startsWith("dev_otp_");
}

export function isLocalAdminToken(token: string | null | undefined): boolean {
  return typeof token === "string" && /^admin:\d+\.[0-9a-f]{64}$/i.test(token);
}

export const authApi = {
  requestOtp: (phone: string) =>
    backendFetch<{
      ok: boolean;
      phone: string;
      mode: string;
      message: string;
      devCode?: string;
    }>("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) }),
  verifyOtp: (phone: string, code: string, name?: string) =>
    backendFetch<{ ok: boolean; token: string; user: BackendUser; wallet?: BackendWallet | null }>(
      "/auth/otp/verify",
      { method: "POST", body: JSON.stringify({ phone, code, ...(name ? { name } : {}) }) },
    ),
  getMe: (token: string) =>
    backendFetch<{ ok: boolean; user: BackendUser; wallet: BackendWallet | null }>(
      "/auth/me",
      { method: "GET" },
      token,
    ),
  logout: (token: string) =>
    backendFetch<{ ok: boolean }>("/auth/logout", { method: "POST" }, token),
  adminLogin: (passcode: string) =>
    backendFetch<{ ok: boolean; isAdmin: boolean; token: string }>(
      "/auth/admin-login",
      { method: "POST", body: JSON.stringify({ passcode }) },
    ),
  adminCredentialsLogin: (phone: string, password: string) =>
    backendFetch<{ ok: boolean; isAdmin: boolean; token: string; user: BackendUser }>(
      "/auth/admin-login",
      { method: "POST", body: JSON.stringify({ phone, password }) },
    ),
};

export interface BackendAgentPayload {
  id: string;
  name: string;
  profession: string;
  tagline: string;
  greeting: string;
  systemPrompt: string;
  outfit: string;
  accessories: string[];
  personality: {
    friendliness: number;
    humor: number;
    formality: number;
    energy: number;
    creativity: number;
    empathy: number;
  };
  allowedAnimations: string[];
  linkedCharacterId?: string | null;
  isPreset?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface BackendAgentRecord {
  id: string;
  name: string;
  profession: string;
  tagline: string;
  greeting: string;
  systemPrompt: string;
  character: {
    base: "gorilla";
    outfit: string;
    accessories: string[];
    personality: Record<string, number>;
  };
  animations: string[];
  linkedCharacterId: string | null;
  modelOverride: string | null;
  isPreset: boolean;
  isActive: boolean;
  sortOrder: number;
  createdBy: number | null;
  createdAt: number;
  updatedAt: number;
}

export const agentsApi = {
  list: (token?: string | null) =>
    backendFetch<{ ok: boolean; agents: BackendAgentRecord[] }>(
      "/agents",
      { method: "GET" },
      token,
    ),
  get: (id: string, token?: string | null) =>
    backendFetch<{ ok: boolean; agent: BackendAgentRecord }>(
      `/agents/${encodeURIComponent(id)}`,
      { method: "GET" },
      token,
    ),
  upsert: (payload: BackendAgentPayload, token: string) =>
    backendFetch<{ ok: boolean; id: string; isPreset: boolean }>(
      "/agents",
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),
  remove: (id: string, token: string) =>
    backendFetch<{ ok: boolean; id: string }>(
      `/agents/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    ),
};

export interface BackendCharacterPayload {
  id?: string;
  name: string;
  category?: "admin" | "user";
  linkedAgentId?: string | null;
  isPublic?: boolean;
  snapshot: Record<string, unknown>;
  assets?: unknown[];
  motionHistory?: unknown[];
  thumbnailDataUrl?: string | null;
}

export const charactersApi = {
  list: (token?: string | null) =>
    backendFetch<{ ok: boolean; characters: Array<Record<string, unknown>> }>(
      "/characters",
      { method: "GET" },
      token,
    ),
  get: (id: string, token?: string | null) =>
    backendFetch<{ ok: boolean; character: Record<string, unknown> }>(
      `/characters/${encodeURIComponent(id)}`,
      { method: "GET" },
      token,
    ),
  save: (payload: BackendCharacterPayload, token: string) =>
    backendFetch<{ ok: boolean; id: string; character: Record<string, unknown> }>(
      "/characters",
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),
  remove: (id: string, token: string) =>
    backendFetch<{ ok: boolean; id: string }>(
      `/characters/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    ),
};

export interface BackendConversationSummary {
  id: string;
  agent_id: string;
  agent_name: string;
  title: string;
  message_count: number;
  total_tokens: number;
  total_cost_usd: number;
  last_message_at: string | null;
  updated_at: string;
}

export interface BackendChatMessageRow {
  id: number;
  role: "user" | "assistant" | "system";
  content: string;
  emotion?: string | null;
  animation?: string | null;
  intensity?: number | null;
  created_at: string;
}

export interface BackendChatSendResponse {
  ok: boolean;
  requestId: string;
  conversationId: string;
  reply: string;
  character: {
    emotion: string;
    animation: string;
    intensity: number;
  };
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costUsd: number;
  };
  wallet: BackendWallet;
}

export const chatsApi = {
  listConversations: (token: string, agentId?: string) =>
    backendFetch<{ ok: boolean; conversations: BackendConversationSummary[] }>(
      `/chats/conversations${agentId ? `?agentId=${encodeURIComponent(agentId)}` : ""}`,
      { method: "GET" },
      token,
    ),
  getMessages: (conversationId: string, token: string) =>
    backendFetch<{ ok: boolean; messages: BackendChatMessageRow[] }>(
      `/chats/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: "GET" },
      token,
    ),
  send: (
    params: {
      conversationId?: string;
      agentId: string;
      message: string;
      requestId?: string;
    },
    token: string,
    signal?: AbortSignal,
  ) =>
    backendFetch<BackendChatSendResponse>(
      "/chats/send",
      { method: "POST", body: JSON.stringify(params), signal },
      token,
    ),
};

export interface BackendPreferences {
  themeMode: "auto" | "morning" | "noon" | "afternoon" | "night";
  islandVolume: number;
  activeAgentId: string | null;
  roomAgentIds: string[];
  studioSettings: {
    selectedModel?: string;
    tokenPricing?: {
      mode: "model_default" | "custom";
      inputPer1MTokensUsd: number;
      outputPer1MTokensUsd: number;
    };
  } | null;
}

export const preferencesApi = {
  get: (token: string) =>
    backendFetch<{ ok: boolean; preferences: BackendPreferences }>(
      "/preferences",
      { method: "GET" },
      token,
    ),
  update: (patch: Partial<BackendPreferences>, token: string) =>
    backendFetch<{ ok: boolean; preferences: BackendPreferences }>(
      "/preferences",
      { method: "PATCH", body: JSON.stringify(patch) },
      token,
    ),
};

export type UiMode = "builtin" | "static" | "external";

export interface RegisteredUi {
  id: string;
  name: string;
  url: string;
  description: string;
  enabled: boolean;
  mode?: UiMode;
  folderName?: string;
  relativePath?: string;
  entry?: string;
  version?: string;
}

export interface DiscoveredTheme {
  id: string;
  name: string;
  description: string;
  version: string;
  folderName: string;
  relativePath: string;
  entry: string;
  mode: "static" | "external";
  url: string;
  hasManifest: boolean;
  hasIndexHtml: boolean;
  isRegistered: boolean;
  isActive: boolean;
  registeredUrl: string | null;
}

export interface UiConfigResponse {
  ok: boolean;
  activeUiId: string;
  activeUi: RegisteredUi;
  availableUis: RegisteredUi[];
}

export const uiApi = {
  getConfig: () => backendFetch<UiConfigResponse>("/ui/config", { method: "GET" }),
};
