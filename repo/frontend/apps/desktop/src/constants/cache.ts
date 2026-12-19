import type {
  CacheDbGroupId,
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheSelectionKey,
  MotionCoverSource,
} from "@/types/cache/model";

export const CACHE_STATS_QUERY_KEY = ["desktop", "cache", "stats"] as const;
export const CACHE_ITEMS_QUERY_ROOT = ["desktop", "cache", "items"] as const;
export const cacheItemsQueryKey = (categoryId: CacheManagedCategoryId) =>
  [...CACHE_ITEMS_QUERY_ROOT, categoryId] as const;

export const CACHE_DB_GROUP_CATEGORIES: Record<CacheDbGroupId, readonly CacheManagedCategoryId[]> =
  {
    page: [
      "page:home",
      "page:album",
      "page:artist",
      "page:daily",
      "page:playlist",
      "page:search",
      "page:library",
      "page:other",
    ],
    playback: [
      "playback:play-url",
      "playback:online-lyric",
      "playback:automix-profile",
      "playback:other",
    ],
  };

export const CACHE_KIND_CATEGORIES: Record<CacheMediaKind, readonly CacheManagedCategoryId[]> = {
  file: ["motion-covers", "songs", "covers"],
  db: [
    ...CACHE_DB_GROUP_CATEGORIES.page,
    ...CACHE_DB_GROUP_CATEGORIES.playback,
    "motion-cover-map",
  ],
};

export const DEFAULT_CACHE_SELECTION_KEYS: readonly CacheSelectionKey[] = [
  "page:home",
  "page:album",
  "page:artist",
  "page:daily",
  "page:playlist",
  "page:search",
  "page:library",
  "page:other",
  "playback:play-url",
  "playback:online-lyric",
  "motion-covers",
  "motion-cover-map",
];

export const MOTION_COVER_SOURCE_OPTIONS = [
  "amFirst",
  "am",
  "ncm",
  "off",
] as const satisfies readonly MotionCoverSource[];

export const MOTION_COVER_LIMIT_OPTIONS = [100, 300, 500, 1024] as const;
