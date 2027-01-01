"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { AccessoryId, OutfitId, Profession, RoleConfig } from "../types";
import { ALL_ANIMATION_IDS, isAnimationId } from "../animation/registry";
import { ACCESSORY_META } from "../character/accessories";
import { OUTFIT_META } from "../character/outfits";
import {
  createRoleDraft,
  getProfessionMeta,
  PRESET_ROLES,
  PROFESSION_LIST,
} from "./presets";

const ROLES_STORAGE_KEY = "gorilai.roles.v1";
const ACTIVE_STORAGE_KEY = "gorilai.activeRole.v1";

const PROFESSIONS = new Set<string>(PROFESSION_LIST.map((p) => p.id));
const OUTFITS = new Set<string>(Object.keys(OUTFIT_META));
const ACCESSORIES = new Set<string>(Object.keys(ACCESSORY_META));

const LEGACY_GREETINGS = new Set<string>([
  "سلام! من دستیار پزشکی گوریلای هستم. درباره‌ی سلامتی، خواب، تغذیه یا سبک زندگی سالم بپرس؛ کنارت هستم. 🩺",
  "سلام! برای بودجه‌بندی، پس‌انداز، مدیریت هزینه و نکات مالی آماده‌ام. 📊",
  "سلام رفیق! کد، باگ یا ایده‌ی فنی داری؟ بزن بریم. 💻",
  "سلام! هر چیزی می‌خواهی یاد بگیری، قدم‌به‌قدم با هم مرور می‌کنیم. 📚",
  "سلام قهرمان! آماده‌ای امروز یک قدم بهتر از دیروز باشیم؟ 🏋️",
  "سلام. برای بررسی کلی قراردادها و مفاهیم حقوقی کنارتم؛ توجه کن که این راهنمایی جای وکیل رسمی را نمی‌گیرد. ⚖️",
  "سلام! ایده‌ی طراحی داری؟ رنگ، چیدمان یا تجربه‌ی کاربری را با هم بهترش کنیم. 🎨",
  "سلام! بیا پیام برند و کمپین بعدی‌ات را با هم بچینیم. 📣",
  "سلام! من گوریلای هستم. امروز چه کاری از دستم برمی‌آید؟ 🦍",
]);

const LEGACY_TAGLINES = new Set<string>([
  "همراه سلامتی تو",
  "نظم مالی، آرامش ذهنی",
  "باگ‌ها را با هم شکست می‌دهیم",
  "یادگیری، بدون استرس",
  "انرژی، از همین امروز",
  "دقت حقوقی، بدون پیچیدگی",
  "طراحی که کار می‌کند",
  "رشد، با پیام درست",
  "دستیار همه‌کاره‌ی تو",
]);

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
 * Rebuild a trusted role from whatever is in localStorage. This keeps old or
 * hand-edited storage from breaking the renderer and backfills new traits.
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
      fabric: typeof character.fabric === "string" && /^#[0-9a-f]{6}$/i.test(character.fabric) ? character.fabric : undefined,
      wardrobeOverride: character.wardrobeOverride === true,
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
      typeof value.greeting === "string" &&
      value.greeting.trim() &&
      !LEGACY_GREETINGS.has(value.greeting.trim())
        ? value.greeting.slice(0, 600)
        : meta.defaultGreeting,
    tagline:
      typeof value.tagline === "string" &&
      !LEGACY_TAGLINES.has(value.tagline.trim())
        ? value.tagline.slice(0, 140)
        : meta.defaultTagline,
    isPreset: Boolean(value.isPreset),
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
  let roles = PRESET_ROLES.map(cloneRole);
  let activeRoleId = roles[0]?.id ?? "";

  try {
    const storedRoles = window.localStorage.getItem(ROLES_STORAGE_KEY);
    if (storedRoles) {
      const parsed = JSON.parse(storedRoles) as unknown;
      if (Array.isArray(parsed)) {
        const clean = parsed
          .map(sanitizeStoredRole)
          .filter((role): role is RoleConfig => role !== null);
        if (clean.length > 0) roles = clean;
      }
    }

    const storedActive = window.localStorage.getItem(ACTIVE_STORAGE_KEY);
    if (storedActive && roles.some((role) => role.id === storedActive)) {
      activeRoleId = storedActive;
    } else if (roles[0]) {
      activeRoleId = roles[0].id;
    }
  } catch (error) {
    console.warn("[gorilai] could not read saved roles", error);
  }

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
  try {
    window.localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(next.roles));
    window.localStorage.setItem(ACTIVE_STORAGE_KEY, next.activeRoleId);
  } catch (error) {
    console.warn("[gorilai] could not persist roles", error);
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === ROLES_STORAGE_KEY || event.key === ACTIVE_STORAGE_KEY) {
      clientSnapshot = loadClientSnapshot();
      for (const l of listeners) l();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

interface RoleStoreValue {
  roles: RoleConfig[];
  activeRole: RoleConfig;
  activeRoleId: string;
  hydrated: boolean;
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
}

const RoleContext = createContext<RoleStoreValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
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
  }, []);

  const upsertRole = useCallback((role: RoleConfig): RoleConfig => {
    const current = getClientSnapshot();
    const nextRole = cloneRole({ ...role, updatedAt: Date.now() });
    const index = current.roles.findIndex((item) => item.id === nextRole.id);
    const nextRoles =
      index === -1
        ? [...current.roles, nextRole]
        : current.roles.map((item, i) => (i === index ? nextRole : item));

    commitSnapshot({ ...current, roles: nextRoles });
    return nextRole;
  }, []);

  const saveAndActivateRole = useCallback((role: RoleConfig): RoleConfig => {
    const current = getClientSnapshot();
    const nextRole = cloneRole({ ...role, updatedAt: Date.now() });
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
    return nextRole;
  }, []);

  const deleteRole = useCallback((id: string) => {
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
  }, []);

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
    void fetch("/api/characters", { cache: "no-store" })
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

  const value = useMemo<RoleStoreValue>(
    () => ({
      roles: snapshot.roles,
      activeRole,
      activeRoleId: snapshot.activeRoleId,
      hydrated: snapshot.hydrated,
      setActiveRole,
      upsertRole,
      saveAndActivateRole,
      linkCharacterToRole,
      deleteRole,
      resetPresets,
      createDraft: createRoleDraft,
    }),
    [
      snapshot.roles,
      snapshot.activeRoleId,
      snapshot.hydrated,
      activeRole,
      setActiveRole,
      upsertRole,
      saveAndActivateRole,
      linkCharacterToRole,
      deleteRole,
      resetPresets,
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
