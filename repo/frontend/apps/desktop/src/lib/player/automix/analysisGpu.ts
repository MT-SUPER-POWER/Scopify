import { AUTOMIX_WORKER_FILE, AUTOMIX_WORKER_IDLE_MS } from "@/constants/automix";
import { STEM_MIXER_ASSET_PATH } from "@/constants/stemMixer";
import type { AnalysisWorkerReply, AnalysisWorkerRequest } from "@/types/audio/automixGpu";
import type { StemChannels } from "@/types/audio/stemMixer";

// src/lib/player/automix/analysisGpu.ts
// The renderer's side of the analysis worker: one worker, one GPU, strictly serial. Work waits in a
// priority queue where Beat This! (about 6 s for a track) always goes ahead of queued htdemucs
// segments (about 1 s each); a run already on the GPU is never interrupted. null means "this machine
// or this model cannot", an AbortError means the caller no longer wants it.

export interface BeatThisChunk {
  data: Float32Array;
  frames: number;
}

export interface BeatThisLogits {
  beat: Float32Array[];
  downbeat: Float32Array[];
}

interface Job {
  priority: 0 | 1;
  signal?: AbortSignal;
  run: () => Promise<unknown>;
  resolve: (value: never) => void;
  reject: (reason: unknown) => void;
}

type AnalysisRequestBody = AnalysisWorkerRequest extends infer T
  ? T extends unknown
    ? Omit<T, "id">
    : never
  : never;

const abortError = () => new DOMException("Analysis aborted", "AbortError");

let worker: Worker | undefined;
let rejectPending: ((cause: unknown) => void) | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;
/** Set once the worker said this machine has no usable WebGPU; the rest of the session answers null. */
let unsupported = false;
let probing: Promise<boolean> | undefined;
const jobs: Job[] = [];
let draining = false;

const closeWorker = () => {
  clearTimeout(idleTimer);
  idleTimer = undefined;
  const dying = worker;
  worker = undefined;
  rejectPending?.(abortError());
  if (!dying) return;
  // Let the device go back to the OS now; terminate regardless after a second.
  const kill = setTimeout(() => dying.terminate(), 1000);
  dying.onmessage = () => {
    clearTimeout(kill);
    dying.terminate();
  };
  dying.onerror = null;
  dying.postMessage({ id: (nextId += 1), kind: "dispose" } satisfies AnalysisWorkerRequest);
};

const request = <K extends AnalysisWorkerReply["kind"]>(
  active: Worker,
  message: AnalysisRequestBody,
  expected: K,
  transfer: Transferable[] = [],
) =>
  new Promise<Extract<AnalysisWorkerReply, { kind: K }>>((resolve, reject) => {
    const id = (nextId += 1);
    rejectPending = reject;
    active.onmessage = ({ data }: MessageEvent<AnalysisWorkerReply>) => {
      if (data.id !== id || data.kind === "loadingModel") return;
      if (data.kind === "error") {
        if (data.unsupported) unsupported = true;
        reject(new Error(data.message));
      } else if (data.kind === expected) {
        resolve(data as Extract<AnalysisWorkerReply, { kind: K }>);
      } else {
        reject(new Error("Unexpected analysis worker reply"));
      }
    };
    active.onerror = (event) =>
      reject(new Error(event.message || "Could not start analysis worker"));
    active.onmessageerror = () => reject(new Error("Could not read analysis worker reply"));
    active.postMessage({ ...message, id } as AnalysisWorkerRequest, transfer);
  }).finally(() => {
    rejectPending = undefined;
  });

const ensureWorker = () => {
  if (!worker) {
    worker = new Worker(`${STEM_MIXER_ASSET_PATH}/${AUTOMIX_WORKER_FILE}`, { type: "module" });
  }
  return worker;
};

