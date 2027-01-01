import type { RowDataPacket } from "mysql2/promise";
import { pool } from "./pool.js";

const CACHE_TTL_MS = 15_000;
let cachedSettings: Map<string, string> | null = null;
let cachedAt = 0;

export function invalidateSettingsCache(): void {
  cachedSettings = null;
  cachedAt = 0;
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedSettings && now - cachedAt < CACHE_TTL_MS) {
    return Object.fromEntries(cachedSettings.entries());
  }
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT setting_key, setting_value FROM system_settings`,
  );
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(String(row.setting_key), String(row.setting_value));
  }
  cachedSettings = map;
  cachedAt = now;
  return Object.fromEntries(map.entries());
}

export async function getSettingString(key: string, fallback: string): Promise<string> {
  const all = await getAllSettings();
  return all[key] ?? fallback;
}

export async function getSettingNumber(key: string, fallback: number): Promise<number> {
  const raw = await getSettingString(key, String(fallback));
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

export async function getSettingBoolean(key: string, fallback: boolean): Promise<boolean> {
  const raw = await getSettingString(key, String(fallback));
  return raw.toLowerCase() === "true" || raw === "1";
}
