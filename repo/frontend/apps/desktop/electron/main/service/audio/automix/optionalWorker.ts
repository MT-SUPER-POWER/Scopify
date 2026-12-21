/**
 * Optional low-priority ONNX worker runner for HyPlayer-style AutoMix (P2.5).
 *
 * Spawns the short-lived `automix-worker` subprocess only when one or more
 * optional enhancer models (`beat_this`, `skey`, `mdx_vocal`) are installed
 * and not yet recorded in `TrackAnalysis.enhancers`. Exits immediately after
 * each task so inference RAM returns to the OS. Zero error when no models are
 * installed, and graceful per-model fallback on any failure.
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AUTOMIX_FRAME_MS,
  type AutoMixEnhancerId,
  type MusicalMode,
  type PitchClass,
  type TrackAnalysis,
  type VocalActivityCurve,
} from "@shared/contract/automix";
import type { NativeAudioHost } from "@/types/nativeAudio";
import type { AiModelsService } from "@main/service/aiModels";
import { getOnnxRuntimePrimaryLibrary } from "@main/service/aiModels/manifest";
import { detectTempoRuns } from "./trackAnalysis";

export const AUTOMIX_ENHANCER_ORDER: readonly AutoMixEnhancerId[] = [
  "beat_this",
  "skey",
  "mdx_vocal",
] as const;

const DEFAULT_TIMEOUT_MS = 90_000;
const MAX_STDOUT_BYTES = 4 * 1024 * 1024;
const MAX_STDERR_BYTES = 16 * 1024;
const MONO_SAMPLE_RATE = 22_050;
const MONO_MAX_SECONDS = 300;
const MDX_SAMPLE_RATE = 44_100;
/** Matches Rust `STEM_SECONDS = 24.0` in `native/audio-engine/src/analysis.rs`. */
const MDX_WINDOW_SECONDS = 24;
const KILL_GRACE_MS = 1_500;

const PITCH_CLASSES: readonly PitchClass[] = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

const MAJOR_CAMELOT: readonly string[] = [
  "8B",
  "3B",
  "10B",
  "5B",
  "12B",
  "7B",
  "2B",
  "9B",
  "4B",
  "11B",
  "6B",
  "1B",
];

const MINOR_CAMELOT: readonly string[] = [
  "5A",
  "12A",
  "7A",
  "2A",
  "9A",
  "4A",
  "11A",
  "6A",
  "1A",
  "8A",
  "3A",
  "10A",
];

export interface AutoMixWorkerRequest {
  kind: AutoMixEnhancerId;
  modelPath: string;
  auxPath?: string;
  inputPath: string;
  ortLibPath?: string;
  cpuOnly?: boolean;
  offsetSeconds?: number;
}

export interface AutoMixWorkerResponse {
  kind: AutoMixEnhancerId;
  result: unknown;
  backend?: string;
  memoryMb?: number;
  seconds?: number;
}

export interface BeatThisWorkerResult {
  bpm: number;
  confidence: number;
  beats: number[];
  downbeats: number[];
}

export interface SKeyWorkerResult {
  key: number;
  confidence: number;
  camelot?: string;
}

export interface MdxVocalWorkerResult {
  offsetSec: number;
  stepSec: number;
  values: number[];
}

export type WorkerRunner = (
  workerPath: string,
  request: AutoMixWorkerRequest,
  options: { signal?: AbortSignal; timeoutMs: number },
) => Promise<AutoMixWorkerResponse>;

export interface EnhanceTrackAnalysisInput {
  analysis: TrackAnalysis;
  localPath: string;
  aiModels: AiModelsService;
  nativeAudioHost: NativeAudioHost;
  signal?: AbortSignal;
  workerPath?: string | null;
  ortLibPath?: string | null;
  runWorker?: WorkerRunner;
  timeoutMs?: number;
  onLog?: (level: "info" | "warn" | "error", message: string) => void;
}

export interface EnhanceTrackAnalysisResult {
  analysis: TrackAnalysis;
  applied: AutoMixEnhancerId[];
  changed: boolean;
}

export interface AutoMixOptionalWorker {
  enhance(input: {
    analysis: TrackAnalysis;
    localPath: string;
    signal?: AbortSignal;
  }): Promise<EnhanceTrackAnalysisResult>;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value <= min ? min : value >= max ? max : value;
}

function round3(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0;
}

function round4(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
}

