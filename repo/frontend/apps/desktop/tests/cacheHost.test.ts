import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, parse } from "node:path";
import { PassThrough, Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import {
  dialog,
  ipcMain,
  net,
  protocol,
  shell,
  type BrowserWindow,
  type IpcMainInvokeEvent,
} from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerCacheIpc } from "@main/ipc/cache";
import { CACHE_FILE_BUCKETS, type PutBlobOptions } from "@main/service/cache/blobStore";
import {
  assertSafeCacheRoot,
  createCacheHost,
  type CacheHost,
  type CacheHostConfig,
} from "@main/service/cache/host";
import {
  CACHE_SCHEME,
  createCacheProtocolHandler,
  registerCacheProtocolScheme,
  toCacheUrl,
} from "@main/service/cache/protocol";

vi.mock("electron", () => ({
  dialog: { showOpenDialog: vi.fn() },
  ipcMain: { handle: vi.fn() },
  net: { fetch: vi.fn() },
  protocol: { registerSchemesAsPrivileged: vi.fn() },
  shell: { openPath: vi.fn(), showItemInFolder: vi.fn() },
}));

const MB = 1024 * 1024;
const bucket = "motion-covers";
let base: string;
let root: string;
let host: CacheHost;
let config: CacheHostConfig;
let time: number;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "scopify-cache-"));
  root = join(base, "original");
  time = 0;
  config = {
    dir: "",
    page: { enabled: true, maxSizeMB: 1, ttlMinutes: 10, searchTtlMinutes: 2 },
    playback: {
      enabled: true,
      maxSizeMB: 1,
      maxEntries: 3,
      urlTtlMinutes: 5,
      lyricTtlMinutes: 1,
    },
  };
  host = createCacheHost({ config, defaultDir: root, now: () => time });
});

afterEach(async () => {
  await host.dispose();
  await rm(base, { recursive: true, force: true });
  vi.clearAllMocks();
});

function put(key: string, options: Partial<PutBlobOptions> = {}) {
  return host.blobs.putFromStream({
    bucket,
    blobKey: key,
    filename: `${key}.mp4`,
    contentType: "video/mp4",
    stream: Readable.from([Buffer.from("abc")]),
    ...options,
  });
}

function files() {
  return readdir(join(root, bucket));
}

