import type {
  CacheCategory,
  CacheCategoryStats,
  CacheKindSummary,
  CacheScope,
  CacheScopeStats,
  CacheStaleLookupResult,
  DesktopHostConfig,
  PageCacheCategory,
  PlaybackCacheCategory,
} from "@shared/contract";
import type { SqliteDb } from "./db";

export const CACHE_CATEGORIES = {
  page: ["album", "artist", "daily", "playlist", "search", "other"],
  playback: ["play-url", "online-lyric", "other"],
} as const satisfies {
  page: readonly PageCacheCategory[];
  playback: readonly PlaybackCacheCategory[];
};

export function isCacheCategoryForScope(scope: CacheScope, value: unknown): value is CacheCategory {
  return CACHE_CATEGORIES[scope].some((category) => category === value);
}

type KvConfig = Pick<DesktopHostConfig["cache"], "page" | "playback">;

interface KvCacheStoreOptions {
  db: SqliteDb;
  rootDir: string;
  getConfig: () => KvConfig;
  now?: () => number;
}

interface KvRow {
  value_json: string;
  expires_at: number;
  last_accessed_at: number;
}

function effectiveTtlMs(
  config: KvConfig,
  scope: CacheScope,
  category: CacheCategory,
  requested: number,
) {
  if (scope === "page") {
    const minutes = category === "search" ? config.page.searchTtlMinutes : config.page.ttlMinutes;
    const configured = minutes * 60_000;
    return category === "daily" ? Math.min(requested, configured) : configured;
  }
  if (category === "play-url") return config.playback.urlTtlMinutes * 60_000;
  if (category === "online-lyric") return config.playback.lyricTtlMinutes * 60_000;
  return requested;
}

