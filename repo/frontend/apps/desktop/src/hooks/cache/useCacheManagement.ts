import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CACHE_ITEMS_QUERY_ROOT,
  CACHE_STATS_QUERY_KEY,
  cacheItemsQueryKey,
  DEFAULT_CACHE_SELECTION_KEYS,
} from "@/constants/cache";
import {
  clearCache,
  clearCacheByKind,
  deleteCacheItem,
  getCacheStats,
} from "@/lib/cache/cacheManagement";
import {
  getCacheCleanupIds,
  getCacheDbGroupIds,
  getCacheKindIds,
  getCacheSelectionSummary,
  hasCacheData,
} from "@/lib/cache/cacheSelection";
import { classifyPageQueryKey, TQ_CACHE_KEY_PREFIX } from "@/lib/cache/queryCategory";
import { throwQueryErrorWithoutData } from "@/lib/query/errorPolicy";
import type {
  CacheClearResult,
  CacheDbGroupId,
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheStats,
  PageCacheCategory,
} from "@/types/cache/model";

export function useCacheManagement() {
  const queryClient = useQueryClient();
  const {
    data: stats = null,
    error,
    isFetching: isLoading,
    refetch: refetchStats,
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
  const [deletingItem, setDeletingItem] = useState<{
    categoryId: CacheManagedCategoryId;
    key: string;
  } | null>(null);
  const selectedCategories = useMemo(
    () =>
      new Set(
        stats?.entries
          .filter((entry) => hasCacheData(entry) && selectedIds.has(entry.id))
          .map((entry) => entry.id),
      ),
    [selectedIds, stats],
  );

  const evictPersistedPageCategories = (ids: ReadonlySet<CacheManagedCategoryId>) => {
    const pageCategories = new Set<PageCacheCategory>();
    for (const id of ids) {
      if (id.startsWith("page:")) {
        pageCategories.add(id.slice("page:".length) as PageCacheCategory);
      }
    }
    if (!pageCategories.size) return;
    queryClient.removeQueries({
      predicate: (query) =>
        query.meta?.persist === true && pageCategories.has(classifyPageQueryKey(query.queryKey)),
    });
  };

  const toggleCategory = (id: CacheManagedCategoryId, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleDbGroup = (group: CacheDbGroupId, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const id of getCacheDbGroupIds(group, checked ? stats?.entries : undefined)) {
        if (checked) next.add(id);
        else next.delete(id);
      }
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
    mutationFn: (vars: {
      kind: CacheMediaKind | null;
      ids: ReadonlySet<CacheManagedCategoryId>;
    }) => (vars.kind ? clearCacheByKind(vars.kind) : clearCache({ categories: [...vars.ids] })),
    onSuccess: (updated, vars) => {
      evictPersistedPageCategories(vars.ids);
      queryClient.setQueryData(CACHE_STATS_QUERY_KEY, updated);
      void queryClient.invalidateQueries({ queryKey: CACHE_ITEMS_QUERY_ROOT });
    },
  });

  const deleteItemMutation = useMutation({
    networkMode: "always",
    mutationFn: (vars: { categoryId: CacheManagedCategoryId; key: string }) =>
      deleteCacheItem(vars),
    onMutate: (vars) => {
      setDeletingItem(vars);
    },
    onSuccess: (updated: CacheStats | null, vars) => {
      if (vars.categoryId.startsWith("page:") && vars.key.startsWith(TQ_CACHE_KEY_PREFIX)) {
        const queryHash = vars.key.slice(TQ_CACHE_KEY_PREFIX.length);
        queryClient.removeQueries({ predicate: (query) => query.queryHash === queryHash });
      }
      if (updated) queryClient.setQueryData(CACHE_STATS_QUERY_KEY, updated);
      void queryClient.invalidateQueries({ queryKey: cacheItemsQueryKey(vars.categoryId) });
    },
    onSettled: () => {
      setDeletingItem(null);
    },
  });

  const getCleanupIds = (kind: CacheMediaKind | null) =>
    getCacheCleanupIds(kind ? new Set(getCacheKindIds(kind)) : selectedCategories);

  const refresh = async () => {
    const result = await refetchStats();
    void queryClient.invalidateQueries({ queryKey: CACHE_ITEMS_QUERY_ROOT });
    return result;
  };

  const clearTarget = async (kind: CacheMediaKind | null): Promise<CacheClearResult | null> => {
    if (!stats || isLoading || isClearing) return null;
    const ids = getCleanupIds(kind);
    const before = getCacheSelectionSummary(stats, ids);
    if (!hasCacheData(before)) return null;

    try {
      await mutateAsync({ kind, ids });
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

  const deleteItem = async (categoryId: CacheManagedCategoryId, key: string): Promise<boolean> => {
    if (isClearing || deleteItemMutation.isPending) return false;
    try {
      const updated = await deleteItemMutation.mutateAsync({ categoryId, key });
      return updated !== null;
    } catch {
      return false;
    }
  };

  return {
    clear: () => clearTarget(null),
    clearKind: (kind: CacheMediaKind) => clearTarget(kind),
    deleteItem,
    deletingItem,
    error,
    isClearing,
    isLoading,
    refresh,
    selectedCategories,
    selection: getCacheSelectionSummary(stats, getCleanupIds(null)),
    kindSelection: (kind: CacheMediaKind) => getCacheSelectionSummary(stats, getCleanupIds(kind)),
    stats,
    toggleCategory,
    toggleDbGroup,
    toggleKind,
  };
}