describe("SQLite and KV cache", () => {
  it("opens WAL with NORMAL synchronous mode and rolls back failed transactions", () => {
    const db = host.getDb();
    expect(db.prepare("PRAGMA journal_mode").get()).toMatchObject({ journal_mode: "wal" });
    expect(db.prepare("PRAGMA synchronous").get()).toMatchObject({ synchronous: 1 });
    db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY)");
    expect(() => {
      db.transaction(() => {
        db.prepare("INSERT INTO sample VALUES (?)").run(1);
        throw new Error("rollback");
      });
    }).toThrow("rollback");
    expect(db.prepare("SELECT * FROM sample").all()).toEqual([]);
    expect(db.transaction(() => db.prepare("INSERT INTO sample VALUES (?)").run(2))).toEqual({
      changes: 1,
      lastInsertRowid: 2,
    });
  });

  it("counts UTF-8 bytes and refreshes an LRU hit only after 60 seconds", () => {
    host.updateConfig({ ...config, page: { ...config.page, maxSizeMB: 10 / MB } });
    const { kv } = host;
    const access = host
      .getDb()
      .prepare("SELECT last_accessed_at FROM kv_cache WHERE cache_key = ?");
    kv.setScoped("page", "album:hot", "歌", 1);
    time = 1;
    kv.setScoped("page", "artist:cold", "曲", 1);
    time = 59_999;
    expect(kv.getScoped("page", "album:hot")).toBe("歌");
    expect(access.get("album:hot")).toMatchObject({ last_accessed_at: 0 });
    time++;
    expect(kv.getScoped("page", "album:hot")).toBe("歌");
    expect(access.get("album:hot")).toMatchObject({ last_accessed_at: 60_000 });
    time++;
    kv.setScoped("page", "playlist:new", "词", 1);
    expect(kv.getScoped("page", "artist:cold")).toBeNull();
    expect(kv.getScoped("page", "album:hot")).toBe("歌");
    expect(host.getPageStats()).toEqual({ dir: root, entryCount: 2, sizeBytes: 10 });
  });

  it("uses playback maxEntries independently of size, preserving recently read URLs", () => {
    const { kv } = host;
    for (const key of ["a", "b", "c"]) {
      kv.setScoped("playback", key, key, 1, "play-url");
      time++;
    }
    time = 60_000;
    expect(kv.getScopedWithStale("playback", "a")).toEqual({
      fresh: true,
      value: "a",
      expiresAt: 300_000,
    });
    time++;
    kv.setScoped("playback", "d", "d", 1, "play-url");
    expect(kv.getScoped("playback", "a")).toBe("a");
    expect(kv.getScoped("playback", "b")).toBeNull();
    expect(kv.stats("playback").entryCount).toBe(3);
  });

  it("evicts multiple batches when a new limit requires it", () => {
    host.updateConfig({ ...config, playback: { ...config.playback, maxEntries: 200 } });
    for (let i = 0; i < 150; i++) {
      time++;
      host.kv.setScoped("playback", String(i), i, 1, "play-url");
    }
    host.updateConfig(config);
    time++;
    host.kv.setScoped("playback", "new", 150, 1, "play-url");
    expect(host.kv.stats("playback").entryCount).toBe(3);
    expect(host.kv.getScoped("playback", "147")).toBeNull();
    expect(host.kv.getScoped("playback", "148")).toBe(148);
    expect(host.kv.getScoped("playback", "149")).toBe(149);
    expect(host.kv.getScoped("playback", "new")).toBe(150);
  });

  it("retains stale lyrics through normal misses and evicts them first under pressure", () => {
    const { kv } = host;
    kv.setScoped("playback", "old", 1, 1, "play-url");
    time++;
    kv.setScoped("playback", "lyrics", { line: "歌" }, 1, "online-lyric");
    time = 60_001;
    expect(kv.getScoped("playback", "lyrics")).toBeNull();
    kv.setScoped("playback", "new", 2, 1, "play-url");
    expect(kv.getScopedWithStale("playback", "lyrics")).toEqual({
      value: { line: "歌" },
      fresh: false,
      expiresAt: 60_001,
    });
    const access = host
      .getDb()
      .prepare("SELECT last_accessed_at FROM kv_cache WHERE cache_key = ?");
    expect(access.get("lyrics")).toMatchObject({ last_accessed_at: time });
    kv.setScoped("playback", "last", 3, 1, "play-url");
    expect(kv.getScopedWithStale("playback", "lyrics")).toBeNull();
    expect(kv.getScoped("playback", "old")).toBe(1);
  });

  it("resolves TTLs and honors config changes, upserts and scope boundaries", () => {
    const { kv } = host;
    kv.setScoped("page", "daily:a", 1, 30);
    kv.setScoped("page", "daily:b", 2, 999_999);
    kv.setScoped("page", "search:a", "old", 10);
    kv.setScoped("page", "search:a", "new", 10);
    kv.setScoped("playback", "search:a", 1, 100);
    expect(kv.getScopedWithStale("page", "daily:a")?.expiresAt).toBe(30);
    expect(kv.getScopedWithStale("page", "daily:b")?.expiresAt).toBe(600_000);
    expect(kv.getScopedWithStale("page", "search:a")).toMatchObject({
      expiresAt: 120_000,
      value: "new",
    });
    expect(kv.stats("page").entryCount).toBe(3);
    host.updateConfig({ ...config, page: { ...config.page, enabled: false } });
    expect(kv.getScopedWithStale("page", "daily:a")).toBeNull();
    kv.setScoped("page", "ignored", 1, 1);
    kv.clearScope("page", ["daily"]);
    expect(kv.stats("page").entryCount).toBe(1);
    kv.deleteScoped("page", "search:a");
    expect(kv.stats("page").entryCount).toBe(0);
    expect(kv.getScoped("playback", "search:a")).toBe(1);
  });
});

