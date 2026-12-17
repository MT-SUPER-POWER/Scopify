import { toNeteaseLyricSongKey } from "@shared/contract/userData";
import { runtime } from "@/lib/runtime";
import type {
  ImportedLyricOverride,
  LyricMatchOverride,
  LyricSourceSelection,
} from "@/types/lyrics/model";

function parseOverride<T extends LyricMatchOverride | ImportedLyricOverride>(
  json: string | null | undefined,
): T | null {
  if (!json) return null;
  try {
    const override = JSON.parse(json) as T | null;
    return override?.lyric && typeof override.lyric === "object" ? override : null;
  } catch {
    return null;
  }
}

/** 播放和来源面板一次读取同一条记录，两个歌词字段各自容错。 */
export async function getLyricOverrides(songId: number) {
  const record = await runtime.userData.getLyricOverride(toNeteaseLyricSongKey(songId));
  const source: LyricSourceSelection = record?.sourceSelection ?? "online";
  return {
    match: parseOverride<LyricMatchOverride>(record?.matchJson),
    imported: parseOverride<ImportedLyricOverride>(record?.importedJson),
    source,
  };
}

function checkWrite(success: boolean) {
  if (!success) throw new Error("Failed to update user lyric override");
}

export async function getLyricMatchOverride(songId: number): Promise<LyricMatchOverride | null> {
  return (await getLyricOverrides(songId)).match;
}

export async function setLyricMatchOverride(
  songId: number,
  override: LyricMatchOverride,
): Promise<void> {
  const key = toNeteaseLyricSongKey(songId);
  checkWrite(await runtime.userData.setLyricMatch(key, JSON.stringify(override)));
}

export async function clearLyricMatchOverride(songId: number): Promise<void> {
  checkWrite(await runtime.userData.clearLyricMatch(toNeteaseLyricSongKey(songId)));
}

export async function getImportedLyricOverride(
  songId: number,
): Promise<ImportedLyricOverride | null> {
  return (await getLyricOverrides(songId)).imported;
}

export async function setImportedLyricOverride(
  songId: number,
  override: ImportedLyricOverride,
): Promise<void> {
  const key = toNeteaseLyricSongKey(songId);
  checkWrite(await runtime.userData.setImportedLyric(key, JSON.stringify(override)));
}

export async function clearImportedLyricOverride(songId: number): Promise<void> {
  checkWrite(await runtime.userData.clearImportedLyric(toNeteaseLyricSongKey(songId)));
}

export async function getLyricSourceSelection(songId: number): Promise<LyricSourceSelection> {
  return (await getLyricOverrides(songId)).source;
}

export async function setLyricSourceSelection(
  songId: number,
  source: LyricSourceSelection,
): Promise<void> {
  checkWrite(await runtime.userData.setLyricSource(toNeteaseLyricSongKey(songId), source));
}

export async function clearLyricSourceSelection(songId: number): Promise<void> {
  checkWrite(await runtime.userData.clearLyricSource(toNeteaseLyricSongKey(songId)));
}
