import { runtime } from "@/lib/runtime";
import type {
  CacheClearRequest,
  CacheMediaKind,
  CachePreferences,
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
