import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerUserDataIpc } from "@main/ipc/userData";
import { createUserDataStore, type UserDataStore } from "@main/service/userData";
import { migrateLegacyPlaybackLyricOverrides } from "@main/service/userData/legacyMigration";
import { normalizeLegacyLyricSongKey, toNeteaseLyricSongKey } from "@shared/contract/userData";

vi.mock("electron", () => ({ ipcMain: { handle: vi.fn() } }));

const songKey = "netease:123";
const match = { candidate: { id: 456 }, matchedAt: 10 };
const imported = { fileName: "歌词.lrc", lyric: { lrc: { lyric: "[00:01]第一行" } } };
const matchJson = JSON.stringify(match);
const importedJson = JSON.stringify(imported);

let root: string;
let dataDir: string;
let legacyCacheRoot: string;
let markerPath: string;
let store: UserDataStore;

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), "scopify-user-data-"));
  dataDir = join(root, "userData", "data");
  legacyCacheRoot = join(root, "cache");
  markerPath = join(dataDir, ".migrated-v2");
  store = createUserDataStore({ dataDir });
});

afterEach(async () => {
  store.close();
  await fs.rm(root, { recursive: true, force: true });
});

describe("UserDataStore", () => {
  it("persists each field independently and removes the last empty row", () => {
    expect(store.getLyricOverride(songKey)).toBeNull();
    store.setLyricMatch(songKey, matchJson);
    store.setImportedLyric(songKey, importedJson);
    store.setLyricSource(songKey, "imported");
    store.close();
    store.close();
    store = createUserDataStore({ dataDir });
    expect(store.getLyricOverride(songKey)).toEqual({
      songKey,
      matchJson,
      importedJson,
      sourceSelection: "imported",
      updatedAt: expect.any(Number),
    });

    store.clearLyricMatch(songKey);
    expect(store.getLyricOverride(songKey)).toMatchObject({
      matchJson: null,
      importedJson,
      sourceSelection: "imported",
    });
    store.clearImportedLyric(songKey);
    expect(store.getLyricOverride(songKey)).toMatchObject({
      matchJson: null,
      importedJson: null,
      sourceSelection: "imported",
    });
    store.clearLyricSource(songKey);
    expect(store.getLyricOverride(songKey)).toBeNull();
    store.clearImportedLyric(songKey);
    expect(store.getLyricOverride(songKey)).toBeNull();
  });

  it("merges partial updates, distinguishing an omitted field from an explicit null", () => {
    const result = store.transaction(() => {
      store.upsertOverride({ songKey, matchJson, importedJson, sourceSelection: "imported" });
      store.upsertOverride({ songKey, matchJson: null, sourceSelection: "online", updatedAt: 80 });
      return store.getLyricOverride(songKey);
    });
    expect(result).toEqual({
      songKey,
      matchJson: null,
      importedJson,
      sourceSelection: "online",
      updatedAt: 80,
    });
    store.upsertOverride({ songKey, importedJson: null, sourceSelection: null });
    expect(store.getLyricOverride(songKey)).toBeNull();
  });
});

