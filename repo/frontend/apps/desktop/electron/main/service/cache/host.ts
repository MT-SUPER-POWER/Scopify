import { existsSync, realpathSync } from "node:fs";
import { opendir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join, parse, relative, resolve } from "node:path";
import type {
  CacheCategory,
  CacheDeleteItemRequest,
  CacheFileBucket,
  CacheKindSummary,
  CacheListItemsRequest,
  CacheListItemsResult,
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheRegistryEntryStat,
  CacheScope,
  CacheScopeStats,
  ClearDesktopCacheRequest,
  DesktopCacheStats,
  DesktopHostConfig,
  PageCacheStats,
} from "@shared/contract";
import { CACHE_FILE_BUCKETS, createBlobCacheStore } from "./blobStore";
import { openSqliteDb, type SqliteDb } from "./db";
import { CACHE_CATEGORIES, createKvCacheStore, isCacheCategoryForScope } from "./kvStore";
import { toCacheUrl } from "./protocol";

export type CacheHostConfig = Omit<DesktopHostConfig["cache"], "motionCover"> & {
  motionCover?: { source?: string; maxSizeMB: number };
};

interface CacheHostOptions {
  defaultDir: string;
  config: CacheHostConfig;
  now?: () => number;
  maxConcurrent?: number;
  log?: (message: string, error: unknown) => void;
}

export interface CacheCategoryHandler {
  id: CacheManagedCategoryId;
  kind: CacheMediaKind;
  location: string;
  scope?: CacheScope;
  category?: CacheCategory;
  bucket?: CacheFileBucket;
  stats(scopes: Record<CacheScope, CacheScopeStats>): CacheKindSummary;
  listItems?(offset: number, limit: number): CacheListItemsResult;
  deleteItem?(key: string): void | Promise<void>;
  clear(): void | Promise<void>;
  /** 清理这些类别时一并执行本项的 clear，反向清理不联动。 */
  clearWith?: readonly CacheManagedCategoryId[];
  onRootSwitched?(db: SqliteDb, rootDir: string): void | Promise<void>;
}

export function assertSafeCacheRoot(rootDir: string): void {
  const normalized = resolve(rootDir);
  const actual = existsSync(normalized) ? realpathSync.native(normalized) : normalized;
  if (!rootDir.trim() || actual === parse(actual).root || relative(homedir(), actual) === "") {
    throw new Error("CACHE_UNSAFE_ROOT");
  }
}

async function isDirEmpty(dir: string) {
  try {
    const directory = await opendir(dir);
    try {
      return (await directory.read()) === null;
    } finally {
      await directory.close();
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return true;
    if (code === "ENOTDIR") return false;
    throw error;
  }
}

async function removeManagedCache(rootDir: string) {
  // 旧版 JSON、用户数据与根目录中的其他文件均不属于本服务。
  for (const bucket of CACHE_FILE_BUCKETS) {
    await rm(join(rootDir, bucket), { recursive: true, force: true });
  }
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    await rm(join(rootDir, `cache.db${suffix}`), { force: true });
  }
}

