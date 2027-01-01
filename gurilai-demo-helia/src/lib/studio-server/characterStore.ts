import fs from "fs";
import path from "path";
import {
  BASE_GORILLA_ID,
  BASE_GORILLA_REF,
  type CharacterCategory,
  type CharacterVersionEntry,
  type UnifiedCharacterRecord,
  type UnifiedCharacterSummary,
} from "@/lib/gorilai/characters/types";
import { createBaseGorillaSnapshot } from "@/lib/gorilai/characters/engineAdapter";

const DATA_DIR = path.resolve(process.cwd(), "data");
const CHARACTERS_FILE = path.resolve(DATA_DIR, "characters.json");
const MAX_VERSION_HISTORY = 12;

function ensureSafeFilePath(target: string): string {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid storage path.");
  }
  return resolved;
}

export function buildBaseGorillaRecord(): UnifiedCharacterRecord {
  const now = 1_735_689_600_000;
  const snapshot = createBaseGorillaSnapshot();
  return {
    id: BASE_GORILLA_ID,
    name: "Gurilai Base Gorilla",
    category: "base",
    baseRef: BASE_GORILLA_REF,
    ownerId: "system",
    isPublic: true,
    version: 1,
    versionHistory: [],
    character: snapshot,
    assets: [],
    motionHistory: [],
    prompt: "Original unmodified base gorilla rig from Gurilai Studio.",
    createdAt: now,
    updatedAt: now,
  };
}

export function readAllCharactersFromDisk(): UnifiedCharacterRecord[] {
  const filePath = ensureSafeFilePath(CHARACTERS_FILE);
  let records: UnifiedCharacterRecord[] = [];
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        records = parsed as UnifiedCharacterRecord[];
      }
    }
  }

  // Always guarantee the canonical base gorilla exists
  if (!records.some((r) => r.id === BASE_GORILLA_ID)) {
    records.unshift(buildBaseGorillaRecord());
  }

  return records;
}

export function writeAllCharactersToDisk(records: UnifiedCharacterRecord[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const filePath = ensureSafeFilePath(CHARACTERS_FILE);
  const tmpFile = ensureSafeFilePath(
    path.resolve(DATA_DIR, `characters.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`),
  );
  fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), "utf8");
  fs.renameSync(tmpFile, filePath);
}

export function toCharacterSummary(entry: UnifiedCharacterRecord): UnifiedCharacterSummary {
  const ch = entry.character;
  return {
    id: entry.id,
    name: entry.name,
    category: entry.category,
    baseRef: entry.baseRef || BASE_GORILLA_REF,
    linkedRoleId: entry.linkedRoleId,
    ownerId: entry.ownerId,
    isPublic: Boolean(entry.isPublic),
    version: Number(entry.version || 1),
    versionCount: Array.isArray(entry.versionHistory) ? entry.versionHistory.length : 0,
    prompt: entry.prompt,
    createdAt: Number(entry.createdAt || Date.now()),
    updatedAt: Number(entry.updatedAt || Date.now()),
    thumbnailDataUrl: entry.thumbnailDataUrl,
    role: String(ch?.role ?? "default"),
    expression: String(ch?.expression ?? "happy"),
    outfitName: ch?.outfit?.name,
    sceneName: ch?.scene?.name,
    objectCount: Array.isArray(ch?.objects) ? ch.objects.length : 0,
    accessoryCount: Array.isArray(ch?.accessories) ? ch.accessories.length : 0,
    motionSummary:
      ch?.activeMotionPlan?.summary?.trim() ||
      (ch?.activeActionLabel && ch.activeActionLabel !== "Natural Idle"
        ? ch.activeActionLabel
        : undefined),
  };
}

export function sanitizeCharacterId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleaned || cleaned.length > 120) {
    throw new Error("Invalid character ID.");
  }
  return cleaned;
}

export function canReadCharacter(
  entry: UnifiedCharacterRecord,
  isAdmin: boolean,
  ownerId: string | null,
): boolean {
  if (entry.category === "base" || entry.category === "admin" || entry.isPublic) return true;
  if (isAdmin) return true;
  return Boolean(ownerId && entry.ownerId === ownerId);
}

export function canWriteCharacter(
  entry: UnifiedCharacterRecord,
  isAdmin: boolean,
  ownerId: string | null,
): boolean {
  if (entry.category === "base") return false; // Base gorilla is immutable
  if (entry.category === "admin") return isAdmin;
  if (isAdmin) return true;
  return Boolean(ownerId && entry.ownerId === ownerId);
}

export function appendVersionEntry(
  existing: UnifiedCharacterRecord,
  note?: string,
): CharacterVersionEntry[] {
  const prevHistory = Array.isArray(existing.versionHistory) ? existing.versionHistory : [];
  const snapshot: CharacterVersionEntry = {
    version: existing.version || 1,
    prompt: existing.prompt,
    note: note || `Version ${existing.version || 1}`,
    character: existing.character,
    assets: existing.assets ?? [],
    motionHistory: existing.motionHistory ?? [],
    thumbnailDataUrl: existing.thumbnailDataUrl,
    createdAt: existing.updatedAt || Date.now(),
  };
  return [snapshot, ...prevHistory].slice(0, MAX_VERSION_HISTORY);
}

export function resolveCategoryForSave(
  requestedCategory: CharacterCategory | undefined,
  isAdmin: boolean,
): CharacterCategory {
  if (requestedCategory === "admin" && isAdmin) return "admin";
  if (requestedCategory === "base") return isAdmin ? "admin" : "user";
  return requestedCategory === "user" ? "user" : isAdmin ? "admin" : "user";
}
