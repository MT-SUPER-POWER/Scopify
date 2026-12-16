import type { FoliaLineWindow, LyricDisplayLine, LyricWord } from "@/types/lyrics/model";
import type { Line as FoliaLine } from "@/components/lyrics/folia/src/types";

/** Positive offsets delay lyrics; negative offsets advance them. */
export function applyLyricOffsetMs(playbackTimeMs: number, lyricOffsetMs: number): number {
  return playbackTimeMs - lyricOffsetMs;
}

export function findActiveLyricLineIndex(lines: LyricDisplayLine[], currentTimeMs: number): number {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (currentTimeMs >= lines[index].startTimeMs) return index;
  }
  return -1;
}

const windows = new WeakMap<FoliaLine[], FoliaLineWindow>();

/** Folia replaces the line array when timing changes. Only rescan on a boundary or a backward seek. */
export function getFoliaLineWindow(lines: FoliaLine[], timeSeconds: number): FoliaLineWindow {
  const cached = windows.get(lines);
  if (cached && cached.sampledAt <= timeSeconds && timeSeconds < cached.nextChange) return cached;

  let activeIndex = -1;
  let lastStartedIndex = -1;
  let nextChange = Infinity;
  // A short overlapping line can end before a previous line. Keep the existing last-active priority.
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    if (!line) continue;
    if (timeSeconds < line.startTime) {
      nextChange = Math.min(nextChange, line.startTime);
      continue;
    }
    if (lastStartedIndex === -1) lastStartedIndex = index;
    const endTime = line.renderHints?.renderEndTime ?? line.endTime;
    if (timeSeconds <= endTime) {
      activeIndex = index;
      nextChange = Math.min(nextChange, endTime);
      break;
    }
  }
  const result = { activeIndex, lastStartedIndex, sampledAt: timeSeconds, nextChange };
  windows.set(lines, result);
  return result;
}

export function findLatestActiveFoliaLineIndex(lines: FoliaLine[], timeSeconds: number): number {
  return getFoliaLineWindow(lines, timeSeconds).activeIndex;
}

export function getWordProgress(word: LyricWord, currentTimeMs: number): number {
  if (currentTimeMs <= word.startTimeMs) return 0;
  if (currentTimeMs >= word.endTimeMs) return 1;

  const duration = word.endTimeMs - word.startTimeMs;
  return duration > 0 ? (currentTimeMs - word.startTimeMs) / duration : 1;
}