export function createCacheHost(options: CacheHostOptions) {
  let config = options.config;
  let rootDir = resolve(config.dir.trim() || options.defaultDir);
  assertSafeCacheRoot(rootDir);
  const categoryHandlers = new Map<CacheManagedCategoryId, CacheCategoryHandler>();

  function openStores() {
    const db = openSqliteDb(join(rootDir, "cache.db"));
    try {
      const kv = createKvCacheStore({ db, rootDir, getConfig: () => config, now: options.now });
      const blobs = createBlobCacheStore({
        db,
        rootDir,
        now: options.now,
        log: options.log,
        maxConcurrent: options.maxConcurrent,
        getMaxSizeMB: (bucket) => {
          if (bucket === "motion-covers") return config.motionCover?.maxSizeMB ?? 300;
          if (bucket === "songs") return config.songs?.maxSizeMB ?? 1024;
          return 300;
        },
      });
      return { db, kv, blobs };
    } catch (error) {
      db.close();
      throw error;
    }
  }

  let stores: ReturnType<typeof openStores> | undefined = openStores();
  function current() {
    if (!stores) throw new Error("CACHE_CLOSED");
    return stores;
  }

  // 切换、清理与退出不能交叠。普通 KV 点查仍是同步调用。
  let pending = Promise.resolve();
  function exclusive<T>(action: () => Promise<T>) {
    const task = pending.then(action);
    pending = task.then(
      () => {},
      () => {},
    );
    return task;
  }

  function registerCategory(handler: CacheCategoryHandler) {
    if (categoryHandlers.has(handler.id)) {
      throw new Error(`Duplicate cache category: ${handler.id}`);
    }
    if (handler.id === "motion-cover-map" && !handler.clearWith) {
      categoryHandlers.set(handler.id, { ...handler, clearWith: ["motion-covers"] });
    } else {
      categoryHandlers.set(handler.id, handler);
    }
  }

  for (const scope of ["page", "playback"] as const) {
    for (const category of CACHE_CATEGORIES[scope]) {
      registerCategory({
        id: `${scope}:${category}` as CacheManagedCategoryId,
        kind: "db",
        location: "kv_cache",
        scope,
        category,
        stats(scopes) {
          return (
            scopes[scope].categories.find((item) => item.category === category) ?? {
              entryCount: 0,
              sizeBytes: 0,
            }
          );
        },
        listItems: (offset, limit) => current().kv.listByCategory(scope, category, offset, limit),
        deleteItem: (key) => current().kv.deleteScoped(scope, key),
        clear: () => current().kv.clearScope(scope, [category]),
      });
    }
  }
  for (const bucket of CACHE_FILE_BUCKETS) {
    registerCategory({
      id: bucket,
      kind: "file",
      bucket,
      get location() {
        return join(rootDir, bucket);
      },
      stats: () => current().blobs.stats(bucket),
      listItems: (offset, limit) => current().blobs.list(bucket, offset, limit),
      deleteItem: (key) => current().blobs.invalidateByFilename(bucket, key),
      clear: () => current().blobs.clearBucket(bucket),
    });
  }

  function getStats(): DesktopCacheStats {
    const { kv } = current();
    const scopes = { page: kv.stats("page"), playback: kv.stats("playback") };
    const entries: CacheRegistryEntryStat[] = [];
    const byKind = { db: { entryCount: 0, sizeBytes: 0 }, file: { entryCount: 0, sizeBytes: 0 } };
    for (const handler of categoryHandlers.values()) {
      const { id, kind, location, scope, category, bucket } = handler;
      const { entryCount, sizeBytes } = handler.stats(scopes);
      const entry: CacheRegistryEntryStat = { id, kind, location, entryCount, sizeBytes };
      if (scope && category) Object.assign(entry, { scope, category });
      if (bucket) entry.bucket = bucket;
      entries.push(entry);
      byKind[kind].entryCount += entryCount;
      byKind[kind].sizeBytes += sizeBytes;
    }
    return { rootDir, entries, byKind, ...scopes };
  }

  function getPageStats(): PageCacheStats {
    const { dir, entryCount, sizeBytes } = current().kv.stats("page");
    return { dir, entryCount, sizeBytes };
  }

  function listItems(request: CacheListItemsRequest): CacheListItemsResult {
    const handler = categoryHandlers.get(request.categoryId);
    if (!handler?.listItems) {
      return { categoryId: request.categoryId, items: [], totalCount: 0, hasMore: false };
    }
    const rawOffset = request.offset ?? 0;
    const rawLimit = request.limit ?? 50;
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;
    const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 50;
    return handler.listItems(offset, limit);
  }

  function deleteItem(request: CacheDeleteItemRequest) {
    return exclusive(async () => {
      const handler = categoryHandlers.get(request.categoryId);
      if (handler?.deleteItem) await handler.deleteItem(request.key);
      return getStats();
    });
  }

  function clear(request: ClearDesktopCacheRequest) {
    return exclusive(async () => {
      const selected = new Set<CacheManagedCategoryId>();
      if ("kind" in request) {
        for (const handler of categoryHandlers.values()) {
          if (handler.kind === request.kind) selected.add(handler.id);
        }
      } else if ("scope" in request) {
        for (const category of request.categories) {
          if (isCacheCategoryForScope(request.scope, category)) {
            selected.add(`${request.scope}:${category}` as CacheManagedCategoryId);
          }
        }
      } else {
        for (const id of request.categories) selected.add(id);
      }

      for (const id of selected) {
        await categoryHandlers.get(id)?.clear();
        for (const handler of categoryHandlers.values()) {
          if (handler.clearWith?.includes(id)) selected.add(handler.id);
        }
      }
      return getStats();
    });
  }

  async function notifyRootSwitched() {
    for (const handler of categoryHandlers.values()) {
      await handler.onRootSwitched?.(current().db, rootDir);
    }
  }

  function switchRoot(nextRoot: string, nextConfig?: CacheHostConfig) {
    return exclusive(async () => {
      assertSafeCacheRoot(nextRoot);
      const target = resolve(nextRoot);
      const sameRoot = relative(rootDir, target) === "";
      if (!(await isDirEmpty(target)) && !sameRoot) throw new Error("CACHE_TARGET_NOT_EMPTY");
      if (sameRoot) return;

      const previous = current();
      const previousRoot = rootDir;
      const previousConfig = config;
      await previous.blobs.abortAll();
      previous.db.close();
      stores = undefined;
      try {
        await removeManagedCache(previousRoot);
        rootDir = target;
        config = { ...(nextConfig ?? config), dir: target };
        stores = openStores();
      } catch (error) {
        // 切换失败后保持宿主可用，调用方仅在成功时持久化新路径。
        rootDir = previousRoot;
        config = previousConfig;
        stores = openStores();
        await notifyRootSwitched();
        throw error;
      }
      await notifyRootSwitched();
    });
  }

  function startBackgroundMaintenance() {
    setImmediate(() => {
      void stores?.blobs.cleanupOrphans().catch((error) => {
        options.log?.("Cache orphan cleanup failed", error);
      });
    });
  }

  function dispose() {
    return exclusive(async () => {
      if (!stores) return;
      const { db, blobs } = stores;
      stores = undefined;
      try {
        await blobs.abortAll();
      } finally {
        db.close();
      }
    });
  }

  return {
    get kv() {
      return current().kv;
    },
    get blobs() {
      return current().blobs;
    },
    getRootDir: () => rootDir,
    getDb: () => current().db,
    toCacheUrl,
    registerCategory,
    hasCategory: (id: string) => categoryHandlers.has(id as CacheManagedCategoryId),
    getStats,
    getPageStats,
    listItems,
    deleteItem,
    clear,
    clearByKind: (kind: CacheMediaKind) => clear({ kind }),
    updateConfig(nextConfig: CacheHostConfig) {
      config = nextConfig;
    },
    switchRoot,
    isDirEmpty,
    startBackgroundMaintenance,
    dispose,
  };
}

export type CacheHost = ReturnType<typeof createCacheHost>;
