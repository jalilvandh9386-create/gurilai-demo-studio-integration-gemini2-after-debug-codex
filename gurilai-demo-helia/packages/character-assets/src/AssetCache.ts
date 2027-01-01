import type { AssetCategory, CachedAssetEntry } from '@gurilai/shared-types';

export class AssetCache {
  private entries = new Map<string, CachedAssetEntry>();
  private maxEntries: number;

  constructor(maxEntries = 0) {
    this.maxEntries = maxEntries;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem('gurilai_asset_cache_v1');
      } catch {
        // Ignore storage errors
      }
    }
  }

  public static buildKey(category: AssetCategory, descriptor: string, colorHint = ''): string {
    const norm = `${category}:${descriptor.trim().toLowerCase()}:${colorHint.trim().toLowerCase()}`;
    return norm.replace(/\s+/g, '_');
  }

  public get(cacheKey: string): CachedAssetEntry | undefined {
    if (this.maxEntries <= 0) return undefined;
    const found = this.entries.get(cacheKey);
    if (!found) return undefined;
    // Refresh insertion order for LRU
    this.entries.delete(cacheKey);
    this.entries.set(cacheKey, found);
    return found;
  }

  public set(entry: CachedAssetEntry): void {
    if (this.maxEntries <= 0) return;
    if (this.entries.has(entry.cacheKey)) {
      this.entries.delete(entry.cacheKey);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(entry.cacheKey, entry);
  }

  public has(cacheKey: string): boolean {
    if (this.maxEntries <= 0) return false;
    return this.entries.has(cacheKey);
  }

  public listByCategory(category?: AssetCategory): CachedAssetEntry[] {
    const all = Array.from(this.entries.values()).reverse();
    return category ? all.filter((e) => e.category === category) : all;
  }

  public remove(id: string): boolean {
    for (const [k, v] of this.entries.entries()) {
      if (v.id === id || k === id) {
        this.entries.delete(k);
        return true;
      }
    }
    return false;
  }

  public clear(): void {
    this.entries.clear();
  }

  public size(): number {
    return this.entries.size;
  }
}
