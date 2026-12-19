import type { CacheStaleLookupResult } from "@shared/contract/cache";
import { runtime } from "@/lib/runtime";
import type { LyricSource } from "@/types/lyrics/model";
import type { MusicQuality } from "@/types/player/model";
import type { ImmerseType } from "@/types/song/api";

// 主进程写入时按分类应用用户配置的有效期。
const URL_TTL_MS = 30 * 60 * 1000; // 30 分钟
const LYRIC_TTL_MS = 24 * 60 * 60 * 1000; // 24 小时

const KEY_PREFIX_PLAY_URL = "playback-play-url-v2";
const KEY_PREFIX_REPLAY_GAIN = "playback-replay-gain-v1";
const KEY_PREFIX_ONLINE_LYRIC = "playback-online-lyric";

function playUrlKey(songId: number, quality: MusicQuality, immerseType: ImmerseType = "c51") {
  const variant = quality === "sky" ? `:${immerseType}` : "";
  return `${KEY_PREFIX_PLAY_URL}:${songId}:${quality}${variant}`;
}

export async function getCachedPlayUrl(
  songId: number,
  quality: MusicQuality,
  immerseType?: ImmerseType,
): Promise<string | null> {
  return runtime.cache.getScoped<string>("playback", playUrlKey(songId, quality, immerseType));
}

export async function setCachedPlayUrl(
  songId: number,
  quality: MusicQuality,
  url: string,
  immerseType?: ImmerseType,
): Promise<void> {
  const key = playUrlKey(songId, quality, immerseType);
  await runtime.cache.setScoped("playback", key, url, URL_TTL_MS, "play-url");
}

export async function getCachedReplayGain(songId: number): Promise<number | null> {
  return runtime.cache.getScoped<number>("playback", `${KEY_PREFIX_REPLAY_GAIN}:${songId}`);
}

export async function setCachedReplayGain(songId: number, gainDb: number): Promise<void> {
  const key = `${KEY_PREFIX_REPLAY_GAIN}:${songId}`;
  await runtime.cache.setScoped("playback", key, gainDb, URL_TTL_MS, "play-url");
}

export async function clearCachedPlayUrl(
  songId: number,
  quality: MusicQuality,
  immerseType?: ImmerseType,
): Promise<void> {
  await runtime.cache.deleteScoped("playback", playUrlKey(songId, quality, immerseType));
}

function onlineLyricKey(songId: number) {
  return `${KEY_PREFIX_ONLINE_LYRIC}:${songId}`;
}

export async function getCachedLyric(songId: number): Promise<LyricSource | null> {
  return runtime.cache.getScoped<LyricSource>("playback", onlineLyricKey(songId));
}

export async function getCachedLyricWithStale(
  songId: number,
): Promise<CacheStaleLookupResult<LyricSource> | null> {
  return runtime.cache.getScopedWithStale<LyricSource>("playback", onlineLyricKey(songId));
}

export async function setCachedLyric(songId: number, lyric: LyricSource): Promise<void> {
  const key = onlineLyricKey(songId);
  await runtime.cache.setScoped("playback", key, lyric, LYRIC_TTL_MS, "online-lyric");
}

export async function clearPlaybackCache(): Promise<{ entryCount: number }> {
  const before = await runtime.cache.statsAll();
  await runtime.cache.clearSelected({
    categories: ["play-url", "online-lyric", "automix-profile", "other"],
    scope: "playback",
  });
  return { entryCount: before.playback.entryCount };
}

export async function getPlaybackCacheStats(): Promise<{
  entryCount: number;
  cacheDir: string | null;
}> {
  const stats = await runtime.cache.statsAll();
  return { entryCount: stats.playback.entryCount, cacheDir: stats.playback.dir };
}
