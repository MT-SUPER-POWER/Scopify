import { runtime } from "@/lib/runtime";
import type {
  CacheClearRequest,
  CacheDeleteItemRequest,
  CacheListItemsRequest,
  CacheListItemsResult,
  CacheMediaKind,
  CachePreferences,
  CacheRevealItemRequest,
  CacheStats,
  SwitchCacheRootResult,
} from "@/types/cache/model";

/**
 * The UI only needs cache-management intents. Keeping this façade separate from
 * the runtime adapter prevents settings components from depending on Electron.
 */
export function getCacheStats(): Promise<CacheStats> {
  return runtime.cache.statsAll();
}

export function clearCache(request: CacheClearRequest): Promise<CacheStats> {
  return runtime.cache.clearSelected(request);
}

export function clearCacheByKind(kind: CacheMediaKind): Promise<CacheStats> {
  return runtime.cache.clearByKind(kind);
}

export function listCacheItems(
  request: CacheListItemsRequest,
): Promise<CacheListItemsResult | null> {
  return runtime.cache.listItems(request);
}

export function deleteCacheItem(request: CacheDeleteItemRequest): Promise<CacheStats | null> {
  return runtime.cache.deleteItem(request);
}

export function revealCacheItem(request: CacheRevealItemRequest): Promise<boolean> {
  return runtime.cache.revealItem(request);
}

export function pickCacheDirectory(): Promise<SwitchCacheRootResult | null> {
  return runtime.cache.pickDirectory();
}

export function resetCacheDirectory(): Promise<SwitchCacheRootResult> {
  return runtime.cache.resetDirectory();
}

export function openCacheDirectory(): Promise<boolean> {
  return runtime.cache.openDirectory();
}

export function getCachePreferences(): Promise<CachePreferences> {
  return runtime.cache.getPreferences();
}

export function saveCachePreferences(preferences: CachePreferences): Promise<CachePreferences> {
  return runtime.cache.savePreferences(preferences);
}
