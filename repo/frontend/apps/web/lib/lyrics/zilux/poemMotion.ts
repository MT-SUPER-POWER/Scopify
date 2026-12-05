/*
 * Adapted from Zilux2 (https://github.com/KaFuuChino2006/Zilux2, MIT License).
 * Deterministic playback-time camera interpolation for Poem (长镜流诗).
 */

/** Clamps a number to [0, 1]. */
export const poemClamp = (value: number): number => Math.max(0, Math.min(1, value));

/** Quintic smoothstep curve for continuous camera transitions. */
export const poemEase = (value: number): number => {
  const t = poemClamp(value);
  return t * t * t * (10 + t * (-15 + t * 6));
};

/** Binary-search lookup of the active lyric line index at `timeMs`. */
export function poemActiveIndex(starts: readonly number[], timeMs: number): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((starts[middle] ?? 0) <= timeMs) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/**
 * Computes a continuous fractional line position along the lyric list.
 * Neighboring transition windows never overlap, even in rapid lyrics, and
 * seeking to any timestamp deterministically yields the same camera position.
 */
export function poemCamera(starts: readonly number[], timeMs: number): number {
  if (starts.length < 2) return 0;
  const active = poemActiveIndex(starts, timeMs);
  for (const next of [Math.max(1, active), Math.max(1, active + 1)]) {
    if (next >= starts.length) continue;
    const nextStart = starts[next];
    const prevStart = starts[next - 1];
    if (nextStart === undefined || prevStart === undefined) continue;
    const afterStart = starts[next + 1] ?? nextStart + 2000;
    const before = Math.min(380, Math.max(0, nextStart - prevStart) * 0.32);
    const after = Math.min(620, Math.max(0, afterStart - nextStart) * 0.44);
    const begin = nextStart - before;
    const end = nextStart + after;
    if (timeMs >= begin && timeMs <= end && end > begin) {
      return next - 1 + poemEase((timeMs - begin) / (end - begin));
    }
  }
  return Math.max(0, Math.min(starts.length - 1, active));
}
