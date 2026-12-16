import type { Line } from "@/components/lyrics/folia/src/types";
import type { PlaybackProjectionExternalStore } from "@/types/playback/transport";
import { subscribePlaybackFrames } from "@/lib/playbackProjection/frameClock";
import { applyLyricOffsetMs, getFoliaLineWindow } from "@/lib/lyrics/timeline";
import type { FoliaLineWindow } from "@/types/lyrics/model";

/** Non-negative cursors are active lines; -1 is the intro; -(index + 2) is a gap after index. */
function cursorFor({ activeIndex, lastStartedIndex }: FoliaLineWindow) {
  return activeIndex >= 0 ? activeIndex : -(lastStartedIndex + 2);
}

export function getCompanionLyricCursor(lines: Line[], timeSeconds: number): number {
  return cursorFor(getFoliaLineWindow(lines, timeSeconds));
}

export function createCompanionLyricClock(
  store: PlaybackProjectionExternalStore,
  lines: Line[],
  offsetMs: number,
) {
  const read = (positionMs: number) =>
    getFoliaLineWindow(lines, applyLyricOffsetMs(positionMs, offsetMs) / 1_000);
  let current = read(store.samplePositionMs());
  let unsubscribe: (() => void) | null = null;
  const listeners = new Set<() => void>();

  const onPosition = (positionMs: number) => {
    const previous = cursorFor(current);
    current = read(positionMs);
    if (cursorFor(current) !== previous) {
      for (const listener of [...listeners]) listener();
    }
  };

  return {
    getSnapshot: () => cursorFor(current),
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1 && lines.length > 0) {
        unsubscribe = subscribePlaybackFrames(store, {
          onPosition,
          nextPositionMs: () => current.nextChange * 1_000 + offsetMs,
        });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        unsubscribe?.();
        unsubscribe = null;
      };
    },
  };
}
