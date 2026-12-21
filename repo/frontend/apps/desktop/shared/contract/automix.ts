/**
 * Shared contracts and constants for HyPlayer-style native AutoMix (P2.3).
 *
 * Security / IPC invariant: status and plan payloads deliberately exclude
 * remote stream URLs and absolute local filesystem paths.
 */

export const AUTOMIX_ANALYSIS_SCHEMA_VERSION = 1;
export const AUTOMIX_PROFILE_KEY_PREFIX = `automix-profile:v${AUTOMIX_ANALYSIS_SCHEMA_VERSION}:`;
export const AUTOMIX_FRAME_MS = 100;
export const AUTOMIX_DEFAULT_PROFILE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const AUTOMIX_ENGINE_BOUNDS = {
  minDurationSec: 1.0,
  maxDurationSec: 18.0,
  minOutgoingRate: 0.92,
  maxOutgoingRate: 1.08,
  minIncomingRate: 0.92,
  maxIncomingRate: 1.08,
  minLevelRatio: 0.5,
  maxLevelRatio: 2.0,
} as const;

export const MIX_TECHNIQUES = ["gapless", "crossfade", "beat-mix", "filter-cut"] as const;
export const MIX_FORMS = [
  "beat-blend",
  "filter-blend",
  "filter-beats",
  "play-out",
  "reverb-tail",
  "gapless",
  "crossfade",
] as const;

export type AutoMixMode = "off" | "gapless" | "crossfade" | "automix";
export type CrossfadePreference = "conservative" | "balanced" | "eager";

export interface CrossfadePreferenceSpec {
  maxFadeSec: number;
  searchWindowSec: number;
  quietThreshold: number;
  consecutiveQuietFrames: number;
}

export const AUTOMIX_CROSSFADE_PREFERENCES: Record<CrossfadePreference, CrossfadePreferenceSpec> = {
  conservative: {
    maxFadeSec: 3.0,
    searchWindowSec: 1.0,
    quietThreshold: 0.04,
    consecutiveQuietFrames: 4,
  },
  balanced: {
    maxFadeSec: 3.6,
    searchWindowSec: 2.0,
    quietThreshold: 0.04,
    consecutiveQuietFrames: 4,
  },
  eager: {
    maxFadeSec: 5.0,
    searchWindowSec: 3.0,
    quietThreshold: 0.06,
    consecutiveQuietFrames: 3,
  },
};

export interface AutoMixConfig {
  mode: AutoMixMode;
  crossfadePreference: CrossfadePreference;
  allowZeroModelFallback: boolean;
}

export type AutoMixStage =
  "idle" | "preloading" | "analyzing" | "planning" | "armed" | "transitioning" | "fallback";

export type MixEnding = "hard" | "ring-out" | "fade-out";
export type MixTechnique = (typeof MIX_TECHNIQUES)[number];
export type MixForm = (typeof MIX_FORMS)[number];

/** Sanitized AutoMix runtime status safe for IPC/renderer display. */
export interface AutoMixStatus {
  stage: AutoMixStage;
  mode: AutoMixMode;
  active: boolean;
  technique: MixTechnique | null;
  form: MixForm | null;
  reason: string | null;
  durationSec: number | null;
  score: number | null;
  outStartSec: number | null;
  inStartSec: number | null;
  trackKey: string | null;
  updatedAt: number;
}

export interface MixEndingClassification {
  kind: MixEnding;
  confidence: number;
  tailSlopeDbPerSec: number;
  decayDurationSec: number;
  trailingSilenceSec: number;
}

export interface TempoRun {
  startSec: number;
  endSec: number;
  bpm: number;
  /** Stability score in [0, 1]; higher means lower tempo drift. */
  stability: number;
  /** Beat confidence score in [0, 1]. */
  confidence: number;
}

export type MusicSectionKind = "intro" | "verse" | "chorus" | "bridge" | "outro";

export interface MusicSection {
  kind: MusicSectionKind;
  startSec: number;
  endSec: number;
  energy: number;
  novelty: number;
}

export interface LyricTimingSpan {
  startSec: number;
  endSec: number;
  text?: string;
  confidence?: number;
  isCredit?: boolean;
}

export type VocalActivitySource = "dsp" | "lyric" | "fused" | "uvr";

export interface VocalActivityCurve {
  frameMs: number;
  source: VocalActivitySource;
  /** Probability per frame aligned to `frameMs`, values in [0, 1]. */
  values: number[];
}

export type PitchClass = "C" | "C#" | "D" | "D#" | "E" | "F" | "F#" | "G" | "G#" | "A" | "A#" | "B";

export type MusicalMode = "major" | "minor";

export interface TrackKeyInfo {
  pitchClass: PitchClass;
  mode: MusicalMode;
  /** Camelot wheel notation: "1A".."12A" (minor) or "1B".."12B" (major). */
  camelot: string;
  confidence: number;
  /** Mean L2-normalized 12-dim chroma vector ordered C..B. */
  chroma: number[];
}

export interface TrackLoudnessSummary {
  integratedRms: number;
  integratedDb: number;
  headRms: number;
  tailRms: number;
  dynamicRangeDb: number;
  peakRms: number;
}

export type AutoMixEnhancerId = "beat_this" | "skey" | "mdx_vocal";

export interface TrackAnalysisSources {
  rhythm: "dsp" | "beat-this";
  key: "dsp" | "skey";
  vocal: "dsp" | "uvr";
}

