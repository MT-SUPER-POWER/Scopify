import type { MusicAudioMatchCandidate } from "@scopify/music-domain/search";

import { adaptNeteaseTrack } from "@/lib/providers/netease/adapters/track";
import type { NeteaseAudioMatchResponse } from "@/types/providers/netease/audioMatchApi";
import type { NeteaseTrackDto } from "@/types/providers/netease/trackApi";

/**
 * 将网易云 `/audio/match` 响应适配为跨平台候选结果列表，按原始置信度顺序去重。
 */
export function adaptNeteaseAudioMatchResponse(
  response: NeteaseAudioMatchResponse | null | undefined,
): MusicAudioMatchCandidate[] {
  const rawItems = response?.data?.result;
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];

  const seenIds = new Set<string>();
  const candidates: MusicAudioMatchCandidate[] = [];

  for (const item of rawItems) {
    const song = item?.song;
    if (
      !song ||
      typeof song.id !== "number" ||
      !Number.isSafeInteger(song.id) ||
      typeof song.name !== "string" ||
      !song.name.trim()
    ) {
      continue;
    }

    const idKey = String(song.id);
    if (seenIds.has(idKey)) continue;
    seenIds.add(idKey);

    const rawArtists = song.ar ?? song.artists ?? [];
    const rawAlbum = song.al ?? song.album;
    const coverUrl =
      song.album?.picUrl ||
      song.album?.blurPicUrl ||
      song.al?.picUrl ||
      song.al?.coverUrl ||
      rawAlbum?.picUrl ||
      rawAlbum?.blurPicUrl ||
      rawAlbum?.coverUrl ||
      "";
    const durationMs =
      typeof song.dt === "number" && Number.isFinite(song.dt) && song.dt >= 0
        ? song.dt
        : typeof song.duration === "number" && Number.isFinite(song.duration) && song.duration >= 0
          ? song.duration
          : 0;
    const alia = song.alia ?? song.alias;
    const mv = song.mv ?? song.mvid;

    const dto: NeteaseTrackDto = {
      id: song.id,
      name: song.name,
      dt: durationMs,
      ar: rawArtists.map((artist) => ({
        id: typeof artist.id === "number" && Number.isFinite(artist.id) ? artist.id : 0,
        name: typeof artist.name === "string" ? artist.name : "",
      })),
      al: {
        id: typeof rawAlbum?.id === "number" && Number.isFinite(rawAlbum.id) ? rawAlbum.id : 0,
        name: typeof rawAlbum?.name === "string" ? rawAlbum.name : "",
        picUrl: coverUrl,
      },
      ...(alia !== undefined ? { alia } : {}),
      ...(mv !== undefined ? { mv } : {}),
      ...(song.fee !== undefined ? { fee: song.fee } : {}),
      ...(song.publishTime !== undefined ? { publishTime: song.publishTime } : {}),
    };

    const startTimeMs =
      typeof item.startTime === "number" && Number.isFinite(item.startTime) && item.startTime >= 0
        ? Math.round(item.startTime)
        : null;

    candidates.push({
      track: adaptNeteaseTrack(dto),
      startTimeMs,
    });
  }

  return candidates;
}
