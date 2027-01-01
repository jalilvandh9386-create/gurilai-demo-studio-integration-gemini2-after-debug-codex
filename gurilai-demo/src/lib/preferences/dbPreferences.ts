"use client";

import {
  isPreviewOtpToken,
  preferencesApi,
  type BackendPreferences,
} from "@/lib/api/backendClient";

type PrefListener = (prefs: BackendPreferences) => void;

const DEFAULT_PREFERENCES: BackendPreferences = {
  themeMode: "auto",
  islandVolume: 1,
  activeAgentId: null,
  roomAgentIds: [],
  studioSettings: null,
};

let activeToken: string | null = null;
let cachedPreferences: BackendPreferences = { ...DEFAULT_PREFERENCES };
const listeners = new Set<PrefListener>();

function emitPreferences() {
  for (const listener of listeners) {
    listener(cachedPreferences);
  }
}

export function subscribePreferences(listener: PrefListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCachedPreferences(): BackendPreferences {
  return cachedPreferences;
}

export async function setPreferencesAuthToken(token: string | null): Promise<void> {
  activeToken = token && !isPreviewOtpToken(token) ? token : null;
  if (!activeToken) {
    cachedPreferences = { ...DEFAULT_PREFERENCES };
    emitPreferences();
    return;
  }

  try {
    const res = await preferencesApi.get(activeToken);
    if (res.ok && res.preferences) {
      cachedPreferences = {
        themeMode: res.preferences.themeMode ?? "auto",
        islandVolume:
          typeof res.preferences.islandVolume === "number"
            ? Math.max(0, Math.min(1, res.preferences.islandVolume))
            : 1,
        activeAgentId: res.preferences.activeAgentId ?? null,
        roomAgentIds: Array.isArray(res.preferences.roomAgentIds)
          ? res.preferences.roomAgentIds
          : [],
        studioSettings: res.preferences.studioSettings ?? null,
      };
      emitPreferences();
    }
  } catch {
    // Backend unavailable (e.g. local WAMP not running): keep in-memory defaults
  }
}

export function savePreferencePatch(patch: Partial<BackendPreferences>): void {
  cachedPreferences = {
    ...cachedPreferences,
    ...patch,
    ...(patch.studioSettings !== undefined
      ? {
          studioSettings: {
            ...(cachedPreferences.studioSettings ?? {}),
            ...(patch.studioSettings ?? {}),
          },
        }
      : {}),
  };

  if (!activeToken) return;
  const tokenSnapshot = activeToken;
  void preferencesApi.update(patch, tokenSnapshot).catch(() => {
    // Keep in-memory state responsive if backend is temporarily unreachable
  });
}
