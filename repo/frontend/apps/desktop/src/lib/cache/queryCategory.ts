import type { PageCacheCategory } from "@shared/contract/cache";

export const TQ_CACHE_KEY_PREFIX = "tq:";
export const LEGACY_QUERY_CACHE_KEY = "tanstack-query";

const KNOWN_PROVIDERS = new Set(["netease", "qq"]);

/**
 * Maps a persisted TanStack Query key into a user-facing page cache category.
 */
export function classifyPageQueryKey(queryKey: readonly unknown[]): PageCacheCategory {
  if (!queryKey.length) return "other";
  const hasProviderPrefix = typeof queryKey[0] === "string" && KNOWN_PROVIDERS.has(queryKey[0]);
  const start = hasProviderPrefix ? 1 : 0;
  const domain = queryKey[start];

  if (domain === "home") return "home";
  if (domain === "album") return "album";
  if (domain === "artist") return "artist";
  if (domain === "search") return "search";
  if (domain === "library") return "library";
  if (domain === "playlist") {
    if (queryKey[start + 1] === "content" && queryKey[start + 2] === "daily") {
      return "daily";
    }
    return "playlist";
  }
  return "other";
}

export function extractQueryKeyPartsFromCacheKey(cacheKey: string): readonly unknown[] | null {
  if (!cacheKey.startsWith(TQ_CACHE_KEY_PREFIX)) return null;
  const raw = cacheKey.slice(TQ_CACHE_KEY_PREFIX.length);
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