/**
 * Versioned, compact, JSON-serializable full-track analysis profile stored in
 * CacheHost `kv_cache` (`scope = "playback"`, `category = "automix-profile"`).
 * Contains no raw PCM audio and no filesystem paths or URLs.
 */
export interface TrackAnalysis {
  schemaVersion: number;
  trackKey: string;
  analyzedAt: number;
  durationSec: number;
  firstAudibleSec: number;
  lastAudibleSec: number;
  trailingSilenceSec: number;
  frameMs: number;
  bpm: number;
  bpmConfidence: number;
  beatsSec: number[];
  downbeatsSec: number[];
  tempoRuns: TempoRun[];
  sections: MusicSection[];
  key: TrackKeyInfo;
  ending: MixEndingClassification;
  loudness: TrackLoudnessSummary;
  /** 100 ms RMS energy envelope. */
  energyCurve: number[];
  /** 100 ms normalized onset strength curve in [0, 1]. */
  onsetCurve: number[];
  /** 100 ms normalized spectral centroid in [0, 1]. */
  spectralCentroidNorm: number[];
  /** 100 ms DSP vocal-band activity probability in [0, 1]. */
  dspVocalCurve: number[];
  /** Optional P2.5 UVR MDX-Net vocal activity curve in [0, 1] (timeline only, no stems). */
  uvrVocalCurve?: number[] | VocalActivityCurve;
  /** Optional P2.5 ONNX enhancers already applied to this profile. */
  enhancers?: readonly AutoMixEnhancerId[];
  sources: TrackAnalysisSources;
}

/** Named 13-dimension MixScore vector; every dimension is finite in [0, 1]. */
export interface MixScoreDimensions {
  tempoCompatibility: number;
  tempoStability: number;
  harmonicCompatibility: number;
  beatGridAlignment: number;
  vocalClashAvoidance: number;
  endingMatch: number;
  energyContinuity: number;
  loudnessMatch: number;
  sectionBoundary: number;
  spectralBalance: number;
  durationFit: number;
  onsetAttackProfile: number;
  antiRepetition: number;
}

export interface MixScoreBreakdown {
  dimensions: MixScoreDimensions;
  weightedBase: number;
  antiRepetitionPenalty: number;
  total: number;
}

export interface FilterSweepPlan {
  type: "hpf" | "lpf" | "both";
  startFreqHz: number;
  endFreqHz: number;
  q: number;
  outgoingHpf: boolean;
  incomingLpf: boolean;
}

export interface ReverbTailPlan {
  decaySec: number;
  wetMix: number;
  damping: number;
  preDelayMs: number;
}

export interface MixTransitionPlan {
  technique: MixTechnique;
  form: MixForm;
  outStartSec: number;
  inStartSec: number;
  durationSec: number;
  outgoingRate: number;
  incomingRate: number;
  rampBackSec: number;
  levelRatio: number;
  filterSweep?: FilterSweepPlan;
  reverbTail?: ReverbTailPlan;
  score: MixScoreBreakdown;
  reason: string;
}

export type MixDecision = MixTransitionPlan;

export interface MixHistoryEntry {
  technique: MixTechnique;
  form: MixForm;
  timestamp?: number;
}

/**
 * Pure-TS mirror of native `JsAutoMixFeatures` from `src/bindings/analysis.rs`.
 * Avoids coupling pure DSP modules to the generated `.node` binding declarations.
 */
export interface AutomixFeatureInput {
  startSeconds: number;
  endSeconds: number;
  firstAudibleSeconds: number;
  lastAudibleSeconds: number;
  levels: Float32Array | readonly number[];
  chroma: Float32Array | readonly number[];
  mel?: Float32Array | readonly number[];
  /** Number of mel bands per frame; defaults to 128 matching `analysis.rs`. */
  melBands?: number;
  /** Duration of each mel frame in milliseconds; defaults to 20 ms (`HOP=441 @ 22050 Hz`). */
  melFrameMs?: number;
}

/** Maps each MixForm to its parent MixTechnique. */
export const MIX_FORM_TECHNIQUE: Record<MixForm, MixTechnique> = {
  gapless: "gapless",
  crossfade: "crossfade",
  "play-out": "crossfade",
  "beat-blend": "beat-mix",
  "filter-blend": "filter-cut",
  "filter-beats": "filter-cut",
  "reverb-tail": "filter-cut",
};

export type AutoMixConfigPatch = Partial<AutoMixConfig>;

/**
 * Renderer -> Main track descriptor for lookahead scheduling.
 * `sourceUrl` and `headers` remain strictly inside Main and are never echoed in `AutoMixStatus`.
 */
export interface AutoMixTrackDescriptor {
  trackKey: string;
  sourceUrl?: string;
  headers?: Record<string, string>;
  durationMs?: number;
  endMs?: number;
  albumKey?: string;
  lyrics?: LyricTimingSpan[];
}

export interface AutoMixLookaheadRequest {
  sessionId: string;
  preparedId?: string;
  current: AutoMixTrackDescriptor;
  next: AutoMixTrackDescriptor;
  positionMs: number;
  durationMs: number;
  playbackRate?: number;
  pitchSemitones?: number;
  repeatMode?: string;
  isPlaying?: boolean;
  currentLyrics?: LyricTimingSpan[];
  nextLyrics?: LyricTimingSpan[];
  sameAlbumGapless?: boolean;
}

export interface AutoMixSyncResult {
  status: "armed" | "cancelled" | "error" | "fallback" | "skipped";
  preparedId: string | null;
  autoMixStatus: AutoMixStatus;
  reason: string | null;
}
