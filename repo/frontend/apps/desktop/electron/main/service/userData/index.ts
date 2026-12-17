import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  isUserLyricSourceSelection,
  type UserLyricOverrideRecord,
  type UserLyricSourceSelection,
} from "@shared/contract/userData";

type LyricOverridePatch = Partial<UserLyricOverrideRecord> & { songKey: string };

export interface UserDataStore {
  getLyricOverride(songKey: string): UserLyricOverrideRecord | null;
  setLyricMatch(songKey: string, matchJson: string): void;
  clearLyricMatch(songKey: string): void;
  setImportedLyric(songKey: string, importedJson: string): void;
  clearImportedLyric(songKey: string): void;
  setLyricSource(songKey: string, sourceSelection: UserLyricSourceSelection): void;
  clearLyricSource(songKey: string): void;
  upsertOverride(record: LyricOverridePatch): void;
  transaction<T>(fn: () => T): T;
  close(): void;
}

export function createUserDataStore({ dataDir }: { dataDir: string }): UserDataStore {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, "user-data.db"));
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS user_lyric_overrides (
        song_key         TEXT PRIMARY KEY,
        match_json       TEXT,
        imported_json    TEXT,
        source_selection TEXT,
        updated_at       INTEGER NOT NULL
      );
    `);
    return createStore(db);
  } catch (error) {
    db.close();
    throw error;
  }
}

function createStore(db: DatabaseSync): UserDataStore {
  const select = db.prepare(`
    SELECT match_json, imported_json, source_selection, updated_at
    FROM user_lyric_overrides WHERE song_key = ?
  `);
  // An omitted field keeps its value. An explicit null clears just that field.
  const upsert = db.prepare(`
    INSERT INTO user_lyric_overrides
      (song_key, match_json, imported_json, source_selection, updated_at)
    VALUES ($songKey, $matchJson, $importedJson, $sourceSelection, $updatedAt)
    ON CONFLICT(song_key) DO UPDATE SET
      match_json = CASE WHEN $hasMatch THEN excluded.match_json ELSE match_json END,
      imported_json = CASE WHEN $hasImport THEN excluded.imported_json ELSE imported_json END,
      source_selection = CASE WHEN $hasSource THEN excluded.source_selection ELSE source_selection END,
      updated_at = excluded.updated_at
  `);
  const deleteEmpty = db.prepare(`
    DELETE FROM user_lyric_overrides
    WHERE song_key = ? AND match_json IS NULL AND imported_json IS NULL AND source_selection IS NULL
  `);

  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
  }

  function upsertOverride(record: LyricOverridePatch): void {
    const { songKey, matchJson, importedJson, sourceSelection } = record;
    const mayBeEmpty = matchJson == null && importedJson == null && sourceSelection == null;
    function write() {
      upsert.run({
        songKey,
        matchJson: matchJson ?? null,
        importedJson: importedJson ?? null,
        sourceSelection: sourceSelection ?? null,
        updatedAt: record.updatedAt ?? Date.now(),
        hasMatch: Number(matchJson !== undefined),
        hasImport: Number(importedJson !== undefined),
        hasSource: Number(sourceSelection !== undefined),
      });
      if (mayBeEmpty) deleteEmpty.run(songKey);
    }
    if (mayBeEmpty && !db.isTransaction) transaction(write);
    else write();
  }

  return {
    getLyricOverride(songKey) {
      const row = select.get(songKey);
      if (!row) return null;
      return {
        songKey,
        matchJson: typeof row.match_json === "string" ? row.match_json : null,
        importedJson: typeof row.imported_json === "string" ? row.imported_json : null,
        sourceSelection: isUserLyricSourceSelection(row.source_selection)
          ? row.source_selection
          : null,
        updatedAt: Number(row.updated_at),
      };
    },
    setLyricMatch: (songKey, matchJson) => upsertOverride({ songKey, matchJson }),
    clearLyricMatch: (songKey) => upsertOverride({ songKey, matchJson: null }),
    setImportedLyric: (songKey, importedJson) => upsertOverride({ songKey, importedJson }),
    clearImportedLyric: (songKey) => upsertOverride({ songKey, importedJson: null }),
    setLyricSource: (songKey, sourceSelection) => upsertOverride({ songKey, sourceSelection }),
    clearLyricSource: (songKey) => upsertOverride({ songKey, sourceSelection: null }),
    upsertOverride,
    transaction,
    close() {
      if (db.isOpen) db.close();
    },
  };
}
