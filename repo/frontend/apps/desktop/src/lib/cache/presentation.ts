import type { CacheManagedCategoryId } from "@/types/cache/model";
import type { TranslateFn } from "@/types/i18n/model";

export function getCacheCategoryLabels(t: TranslateFn): Record<CacheManagedCategoryId, string> {
  return {
    "page:album": t("settings.cache.category.page:album"),
    "page:artist": t("settings.cache.category.page:artist"),
    "page:daily": t("settings.cache.category.page:daily"),
    "page:playlist": t("settings.cache.category.page:playlist"),
    "page:search": t("settings.cache.category.page:search"),
    "page:other": t("settings.cache.category.page:other"),
    "playback:play-url": t("settings.cache.category.playback:play-url"),
    "playback:online-lyric": t("settings.cache.category.playback:online-lyric"),
    "playback:other": t("settings.cache.category.playback:other"),
    "motion-cover-map": t("settings.cache.category.motion-cover-map"),
    "motion-covers": t("settings.cache.category.motion-covers"),
    songs: t("settings.cache.category.songs"),
    covers: t("settings.cache.category.covers"),
  };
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
