import type { PersistedClient, Persister } from "@tanstack/react-query-persist-client";
import type { CacheSyncPrefixEntry } from "@shared/contract/cache";

import { dailyTtlMs, getPageCache, pageTtlMs, searchTtlMs } from "@/lib/cache/pageCache";
import {
  classifyPageQueryKey,
  LEGACY_QUERY_CACHE_KEY,
  TQ_CACHE_KEY_PREFIX,
} from "@/lib/cache/queryCategory";
import { runtime } from "@/lib/runtime";

type PersistedQuery = PersistedClient["clientState"]["queries"][number];

interface PersistedQueryEnvelope {
  buster: string;
  timestamp: number;
  query: PersistedQuery;
}

function ttlForCategory(category: ReturnType<typeof classifyPageQueryKey>) {
  if (category === "daily") return dailyTtlMs();
  if (category === "search") return searchTtlMs();
  return pageTtlMs();
}

async function persistQueryClient(client: PersistedClient) {
  const entries: CacheSyncPrefixEntry[] = client.clientState.queries.map((query) => {
    const category = classifyPageQueryKey(query.queryKey);
    const envelope: PersistedQueryEnvelope = {
      buster: client.buster,
      timestamp: client.timestamp,
      query,
    };
    return {
      key: `${TQ_CACHE_KEY_PREFIX}${query.queryHash}`,
      value: envelope,
      ttlMs: ttlForCategory(category),
      category,
    };
  });
  await runtime.cache.syncScopedPrefix("page", TQ_CACHE_KEY_PREFIX, entries, [
    LEGACY_QUERY_CACHE_KEY,
  ]);
}

export const queryPersister: Persister = {
  persistClient: persistQueryClient,
  async removeClient() {
    await runtime.cache.syncScopedPrefix("page", TQ_CACHE_KEY_PREFIX, [], [LEGACY_QUERY_CACHE_KEY]);
  },
  async restoreClient() {
    const rows = await runtime.cache.listScopedPrefix<PersistedQueryEnvelope>(
      "page",
      TQ_CACHE_KEY_PREFIX,
    );
    if (rows && rows.length > 0) {
      const queries: PersistedQuery[] = [];
      let latestTimestamp = 0;
      let latestBuster = "";
      for (const row of rows) {
        const envelope = row.value;
        if (!envelope || !envelope.query || typeof envelope.timestamp !== "number") continue;
        queries.push(envelope.query);
        if (envelope.timestamp >= latestTimestamp) {
          latestTimestamp = envelope.timestamp;
          latestBuster = envelope.buster;
        }
      }
      if (queries.length > 0) {
        return {
          buster: latestBuster,
          timestamp: latestTimestamp,
          clientState: {
            queries,
            mutations: [],
          },
        };
      }
    }

    const legacy = await getPageCache<PersistedClient>(LEGACY_QUERY_CACHE_KEY);
    if (legacy) {
      // Split legacy snapshot into per-query rows lazily and remove the old blob.
      void persistQueryClient(legacy).catch(() => undefined);
      return legacy;
    }
    return undefined;
  },
};