describe("migrateLegacyPlaybackLyricOverrides", () => {
  const log = { info: vi.fn(), warn: vi.fn() };
  const migrate = () =>
    migrateLegacyPlaybackLyricOverrides({ legacyCacheRoot, store, markerPath, log });

  async function writeLegacy(category: string, key: string, value: unknown, createdAt = 10) {
    const playback = join(legacyCacheRoot, "playback");
    await fs.mkdir(playback, { recursive: true });
    await fs.writeFile(
      join(playback, `${category}-${createdAt}.json`),
      JSON.stringify({ category, key, value, createdAt, expiresAt: createdAt + 1000 }),
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rescues the three fields together, cleans only known directories and skips reruns", async () => {
    await writeLegacy("lyric-match", "playback-lyric-override:123", match);
    await writeLegacy("imported-lyric", "playback-imported-lyric:123", imported, 20);
    await writeLegacy("lyric-source", "playback-lyric-source:123", "imported", 30);
    await writeLegacy("play-url", "playback-play-url-v2:456:standard", "unused");
    const playback = join(legacyCacheRoot, "playback");
    await fs.writeFile(join(playback, "broken.json"), "{");
    await fs.writeFile(join(playback, "unexpected.txt"), "not JSON");
    for (const dir of ["page", "music-pages", "unrelated"]) {
      await fs.mkdir(join(legacyCacheRoot, dir));
      await fs.writeFile(join(legacyCacheRoot, dir, "file"), "untouched");
    }
    await fs.writeFile(join(legacyCacheRoot, "keep.txt"), "keep");

    expect(await migrate()).toEqual({ migratedCount: 1, skipped: false });
    expect(log.warn).toHaveBeenCalledTimes(2);
    expect(store.getLyricOverride(songKey)).toEqual({
      songKey,
      matchJson,
      importedJson,
      sourceSelection: "imported",
      updatedAt: 30,
    });
    expect(store.getLyricOverride("netease:456")).toBeNull();
    expect(JSON.parse(await fs.readFile(markerPath, "utf8"))).toMatchObject({ migratedCount: 1 });
    expect((await fs.readdir(legacyCacheRoot)).sort()).toEqual(["keep.txt", "unrelated"]);
    expect(await fs.readFile(join(legacyCacheRoot, "unrelated", "file"), "utf8")).toBe("untouched");

    await writeLegacy("lyric-source", "playback-lyric-source:123", "online", 40);
    expect(await migrate()).toEqual({ migratedCount: 0, skipped: true });
    expect(store.getLyricOverride(songKey)?.sourceSelection).toBe("imported");
    expect(await fs.readdir(playback)).toEqual(["lyric-source-40.json"]);
  });

  it("accepts category or prefix alone and preserves newer values and provider keys", async () => {
    expect(toNeteaseLyricSongKey(123)).toBe(songKey);
    expect(normalizeLegacyLyricSongKey("netease:123")).toBe(songKey);
    store.upsertOverride({ songKey, sourceSelection: "online", updatedAt: 90 });
    await writeLegacy("lyric-source", "123", "imported", 20);
    await writeLegacy("lyric-match", "123", match, 10);
    await writeLegacy("other", "playback-imported-lyric:qq:xyz", imported, 30);
    await writeLegacy("other", "playback-lyric-source:qq:xyz", "online", 40);
    await writeLegacy("other", "playback-lyric-source:123", "invalid", 100);

    expect(await migrate()).toEqual({ migratedCount: 2, skipped: false });
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(store.getLyricOverride(songKey)).toMatchObject({
      matchJson,
      sourceSelection: "online",
      updatedAt: 90,
    });
    expect(store.getLyricOverride("qq:xyz")).toMatchObject({
      importedJson,
      sourceSelection: "online",
      updatedAt: 40,
    });
  });

  it("rolls back a failed write and leaves the source and marker ready for retry", async () => {
    await writeLegacy("lyric-match", "playback-lyric-override:123", match);
    await writeLegacy("lyric-source", "playback-lyric-source:456", "online");
    const upsert = store.upsertOverride;
    vi.spyOn(store, "upsertOverride")
      .mockImplementationOnce(upsert)
      .mockImplementationOnce(() => {
        throw new Error("Write failed");
      });
    await expect(migrate()).rejects.toThrow("Write failed");
    expect(store.getLyricOverride(songKey)).toBeNull();
    expect(store.getLyricOverride("netease:456")).toBeNull();
    await expect(fs.stat(markerPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await fs.readdir(join(legacyCacheRoot, "playback"))).toHaveLength(2);
    expect(await migrate()).toEqual({ migratedCount: 2, skipped: false });
  });

  it("creates the marker on a fresh install with no old cache", async () => {
    markerPath = join(dataDir, "migrations", ".migrated-v2");
    expect(await migrate()).toEqual({ migratedCount: 0, skipped: false });
    expect(await migrate()).toEqual({ migratedCount: 0, skipped: true });
  });
});

it("restricts all seven user-data channels to the main renderer and validates payloads", () => {
  const mainWindow = { isDestroyed: () => false, webContents: { id: 1 } } as BrowserWindow;
  registerUserDataIpc(mainWindow, store);
  const handlers = new Map(vi.mocked(ipcMain.handle).mock.calls);
  function invoke(id: number, channel: string, ...args: unknown[]) {
    const handler = handlers.get(`user-data:${channel}`);
    if (!handler) throw new Error(`Missing handler for ${channel}`);
    return handler({ sender: { id } } as IpcMainInvokeEvent, ...args);
  }

  expect(handlers.size).toBe(7);
  expect(invoke(1, "set-lyric-match", songKey, matchJson)).toBe(true);
  expect(invoke(1, "set-imported-lyric", songKey, importedJson)).toBe(true);
  expect(invoke(1, "set-lyric-source", songKey, "online")).toBe(true);
  expect(invoke(2, "get-lyric-override", songKey)).toBeNull();
  expect(invoke(1, "get-lyric-override", 123)).toBeNull();
  expect(invoke(1, "set-lyric-match", songKey, {})).toBe(false);
  expect(invoke(1, "set-imported-lyric", songKey, "  ")).toBe(false);
  expect(invoke(1, "set-lyric-source", songKey, "unknown")).toBe(false);
  expect(invoke(2, "set-lyric-match", songKey, "{}")).toBe(false);
  expect(invoke(2, "set-imported-lyric", songKey, "{}")).toBe(false);
  expect(invoke(2, "set-lyric-source", songKey, "imported")).toBe(false);
  for (const field of ["lyric-match", "imported-lyric", "lyric-source"]) {
    expect(invoke(2, `clear-${field}`, songKey)).toBe(false);
    expect(invoke(1, `clear-${field}`, " ")).toBe(false);
  }
  expect(invoke(1, "get-lyric-override", songKey)).toMatchObject({
    matchJson,
    importedJson,
    sourceSelection: "online",
  });
  expect(invoke(1, "clear-lyric-match", songKey)).toBe(true);
  expect(invoke(1, "clear-imported-lyric", songKey)).toBe(true);
  expect(invoke(1, "clear-lyric-source", songKey)).toBe(true);
  expect(invoke(1, "get-lyric-override", songKey)).toBeNull();
});