const drain = async () => {
  if (draining) return;
  draining = true;
  try {
    while (jobs.length) {
      // Priority first, then arrival order.
      let pick = 0;
      for (let i = 1; i < jobs.length; i += 1) if (jobs[i].priority < jobs[pick].priority) pick = i;
      const [job] = jobs.splice(pick, 1);
      if (job.signal?.aborted) {
        job.reject(abortError());
        continue;
      }
      clearTimeout(idleTimer);
      idleTimer = undefined;
      try {
        job.resolve((await job.run()) as never);
      } catch (error) {
        // A failed run leaves the worker in an unknown state; the next job starts a fresh one.
        if (!(error instanceof DOMException && error.name === "AbortError")) closeWorker();
        job.reject(error);
      } finally {
        if (worker) idleTimer = setTimeout(closeWorker, AUTOMIX_WORKER_IDLE_MS);
      }
    }
  } finally {
    draining = false;
  }
};

const enqueue = <T>(priority: 0 | 1, signal: AbortSignal | undefined, run: () => Promise<T>) =>
  new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const job: Job = { priority, signal, run, resolve: resolve as (v: never) => void, reject };
    jobs.push(job);
    signal?.addEventListener(
      "abort",
      () => {
        const at = jobs.indexOf(job);
        if (at >= 0) {
          jobs.splice(at, 1);
          reject(abortError());
        }
      },
      { once: true },
    );
    void drain();
  });

/** Whether this renderer can open a WebGPU device for analysis. Cached for the session. */
export function probeWebGpuAvailable(): Promise<boolean> {
  if (unsupported) return Promise.resolve(false);
  if (typeof navigator === "undefined" || !navigator.gpu || typeof Worker === "undefined") {
    return Promise.resolve(false);
  }
  probing ??= navigator.gpu
    .requestAdapter({ powerPreference: "high-performance" })
    .then((adapter) => Boolean(adapter))
    .catch(() => false)
    .then((ok) => {
      if (!ok) unsupported = true;
      return ok;
    });
  return probing;
}

/** Beat This! over a track's mel chunks (analysis/beatThis.ts splitForModel). Null: no GPU or the run failed. */
export async function runBeatThisGpu(
  chunks: readonly BeatThisChunk[],
  signal?: AbortSignal,
): Promise<BeatThisLogits | null> {
  if (!(await probeWebGpuAvailable())) return null;
  return enqueue(0, signal, async () => {
    if (unsupported) return null;
    signal?.throwIfAborted();
    const data = chunks.map((chunk) =>
      Float32Array.from(chunk.data.subarray(0, chunk.frames * 128)),
    );
    try {
      const result = await request(
        ensureWorker(),
        { kind: "beatThis", chunks: data },
        "beatThis",
        data.map((d) => d.buffer),
      );
      signal?.throwIfAborted();
      return result.beat.length === chunks.length
        ? { beat: result.beat, downbeat: result.downbeat }
        : null;
    } catch (error) {
      if (unsupported) return null;
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      console.warn("[automix] beat_this GPU run failed", error);
      closeWorker();
      return null;
    }
  });
}

/** One htdemucs segment (HTDEMUCS_SEGMENT samples per channel at 44.1 kHz) into its four stems. */
export async function runHtdemucsSegmentGpu(
  left: Float32Array,
  right: Float32Array,
  signal?: AbortSignal,
): Promise<StemChannels[] | null> {
  if (!(await probeWebGpuAvailable())) return null;
  return enqueue(1, signal, async () => {
    if (unsupported) return null;
    signal?.throwIfAborted();
    // Copied, not transferred: the caller still owns the track it cut these from.
    const l = Float32Array.from(left);
    const r = Float32Array.from(right);
    try {
      const result = await request(
        ensureWorker(),
        { kind: "htdemucs", left: l, right: r },
        "htdemucs",
        [l.buffer, r.buffer],
      );
      signal?.throwIfAborted();
      return result.stems;
    } catch (error) {
      if (unsupported) return null;
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      console.warn("[automix] htdemucs GPU run failed", error);
      closeWorker();
      return null;
    }
  });
}

/** Lets go of the worker and its GPU memory now (automix switched off, or the app is idle). */
export function releaseAnalysisGpu(): void {
  jobs.splice(0).forEach((job) => job.reject(abortError()));
  closeWorker();
}

export function resetAnalysisGpuForTests(): void {
  releaseAnalysisGpu();
  unsupported = false;
  probing = undefined;
}