function sanitizeLogText(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/file:\/\/[^\s"'<>]+/gi, "[path]")
    .replace(/[A-Za-z]:\\[^\s"'<>]+/g, "[path]")
    .replace(/(^|[\s"'(:])(?:\/[A-Za-z0-9._-]+){2,}/g, "$1[path]");
}

function workerExecutableName(platform: NodeJS.Platform = process.platform): string {
  return platform === "win32" ? "automix-worker.exe" : "automix-worker";
}

/**
 * Locates the standalone `automix-worker` binary across packaged Electron
 * `resourcesPath` candidates and the dev Cargo release output directory.
 */
export function locateAutoMixWorker(options?: {
  resourcesPath?: string;
  appPath?: string;
  platform?: NodeJS.Platform;
  exists?: (path: string) => boolean;
}): string | null {
  const platform = options?.platform ?? process.platform;
  const exists = options?.exists ?? existsSync;
  const exe = workerExecutableName(platform);
  const candidates: string[] = [];

  const resourcesPath =
    options?.resourcesPath ??
    (typeof process.resourcesPath === "string" ? process.resourcesPath : undefined);
  if (resourcesPath) {
    candidates.push(join(resourcesPath, "native", "automix-worker", exe));
    candidates.push(join(resourcesPath, "native", exe));
    candidates.push(join(resourcesPath, "automix-worker", exe));
    candidates.push(join(resourcesPath, exe));
  }

  if (options?.appPath) {
    candidates.push(join(options.appPath, "native", "automix-worker", "target", "release", exe));
  }

  const moduleDir = dirname(fileURLToPath(import.meta.url));
  candidates.push(resolve(moduleDir, "../../../../../native/automix-worker/target/release", exe));
  candidates.push(resolve(moduleDir, "../../../native/automix-worker/target/release", exe));
  candidates.push(resolve(process.cwd(), "native/automix-worker/target/release", exe));
  candidates.push(
    resolve(process.cwd(), "repo/frontend/apps/desktop/native/automix-worker/target/release", exe),
  );

  for (const candidate of candidates) {
    if (exists(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resolves the platform ONNX Runtime dynamic library path from `aiModels`
 * (preferred) or `ORT_DYLIB_PATH` environment override.
 */
export function locateOrtLibrary(
  aiModels: AiModelsService,
  options?: {
    platform?: NodeJS.Platform;
    envPath?: string | undefined;
    exists?: (path: string) => boolean;
  },
): string | null {
  const platform = options?.platform ?? process.platform;
  const exists = options?.exists ?? existsSync;
  const primaryLib = getOnnxRuntimePrimaryLibrary(platform);
  const runtimePaths = aiModels.getModelPaths("onnx_runtime");
  if (runtimePaths) {
    const candidate = runtimePaths.files[primaryLib];
    if (candidate) return candidate;
  }
  const envPath = (options?.envPath ?? process.env.ORT_DYLIB_PATH)?.trim();
  if (envPath && exists(envPath)) {
    return envPath;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseFiniteArray(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const out: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    out.push(item);
  }
  return out;
}

export function parseBeatThisResult(raw: unknown): BeatThisWorkerResult | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.bpm !== "number" || !Number.isFinite(raw.bpm) || raw.bpm <= 0) return null;
  if (typeof raw.confidence !== "number" || !Number.isFinite(raw.confidence)) return null;
  const beats = parseFiniteArray(raw.beats);
  const downbeats = parseFiniteArray(raw.downbeats);
  if (!beats || !downbeats || beats.length === 0) return null;
  return {
    bpm: Math.round(raw.bpm * 100) / 100,
    confidence: round4(clamp(raw.confidence, 0, 1)),
    beats: beats.map((t) => round3(Math.max(0, t))),
    downbeats: downbeats.map((t) => round3(Math.max(0, t))),
  };
}

export function parseSKeyResult(raw: unknown): SKeyWorkerResult | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.key !== "number" || !Number.isInteger(raw.key) || raw.key < 0 || raw.key > 23) {
    return null;
  }
  if (typeof raw.confidence !== "number" || !Number.isFinite(raw.confidence)) return null;
  return {
    key: raw.key,
    confidence: round4(clamp(raw.confidence, 0, 1)),
    ...(typeof raw.camelot === "string" ? { camelot: raw.camelot } : {}),
  };
}

export function parseMdxVocalResult(raw: unknown): MdxVocalWorkerResult | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.offsetSec !== "number" || !Number.isFinite(raw.offsetSec) || raw.offsetSec < 0) {
    return null;
  }
  if (typeof raw.stepSec !== "number" || !Number.isFinite(raw.stepSec) || raw.stepSec <= 0) {
    return null;
  }
  const values = parseFiniteArray(raw.values);
  if (!values || values.length === 0) return null;
  return {
    offsetSec: raw.offsetSec,
    stepSec: raw.stepSec,
    values: values.map((v) => round4(clamp(v, 0, 1))),
  };
}

function keyIndexToInfo(
  keyIndex: number,
  confidence: number,
  chroma: number[],
): TrackAnalysis["key"] {
  const mode: MusicalMode = keyIndex < 12 ? "major" : "minor";
  const pc = keyIndex % 12;
  return {
    pitchClass: PITCH_CLASSES[pc],
    mode,
    camelot: mode === "major" ? MAJOR_CAMELOT[pc] : MINOR_CAMELOT[pc],
    confidence,
    chroma,
  };
}

function mergeUvrCurve(
  analysis: TrackAnalysis,
  mdxResult: MdxVocalWorkerResult,
): VocalActivityCurve {
  const frameMs = analysis.frameMs > 0 ? analysis.frameMs : AUTOMIX_FRAME_MS;
  const frameSec = frameMs / 1_000;
  const existingBase = Array.isArray(analysis.uvrVocalCurve)
    ? analysis.uvrVocalCurve
    : analysis.uvrVocalCurve?.values;
  const baseSource =
    existingBase && existingBase.length > 0 ? existingBase : analysis.dspVocalCurve;
  const targetLen = Math.max(
    baseSource.length,
    analysis.energyCurve.length,
    Math.ceil(Math.max(0, analysis.durationSec) / frameSec),
  );
  const merged = new Array<number>(targetLen);
  for (let i = 0; i < targetLen; i++) {
    merged[i] = round4(clamp(baseSource[i] ?? 0, 0, 1));
  }
  for (let i = 0; i < mdxResult.values.length; i++) {
    const t = mdxResult.offsetSec + i * mdxResult.stepSec;
    const idx = Math.round(t / frameSec);
    if (idx >= 0 && idx < merged.length) {
      merged[idx] = round4(clamp(mdxResult.values[i], 0, 1));
    }
  }
  return {
    frameMs,
    source: "uvr",
    values: merged,
  };
}

/**
 * Default subprocess runner implementing the `automix-worker` stdin/stdout JSON
 * protocol with strict timeout and `AbortSignal` termination guards.
 */
export const spawnAutoMixWorker: WorkerRunner = (workerPath, request, options) => {
  return new Promise<AutoMixWorkerResponse>((resolvePromise, rejectPromise) => {
    if (options.signal?.aborted) {
      rejectPromise(new Error("cancelled"));
      return;
    }

    const child = spawn(workerPath, [], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let settled = false;
    let stdoutLen = 0;
    let stderrLen = 0;
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let killTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      clearTimeout(timeoutTimer);
      if (killTimer) clearTimeout(killTimer);
      options.signal?.removeEventListener("abort", onAbort);
    };

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      rejectPromise(error);
    };

    const terminate = (reason: string) => {
      if (settled) return;
      try {
        child.kill("SIGTERM");
      } catch {
        // Ignore already-exited process.
      }
      killTimer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // Ignore already-exited process.
        }
      }, KILL_GRACE_MS);
      fail(new Error(reason));
    };

    const onAbort = () => terminate("cancelled");
    options.signal?.addEventListener("abort", onAbort, { once: true });

    const timeoutTimer = setTimeout(() => terminate("worker-timeout"), options.timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutLen += chunk.byteLength;
      if (stdoutLen > MAX_STDOUT_BYTES) {
        terminate("worker-stdout-overflow");
        return;
      }
      stdoutChunks.push(chunk);
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrLen >= MAX_STDERR_BYTES) return;
      const remaining = MAX_STDERR_BYTES - stderrLen;
      const slice = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
      stderrLen += slice.byteLength;
      stderrChunks.push(slice);
    });

    child.once("error", (error) => {
      fail(error);
    });

    child.once("close", (code, signalName) => {
      if (settled) return;
      if (code !== 0) {
        const stderrText = Buffer.concat(stderrChunks).toString("utf8").trim();
        const detail = stderrText ? sanitizeLogText(stderrText) : `signal=${signalName ?? "none"}`;
        fail(new Error(`automix-worker exited with code ${code ?? "null"}: ${detail}`));
        return;
      }

      const rawStdout = Buffer.concat(stdoutChunks).toString("utf8");
      const lines = rawStdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const lastLine = lines[lines.length - 1];
      if (!lastLine) {
        fail(new Error("automix-worker returned empty output"));
        return;
      }

      try {
        const parsed: unknown = JSON.parse(lastLine);
        if (!isRecord(parsed) || parsed.kind !== request.kind) {
          fail(new Error("automix-worker returned mismatched kind"));
          return;
        }
        settled = true;
        cleanup();
        resolvePromise(parsed as unknown as AutoMixWorkerResponse);
      } catch (error) {
        fail(new Error(`automix-worker returned invalid JSON: ${String(error)}`));
      }
    });

    child.stdin.on("error", () => {
      // Child exit handler reports the root cause.
    });
    child.stdin.end(`${JSON.stringify(request)}\n`);
  });
};

