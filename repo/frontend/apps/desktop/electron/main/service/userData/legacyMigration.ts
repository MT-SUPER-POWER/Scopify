import * as fs from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  isUserLyricSourceSelection,
  normalizeLegacyLyricSongKey,
  type UserLyricOverrideRecord,
  type UserLyricSourceSelection,
} from "@shared/contract/userData";
import type { UserDataStore } from "./index";

interface MigrationOptions {
  legacyCacheRoot: string;
  store: UserDataStore;
  markerPath: string;
  log?: {
    info(...args: unknown[]): void;
    warn(...args: unknown[]): void;
  };
}

const lyricKeys = [
  { category: "lyric-match", prefix: "playback-lyric-override:", field: "matchJson" },
  { category: "imported-lyric", prefix: "playback-imported-lyric:", field: "importedJson" },
  { category: "lyric-source", prefix: "playback-lyric-source:", field: "sourceSelection" },
] as const;

type LegacyOverride = { songKey: string; createdAt: number } & (
  | { field: "matchJson" | "importedJson"; value: string }
  | { field: "sourceSelection"; value: UserLyricSourceSelection }
);

function parseLegacyOverride(json: string): LegacyOverride | null {
  const { category, key, value, createdAt } = JSON.parse(json) as Record<string, unknown>;
  if (typeof key !== "string" || !key.trim() || value === undefined) {
    throw new Error("Missing playback cache key or value");
  }
  const format =
    lyricKeys.find(({ prefix }) => key.startsWith(prefix)) ??
    lyricKeys.find((item) => item.category === category);
  if (!format) return null;

  const rawId = key.startsWith(format.prefix) ? key.slice(format.prefix.length) : key;
  if (!rawId.trim()) throw new Error("Missing lyric song ID");
  const songKey = normalizeLegacyLyricSongKey(rawId);
  const timestamp =
    typeof createdAt === "number" && Number.isSafeInteger(createdAt) ? createdAt : 0;
  if (format.field === "sourceSelection") {
    if (!isUserLyricSourceSelection(value)) throw new Error("Invalid lyric source");
    return { songKey, createdAt: timestamp, field: format.field, value };
  }
  return { songKey, createdAt: timestamp, field: format.field, value: JSON.stringify(value) };
}

// Missing legacy directories are normal on a fresh install. Other I/O errors must
// stop migration before a marker can be written or recoverable files removed.
function ignoreMissing(error: unknown): undefined {
  if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
    return undefined;
  }
  throw error;
}

function migrateSong(store: UserDataStore, songKey: string, entries: LegacyOverride[]): boolean {
  const current = store.getLyricOverride(songKey);
  const patch: Partial<UserLyricOverrideRecord> = {};
  // A retry after a committed transaction must preserve newer user edits.
  for (const entry of entries.sort((a, b) => a.createdAt - b.createdAt)) {
    if (current && current[entry.field] !== null && current.updatedAt >= entry.createdAt) continue;
    if (entry.field === "sourceSelection") patch.sourceSelection = entry.value;
    else patch[entry.field] = entry.value;
    patch.updatedAt = Math.max(current?.updatedAt ?? 0, entry.createdAt);
  }
  if (patch.updatedAt === undefined) return false;
  store.upsertOverride({ songKey, ...patch });
  return true;
}

/** Counts distinct songs written, regardless of how many legacy fields were recovered. */
export async function migrateLegacyPlaybackLyricOverrides({
  legacyCacheRoot,
  store,
  markerPath,
  log = console,
}: MigrationOptions): Promise<{ migratedCount: number; skipped: boolean }> {
  if (await fs.lstat(markerPath).catch(ignoreMissing)) return { migratedCount: 0, skipped: true };

  const playbackDir = join(legacyCacheRoot, "playback");
  const files = await fs.readdir(playbackDir, { withFileTypes: true }).catch(ignoreMissing);
  const songs = new Map<string, LegacyOverride[]>();
  for (const file of files ?? []) {
    if (!file.isFile()) continue;
    if (!file.name.endsWith(".json")) {
      log.warn("Skipping non-JSON playback cache file", file.name);
      continue;
    }
    const json = await fs.readFile(join(playbackDir, file.name), "utf8");
    try {
      const entry = parseLegacyOverride(json);
      if (!entry) continue;
      const entries = songs.get(entry.songKey) ?? [];
      entries.push(entry);
      songs.set(entry.songKey, entries);
    } catch (error) {
      log.warn("Skipping invalid playback cache entry", file.name, error);
    }
  }

  const migratedCount = store.transaction(() => {
    let count = 0;
    for (const [songKey, entries] of songs) {
      if (migrateSong(store, songKey, entries)) count++;
    }
    return count;
  });

  await fs.mkdir(dirname(markerPath), { recursive: true });
  await fs.writeFile(markerPath, JSON.stringify({ migratedAt: Date.now(), migratedCount }), "utf8");
  await Promise.all(
    ["page", "playback", "music-pages"].map(async (directory) => {
      try {
        await fs.rm(join(legacyCacheRoot, directory), { recursive: true, force: true });
      } catch (error) {
        log.warn("Failed to remove legacy cache directory", directory, error);
      }
    }),
  );
  log.info("Migrated legacy lyric overrides", { migratedCount });
  return { migratedCount, skipped: false };
}
