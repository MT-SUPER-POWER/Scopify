import { CACHE_KIND_CATEGORIES } from "@/constants/cache";
import type {
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheRegistryEntryStat,
  CacheSelectionSummary,
  CacheStats,
} from "@/types/cache/model";

export function hasCacheData({ entryCount, sizeBytes }: CacheSelectionSummary) {
  return entryCount > 0 || sizeBytes > 0;
}

export function getCacheSelectionSummary(
  stats: CacheStats | null,
  selectedIds: ReadonlySet<CacheManagedCategoryId>,
): CacheSelectionSummary {
  const summary = { entryCount: 0, sizeBytes: 0 };
  for (const entry of stats?.entries ?? []) {
    if (!selectedIds.has(entry.id)) continue;
    summary.entryCount += entry.entryCount;
    summary.sizeBytes += entry.sizeBytes;
  }
  return summary;
}

export function getCacheKindIds(kind: CacheMediaKind, entries?: readonly CacheRegistryEntryStat[]) {
  if (!entries) return CACHE_KIND_CATEGORIES[kind];
  return entries
    .filter((entry) => entry.kind === kind && hasCacheData(entry))
    .map((entry) => entry.id);
}

export function getCacheKindSelectionState(
  kind: CacheMediaKind,
  selectedIds: ReadonlySet<CacheManagedCategoryId>,
  entries?: readonly CacheRegistryEntryStat[],
) {
  const ids = getCacheKindIds(kind, entries);
  const selectedCount = ids.filter((id) => selectedIds.has(id)).length;

  return {
    checked: ids.length > 0 && selectedCount === ids.length,
    indeterminate: selectedCount > 0 && selectedCount < ids.length,
  };
}

// The host also clears matching records when removing cover files, but not vice versa.
export function getCacheCleanupIds(ids: ReadonlySet<CacheManagedCategoryId>) {
  if (!ids.has("motion-covers") || ids.has("motion-cover-map")) return ids;
  return new Set(ids).add("motion-cover-map");
}
