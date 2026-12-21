/**
 * Shared contracts for optional local ONNX runtime & AutoMix enhancer models (P2.5).
 *
 * Security / IPC invariant: renderer-facing snapshots never expose remote download
 * URLs, HuggingFace repository paths, or absolute local filesystem paths.
 */

export type AiModelId = "onnx_runtime" | "beat_this" | "skey" | "mdx_vocal";

export interface AiModelFileSpec {
  /** Flat basename inside the models directory (no path separators). */
  file: string;
  bytes: number;
  sha256: string;
  /** Optional HuggingFace repo (`owner/name`) for mirror URL construction. */
  hfRepo?: string;
  /** Optional path within `hfRepo` (`resolve/main/{hfPath}`). */
  hfPath?: string;
}

export interface AiModelArchiveSpec {
  /** Release archive filename (e.g. `automix-runtime-darwin-arm64.zip`). */
  file: string;
  bytes: number;
  sha256: string;
  /** Exact flat basenames extracted from the ZIP archive and verified on disk. */
  expectedFiles: readonly string[];
  /** Extracted basenames that should receive POSIX executable mode (0o755). */
  executableFiles?: readonly string[];
}

export interface AiModelDescriptor {
  id: AiModelId;
  /** Primary display filename (model file or archive filename). */
  file: string;
  /** Expected total size in bytes (sum of files, or archive size for archive entries). */
  bytes: number;
  /** Primary file or archive SHA-256 hex digest. */
  sha256: string;
  /** All component files for single- or multi-file models (empty for archive entries). */
  files: readonly AiModelFileSpec[];
  /** Present for platform release archive entries such as `onnx_runtime`. */
  archive?: AiModelArchiveSpec;
  /** scopify-models:// URL served by the main process for model files. */
  url: string;
  /** False when the current OS/architecture does not have a supported bundle. */
  supported?: boolean;
}

export type AiModelState = "missing" | "downloading" | "ready" | "verifying" | "error";

export interface AiModelEntryFile {
  /** Flat basename inside the models directory (no path separators or absolute paths). */
  file: string;
  /** Expected file size in bytes when known from the manifest. */
  bytes?: number;
}

export interface AiModelEntrySnapshot {
  id: AiModelId;
  file: string;
  state: AiModelState;
  /** Expected size of the verified file(s) or archive. */
  bytes: number;
  downloadedBytes: number;
  totalBytes: number;
  mirrorHost: string | null;
  lastError: string | null;
  /** Absolute path of the verified primary file inside Main; sanitized to null over IPC. */
  filePath: string | null;
  url: string;
  /** Number of component files belonging to this entry (for multi-file models). */
  fileCount?: number;
  /** Safe flat basenames and optional sizes of constituent files. */
  files?: readonly AiModelEntryFile[];
  /** False when this entry is unsupported on the current platform/OS. */
  supported?: boolean;
}

export interface AiModelsSnapshot {
  /** Models directory inside Main; sanitized to empty string over IPC. */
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
