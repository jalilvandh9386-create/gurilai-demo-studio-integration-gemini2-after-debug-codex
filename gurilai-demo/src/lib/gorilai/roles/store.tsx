"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { AccessoryId, OutfitId, Profession, RoleConfig } from "../types";
import { ALL_ANIMATION_IDS, isAnimationId } from "../animation/registry";
import { ACCESSORY_META } from "../character/accessories";
import { OUTFIT_META } from "../character/outfits";
import { getOwnerAuthHeaders } from "../characters/ownerToken";
import {
  agentsApi,
  isPreviewOtpToken,
  type BackendAgentRecord,
} from "@/lib/api/backendClient";
import { useSession } from "@/lib/auth/sessionStore";
import {
  getCachedPreferences,
  savePreferencePatch,
  subscribePreferences,
} from "@/lib/preferences/dbPreferences";
import {
  createRoleDraft,
  getProfessionMeta,
  PRESET_ROLES,
  PROFESSION_LIST,
} from "./presets";

const PROFESSIONS = new Set<string>(PROFESSION_LIST.map((p) => p.id));
const OUTFITS = new Set<string>(Object.keys(OUTFIT_META));
const ACCESSORIES = new Set<string>(Object.keys(ACCESSORY_META));

export function cloneRole(role: RoleConfig): RoleConfig {
  return {
    ...role,
    character: {
      ...role.character,
      accessories: [...role.character.accessories],
      personality: { ...role.character.personality },
    },
    animations: [...role.animations],
  };
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/**
 * Rebuild a trusted role from backend or preset definitions. This keeps old or
 * unexpected payloads from breaking the renderer and backfills new traits.
 */
function sanitizeStoredRole(raw: unknown): RoleConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== "string" || !value.id) return null;

  const profession: Profession =
    typeof value.profession === "string" && PROFESSIONS.has(value.profession)
      ? (value.profession as Profession)
      : "general";
  const meta = getProfessionMeta(profession);

  const character =
    value.character && typeof value.character === "object"
      ? (value.character as Record<string, unknown>)
      : {};
  const rawPersonality =
    character.personality && typeof character.personality === "object"
      ? (character.personality as Record<string, unknown>)
      : {};

  const outfit: OutfitId =
    typeof character.outfit === "string" && OUTFITS.has(character.outfit)
      ? (character.outfit as OutfitId)
      : meta.defaultOutfit;

  const accessories = Array.isArray(character.accessories)
    ? Array.from(
        new Set(
          character.accessories.filter(
            (item): item is AccessoryId =>
              typeof item === "string" && ACCESSORIES.has(item),
          ),
        ),
      )
    : [...meta.defaultAccessories];

  const animations = Array.isArray(value.animations)
    ? Array.from(
        new Set(value.animations.filter((item) => isAnimationId(item))),
      )
    : [...ALL_ANIMATION_IDS];
  if (animations.length === 0) animations.push(...ALL_ANIMATION_IDS);
  // Ensure existing browser-saved presets from earlier builds gain new reaction animations automatically
  if (value.isPreset) {
    if (!animations.includes("kiss_heart")) animations.push("kiss_heart");
    if (!animations.includes("middle_finger")) animations.push("middle_finger");
  }

  const now = Date.now();

  return {
    id: value.id,
    name:
      typeof value.name === "string" && value.name.trim()
        ? value.name.trim().slice(0, 80)
        : "نقش بدون نام",
    profession,
    systemPrompt:
      typeof value.systemPrompt === "string" && value.systemPrompt.trim()
        ? value.systemPrompt.slice(0, 6000)
        : meta.defaultPrompt,
    character: {
      base: "gorilla",
      outfit,
      accessories,
      personality: {
        friendliness: clamp01(
          rawPersonality.friendliness,
          meta.defaultPersonality.friendliness,
        ),
        humor: clamp01(rawPersonality.humor, meta.defaultPersonality.humor),
        formality: clamp01(
          rawPersonality.formality,
          meta.defaultPersonality.formality,
        ),
        energy: clamp01(rawPersonality.energy, meta.defaultPersonality.energy),
        creativity: clamp01(
          rawPersonality.creativity,
          meta.defaultPersonality.creativity,
        ),
        empathy: clamp01(
          rawPersonality.empathy,
          meta.defaultPersonality.empathy,
        ),
      },
    },
    animations,
    greeting:
      typeof value.greeting === "string" && value.greeting.trim()
        ? value.greeting.slice(0, 600)
        : meta.defaultGreeting,
    tagline:
      typeof value.tagline === "string"
        ? value.tagline.slice(0, 140)
        : meta.defaultTagline,
    isPreset: Boolean(value.isPreset),
    preferPresetAppearance: value.preferPresetAppearance === true,
    ...(typeof value.linkedCharacterId === "string" && value.linkedCharacterId.trim()
      ? { linkedCharacterId: value.linkedCharacterId.trim().slice(0, 120) }
      : {}),
    ...(value.characterCategory === "base" ||
    value.characterCategory === "admin" ||
    value.characterCategory === "user"
      ? { characterCategory: value.characterCategory }
      : {}),
    createdAt: typeof value.createdAt === "number" ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : now,
  };
}

