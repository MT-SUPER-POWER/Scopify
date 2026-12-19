import { useInfiniteQuery } from "@tanstack/react-query";
import { cacheItemsQueryKey } from "@/constants/cache";
import { listCacheItems } from "@/lib/cache/cacheManagement";
import type { CacheManagedCategoryId } from "@/types/cache/model";

const PAGE_SIZE = 30;

/**
 * Lazily loads paginated cache entries for a single category only while it is expanded.
 */
export function useCacheCategoryItems(categoryId: CacheManagedCategoryId, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: cacheItemsQueryKey(categoryId),
    queryFn: ({ pageParam }) =>
      listCacheItems({
        categoryId,
        offset: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage?.hasMore) return undefined;
      return allPages.reduce((sum, page) => sum + (page?.items.length ?? 0), 0);
    },
    enabled,
    networkMode: "always",
    staleTime: 0,
    gcTime: 30_000,
    throwOnError: false,
  });

  const items = query.data?.pages.flatMap((page) => page?.items ?? []) ?? [];
  const totalCount = query.data?.pages[0]?.totalCount ?? items.length;
  const remainingCount = Math.max(0, totalCount - items.length);

  return {
    items,
    totalCount,
    remainingCount,
    hasNextPage: query.hasNextPage,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    error: query.error,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
}
