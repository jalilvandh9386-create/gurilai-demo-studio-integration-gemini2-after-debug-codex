import type { AssetCategory, CachedAssetEntry } from '@gurilai/shared-types';

export class AssetCache {
  constructor(_maxEntries = 0) {
    // Browser localStorage cache disabled; assets persist server-side only
  }

  public static buildKey(category: AssetCategory, descriptor: string, colorHint = ''): string {
    const norm = `${category}:${descriptor.trim().toLowerCase()}:${colorHint.trim().toLowerCase()}`;
    return norm.replace(/\s+/g, '_');
  }

  public get(_cacheKey: string): CachedAssetEntry | undefined {
    return undefined;
  }

  public set(_entry: CachedAssetEntry): void {
    // Caching layer disabled: assets always generate live
  }

  public has(_cacheKey: string): boolean {
    return false;
  }

  public listByCategory(_category?: AssetCategory): CachedAssetEntry[] {
    return [];
  }

  public remove(_id: string): boolean {
    return false;
  }

  public clear(): void {
    // No-op
  }

  public size(): number {
    return 0;
  }
}
