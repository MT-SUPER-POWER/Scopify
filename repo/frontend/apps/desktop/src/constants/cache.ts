import type {
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheSelectionKey,
  MotionCoverSource,
} from "@/types/cache/model";

export const CACHE_STATS_QUERY_KEY = ["desktop", "cache", "stats"] as const;

export const CACHE_KIND_CATEGORIES: Record<CacheMediaKind, readonly CacheManagedCategoryId[]> = {
  file: ["motion-covers", "songs", "covers"],
  db: [
    "page:album",
    "page:artist",
    "page:daily",
    "page:playlist",
    "page:search",
    "page:other",
    "playback:play-url",
    "playback:online-lyric",
    "playback:other",
    "motion-cover-map",
  ],
};

export const DEFAULT_CACHE_SELECTION_KEYS: readonly CacheSelectionKey[] = [
  "page:album",
  "page:artist",
  "page:daily",
  "page:playlist",
  "page:search",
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