interface StoreSnapshot {
  roles: RoleConfig[];
  activeRoleId: string;
  hydrated: boolean;
}

const SERVER_SNAPSHOT: StoreSnapshot = {
  roles: PRESET_ROLES.map(cloneRole),
  activeRoleId: PRESET_ROLES[0]?.id ?? "",
  hydrated: false,
};

let clientSnapshot: StoreSnapshot | null = null;
const listeners = new Set<() => void>();

function loadClientSnapshot(): StoreSnapshot {
  const roles = PRESET_ROLES.map(cloneRole);
  const preferredActive = getCachedPreferences().activeAgentId;
  const activeRoleId =
    preferredActive && roles.some((role) => role.id === preferredActive)
      ? preferredActive
      : (roles[0]?.id ?? "");

  return { roles, activeRoleId, hydrated: true };
}

function getClientSnapshot(): StoreSnapshot {
  if (!clientSnapshot) {
    clientSnapshot = loadClientSnapshot();
  }
  return clientSnapshot;
}

function getServerSnapshot(): StoreSnapshot {
  return SERVER_SNAPSHOT;
}

function commitSnapshot(next: StoreSnapshot) {
  clientSnapshot = next;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const unsubscribePrefs = subscribePreferences((prefs) => {
    if (!prefs.activeAgentId) return;
    const current = getClientSnapshot();
    if (
      current.activeRoleId !== prefs.activeAgentId &&
      current.roles.some((role) => role.id === prefs.activeAgentId)
    ) {
      commitSnapshot({ ...current, activeRoleId: prefs.activeAgentId });
    }
  });

  return () => {
    listeners.delete(listener);
    unsubscribePrefs();
  };
}

export function roleToBackendPayload(role: RoleConfig, isAdmin: boolean) {
  return {
    id: role.id,
    name: role.name,
    profession: role.profession,
    tagline: role.tagline,
    greeting: role.greeting,
    systemPrompt: role.systemPrompt,
    outfit: role.character.outfit,
    accessories: role.character.accessories,
    personality: role.character.personality,
    allowedAnimations: role.animations,
    linkedCharacterId: role.linkedCharacterId ?? null,
    ...(isAdmin ? { isPreset: role.isPreset !== false } : {}),
    isActive: true,
  };
}

