import type {
  CacheManagedCategoryId,
  ClearDesktopCacheRequest,
  DesktopCacheStats,
  DesktopHostConfig,
} from "@shared/contract";

export type {
  CacheCategory,
  CacheDeleteItemRequest,
  CacheFileBucket,
  CacheInspectItem,
  CacheListItemsRequest,
  CacheListItemsResult,
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheRegistryEntryStat,
  CacheRevealItemRequest,
  CacheScope,
  MotionCoverSource,
  PageCacheCategory,
  PlaybackCacheCategory,
  SwitchCacheRootResult,
} from "@shared/contract";

export type CacheDbGroupId = "page" | "playback";
export type CacheStats = DesktopCacheStats;
export type CacheClearRequest = ClearDesktopCacheRequest;
export type CacheSelectionKey = CacheManagedCategoryId;

export interface CacheScopePreferences {
  enabled: boolean;
  maxSizeMB: number;
}

export interface PageCachePreferences extends CacheScopePreferences {
  searchTtlMinutes: number;
  ttlMinutes: number;
}

export interface PlaybackCachePreferences extends CacheScopePreferences {
  lyricTtlMinutes: number;
  maxEntries: number;
  urlTtlMinutes: number;
}

export interface CachePreferences {
  page: PageCachePreferences;
  playback: PlaybackCachePreferences;
  motionCover: DesktopHostConfig["cache"]["motionCover"];
}

export interface CacheSelectionSummary {
  entryCount: number;
  sizeBytes: number;
}

export interface CacheClearResult extends CacheSelectionSummary {
  failedCategories: CacheManagedCategoryId[];
}