describe("media blobs", () => {
  it("publishes atomically, coalesces downloads and protects live parts", async () => {
    const first = new AbortController();
    const stream = new PassThrough();
    const task = put("shared", { stream, signal: first.signal });
    expect(put("shared")).toBe(task);
    first.abort();
    stream.write(Buffer.from([0, 1]));
    await vi.waitFor(async () => {
      expect(await files()).toEqual([expect.stringMatching(/^shared\.mp4\..+\.part$/)]);
    });
    expect(host.blobs.get(bucket, "shared")).toBeNull();
    await host.blobs.cleanupOrphans();
    stream.end(Buffer.from([2, 3]));
    const result = await task;
    expect(await files()).toEqual(["shared.mp4"]);
    expect(await readFile(result.filePath)).toEqual(Buffer.from([0, 1, 2, 3]));
    expect(host.blobs.get(bucket, "shared")).toEqual({ ...result, mime: "video/mp4" });

    const access = host.getDb().prepare("SELECT last_used_at FROM media_blobs");
    time = 59_999;
    host.blobs.get(bucket, "shared");
    expect(access.get()).toMatchObject({ last_used_at: 0 });
    time++;
    host.blobs.get(bucket, "shared");
    expect(access.get()).toMatchObject({ last_used_at: 60_000 });
    await rm(result.filePath);
    expect(host.blobs.get(bucket, "shared")).toBeNull();
    expect(host.blobs.stats(bucket).entryCount).toBe(0);
  });

  it("accepts web streams, bounds cumulative bytes and keeps the old file on failure", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.close();
      },
    });
    const result = await put("ok", { stream: body, maxBytes: 3 });
    await expect(put("ok", { stream: Readable.from(["ab", "cd"]), maxBytes: 3 })).rejects.toThrow(
      "maxBytes",
    );
    expect(await files()).toEqual(["ok.mp4"]);
    expect(await readFile(result.filePath)).toEqual(Buffer.from([1, 2, 3]));
    expect(host.blobs.stats(bucket)).toMatchObject({ entryCount: 1, sizeBytes: 3 });
    await host.blobs.invalidateByFilename(bucket, "ok.mp4");
    expect(await files()).toEqual([]);
    expect(host.blobs.stats(bucket).entryCount).toBe(0);
  });

  it.each(["text/html; charset=utf-8", "APPLICATION/JSON", "application/xml", "text/xml"])(
    "rejects error MIME %s",
    async (contentType) => {
      await expect(put("bad", { contentType })).rejects.toThrow("MIME");
      expect(await files()).toEqual([]);
    },
  );

  it.each(["<html>", '{"error":true}', "[1]"])("rejects disguised media %s", async (body) => {
    await expect(put("bad", { stream: Readable.from([" ", body]) })).rejects.toThrow("header");
    expect(await files()).toEqual([]);
    expect(host.blobs.stats(bucket).entryCount).toBe(0);
  });

  it("skips pinned LRU victims and allows eviction after unpin", async () => {
    host.updateConfig({ ...config, motionCover: { maxSizeMB: 6 / MB } });
    const { blobs } = host;
    await put("a");
    blobs.pin(bucket, "a.mp4");
    time++;
    await put("b");
    time++;
    await put("c");
    expect((await files()).sort()).toEqual(["a.mp4", "c.mp4"]);
    expect(blobs.get(bucket, "b")).toBeNull();
    blobs.unpin(bucket, "a.mp4");
    time++;
    await put("d");
    expect((await files()).sort()).toEqual(["c.mp4", "d.mp4"]);
    time += 60_000;
    blobs.get(bucket, "c");
    time++;
    await put("e");
    expect((await files()).sort()).toEqual(["c.mp4", "e.mp4"]);
  });

  it("limits concurrency to two, dequeues aborts and drains writes on clear", async () => {
    const active = Promise.allSettled([
      put("first", { stream: new PassThrough() }),
      put("second", { stream: new PassThrough() }),
    ]);
    const controller = new AbortController();
    const queued = put("waiting", { signal: controller.signal });
    await vi.waitFor(async () => expect(await files()).toHaveLength(2));
    const stopped = expect(queued).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await stopped;
    expect(await files()).toHaveLength(2);
    await host.blobs.clearBucket(bucket);
    expect((await active).map((result) => result.status)).toEqual(["rejected", "rejected"]);
    expect(await files()).toEqual([]);
    expect(host.blobs.stats(bucket).entryCount).toBe(0);
    await expect(put("after")).resolves.toMatchObject({ filename: "after.mp4" });
  });

  it("propagates upstream stream errors before a download slot becomes available", async () => {
    const active = Promise.allSettled([
      put("first", { stream: new PassThrough() }),
      put("second", { stream: new PassThrough() }),
    ]);
    const stream = new PassThrough();
    const queued = expect(put("waiting", { stream })).rejects.toThrow("upstream failed");
    stream.destroy(new Error("upstream failed"));
    await queued;
    await host.blobs.abortAll();
    await active;
    expect(await files()).toEqual([]);
    await expect(put("waiting")).resolves.toMatchObject({ filename: "waiting.mp4" });
  });

  it("recreates missing buckets and drops their dead rows", async () => {
    await put("gone");
    await rm(join(root, bucket), { recursive: true });
    await host.blobs.cleanupOrphans();
    expect(host.blobs.stats(bucket).entryCount).toBe(0);
    expect(await files()).toEqual([]);
    await put("restored");
    expect(await files()).toEqual(["restored.mp4"]);
  });

  it("repairs orphan files, abandoned parts and dead rows across buckets", async () => {
    const live = await put("live");
    const dead = await put("dead", { bucket: "songs" });
    await rm(dead.filePath);
    await writeFile(join(root, "covers", "orphan.png"), "x");
    await writeFile(join(root, bucket, "stale.part"), "x");
    host.startBackgroundMaintenance();
    await vi.waitFor(() => {
      expect(host.getStats().byKind.file).toEqual({ entryCount: 1, sizeBytes: 3 });
    });
    await host.blobs.cleanupOrphans();
    expect(await files()).toEqual([live.filename]);
    expect(await readdir(join(root, "covers"))).toEqual([]);
    expect(host.blobs.stats("songs").entryCount).toBe(0);
  });
});

