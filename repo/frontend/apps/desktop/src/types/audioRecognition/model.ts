import type { MusicProvider } from "@scopify/music-domain/identity";

import type { PlayerTrack } from "@/types/player/model";

/** 听歌识曲的音频输入来源。 */
export type AudioRecognitionInputMode = "microphone" | "file";

/** 听歌识曲状态机的阶段。 */
export type AudioRecognitionPhase =
  "idle" | "preparing" | "listening" | "matching" | "matched" | "no-match" | "error";

/** 麦克风仍在收音时，最近一次片段比对的进度。 */
export type RollingMatchStatus = "idle" | "matching" | "no-match" | "failed";

export type RecognitionExitStage = "idle" | "confirm" | "dive" | "reveal" | "fade";

export interface RecognitionRedirect {
  track: PlayerTrack;
  keyword: string;
  source: "match" | "history";
  provider: MusicProvider;
}

/** 由音频能量峰值转换出的海面水滴脉冲参数。 */
export interface AudioPulse {
  radius: number;
  strength: number;
}

/** `useAudioRecognition` 的可选回调配置。 */
export interface UseAudioRecognitionOptions {
  /** 直接在采集帧回调内触发，避免高频音频脉冲经过 React 状态。 */
  onAudioPulse?: (pulse: AudioPulse) => void;
}

/** Worklet 发送的原始单声道采样。 */
export interface WorkletPcmMessage {
  chunk: Float32Array;
  endTime: number;
}

export interface PcmCaptureHandlers {
  signal: AbortSignal;
  /** 波形和频谱共用采集缓冲区，须在回调内消费。 */
  onFrame: (
    samples8k: Float32Array,
    wave: Float32Array,
    spectrum: Uint8Array,
    rate: number,
  ) => void;
  onEnded: () => void;
}

export interface PcmCaptureSession {
  stop: () => Promise<void>;
}

export interface MicrophoneRecording {
  samples: Float32Array;
  length: number;
  finish: () => void;
  capture?: PcmCaptureSession;
  timer?: ReturnType<typeof setTimeout>;
}

/** 听歌识曲错误类型，供 UI 映射到对应文案与恢复操作。 */
export type AudioRecognitionErrorCode =
  | "unsupported-provider"
  | "permission-denied"
  | "loopback-unavailable"
  | "no-audio-input"
  | "recording-too-short"
  | "audio-too-quiet"
  | "decode-failed"
  | "fingerprint-failed"
  | "network-failed";

/** 单条识别候选结果。 */
export interface AudioRecognitionResult {
  track: PlayerTrack;
  startTimeMs: number | null;
}

/** 持久化到本地的近期识曲历史记录。 */
export interface AudioRecognitionHistoryEntry {
  id: string;
  recognizedAt: number;
  startTimeMs: number | null;
  track: PlayerTrack;
}

/** 带有稳定错误码的识曲异常。 */
export class AudioRecognitionError extends Error {
  readonly code: AudioRecognitionErrorCode;

  constructor(code: AudioRecognitionErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AudioRecognitionError";
    this.code = code;
  }
}
