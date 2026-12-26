import type { PlayerTrack } from "@/types/player/model";

/** 听歌识曲的音频输入来源。 */
export type AudioRecognitionInputMode = "system" | "microphone" | "file";

/** 听歌识曲状态机的阶段。 */
export type AudioRecognitionPhase =
  "idle" | "listening" | "matching" | "matched" | "no-match" | "error";

/** 听歌识曲错误类型，供 UI 映射到对应文案与恢复操作。 */
export type AudioRecognitionErrorCode =
  | "unsupported-provider"
  | "permission-denied"
  | "loopback-unavailable"
  | "no-audio-input"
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