describe("scopify-cache protocol", () => {
  it("registers streaming privileges and forwards Range without the revision query", async () => {
    registerCacheProtocolScheme();
    expect(protocol.registerSchemesAsPrivileged).toHaveBeenCalledWith([
      {
        scheme: CACHE_SCHEME,
        privileges: {
          standard: true,
          secure: true,
          corsEnabled: true,
          supportFetchAPI: true,
          bypassCSP: true,
          stream: true,
        },
      },
    ]);
    const { filename, filePath } = await put("封面 #1");
    const url = host.toCacheUrl(bucket, filename, 0);
    expect(url).toBe(`scopify-cache://motion-covers/${encodeURIComponent(filename)}?v=0`);
    const request = new Request(url, { headers: { Range: "bytes=1-2" } });
    const response = new Response("bc", { status: 206 });
    vi.mocked(net.fetch).mockResolvedValueOnce(response);
    const handle = createCacheProtocolHandler(host.getRootDir);
    expect(await handle(request)).toBe(response);
    expect(net.fetch).toHaveBeenCalledWith(pathToFileURL(filePath).href, {
      headers: request.headers,
    });
    expect(vi.mocked(net.fetch).mock.calls[0][1]?.headers).toBe(request.headers);
  });

  it("rejects invalid buckets and traversal, and returns 404 on misses", async () => {
    const handle = createCacheProtocolHandler(host.getRootDir);
    for (const path of [
      "private/file",
      "motion-covers/../cache.db",
      "songs/%2e%2e%2fcache.db",
      "songs/..%5Ccache.db",
      "covers/%2Fetc%2Fpasswd",
      "covers/",
      "covers/%ZZ",
      "covers/download.part",
    ]) {
      const result = await handle(new Request(`scopify-cache://${path}`));
      expect(result.status, path).toBe(403);
    }
    expect((await handle(new Request(toCacheUrl("songs", "missing.mp3")))).status).toBe(404);
    expect(net.fetch).not.toHaveBeenCalled();
    await expect(put("bad", { filename: "../cache.db" })).rejects.toThrow("filename");
  });
});

