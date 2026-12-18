export type AiModelId = "htdemucs" | "beat_this";

export interface AiModelDescriptor {
  id: AiModelId;
  file: string;
  bytes: number;
  sha256: string;
  /** scopify-models:// URL served by the main process once the model is ready. */
  url: string;
}

export type AiModelState = "missing" | "downloading" | "ready" | "verifying" | "error";

export interface AiModelEntrySnapshot {
  id: AiModelId;
  file: string;
  state: AiModelState;
  /** Expected size of the verified file. */
  bytes: number;
  downloadedBytes: number;
  totalBytes: number;
  mirrorHost: string | null;
  lastError: string | null;
  /** Absolute path of the verified file; null unless state is "ready". */
  filePath: string | null;
  url: string;
}

export interface AiModelsSnapshot {
  directory: string;
  entries: AiModelEntrySnapshot[];
}

export interface AiModelDownloadResult {
  ok: boolean;
  entry: AiModelEntrySnapshot;
  error?: string;
}

export interface AiModelDeleteResult {
  ok: boolean;
  entries: AiModelEntrySnapshot[];
}
