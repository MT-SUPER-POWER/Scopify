import type { QueryClient } from "@tanstack/react-query";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { resolveCoverUrl } from "@/lib/music/resolveCoverUrl";
import { normalizeSongWiki } from "@/lib/music/songResources";
import { getMusicProvider } from "@/lib/providers";
import { getArtistMVs } from "@/lib/providers/netease/api/artist";
import { getSongWiki } from "@/lib/providers/netease/api/songResources";
import { getNeteaseTrackId } from "@/lib/providers/netease/adapters/track";
import { musicQueryKeys } from "@/lib/query/queryKeys";
import { runtime } from "@/lib/runtime";
import type { PlayerTrack } from "@/types/player/model";

const PREFETCH_STALE_TIME_MS = 5 * 60_000;
const NOW_PLAYING_HOT_COMMENTS_LIMIT = 3;
const NOW_PLAYING_MV_LIMIT = 5;

const prefetchedCoverUrls = new Set<string>();
const MAX_PREFETCHED_COVER_URLS = 128;

export interface PrefetchNextTrackAssetsOptions {
  queryClient: QueryClient;
  accountId: string;
  neteaseUserId: number;
  signal?: AbortSignal;
}

function prefetchImage(url: string): void {
  if (!url || prefetchedCoverUrls.has(url)) return;
  if (prefetchedCoverUrls.size >= MAX_PREFETCHED_COVER_URLS) {
    const oldest = prefetchedCoverUrls.values().next().value;
    if (oldest !== undefined) prefetchedCoverUrls.delete(oldest);
  }
  prefetchedCoverUrls.add(url);

  const image = new Image();
  image.decoding = "async";
  image.src = url;
  void image.decode().catch(() => {});
}

/**
 * 在 AutoMix / 无缝切换的 lookahead 阶段提前预热下一首歌的封面、动封和右栏信息。
 * 全部请求都是旁路异步执行，不阻塞或影响音频过渡；失败静默忽略。
 */
export function prefetchNextTrackAssets(
  track: PlayerTrack,
  { queryClient, accountId, neteaseUserId, signal }: PrefetchNextTrackAssetsOptions,
): void {
  if (signal?.aborted) return;

  const artworkUrl = resolveCoverUrl(track.album?.coverUrl ?? undefined);
  if (artworkUrl) {
    const heroUrl = getSizedImageUrl(artworkUrl, 640);
    prefetchImage(heroUrl);
    if (heroUrl !== artworkUrl) prefetchImage(artworkUrl);
  }

  const provider = track.ref.provider;
  const musicProvider = getMusicProvider(provider);
  const neteaseId = getNeteaseTrackId(track);
  const primaryArtistId = track.artists[0]?.ref.id ?? "";

  if (neteaseId !== null) {
    const title = track.title.trim();
    const artists = track.artists.map((artist) => artist.name.trim()).filter(Boolean);
    if (title.length > 0 && artists.length > 0) {
      void runtime.motionCover
        .resolve({
          provider: "netease",
          id: neteaseId,
          title,
          artists,
          album: track.album?.title ?? null,
          durationMs: Number.isFinite(track.durationMs) ? track.durationMs : null,
          prefetch: true,
        })
        .catch(() => {});
    }

    void queryClient
      .prefetchQuery({
        queryKey: musicQueryKeys.song.wiki(neteaseId, neteaseUserId),
        queryFn: async ({ signal: querySignal }) =>
          normalizeSongWiki(await getSongWiki(neteaseId, querySignal)),
        meta: { persist: true, scope: "account" },
        staleTime: PREFETCH_STALE_TIME_MS,
      })
      .catch(() => {});
  }

  if (primaryArtistId) {
    void queryClient
      .prefetchQuery({
        queryKey: musicQueryKeys.artist.detail(provider, primaryArtistId),
        queryFn: ({ signal: querySignal }) =>
          musicProvider.getArtist({ provider, kind: "artist", id: primaryArtistId }, querySignal),
        meta: { persist: true, scope: "public" },
        staleTime: PREFETCH_STALE_TIME_MS,
      })
      .catch(() => {});

    if (neteaseId !== null) {
      void queryClient
        .prefetchQuery({
          queryKey: musicQueryKeys.mv.artist(primaryArtistId, { limit: NOW_PLAYING_MV_LIMIT }),
          queryFn: async ({ signal: querySignal }) =>
            (await getArtistMVs(primaryArtistId, NOW_PLAYING_MV_LIMIT, 0, querySignal)).data,
          meta: { persist: true, scope: "public" },
          staleTime: PREFETCH_STALE_TIME_MS,
        })
        .catch(() => {});
    }
  }

  if (musicProvider.capabilities.has("comments.read") && track.ref.id) {
    const target = { provider, kind: "track" as const, id: track.ref.id };
    void queryClient
      .prefetchQuery({
        queryKey: musicQueryKeys.comment.hotPreview(
          provider,
          "song",
          track.ref.id,
          NOW_PLAYING_HOT_COMMENTS_LIMIT,
          accountId,
        ),
        queryFn: ({ signal: querySignal }) =>
          musicProvider.getHotComments(target, NOW_PLAYING_HOT_COMMENTS_LIMIT, querySignal),
        meta: { persist: true, scope: "account" },
        staleTime: PREFETCH_STALE_TIME_MS,
      })
      .catch(() => {});
  }
}
