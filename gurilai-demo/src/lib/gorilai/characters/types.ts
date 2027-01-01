import type { SavedCharacterStatePayload, WorkspaceAssetRecord } from "@gurilai/shared-types";
import type { Personality } from "../types";

export type CharacterCategory = "base" | "admin" | "user";

export interface CharacterVersionEntry {
  version: number;
  prompt?: string;
  note?: string;
  character: SavedCharacterStatePayload;
  assets: WorkspaceAssetRecord[];
  motionHistory: unknown[];
  thumbnailDataUrl?: string;
  createdAt: number;
}

export interface UnifiedCharacterRecord {
  id: string;
  name: string;
  category: CharacterCategory;
  baseRef: string;
  linkedRoleId?: string;
  ownerId: string;
  isPublic: boolean;
  version: number;
  versionHistory: CharacterVersionEntry[];
  character: SavedCharacterStatePayload;
  assets: WorkspaceAssetRecord[];
  motionHistory: unknown[];
  personality?: Personality;
  prompt?: string;
  thumbnailDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface UnifiedCharacterSummary {
  id: string;
  name: string;
  category: CharacterCategory;
  baseRef: string;
  linkedRoleId?: string;
  ownerId: string;
  isPublic: boolean;
  version: number;
  versionCount: number;
  prompt?: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
  role: string;
  expression: string;
  outfitName?: string;
  sceneName?: string;
  objectCount: number;
  accessoryCount: number;
  motionSummary?: string;
}

export const BASE_GORILLA_ID = "base-gorilla";
export const BASE_GORILLA_REF = "gurilai-base-v1";
