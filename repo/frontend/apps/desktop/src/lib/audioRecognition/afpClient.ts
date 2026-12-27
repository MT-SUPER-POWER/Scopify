import { AudioRecognitionError } from "@/types/audioRecognition/model";

const AFP_WORKER_TIMEOUT_MS = 10_000;

interface WorkerPendingRequest {
  reject: (reason: Error) => void;
  resolve: (fingerprint: string) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface AfpWorkerMessage {
  error?: string;
  fingerprint?: string;
  id?: number;
}

let worker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<number, WorkerPendingRequest>();

function resolveAssetUrl(relativePath: string): URL {
  if (window.location.protocol === "file:") {
    return new URL(`./${relativePath}`, window.location.href);
  }
  return new URL(`/${relativePath}`, window.location.origin);
}

function getWorker(): Worker {
  if (worker) return worker;
  const instance = new Worker(resolveAssetUrl("audio-recognition/afp.worker.js"));
  instance.onmessage = (event: MessageEvent<AfpWorkerMessage>) => {
    const data = event.data;
    if (typeof data?.id !== "number") return;
    const entry = pending.get(data.id);
    if (!entry) return;
    pending.delete(data.id);
    clearTimeout(entry.timer);

    if (typeof data.fingerprint === "string" && data.fingerprint.length > 0) {
      entry.resolve(data.fingerprint);
    } else {
      entry.reject(new AudioRecognitionError("fingerprint-failed", data.error));
    }
  };
  instance.onerror = (event) => {
    const error = new AudioRecognitionError("fingerprint-failed", event.message);
    for (const [id, entry] of pending) {
      pending.delete(id);
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    instance.terminate();
    if (worker === instance) worker = null;
  };
  worker = instance;
  return instance;
}

/**
 * 预热常驻 AFP Web Worker，避免首次匹配时临时冷启动加载 WASM。
 */
export function warmAudioFingerprintWorker(): void {
  try {
    getWorker().postMessage({ type: "warmup" });
  } catch {
    // 预热失败不阻塞采录流程，真正生成指纹时再按标准错误上报。
  }
}

/**
 * 在独立 Web Worker 中调用网易云 AFP WASM 生成音频指纹。
 */
export function generateAudioFingerprint(
  samples: Float32Array,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }

  let activeWorker: Worker;
  try {
    activeWorker = getWorker();
  } catch (error) {
    return Promise.reject(
      new AudioRecognitionError(
        "fingerprint-failed",
        error instanceof Error ? error.message : String(error),
      ),
    );
  }

  const id = nextRequestId++;
  const payload = new Float32Array(samples);

  return new Promise<string>((resolve, reject) => {
    const onAbort = () => {
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      clearTimeout(entry.timer);
      reject(new DOMException("Aborted", "AbortError"));
    };

    const cleanupAndResolve = (fingerprint: string) => {
      signal?.removeEventListener("abort", onAbort);
      resolve(fingerprint);
    };

    const cleanupAndReject = (error: Error) => {
      signal?.removeEventListener("abort", onAbort);
      reject(error);
    };

    const timer = setTimeout(() => {
      if (!pending.delete(id)) return;
      cleanupAndReject(new AudioRecognitionError("fingerprint-failed", "Fingerprint timed out"));
    }, AFP_WORKER_TIMEOUT_MS);

    pending.set(id, { resolve: cleanupAndResolve, reject: cleanupAndReject, timer });
    signal?.addEventListener("abort", onAbort, { once: true });
    activeWorker.postMessage({ id, samples: payload }, [payload.buffer]);
  });
}

/**
 * 释放 AFP Web Worker 并取消所有尚未完成的指纹请求。
 */
export function disposeAudioFingerprintWorker(): void {
  const active = worker;
  worker = null;
  if (active) active.terminate();
  const error = new AudioRecognitionError("fingerprint-failed", "Worker disposed");
  for (const [id, entry] of pending) {
    pending.delete(id);
    clearTimeout(entry.timer);
    entry.reject(error);
  }
}