export function createKvCacheStore({
  db,
  rootDir,
  getConfig,
  now = Date.now,
}: KvCacheStoreOptions) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS kv_cache (
      scope TEXT NOT NULL,
      cache_key TEXT NOT NULL,
      category TEXT NOT NULL,
      value_json TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      last_accessed_at INTEGER NOT NULL,
      PRIMARY KEY (scope, cache_key)
    );
    CREATE INDEX IF NOT EXISTS idx_kv_cache_lru ON kv_cache(scope, last_accessed_at ASC);
    CREATE INDEX IF NOT EXISTS idx_kv_cache_category ON kv_cache(scope, category);
  `);

  const lookup = db.prepare(`
    SELECT value_json, expires_at, last_accessed_at FROM kv_cache WHERE scope = ? AND cache_key = ?
  `);
  const touch = db.prepare(
    "UPDATE kv_cache SET last_accessed_at = ? WHERE scope = ? AND cache_key = ?",
  );
  const upsert = db.prepare(`
    INSERT INTO kv_cache
      (scope, cache_key, category, value_json, size_bytes, created_at, expires_at, last_accessed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(scope, cache_key) DO UPDATE SET
      category = excluded.category, value_json = excluded.value_json,
      size_bytes = excluded.size_bytes,
      created_at = excluded.created_at, expires_at = excluded.expires_at,
      last_accessed_at = excluded.last_accessed_at
  `);
  const remove = db.prepare("DELETE FROM kv_cache WHERE scope = ? AND cache_key = ?");
  const clearAll = db.prepare("DELETE FROM kv_cache WHERE scope = ?");
  const clearCategory = db.prepare("DELETE FROM kv_cache WHERE scope = ? AND category = ?");
  const totals = db.prepare(`
    SELECT COUNT(*) AS entryCount, COALESCE(SUM(size_bytes), 0) AS sizeBytes
    FROM kv_cache WHERE scope = ?
  `);
  const grouped = db.prepare(`
    SELECT category, COUNT(*) AS entryCount, COALESCE(SUM(size_bytes), 0) AS sizeBytes
    FROM kv_cache WHERE scope = ? GROUP BY category ORDER BY category
  `);
  const expired = db.prepare(`
    SELECT rowid, size_bytes FROM kv_cache WHERE scope = ? AND expires_at <= ?
    ORDER BY last_accessed_at ASC, rowid LIMIT 128
  `);
  const oldest = db.prepare(`
    SELECT rowid, size_bytes FROM kv_cache WHERE scope = ?
    ORDER BY last_accessed_at ASC, rowid LIMIT 128
  `);
  const evict = db.prepare("DELETE FROM kv_cache WHERE rowid IN (SELECT value FROM json_each(?))");

  // 只在超限时回收过期行，保留弱时效内容供上游失败时回退。
  function prune(scope: CacheScope, config: KvConfig, timestamp: number) {
    const maxBytes = config[scope].maxSizeMB * 1024 * 1024;
    const maxCount = scope === "playback" ? config.playback.maxEntries : Infinity;
    let { entryCount, sizeBytes } = totals.get(scope) as CacheKindSummary;
    let checkExpired = true;
    while (sizeBytes > maxBytes || entryCount > maxCount) {
      const rows = (checkExpired ? expired.all(scope, timestamp) : oldest.all(scope)) as {
        rowid: number;
        size_bytes: number;
      }[];
      if (!rows.length) {
        if (!checkExpired) break;
        checkExpired = false;
        continue;
      }
      const ids: number[] = [];
      for (const row of rows) {
        ids.push(row.rowid);
        sizeBytes -= row.size_bytes;
        entryCount--;
        if (sizeBytes <= maxBytes && entryCount <= maxCount) break;
      }
      evict.run(JSON.stringify(ids));
    }
  }

  function read<T>(
    scope: CacheScope,
    key: string,
    allowStale: boolean,
  ): CacheStaleLookupResult<T> | null {
    if (!getConfig()[scope].enabled) return null;
    const row = lookup.get(scope, key) as KvRow | undefined;
    if (!row) return null;
    const timestamp = now();
    const fresh = row.expires_at > timestamp;
    if (!fresh && !allowStale) return null;
    let value: T;
    try {
      value = JSON.parse(row.value_json) as T;
    } catch {
      remove.run(scope, key);
      return null;
    }
    if (timestamp - row.last_accessed_at >= 60_000) touch.run(timestamp, scope, key);
    return { value, fresh, expiresAt: row.expires_at };
  }

  return {
    getScoped<T = unknown>(scope: CacheScope, key: string): T | null {
      return read<T>(scope, key, false)?.value ?? null;
    },
    getScopedWithStale<T = unknown>(scope: CacheScope, key: string) {
      return read<T>(scope, key, true);
    },
    setScoped<T>(
      scope: CacheScope,
      key: string,
      value: T,
      ttlMs: number,
      category?: CacheCategory,
    ) {
      const config = getConfig();
      if (!config[scope].enabled || !Number.isFinite(ttlMs) || ttlMs <= 0) return;
      const prefix = scope === "page" ? key.split(":", 1)[0] : "other";
      const resolved = category ?? (isCacheCategoryForScope(scope, prefix) ? prefix : "other");
      if (!isCacheCategoryForScope(scope, resolved)) return;
      const json = JSON.stringify(value);
      if (json === undefined) return;
      const size = Buffer.byteLength(json, "utf8");
      const timestamp = now();
      const expiresAt = timestamp + effectiveTtlMs(config, scope, resolved, ttlMs);
      db.transaction(() => {
        upsert.run(scope, key, resolved, json, size, timestamp, expiresAt, timestamp);
        prune(scope, config, timestamp);
      });
    },
    deleteScoped(scope: CacheScope, key: string) {
      remove.run(scope, key);
    },
    clearScope(scope: CacheScope, categories?: CacheCategory[]) {
      if (!categories) {
        clearAll.run(scope);
        return;
      }
      db.transaction(() => {
        for (const category of categories) clearCategory.run(scope, category);
      });
    },
    stats(scope: CacheScope): CacheScopeStats {
      const categories = grouped.all(scope) as CacheCategoryStats[];
      const { enabled, maxSizeMB } = getConfig()[scope];
      return {
        categories,
        dir: rootDir,
        enabled,
        entryCount: categories.reduce((sum, row) => sum + row.entryCount, 0),
        maxSizeMB,
        scope,
        sizeBytes: categories.reduce((sum, row) => sum + row.sizeBytes, 0),
      };
    },
  };
}

export type KvCacheStore = ReturnType<typeof createKvCacheStore>;
