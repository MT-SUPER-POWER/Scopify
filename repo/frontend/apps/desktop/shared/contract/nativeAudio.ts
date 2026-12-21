export type NativeAudioSource = { kind: "file"; path: string } | { kind: "remote"; url: string };

export type NativeAudioTransitionPreference = "balanced" | "conservative" | "eager";
export type NativeAudioTransitionMode = "automix" | "crossfade" | "gapless";
export type NativeAudioTransitionReason = "deadline" | "eof" | "planned" | "quiet";

export interface NativeAudioAutoMixEnvelope {
  endSeconds: number;
  startSeconds: number;
}

export interface NativeAudioAutoMixPlan {
  durationSeconds: number;
  envelopes: NativeAudioAutoMixEnvelope[];
  inStartSeconds: number;
  levelRatio: number;
  outStartSeconds: number;
  outgoingRate: number;
}

export interface NativeAudioLoadRequest {
  autoPlay?: boolean;
  loadId: string;
  source: NativeAudioSource;
  startPositionMs?: number;
}

export interface NativeAudioPrepareNextRequest {
  preparedId: string;
  source: NativeAudioSource;
  startPositionMs?: number;
}

export interface NativeAudioTransitionRequest {
  automix?: NativeAudioAutoMixPlan;
  currentEndMs?: number;
  gapless?: boolean;
  nextEndMs?: number;
  preference: NativeAudioTransitionPreference;
  preparedId: string;
  remainingMs: number;
  source: NativeAudioSource;
}

export type NativeAudioPhase =
  "ended" | "error" | "idle" | "loading" | "paused" | "playing" | "stopped";

export type NativeAudioFailureKind = "decode" | "output" | "source" | "unknown";

export interface NativeAudioFailure {
  kind: NativeAudioFailureKind;
  message: string;
  retryable: boolean;
}

export interface NativeAudioDevice {
  id: string;
  isDefault: boolean;
  name: string;
}

export interface NativeAudioStreamInfo {
  deviceName: string;
  isEqualizerActive: boolean;
  isExclusive: boolean;
  isLimiterActive: boolean;
  isNormalizationActive: boolean;
  isResampling: boolean;
  isTempoActive: boolean;
  outputBits: number;
  outputChannels: number;
  outputSampleRate: number;
  sourceBits: number;
  sourceSampleRate: number;
  speed: number;
}

export interface NativeAudioFftData {
  ldata: number[];
  rdata: number[];
}

/**
 * Safe for IPC/state projection: deliberately excludes source URLs and
 * absolute local file paths. All time values use milliseconds and volume uses 0..100.
 */
export interface NativeAudioSnapshot {
  durationMs: number;
  error: NativeAudioFailure | null;
  generation: number;
  loadId: string | null;
  phase: NativeAudioPhase;
  playbackRate: number;
  positionMs: number;
  volume: number;
}

export type NativeAudioAvailability =
  | { available: true; modulePath: string | null }
  | {
      available: false;
      diagnostic: string;
      reason: string;
    };

export type NativeAudioOperationResult =
  | { snapshot: NativeAudioSnapshot; status: "accepted" }
  | { diagnostic: string; reason: string; status: "rejected" | "unavailable" };

export type NativeAudioPrepareResult =
  | { prepared: boolean; preparedId: string; status: "accepted" }
  | { diagnostic: string; reason: string; status: "rejected" | "unavailable" };

export type NativeAudioTransitionResult =
  | {
      completed: boolean;
      durationMs: number;
      preparedPositionMs: number | null;
      snapshot: NativeAudioSnapshot;
      status: "accepted";
    }
  | { diagnostic: string; reason: string; status: "rejected" | "unavailable" };

export type NativeAudioTailAnalysisResult =
  | { status: "accepted"; tailEndMs: number | null }
  | { diagnostic: string; reason: string; status: "rejected" | "unavailable" };

export type NativeAudioEvent =
  | {
      snapshot: NativeAudioSnapshot;
      type:
        | "ended"
        | "loaded"
        | "output-failed"
        | "output-stalled"
        | "position"
        | "source-error"
        | "state-changed";
    }
  | {
      reason: string;
      snapshot: NativeAudioSnapshot;
      type: "output-fallback";
    }
  | {
      active: boolean;
      fadeSeconds?: number;
      mode?: NativeAudioTransitionMode;
      preparedId?: string;
      reason?: NativeAudioTransitionReason;
      snapshot: NativeAudioSnapshot;
      type: "transition-changed";
    }
  | {
      defaultChanged: boolean;
      type: "device-change";
    };