function resolveEligibleEnhancers(
  analysis: TrackAnalysis,
  aiModels: AiModelsService,
): {
  id: AutoMixEnhancerId;
  modelPath: string;
  auxPath?: string;
}[] {
  const already = new Set<AutoMixEnhancerId>(analysis.enhancers ?? []);
  const pending: { id: AutoMixEnhancerId; modelPath: string; auxPath?: string }[] = [];

  for (const id of AUTOMIX_ENHANCER_ORDER) {
    if (already.has(id)) continue;
    const paths = aiModels.getModelPaths(id);
    if (!paths) continue;

    if (id === "beat_this") {
      const modelPath = paths.files["beat_this.onnx"];
      const auxPath = paths.files["mel-filterbank.bin"];
      if (modelPath && auxPath) {
        pending.push({ id, modelPath, auxPath });
      }
    } else if (id === "skey") {
      const modelPath = paths.files["skey.onnx"];
      if (modelPath) {
        pending.push({ id, modelPath });
      }
    } else if (id === "mdx_vocal") {
      const modelPath = paths.files["UVR-MDX-NET-Voc_FT.onnx"];
      if (modelPath) {
        pending.push({ id, modelPath });
      }
    }
  }

  return pending;
}

/**
 * Enhances a pure-DSP `TrackAnalysis` using only installed optional ONNX models.
 * Returns immediately with `changed: false` and zero errors when no enhancers are ready.
 */
