export type CacheMediaKind = "db" | "file";
export type CacheFileBucket = "motion-covers" | "songs" | "covers";
export type CacheScope = "page" | "playback";

export type PageCacheCategory =
  "home" | "album" | "artist" | "daily" | "playlist" | "search" | "library" | "other";
export type PlaybackCacheCategory = "play-url" | "online-lyric" | "automix-profile" | "other";
export type CacheCategory = PageCacheCategory | PlaybackCacheCategory;

export type CacheManagedCategoryId =
  | `page:${PageCacheCategory}`
  | `playback:${PlaybackCacheCategory}`
  | "motion-cover-map"
  | CacheFileBucket;

export interface CacheCategoryStats {
  category: CacheCategory;
  entryCount: number;
  sizeBytes: number;
}

export interface CacheScopeStats {
  categories: CacheCategoryStats[];
  dir: string;
  enabled: boolean;
  entryCount: number;
  maxSizeMB: number;
  scope: CacheScope;
  sizeBytes: number;
}

export interface CacheRegistryEntryStat {
  id: CacheManagedCategoryId;
  kind: CacheMediaKind;
  entryCount: number;
  sizeBytes: number;
  location: string;
  scope?: CacheScope;
  category?: CacheCategory;
  bucket?: CacheFileBucket;
}

export interface CacheKindSummary {
  entryCount: number;
  sizeBytes: number;
}

export interface DesktopCacheStats {
  rootDir: string;
  entries: CacheRegistryEntryStat[];
  byKind: Record<CacheMediaKind, CacheKindSummary>;
  page: CacheScopeStats;
  playback: CacheScopeStats;
}

export type ClearDesktopCacheRequest =
  | { categories: CacheCategory[]; scope: CacheScope }
  | { categories: CacheManagedCategoryId[] }
  | { kind: CacheMediaKind };

export interface CacheStaleLookupResult<T = unknown> {
  value: T;
  fresh: boolean;
  expiresAt: number;
}

export interface SwitchCacheRootResult {
  ok: boolean;
  dir: string;
  reason?: "canceled" | "notEmpty" | "unsafe";
}

export interface CacheInspectItem {
  key: string;
  sizeBytes: number;
  createdAt: number;
  lastAccessedAt?: number;
  expiresAt?: number;
  expired?: boolean;
  meta?: string;
  revealable?: boolean;
}

export interface CacheListItemsRequest {
  categoryId: CacheManagedCategoryId;
  offset?: number;
  limit?: number;
}

export interface CacheListItemsResult {
  categoryId: CacheManagedCategoryId;
  items: CacheInspectItem[];
  totalCount: number;
  hasMore: boolean;
}

export interface CacheDeleteItemRequest {
  categoryId: CacheManagedCategoryId;
  key: string;
}

export interface CacheRevealItemRequest {
  categoryId: CacheFileBucket;
  key: string;
}

export interface CacheScopedPrefixEntry<T = unknown> {
  key: string;
  value: T;
}

export interface CacheSyncPrefixEntry {
  key: string;
  value: unknown;
  ttlMs: number;
  category?: CacheCategory;
}
