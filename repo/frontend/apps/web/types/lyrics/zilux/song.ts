/** Timing for a single lyric word or token in milliseconds. */
export interface ZiluxWordTiming {
  endMs: number;
  spaceBefore?: boolean;
  startMs: number;
  text: string;
}

/** Timing and text payload for a single lyric line. */
export interface ZiluxLineTiming {
  durationMs: number;
  text: string;
  timeMs: number;
  translation: string;
  words: readonly ZiluxWordTiming[];
}

/** Adapted song payload consumed by Zilux2-derived Canvas/DOM lyric scenes. */
export interface ZiluxSongInput {
  album: string;
  artist: string;
  coverUrl?: string;
  durationMs: number;
  lines: readonly ZiluxLineTiming[];
  lyricOffsetMs?: number;
  title: string;
  trackKey: string;
}

/** Automatically extracted recurring keyword with an assigned highlight color. */
export interface ZiluxKeyword {
  color: string;
  latin: boolean;
  text: string;
}

/** Derived color palette passed to Zilux scenes from the host theme. */
export interface ZiluxTint {
  mode: "solid" | "theme";
  palette: string[];
}