export async function enhanceTrackAnalysisWithOnnx(
  input: EnhanceTrackAnalysisInput,
): Promise<EnhanceTrackAnalysisResult> {
  const { analysis, localPath, aiModels, nativeAudioHost, signal } = input;
  const log = input.onLog ?? (() => {});

  if (signal?.aborted || !localPath) {
    return { analysis, applied: [], changed: false };
  }

  const eligible = resolveEligibleEnhancers(analysis, aiModels);
  if (eligible.length === 0) {
    return { analysis, applied: [], changed: false };
  }

  const workerPath = input.workerPath !== undefined ? input.workerPath : locateAutoMixWorker();
  if (!workerPath) {
    return { analysis, applied: [], changed: false };
  }

  const ortLibPath = input.ortLibPath !== undefined ? input.ortLibPath : locateOrtLibrary(aiModels);
  if (!ortLibPath) {
    return { analysis, applied: [], changed: false };
  }

  const runWorker = input.runWorker ?? spawnAutoMixWorker;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const needsMono = eligible.some((item) => item.id === "beat_this" || item.id === "skey");
  const needsStereo = eligible.some((item) => item.id === "mdx_vocal");

  const tempDir = await mkdtemp(join(tmpdir(), "scopify-automix-onnx-"));
  const applied: AutoMixEnhancerId[] = [];
  let next: TrackAnalysis = {
    ...analysis,
    sources: { ...analysis.sources },
    enhancers: analysis.enhancers ? [...analysis.enhancers] : [],
  };

  try {
    let monoPath: string | null = null;
    if (needsMono && !signal?.aborted) {
      const candidate = join(tempDir, "mono-22050.f32");
      const maxSeconds = Math.min(
        MONO_MAX_SECONDS,
        Math.max(10, analysis.durationSec > 0 ? analysis.durationSec : MONO_MAX_SECONDS),
      );
      const exportResult = await nativeAudioHost.exportMonoPcm(
        { kind: "file", path: localPath },
        MONO_SAMPLE_RATE,
        maxSeconds,
        candidate,
      );
      if (exportResult.status === "accepted" && exportResult.sampleCount > 0) {
        monoPath = candidate;
      } else if (exportResult.status !== "accepted") {
        log("warn", `[automix-onnx] mono PCM export skipped (${exportResult.reason})`);
      }
    }

    let stereoPath: string | null = null;
    let mdxOffsetSeconds = 0;
    if (needsStereo && !signal?.aborted) {
      const candidate = join(tempDir, "stereo-44100.f32");
      const endSec = analysis.durationSec > 0 ? analysis.durationSec : undefined;
      mdxOffsetSeconds =
        endSec !== undefined && endSec > MDX_WINDOW_SECONDS ? endSec - MDX_WINDOW_SECONDS : 0;
      const exportResult = await nativeAudioHost.exportAutoMixWindow(
        { kind: "file", path: localPath },
        mdxOffsetSeconds,
        endSec,
        true,
        candidate,
      );
      if (exportResult.status === "accepted" && exportResult.sampleCount > 0) {
        stereoPath = candidate;
        const exportedSec = exportResult.sampleCount / MDX_SAMPLE_RATE;
        mdxOffsetSeconds =
          endSec !== undefined ? Math.max(0, Math.min(endSec, endSec - exportedSec)) : 0;
      } else if (exportResult.status !== "accepted") {
        log("warn", `[automix-onnx] stereo PCM export skipped (${exportResult.reason})`);
      }
    }

    for (const enhancer of eligible) {
      if (signal?.aborted) break;
      const inputPath = enhancer.id === "mdx_vocal" ? stereoPath : monoPath;
      if (!inputPath) continue;

      try {
        const request: AutoMixWorkerRequest = {
          kind: enhancer.id,
          modelPath: enhancer.modelPath,
          ...(enhancer.auxPath ? { auxPath: enhancer.auxPath } : {}),
          inputPath,
          ortLibPath,
          ...(enhancer.id === "mdx_vocal" ? { offsetSeconds: mdxOffsetSeconds } : {}),
        };
        const response = await runWorker(workerPath, request, { signal, timeoutMs });
        if (signal?.aborted) break;

        if (enhancer.id === "beat_this") {
          const parsed = parseBeatThisResult(response.result);
          if (!parsed) throw new Error("invalid beat_this result");
          const beatsSec = parsed.beats.filter(
            (t) => t <= analysis.durationSec || analysis.durationSec === 0,
          );
          const downbeatsSec = parsed.downbeats.filter(
            (t) => t <= analysis.durationSec || analysis.durationSec === 0,
          );
          const tempoRuns = detectTempoRuns(
            beatsSec,
            analysis.durationSec,
            parsed.bpm,
            parsed.confidence,
          );
          next = {
            ...next,
            bpm: parsed.bpm,
            bpmConfidence: parsed.confidence,
            beatsSec,
            downbeatsSec,
            tempoRuns,
            sources: { ...next.sources, rhythm: "beat-this" },
            enhancers: [...(next.enhancers ?? []), "beat_this"],
          };
          applied.push("beat_this");
        } else if (enhancer.id === "skey") {
          const parsed = parseSKeyResult(response.result);
          if (!parsed) throw new Error("invalid skey result");
          next = {
            ...next,
            key: keyIndexToInfo(parsed.key, parsed.confidence, next.key.chroma),
            sources: { ...next.sources, key: "skey" },
            enhancers: [...(next.enhancers ?? []), "skey"],
          };
          applied.push("skey");
        } else if (enhancer.id === "mdx_vocal") {
          const parsed = parseMdxVocalResult(response.result);
          if (!parsed) throw new Error("invalid mdx_vocal result");
          next = {
            ...next,
            uvrVocalCurve: mergeUvrCurve(next, parsed),
            sources: { ...next.sources, vocal: "uvr" },
            enhancers: [...(next.enhancers ?? []), "mdx_vocal"],
          };
          applied.push("mdx_vocal");
        }
      } catch (error) {
        if (signal?.aborted) break;
        log(
          "warn",
          `[automix-onnx] enhancer ${enhancer.id} failed: ${sanitizeLogText(error instanceof Error ? error.message : String(error))}`,
        );
      }
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }

  if (applied.length === 0) {
    return { analysis, applied: [], changed: false };
  }
  return { analysis: next, applied, changed: true };
}

export function createAutoMixOptionalWorker(options: {
  aiModels: AiModelsService;
  nativeAudioHost: NativeAudioHost;
  workerPath?: string | null;
  ortLibPath?: string | null;
  runWorker?: WorkerRunner;
  timeoutMs?: number;
  onLog?: (level: "info" | "warn" | "error", message: string) => void;
}): AutoMixOptionalWorker {
  return {
    enhance(input) {
      return enhanceTrackAnalysisWithOnnx({
        ...input,
        aiModels: options.aiModels,
        nativeAudioHost: options.nativeAudioHost,
        ...(options.workerPath !== undefined ? { workerPath: options.workerPath } : {}),
        ...(options.ortLibPath !== undefined ? { ortLibPath: options.ortLibPath } : {}),
        ...(options.runWorker ? { runWorker: options.runWorker } : {}),
        ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
        ...(options.onLog ? { onLog: options.onLog } : {}),
      });
    },
  };
}
