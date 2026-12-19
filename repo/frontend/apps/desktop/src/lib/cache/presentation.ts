import { AUTOMIX_PROFILE_KEY_PREFIX } from "@/constants/automix";
import {
  extractQueryKeyPartsFromCacheKey,
  LEGACY_QUERY_CACHE_KEY,
} from "@/lib/cache/queryCategory";
import type { CacheDbGroupId, CacheInspectItem, CacheManagedCategoryId } from "@/types/cache/model";
import type { TranslateFn } from "@/types/i18n/model";

export interface CacheItemPresentation {
  title: string;
  subtitle: string;
  badges: string[];
}

export function getCacheDbGroupLabels(t: TranslateFn): Record<CacheDbGroupId, string> {
  return {
    page: t("settings.cache.group.page.title"),
    playback: t("settings.cache.group.playback.title"),
  };
}

export function getCacheCategoryLabels(t: TranslateFn): Record<CacheManagedCategoryId, string> {
  return {
    "page:home": t("settings.cache.category.page:home"),
    "page:album": t("settings.cache.category.page:album"),
    "page:artist": t("settings.cache.category.page:artist"),
    "page:daily": t("settings.cache.category.page:daily"),
    "page:playlist": t("settings.cache.category.page:playlist"),
    "page:search": t("settings.cache.category.page:search"),
    "page:library": t("settings.cache.category.page:library"),
    "page:other": t("settings.cache.category.page:other"),
    "playback:play-url": t("settings.cache.category.playback:play-url"),
    "playback:online-lyric": t("settings.cache.category.playback:online-lyric"),
    "playback:automix-profile": t("settings.cache.category.playback:automix-profile"),
    "playback:other": t("settings.cache.category.playback:other"),
    "motion-cover-map": t("settings.cache.category.motion-cover-map"),
    "motion-covers": t("settings.cache.category.motion-covers"),
    songs: t("settings.cache.category.songs"),
    covers: t("settings.cache.category.covers"),
  };
}

function formatQueryKeyTitle(parts: readonly unknown[], t: TranslateFn): string {
  const tokens = parts
    .filter((part) => part !== null && part !== undefined && part !== "")
    .map((part) => String(part));
  if (!tokens.length) return t("settings.cache.items.label.queryFallback");
  return tokens.join(" · ");
}

export function formatCacheItemPresentation(
  categoryId: CacheManagedCategoryId,
  item: CacheInspectItem,
  t: TranslateFn,
): CacheItemPresentation {
  const badges: string[] = [];
  if (item.expired) badges.push(t("settings.cache.items.expired"));

  if (categoryId === "motion-cover-map") {
    if (item.meta === "missed") {
      badges.push(t("settings.cache.items.missed"));
    } else if (item.meta?.startsWith("matched:")) {
      badges.push(
        t("settings.cache.items.matchedStore", { store: item.meta.slice("matched:".length) }),
      );
    } else if (item.meta === "matched") {
      badges.push(t("settings.cache.items.matched"));
    }
    if (item.key.startsWith("album:")) {
      const name = item.key.slice("album:".length).replace(/\|/g, " · ");
      return {
        title: t("settings.cache.items.label.albumMap", { name }),
        subtitle: item.key,
        badges,
      };
    }
    if (item.key.startsWith("collection:")) {
      return {
        title: t("settings.cache.items.label.collectionMap", {
          id: item.key.slice("collection:".length),
        }),
        subtitle: item.key,
        badges,
      };
    }
    return { title: t("settings.cache.items.label.trackMap"), subtitle: item.key, badges };
  }

  if (item.meta) badges.push(item.meta);

  if (item.key === LEGACY_QUERY_CACHE_KEY) {
    return {
      title: t("settings.cache.items.label.legacyQuery"),
      subtitle: item.key,
      badges,
    };
  }

  const queryParts = extractQueryKeyPartsFromCacheKey(item.key);
  if (queryParts) {
    return {
      title: formatQueryKeyTitle(queryParts, t),
      subtitle: item.key,
      badges,
    };
  }

  if (item.key.startsWith("playback-play-url-v2:")) {
    return {
      title: t("settings.cache.items.label.playUrl", {
        id: item.key.slice("playback-play-url-v2:".length),
      }),
      subtitle: item.key,
      badges,
    };
  }
  if (item.key.startsWith("playback-replay-gain-v1:")) {
    return {
      title: t("settings.cache.items.label.replayGain", {
        id: item.key.slice("playback-replay-gain-v1:".length),
      }),
      subtitle: item.key,
      badges,
    };
  }
  if (item.key.startsWith("playback-online-lyric:")) {
    return {
      title: t("settings.cache.items.label.onlineLyric", {
        id: item.key.slice("playback-online-lyric:".length),
      }),
      subtitle: item.key,
      badges,
    };
  }
  if (item.key.startsWith(AUTOMIX_PROFILE_KEY_PREFIX)) {
    return {
      title: t("settings.cache.items.label.automixProfile", {
        id: item.key.slice(AUTOMIX_PROFILE_KEY_PREFIX.length),
      }),
      subtitle: item.key,
      badges,
    };
  }

  return { title: item.key, subtitle: "", badges };
}

export function formatCacheLimit(maxSizeMB: number): string {
  return maxSizeMB >= 1024 && maxSizeMB % 1024 === 0 ? `${maxSizeMB / 1024} GB` : `${maxSizeMB} MB`;
}

export function formatCacheSize(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  if (sizeBytes < 1024 * 1024 * 1024) return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(sizeBytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