describe("CacheHost", () => {
  it("aggregates stats and links file clearing to the motion cover map one way", async () => {
    let mappings = 1;
    const clearMap = vi.fn(() => {
      mappings = 0;
    });
    host.registerCategory({
      id: "motion-cover-map",
      kind: "db",
      location: "motion_cover_map",
      stats: () => ({ entryCount: mappings, sizeBytes: mappings * 10 }),
      clear: clearMap,
    });
    host.kv.setScoped("page", "album:a", 1, 1);
    host.kv.setScoped("playback", "a", 2, 1, "play-url");
    await put("abc");
    const stats = host.getStats();
    expect(stats.byKind).toEqual({
      db: { entryCount: 3, sizeBytes: 12 },
      file: { entryCount: 1, sizeBytes: 3 },
    });
    expect(stats.entries).toHaveLength(16);
    expect(stats.entries.find((entry) => entry.id === bucket)).toMatchObject({
      location: join(root, bucket),
      bucket,
      entryCount: 1,
    });
    await host.clear({ categories: ["page:album"] });
    expect(host.getStats().page.entryCount).toBe(0);
    expect(host.getStats().playback.entryCount).toBe(1);
    const afterDb = await host.clearByKind("db");
    expect(afterDb.byKind.db.entryCount).toBe(0);
    expect(afterDb.byKind.file.entryCount).toBe(1);
    mappings = 1;
    host.kv.setScoped("page", "daily:a", 1, 1);
    const afterFiles = await host.clearByKind("file");
    expect(clearMap).toHaveBeenCalledTimes(2);
    expect(afterFiles.byKind.db.entryCount).toBe(1);
    expect(afterFiles.byKind.file.entryCount).toBe(0);
    expect(await files()).toEqual([]);
  });

  it("rejects unsafe or occupied roots before closing the active database", async () => {
    const dir = join(base, "occupied");
    await mkdir(dir);
    await writeFile(join(dir, "untouched"), "user");
    const original = host.getDb();
    expect(() => assertSafeCacheRoot(homedir())).toThrow("CACHE_UNSAFE_ROOT");
    await expect(host.switchRoot(parse(root).root)).rejects.toThrow("CACHE_UNSAFE_ROOT");
    await expect(host.switchRoot(dir)).rejects.toThrow("CACHE_TARGET_NOT_EMPTY");
    expect(await readFile(join(dir, "untouched"), "utf8")).toBe("user");
    await host.switchRoot(root);
    expect(host.getDb()).toBe(original);
    expect(host.getRootDir()).toBe(root);
  });

  it("drains downloads, removes only managed paths and reopens the database", async () => {
    const onRootSwitched = vi.fn();
    host.registerCategory({
      id: "motion-cover-map",
      kind: "db",
      location: "motion_cover_map",
      stats: () => ({ entryCount: 0, sizeBytes: 0 }),
      clear: vi.fn(),
      onRootSwitched,
    });
    const target = join(base, "next");
    await mkdir(target);
    await writeFile(join(root, "untouched"), "x");
    host.kv.setScoped("page", "playlist:a", 1, 10);
    const old = host.getDb();
    const task = expect(put("unfinished", { stream: new PassThrough() })).rejects.toMatchObject({
      name: "AbortError",
    });
    await vi.waitFor(async () => expect(await files()).toHaveLength(1));
    await host.switchRoot(target);
    await task;
    expect(await readdir(root)).toEqual(["untouched"]);
    expect(await readdir(target)).toEqual(
      expect.arrayContaining(["cache.db", ...CACHE_FILE_BUCKETS]),
    );
    expect(host.getRootDir()).toBe(target);
    expect(host.getDb()).not.toBe(old);
    expect(onRootSwitched).toHaveBeenCalledWith(host.getDb(), target);
    expect(host.kv.getScoped("page", "playlist:a")).toBeNull();
    host.kv.setScoped("page", "playlist:b", 2, 1);
    expect(host.kv.getScoped("page", "playlist:b")).toBe(2);
    expect((await put("new")).filePath).toBe(join(target, bucket, "new.mp4"));
  });

  it("aborts queued and active work and closes idempotently on shutdown", async () => {
    const results = Promise.allSettled(
      ["a", "b", "c"].map((key) => put(key, { stream: new PassThrough() })),
    );
    await vi.waitFor(async () => expect(await files()).toHaveLength(2));
    await host.dispose();
    await host.dispose();
    expect((await results).every((result) => result.status === "rejected")).toBe(true);
    expect(await files()).toEqual([]);
  });
});

