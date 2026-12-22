import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { useAuth } from "@/hooks/auth/useAuth";
import { useActiveAccount } from "@/hooks/auth/useProviderAccounts";
import { prefetchNextTrackAssets } from "@/lib/player/prefetchNextTrackAssets";
import { playerTrackKey } from "@/lib/player/trackIdentity";
import { peekNextPlayerTrack, usePlayerStore } from "@/store/module/player";

/** 切歌稳定后再预热下一首，避免连续手动切歌时对中间曲目发起无效请求。 */
const PREFETCH_DEBOUNCE_MS = 1_200;

/**
 * 独立的下一曲资源预热机制（不依赖 AutoMix / 无缝切换开关）。
 * 在当前歌曲稳定播放时，旁路预热下一首的静态封面、动态封面与右栏正在播放信息。
 */
export function useNextTrackPrefetch(): void {
  const queryClient = useQueryClient();
  const activeAccount = useActiveAccount();
  const { userId: neteaseRawUserId, isAuthenticated: isNeteaseAuthenticated } = useAuth();
  const accountId = activeAccount.profile?.accountId ?? "";
  const neteaseUserId = isNeteaseAuthenticated ? (neteaseRawUserId ?? 0) : 0;

  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const queue = usePlayerStore((state) => state.queue);
  const queueIndex = usePlayerStore((state) => state.queueIndex);
  const isShuffle = usePlayerStore((state) => state.isShuffle);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const isPlaying = usePlayerStore((state) => state.isPlaying);

  const lastPrefetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isPlaying || !currentTrack || repeatMode === "one") return;

    const nextTrack = peekNextPlayerTrack();
    if (!nextTrack) return;

    const currentKey = playerTrackKey(currentTrack);
    const nextKey = playerTrackKey(nextTrack);
    if (nextKey === currentKey) return;

    const dedupeKey = `${nextKey}:${accountId}:${neteaseUserId}`;
    if (lastPrefetchedKeyRef.current === dedupeKey) return;

    const abortController = new AbortController();
    const timerId = window.setTimeout(() => {
      if (abortController.signal.aborted) return;
      lastPrefetchedKeyRef.current = dedupeKey;
      prefetchNextTrackAssets(nextTrack, {
        queryClient,
        accountId,
        neteaseUserId,
        signal: abortController.signal,
      });
    }, PREFETCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timerId);
      abortController.abort();
    };
  }, [
    accountId,
    currentTrack,
    isPlaying,
    isShuffle,
    neteaseUserId,
    queryClient,
    queue,
    queueIndex,
    repeatMode,
  ]);
}
