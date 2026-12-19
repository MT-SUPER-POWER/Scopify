import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { app, dialog, ipcMain, shell, type BrowserWindow } from "electron";
import type {
  CacheDeleteItemRequest,
  CacheListItemsRequest,
  CacheManagedCategoryId,
  CacheMediaKind,
  CacheRevealItemRequest,
  CacheScope,
  CacheSyncPrefixEntry,
  ClearDesktopCacheRequest,
  DesktopHostConfig,
  SwitchCacheRootResult,
} from "@shared/contract";
import { isCacheFileBucket } from "@main/service/cache/blobStore";
import type { CacheHost } from "@main/service/cache/host";
import { isCacheCategoryForScope } from "@main/service/cache/kvStore";
import { isMainRenderer } from "./sender";

export function configuredCacheRoot(config: DesktopHostConfig) {
  return config.cache.dir.trim() || join(app.getPath("userData"), "cache");
}

function isCacheScope(value: unknown): value is CacheScope {
  return value === "page" || value === "playback";
}

function isCacheKind(value: unknown): value is CacheMediaKind {
  return value === "db" || value === "file";
}

function isListItemsRequest(value: unknown, host: CacheHost): value is CacheListItemsRequest {
  if (!value || typeof value !== "object") return false;
  if (!("categoryId" in value) || typeof value.categoryId !== "string") return false;
  if (!host.hasCategory(value.categoryId)) return false;
  if ("offset" in value && value.offset !== undefined) {
    if (typeof value.offset !== "number" || !Number.isFinite(value.offset)) return false;
  }
  if ("limit" in value && value.limit !== undefined) {
    if (typeof value.limit !== "number" || !Number.isFinite(value.limit)) return false;
  }
  return true;
}

function isDeleteItemRequest(value: unknown, host: CacheHost): value is CacheDeleteItemRequest {
  if (!value || typeof value !== "object") return false;
  return (
    "categoryId" in value &&
    typeof value.categoryId === "string" &&
    host.hasCategory(value.categoryId) &&
    "key" in value &&
    typeof value.key === "string" &&
    value.key.length > 0
  );
}

function isRevealItemRequest(value: unknown): value is CacheRevealItemRequest {
  if (!value || typeof value !== "object") return false;
  return (
    "categoryId" in value &&
    typeof value.categoryId === "string" &&
    isCacheFileBucket(value.categoryId) &&
    "key" in value &&
    typeof value.key === "string" &&
    value.key.length > 0
  );
}

function isSyncPrefixEntries(
  value: unknown,
  scope: CacheScope,
  prefix: string,
): value is CacheSyncPrefixEntry[] {
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const entry = item as Record<string, unknown>;
    if (typeof entry.key !== "string" || !entry.key.startsWith(prefix)) return false;
    if (typeof entry.ttlMs !== "number" || !Number.isFinite(entry.ttlMs) || entry.ttlMs <= 0) {
      return false;
    }
    if (entry.category !== undefined && !isCacheCategoryForScope(scope, entry.category)) {
      return false;
    }
    return true;
  });
}

function isClearCacheRequest(value: unknown, host: CacheHost): value is ClearDesktopCacheRequest {
  if (!value || typeof value !== "object") return false;
  if ("kind" in value) {
    return !("scope" in value) && !("categories" in value) && isCacheKind(value.kind);
  }
  if (!("categories" in value) || !Array.isArray(value.categories) || !value.categories.length) {
    return false;
  }
  if ("scope" in value) {
    const scope = value.scope;
    return (
      isCacheScope(scope) && value.categories.every((item) => isCacheCategoryForScope(scope, item))
    );
  }
  return value.categories.every((id) => typeof id === "string" && host.hasCategory(id));
}