function backendRecordToRole(record: BackendAgentRecord): RoleConfig | null {
  return sanitizeStoredRole({
    ...record,
    character: {
      base: "gorilla",
      outfit: record.character?.outfit,
      accessories: record.character?.accessories,
      personality: record.character?.personality,
    },
    isPreset: record.isPreset,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

interface RoleStoreValue {
  roles: RoleConfig[];
  activeRole: RoleConfig;
  activeRoleId: string;
  hydrated: boolean;
  backendSynced: boolean;
  syncError: string | null;
  setActiveRole: (id: string) => void;
  upsertRole: (role: RoleConfig) => RoleConfig;
  saveAndActivateRole: (role: RoleConfig) => RoleConfig;
  linkCharacterToRole: (
    roleId: string,
    characterId: string,
    category: "base" | "admin" | "user",
  ) => void;
  deleteRole: (id: string) => void;
  resetPresets: () => void;
  createDraft: () => RoleConfig;
  refreshFromBackend: (overrideToken?: string | null) => Promise<RoleConfig[]>;
}

const RoleContext = createContext<RoleStoreValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useSession();
  const isAdmin = user?.role === "admin";
  const [backendSynced, setBackendSynced] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const activeRole = useMemo(() => {
    return (
      snapshot.roles.find((role) => role.id === snapshot.activeRoleId) ??
      snapshot.roles[0] ??
      PRESET_ROLES[0]
    );
  }, [snapshot.roles, snapshot.activeRoleId]);

  const setActiveRole = useCallback((id: string) => {
    const current = getClientSnapshot();
    if (!current.roles.some((role) => role.id === id)) return;
    commitSnapshot({ ...current, activeRoleId: id });
    savePreferencePatch({ activeAgentId: id });
  }, []);

  const persistRoleToBackend = useCallback(
    async (role: RoleConfig) => {
      if (!token || isPreviewOtpToken(token)) return;
      try {
        await agentsApi.upsert(roleToBackendPayload(role, isAdmin), token);
        setBackendSynced(true);
        setSyncError(null);
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : "ذخیره دستیار در دیتابیس ناموفق بود.",
        );
      }
    },
    [token, isAdmin],
  );

  const upsertRole = useCallback(
    (role: RoleConfig): RoleConfig => {
      const current = getClientSnapshot();
      const shouldCloneForUser = Boolean(!isAdmin && role.isPreset);
      const nextId = shouldCloneForUser
        ? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : role.id;
      const nextRole = cloneRole({
        ...role,
        id: nextId,
        ...(token && !isAdmin ? { isPreset: false } : {}),
        updatedAt: Date.now(),
      });
      const index = current.roles.findIndex((item) => item.id === nextRole.id);
      const nextRoles =
        index === -1
          ? [...current.roles, nextRole]
          : current.roles.map((item, i) => (i === index ? nextRole : item));

      commitSnapshot({ ...current, roles: nextRoles });
      void persistRoleToBackend(nextRole);
      return nextRole;
    },
    [token, isAdmin, persistRoleToBackend],
  );

  const saveAndActivateRole = useCallback(
    (role: RoleConfig): RoleConfig => {
      const current = getClientSnapshot();
      const shouldCloneForUser = Boolean(!isAdmin && role.isPreset);
      const nextId = shouldCloneForUser
        ? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : role.id;
      const nextRole = cloneRole({
        ...role,
        id: nextId,
        ...(token && !isAdmin ? { isPreset: false } : {}),
        updatedAt: Date.now(),
      });
      const index = current.roles.findIndex((item) => item.id === nextRole.id);
      const nextRoles =
        index === -1
          ? [...current.roles, nextRole]
          : current.roles.map((item, i) => (i === index ? nextRole : item));

      commitSnapshot({
        roles: nextRoles,
        activeRoleId: nextRole.id,
        hydrated: true,
      });
      savePreferencePatch({ activeAgentId: nextRole.id });
      void persistRoleToBackend(nextRole);
      return nextRole;
    },
    [token, isAdmin, persistRoleToBackend],
  );

  const deleteRole = useCallback(
    (id: string) => {
      const current = getClientSnapshot();
      if (current.roles.length <= 1) return;
      const nextRoles = current.roles.filter((role) => role.id !== id);
      const nextActiveId =
        current.activeRoleId === id
          ? (nextRoles[0]?.id ?? "")
          : current.activeRoleId;
      commitSnapshot({
        roles: nextRoles,
        activeRoleId: nextActiveId,
        hydrated: true,
      });
      if (token && !isPreviewOtpToken(token)) {
        void agentsApi.remove(id, token).catch((err) => {
          setSyncError(
            err instanceof Error ? err.message : "حذف دستیار از دیتابیس ناموفق بود.",
          );
        });
      }
    },
    [token],
  );

  const resetPresets = useCallback(() => {
    const presets = PRESET_ROLES.map(cloneRole);
    commitSnapshot({
      roles: presets,
      activeRoleId: presets[0]?.id ?? "",
      hydrated: true,
    });
  }, []);

  const linkCharacterToRole = useCallback(
    (roleId: string, characterId: string, category: "base" | "admin" | "user") => {
      const current = getClientSnapshot();
      const nextRoles = current.roles.map((item) =>
        item.id === roleId
          ? cloneRole({
              ...item,
              linkedCharacterId: characterId,
              preferPresetAppearance: false,
              characterCategory: category,
              updatedAt: Date.now(),
            })
          : item,
      );
      commitSnapshot({ ...current, roles: nextRoles });
    },
    [],
  );

  // Sync saved character links from the unified server store on client load
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/characters", {
      cache: "no-store",
      headers: getOwnerAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { characters?: Array<{ id: string; linkedRoleId?: string; category?: "base" | "admin" | "user"; updatedAt?: number }> } | null) => {
        if (cancelled || !data || !Array.isArray(data.characters)) return;
        const linkMap = new Map<string, { id: string; category: "base" | "admin" | "user"; updatedAt: number }>();
        for (const ch of data.characters) {
          if (!ch.linkedRoleId || !ch.id) continue;
          const prev = linkMap.get(ch.linkedRoleId);
          const ts = Number(ch.updatedAt ?? 0);
          if (!prev || ts >= prev.updatedAt) {
            linkMap.set(ch.linkedRoleId, {
              id: ch.id,
              category: ch.category === "admin" || ch.category === "user" ? ch.category : "base",
              updatedAt: ts,
            });
          }
        }
        if (linkMap.size === 0) return;
        const current = getClientSnapshot();
        let changed = false;
        const nextRoles = current.roles.map((role) => {
          const match = linkMap.get(role.id);
          if (!match) return role;
          if (role.linkedCharacterId === match.id && role.characterCategory === match.category) {
            return role;
          }
          changed = true;
          return cloneRole({
            ...role,
            linkedCharacterId: match.id,
            characterCategory: match.category,
            updatedAt: Math.max(role.updatedAt, match.updatedAt || Date.now()),
          });
        });
        if (changed) {
          commitSnapshot({ ...current, roles: nextRoles });
        }
      })
      .catch(() => {
        // Non-fatal: role store keeps existing state
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshFromBackend = useCallback(
    async (overrideToken?: string | null): Promise<RoleConfig[]> => {
      const effectiveToken = overrideToken !== undefined ? overrideToken : token;
      if (isPreviewOtpToken(effectiveToken)) return getClientSnapshot().roles;
      try {
        const res = await agentsApi.list(effectiveToken);
        if (!res.ok || !Array.isArray(res.agents)) return getClientSnapshot().roles;
        const clean = res.agents
          .map(backendRecordToRole)
          .filter((r): r is RoleConfig => r !== null);
        if (clean.length === 0) return getClientSnapshot().roles;
        const current = getClientSnapshot();
        const nextActive = clean.some((r) => r.id === current.activeRoleId)
          ? current.activeRoleId
          : clean[0].id;
        commitSnapshot({
          roles: clean,
          activeRoleId: nextActive,
          hydrated: true,
        });
        setBackendSynced(true);
        setSyncError(null);
        return clean;
      } catch {
        setBackendSynced(false);
        return getClientSnapshot().roles;
      }
    },
    [token],
  );

  // Sync preset + user custom agents from standalone MariaDB backend when available
  useEffect(() => {
    if (isPreviewOtpToken(token)) return;
    let cancelled = false;
    void agentsApi
      .list(token)
      .then((res) => {
        if (cancelled || !res.ok || !Array.isArray(res.agents)) return;
        const clean = res.agents
          .map(backendRecordToRole)
          .filter((r): r is RoleConfig => r !== null);
        if (clean.length === 0) return;
        const current = getClientSnapshot();
        const nextActive = clean.some((r) => r.id === current.activeRoleId)
          ? current.activeRoleId
          : clean[0].id;
        commitSnapshot({
          roles: clean,
          activeRoleId: nextActive,
          hydrated: true,
        });
        setBackendSynced(true);
        setSyncError(null);
      })
      .catch(() => {
        // Standalone backend unavailable (e.g. cloud preview): stay on local roles cleanly
        if (!cancelled) setBackendSynced(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const value = useMemo<RoleStoreValue>(
    () => ({
      roles: snapshot.roles,
      activeRole,
      activeRoleId: snapshot.activeRoleId,
      hydrated: snapshot.hydrated,
      backendSynced,
      syncError,
      setActiveRole,
      upsertRole,
      saveAndActivateRole,
      linkCharacterToRole,
      deleteRole,
      resetPresets,
      createDraft: createRoleDraft,
      refreshFromBackend,
    }),
    [
      snapshot.roles,
      snapshot.activeRoleId,
      snapshot.hydrated,
      backendSynced,
      syncError,
      activeRole,
      setActiveRole,
      upsertRole,
      saveAndActivateRole,
      linkCharacterToRole,
      deleteRole,
      resetPresets,
      refreshFromBackend,
    ],
  );

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRoles(): RoleStoreValue {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error("useRoles must be used inside <RoleProvider>");
  }
  return context;
}