describe("cache IPC", () => {
  it("authorizes all channels and only persists successful directory changes", async () => {
    const mainWindow = { isDestroyed: () => false, webContents: { id: 1 } } as BrowserWindow;
    const onRootSwitched = vi.fn();
    registerCacheIpc(mainWindow, host, { defaultDir: root, onRootSwitched });
    const channels = new Map(vi.mocked(ipcMain.handle).mock.calls);
    const event = { sender: { id: 1 } } as IpcMainInvokeEvent;
    const foreign = { sender: { id: 2 } } as IpcMainInvokeEvent;
    const invoke = (channel: string, ...args: unknown[]) => channels.get(channel)!(event, ...args);
    expect(channels.size).toBe(20);
    for (const handler of channels.values()) {
      expect(await handler(foreign, "x", true, 1)).toBeFalsy();
    }
    expect(dialog.showOpenDialog).not.toHaveBeenCalled();
    expect(onRootSwitched).not.toHaveBeenCalled();
    expect(invoke("cache:set", "album:a", 42, 10)).toBe(true);
    expect(invoke("cache:get", "album:a")).toBe(42);
    expect(invoke("cache:set-scoped", "playback", "x", 1, 10, "album")).toBe(false);
    expect(invoke("cache:set-scoped", "playback", "x", 1, 10, "online-lyric")).toBe(true);
    time = 60_001;
    expect(invoke("cache:get-scoped-with-stale", "playback", "x")).toMatchObject({ fresh: false });
    expect(invoke("cache:clear-selected", { categories: ["unknown"] })).toBeNull();
    expect(invoke("cache:clear-by-kind", "invalid")).toBeNull();
    await invoke("cache:clear-selected", { scope: "page", categories: ["album"] });
    expect(invoke("cache:get-stats")).toMatchObject({ entryCount: 0 });
    expect(invoke("cache:get-all-stats").playback.entryCount).toBe(1);
    await invoke("cache:clear-by-kind", "db");
    expect(host.getStats().byKind.db.entryCount).toBe(0);

    const target = join(base, "new");
    vi.mocked(dialog.showOpenDialog)
      .mockResolvedValueOnce({ canceled: true, filePaths: [] })
      .mockResolvedValueOnce({ canceled: false, filePaths: [base] })
      .mockResolvedValueOnce({ canceled: false, filePaths: [homedir()] })
      .mockResolvedValueOnce({ canceled: false, filePaths: [target] });
    for (const reason of ["canceled", "notEmpty", "unsafe"]) {
      expect(await invoke("cache:pick-dir")).toEqual({ ok: false, dir: root, reason });
    }
    expect(onRootSwitched).not.toHaveBeenCalled();
    expect(await invoke("cache:pick-dir")).toEqual({ ok: true, dir: target });
    expect(onRootSwitched).toHaveBeenCalledWith(target);
    expect(await invoke("cache:reset-dir")).toEqual({ ok: true, dir: root });
    expect(onRootSwitched).toHaveBeenLastCalledWith(root);

    // Inspect and single-item delete across KV, file buckets and reveal path validation.
    expect(invoke("cache:set-scoped", "page", 'tq:["home"]', { ok: true }, 10, "home")).toBe(true);
    expect(invoke("cache:set-scoped", "page", 'tq:["big"]', "x".repeat(20), 10, "home")).toBe(true);
    const listedPage = invoke("cache:list-items", { categoryId: "page:home", offset: 0, limit: 1 });
    expect(listedPage).toMatchObject({
      categoryId: "page:home",
      totalCount: 2,
      hasMore: true,
    });
    expect(listedPage.items[0].key).toBe('tq:["big"]');
    expect(invoke("cache:list-items", { categoryId: "unknown" })).toBeNull();
    expect(invoke("cache:reveal-item", { categoryId: "motion-covers", key: "../cache.db" })).toBe(
      false,
    );
    expect(shell.showItemInFolder).not.toHaveBeenCalled();

    const afterDelete = await invoke("cache:delete-item", {
      categoryId: "page:home",
      key: 'tq:["big"]',
    });
    expect(afterDelete.page.entryCount).toBe(1);

    // Prefix list and atomic sync.
    expect(
      invoke("cache:sync-scoped-prefix", "page", "tq:", [
        { key: 'tq:["a"]', value: { n: 1 }, ttlMs: 1000, category: "album" },
        { key: "other:bad", value: { n: 2 }, ttlMs: 1000, category: "album" },
      ]),
    ).toBe(false);
    expect(
      invoke(
        "cache:sync-scoped-prefix",
        "page",
        "tq:",
        [{ key: 'tq:["a"]', value: { n: 1 }, ttlMs: 1000, category: "album" }],
        ["tanstack-query"],
      ),
    ).toBe(true);
    expect(invoke("cache:list-scoped-prefix", "page", "tq:")).toEqual([
      { key: 'tq:["a"]', value: { n: 1 } },
    ]);
  });

  it("migrates legacy automix profiles and lists/deletes items by category and bucket", async () => {
    host
      .getDb()
      .prepare(
        `
      INSERT INTO kv_cache (scope, cache_key, category, value_json, size_bytes, created_at, expires_at, last_accessed_at)
      VALUES ('playback', 'automix-profile-v1:track-1', 'other', '{}', 2, 0, 100000, 0)
    `,
      )
      .run();
    const reopened = createCacheHost({ config, defaultDir: root, now: () => time });
    try {
      expect(
        reopened.getStats().entries.find((e) => e.id === "playback:automix-profile"),
      ).toMatchObject({ entryCount: 1, sizeBytes: 2 });
      expect(reopened.listItems({ categoryId: "playback:automix-profile" })).toMatchObject({
        totalCount: 1,
        hasMore: false,
      });
      await put("video-a");
      expect(reopened.listItems({ categoryId: bucket })).toMatchObject({
        totalCount: 1,
        items: [expect.objectContaining({ key: "video-a.mp4", revealable: true })],
      });
      const statsAfter = await reopened.deleteItem({ categoryId: bucket, key: "video-a.mp4" });
      expect(statsAfter.byKind.file.entryCount).toBe(0);
    } finally {
      await reopened.dispose();
    }
  });
});