export function registerCacheIpc(
  mainWindow: BrowserWindow | null,
  cacheHost: CacheHost,
  options: { onRootSwitched?: (nextRoot: string) => void; defaultDir?: string } = {},
) {
  function handle(channel: string, denied: false | null, action: (...args: unknown[]) => unknown) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!isMainRenderer(event, mainWindow)) return denied;
      return action(...args);
    });
  }

  function get(scope: unknown, key: unknown) {
    if (!isCacheScope(scope) || typeof key !== "string") return null;
    return cacheHost.kv.getScoped(scope, key);
  }

  function set(scope: unknown, key: unknown, value: unknown, ttlMs: unknown, category?: unknown) {
    if (
      !isCacheScope(scope) ||
      typeof key !== "string" ||
      typeof ttlMs !== "number" ||
      !Number.isFinite(ttlMs) ||
      ttlMs <= 0 ||
      (category !== undefined && !isCacheCategoryForScope(scope, category))
    ) {
      return false;
    }
    cacheHost.kv.setScoped(scope, key, value, ttlMs, category);
    return true;
  }

  function remove(scope: unknown, key: unknown) {
    if (!isCacheScope(scope) || typeof key !== "string") return false;
    cacheHost.kv.deleteScoped(scope, key);
    return true;
  }

  async function switchRoot(nextRoot: string): Promise<SwitchCacheRootResult> {
    try {
      await cacheHost.switchRoot(nextRoot);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      const dir = cacheHost.getRootDir();
      if (error.message === "CACHE_TARGET_NOT_EMPTY") return { ok: false, dir, reason: "notEmpty" };
      if (error.message === "CACHE_UNSAFE_ROOT") return { ok: false, dir, reason: "unsafe" };
      throw error;
    }
    const dir = cacheHost.getRootDir();
    options.onRootSwitched?.(dir);
    return { ok: true, dir };
  }

  handle("cache:get", null, (key) => get("page", key));
  handle("cache:set", false, (key, value, ttlMs) => set("page", key, value, ttlMs));
  handle("cache:delete", false, (key) => remove("page", key));
  handle("cache:clear", null, () => {
    cacheHost.kv.clearScope("page");
    return cacheHost.getPageStats();
  });
  handle("cache:get-stats", null, cacheHost.getPageStats);
  handle("cache:get-scoped", null, get);
  handle("cache:get-scoped-with-stale", null, (scope, key) => {
    if (!isCacheScope(scope) || typeof key !== "string") return null;
    return cacheHost.kv.getScopedWithStale(scope, key);
  });
  handle("cache:set-scoped", false, set);
  handle("cache:delete-scoped", false, remove);
  handle("cache:get-all-stats", null, cacheHost.getStats);
  handle("cache:list-items", null, (request) => {
    if (!isListItemsRequest(request, cacheHost)) return null;
    return cacheHost.listItems(request);
  });
  handle("cache:delete-item", null, (request) => {
    if (!isDeleteItemRequest(request, cacheHost)) return null;
    return cacheHost.deleteItem({
      categoryId: request.categoryId as CacheManagedCategoryId,
      key: request.key,
    });
  });
  handle("cache:reveal-item", false, (request) => {
    if (!isRevealItemRequest(request)) return false;
    try {
      const filePath = cacheHost.blobs.getPath(request.categoryId, request.key);
      if (!existsSync(filePath)) return false;
      shell.showItemInFolder(filePath);
      return true;
    } catch {
      return false;
    }
  });
  handle("cache:list-scoped-prefix", null, (scope, prefix) => {
    if (!isCacheScope(scope) || typeof prefix !== "string" || !prefix) return [];
    return cacheHost.kv.listFreshByPrefix(scope, prefix);
  });
  handle("cache:sync-scoped-prefix", false, (scope, prefix, entries, removeLegacyKeys) => {
    if (!isCacheScope(scope) || typeof prefix !== "string" || !prefix) return false;
    if (!isSyncPrefixEntries(entries, scope, prefix)) return false;
    if (
      removeLegacyKeys !== undefined &&
      (!Array.isArray(removeLegacyKeys) ||
        !removeLegacyKeys.every((item) => typeof item === "string"))
    ) {
      return false;
    }
    cacheHost.kv.syncPrefix(scope, prefix, entries, removeLegacyKeys);
    return true;
  });
  handle("cache:clear-selected", null, (request) => {
    if (!isClearCacheRequest(request, cacheHost)) return null;
    return cacheHost.clear(request);
  });
  handle("cache:clear-by-kind", null, (kind) => {
    if (!isCacheKind(kind)) return null;
    return cacheHost.clearByKind(kind);
  });
  handle("cache:pick-dir", null, async (): Promise<SwitchCacheRootResult | null> => {
    if (!mainWindow) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      defaultPath: cacheHost.getRootDir(),
      properties: ["openDirectory", "createDirectory"],
    });
    if (canceled || !filePaths[0]) {
      return { ok: false, dir: cacheHost.getRootDir(), reason: "canceled" };
    }
    return switchRoot(filePaths[0]);
  });
  handle("cache:reset-dir", null, () => {
    return switchRoot(options.defaultDir ?? join(app.getPath("userData"), "cache"));
  });
  handle("cache:open-dir", false, async () => {
    const dir = cacheHost.getRootDir();
    await mkdir(dir, { recursive: true });
    return (await shell.openPath(dir)) === "";
  });
}
