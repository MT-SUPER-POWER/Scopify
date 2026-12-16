import { useContext, useEffect, useState, useSyncExternalStore } from "react";

import { PlaybackProjectionContext } from "@/components/player/PlaybackProjectionProvider";
import { PLAYBACK_PROGRESS_SAMPLE_INTERVAL_MS } from "@/constants/performance";
import { subscribePlaybackFrames } from "@/lib/playbackProjection/frameClock";
import { usePerformanceStore } from "@/store/module/performance";
import type { PlaybackProjectionExternalStore } from "@/types/playback/transport";

export function usePlaybackProjection<TLyrics = unknown>() {
  const store = usePlaybackProjectionStore<TLyrics>();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** Samples the Replica clock locally; callers never supply wall time or protocol metadata. */
export function usePlaybackPosition(enabled = true): number {
  const store = usePlaybackProjectionStore();
  const [positionMs, setPositionMs] = useState(() => store.getSnapshot().positionMs);
  const intervalMs = usePerformanceStore(
    (state) => PLAYBACK_PROGRESS_SAMPLE_INTERVAL_MS[state.progressRefreshRate],
  );

  useEffect(() => {
    if (!enabled) return;
    return subscribePlaybackFrames(store, { intervalMs, onPosition: setPositionMs });
  }, [enabled, intervalMs, store]);

  return positionMs;
}

/** Explicit unit alias for consumers that expose several time scales. */
export const usePlaybackPositionMs = usePlaybackPosition;

export function usePlaybackProjectionStore<TLyrics = unknown>() {
  const store = useContext(PlaybackProjectionContext);
  if (!store) {
    throw new Error("Playback hooks must be used within a PlaybackProjectionProvider");
  }
  return store as PlaybackProjectionExternalStore<TLyrics>;
}
