import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CACHE_STATS_QUERY_KEY, DEFAULT_CACHE_SELECTION_KEYS } from "@/constants/cache";
import { clearCache, clearCacheByKind, getCacheStats } from "@/lib/cache/cacheManagement";
import {
  getCacheCleanupIds,
  getCacheKindIds,
  getCacheSelectionSummary,
  hasCacheData,
} from "@/lib/cache/cacheSelection";
import { throwQueryErrorWithoutData } from "@/lib/query/errorPolicy";
import type { CacheClearResult, CacheManagedCategoryId, CacheMediaKind } from "@/types/cache/model";

export function useCacheManagement() {
  const queryClient = useQueryClient();
  const {
    data: stats = null,
    error,
    isFetching: isLoading,
    refetch: refresh,
  } = useQuery({
    queryKey: CACHE_STATS_QUERY_KEY,
    queryFn: getCacheStats,
    networkMode: "always",
    staleTime: 0,
    gcTime: 0,
    throwOnError: throwQueryErrorWithoutData,
  });
  const [selectedIds, setSelectedIds] = useState<Set<CacheManagedCategoryId>>(
    () => new Set(DEFAULT_CACHE_SELECTION_KEYS),
  );
  const selectedCategories = useMemo(
    () =>
      new Set(
        stats?.entries
          .filter((entry) => hasCacheData(entry) && selectedIds.has(entry.id))
          .map((entry) => entry.id),
      ),
    [selectedIds, stats],
  );

  const toggleCategory = (id: CacheManagedCategoryId, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleKind = (kind: CacheMediaKind, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      // Deselect dormant defaults too, so a later refresh cannot silently reselect them.
      for (const id of getCacheKindIds(kind, checked ? stats?.entries : undefined)) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const { isPending: isClearing, mutateAsync } = useMutation({
    networkMode: "always",
    mutationFn: (kind: CacheMediaKind | null) =>
      kind ? clearCacheByKind(kind) : clearCache({ categories: [...selectedCategories] }),
    onSuccess: (updated) => {
      queryClient.setQueryData(CACHE_STATS_QUERY_KEY, updated);
    },
  });

  const getCleanupIds = (kind: CacheMediaKind | null) =>
    getCacheCleanupIds(kind ? new Set(getCacheKindIds(kind)) : selectedCategories);

  const clearTarget = async (kind: CacheMediaKind | null): Promise<CacheClearResult | null> => {
    if (!stats || isLoading || isClearing) return null;
    const ids = getCleanupIds(kind);
    const before = getCacheSelectionSummary(stats, ids);
    if (!hasCacheData(before)) return null;

    try {
      await mutateAsync(kind);
      return { ...before, failedCategories: [] };
    } catch {
      // A batch can fail after some entries have been removed. Refresh before offering a retry.
      const updated = await refresh();
      const remaining = updated.data?.entries
        .filter((entry) => ids.has(entry.id) && hasCacheData(entry))
        .map((entry) => entry.id);
      return { ...before, failedCategories: remaining?.length ? remaining : [...ids] };
    }
  };

  return {
    clear: () => clearTarget(null),
    clearKind: (kind: CacheMediaKind) => clearTarget(kind),
    error,
    isClearing,
    isLoading,
    refresh,
    selectedCategories,
    selection: getCacheSelectionSummary(stats, getCleanupIds(null)),
    kindSelection: (kind: CacheMediaKind) => getCacheSelectionSummary(stats, getCleanupIds(kind)),
    stats,
    toggleCategory,
    toggleKind,
  };
}
