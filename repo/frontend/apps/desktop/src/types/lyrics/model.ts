import type { VisualizerMode } from "@/components/lyrics/folia/src/types";

/** One lyric text of a {@link LyricSource}: LRC for line timing, YRC for word timing. */
export interface LyricSourceBranch {
  version: number;
  lyric: string | null;
  pureMusic?: boolean;
}

/**
 * The lyric texts the renderer turns into display lines, whichever platform they came from.
 * Persisted with lyric caches, manual matches and imports, so existing fields keep their names.
 */
export interface LyricSource {
  code: number;
  pureMusic?: boolean;
  lrc?: LyricSourceBranch; // 原文歌词（LRC 格式）
  tlyric?: LyricSourceBranch; // 翻译歌词
  romalrc?: LyricSourceBranch; // 罗马音歌词
  yrc?: LyricSourceBranch; // 逐字原文歌词（YRC 格式）
  ytlrc?: LyricSourceBranch; // 逐字翻译歌词
  yromalrc?: LyricSourceBranch; // 逐字罗马音歌词
  /** Fields of older caches and imports are kept as they were stored. */
  [key: string]: unknown;
}

/** A NetEase song selected as the source for another track's lyrics. */
export interface LyricMatchCandidate {
  albumName: string;
  alternateArtistNames?: string[];
  artistNames: string[];
  coverUrl: string | null;
  durationMs: number;
  id: number;
  name: string;
}

/** Persisted manual lyric selection for a song. */
export interface LyricMatchOverride {
  candidate: LyricMatchCandidate;
  lyric: LyricSource;
  matchedAt: number;
}

/** A locally imported lyric file kept alongside, rather than replacing, the online source. */
export interface ImportedLyricOverride {
  fileName: string;
  importedAt: number;
  lyric: LyricSource;
}

export interface AwlrcContainerTracks {
  awlrc?: string;
  lrc?: string;
  rlrc?: string;
  tlrc?: string;
}

/** The active source selected in the Folia-compatible lyrics tab. */
export type LyricSourceSelection = "imported" | "online";

export interface FoliaLineWindow {
  activeIndex: number;
  lastStartedIndex: number;
  sampledAt: number;
  nextChange: number;
}

/** Normalized FFT-derived values, using Folia's 0-255 scale. */
export interface LyricAudioBands {
  bass: number;
  lowMid: number;
  mid: number;
  power: number;
  spectrum: number[];
  treble: number;
  vocal: number;
}

/** One item in a timed lyric credit. */
export interface LyricCreditEntry {
  imageUrl?: string;
  target?: string;
  text: string;
}

/** One chorus interval returned by NetEase, normalized to milliseconds. */
export interface LyricChorusRange {
  endTimeMs: number;
  startTimeMs: number;
}

/**
 * The presentation contract for every lyric renderer.
 *
 * `raw` is the exact API response used to derive this data. It is retained so
 * consumers can access future NetEase fields without needing another request.
 */
export interface LyricData {
  isPureMusic: boolean;
  isWordByWord: boolean;
  lines: LyricDisplayLine[];
  metadata: LyricMetadata;
  raw: LyricSource;
  source: LyricTimingSource;
}

/** A display-ready line shared by the lyric stage and desktop lyric window. */
export interface LyricDisplayLine {
  agentId?: string;
  backgroundVocals?: LyricBackgroundVocal[];
  blockIndex?: number;
  endTimeMs: number;
  romanization?: string;
  startTimeMs: number;
  text: string;
  translation?: string;
  words: LyricWord[];
}

export interface LyricBackgroundVocal {
  endTimeMs: number;
  startTimeMs: number;
  text: string;
  words?: LyricWord[];
}

/** Metadata extracted from standard LRC tags and NetEase timed credit records. */
export interface LyricMetadata {
  album?: string;
  artist?: string;
  by?: string;
  offsetMs?: number;
  timedCredits: LyricTimedCredit[];
  title?: string;
}

/** A timed credit embedded as JSON at the beginning of some NetEase YRC files. */
export interface LyricTimedCredit {
  entries: LyricCreditEntry[];
  startTimeMs: number;
}

/** The timing format selected as the primary display source. */
export type LyricTimingSource = "awlrc" | "lrc" | "none" | "yrc";

/** The Folia visualizer mode persisted by the lyric stage. */
export type LyricVisualizerMode = VisualizerMode;

/** Raw NetEase lyric branches the stage can save back to a file. */
export type LyricExportFormat = "lrc" | "yrc";

/** One timed word or syllable in a display line, measured in milliseconds. */
export interface LyricWord {
  endTimeMs: number;
  startTimeMs: number;
  text: string;
}
