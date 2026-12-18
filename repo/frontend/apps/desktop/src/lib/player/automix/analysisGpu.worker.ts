import {
  AUTOMIX_BEAT_THIS_MODEL_URL,
  AUTOMIX_HTDEMUCS_MODEL_URL,
  AUTOMIX_MODEL_IDLE_MS,
  AUTOMIX_MODEL_MAX_BYTES,
  AUTOMIX_MODEL_TIMEOUT_MS,
} from "@/constants/automix";
import type {
  AnalysisModel,
  AnalysisWorkerReply,
  AnalysisWorkerRequest,
} from "@/types/audio/automixGpu";

import { createFrameClock, sliceMsForFrame } from "../stemMixer/folia/gpuSlices";
import { HtdemucsWgsl, type HtdemucsWgslManifest } from "../stemMixer/folia/htdemucsWgsl/runtime";
import { BeatThisWgsl, type BeatThisWgslManifest } from "./beatThisWgsl/runtime";

// One GPUDevice for both analysis models. Each model is loaded on first use from its scopify-models://
// file, checked against its own FOLIABTW trailer, and released after AUTOMIX_MODEL_IDLE_MS without a run.

const frames = createFrameClock(
  typeof self.requestAnimationFrame === "function"
    ? (callback) => self.requestAnimationFrame(callback)
    : undefined,
);
const inFlight = /Mac/.test(navigator.platform) ? 1 : 4;
const pacing = () => ({ sliceMs: sliceMsForFrame(frames.frameMs), inFlight, frame: frames.next });

let device: GPUDevice | undefined;
let f16 = false;
let lost: string | undefined;
let beatThis: BeatThisWgsl | undefined;
let htdemucs: HtdemucsWgsl | undefined;
const idleTimers = new Map<AnalysisModel, ReturnType<typeof setTimeout>>();

const reply = (data: AnalysisWorkerReply, transfer: Transferable[] = []) =>
  self.postMessage(data, { transfer });

const openDevice = async () => {
  if (device && !lost) return device;
  if (lost) throw new Error(lost);
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("WebGPU adapter unavailable");
  f16 = adapter.features.has("shader-f16");
  const requiredFeatures: GPUFeatureName[] = [];
  if (f16) requiredFeatures.push("shader-f16");
  if (adapter.features.has("timestamp-query")) requiredFeatures.push("timestamp-query");
  const opened = await adapter.requestDevice({ requiredFeatures });
  void opened.lost.then((info) => {
    lost = `WebGPU device lost (${info.reason}): ${info.message}`;
    beatThis = undefined;
    htdemucs = undefined;
  });
  device = opened;
  return opened;
};

/** The packed export: tensor bytes, then the manifest JSON, then the 16-byte FOLIABTW trailer. */
async function loadPacked<M>(
  url: string,
): Promise<{ weights: Uint8Array<ArrayBuffer>; manifest: M }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(AUTOMIX_MODEL_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Analysis model HTTP ${response.status}`);
  const packed = await response.arrayBuffer();
  if (packed.byteLength < 32 || packed.byteLength > AUTOMIX_MODEL_MAX_BYTES) {
    throw new Error("Unexpected analysis model size");
  }
  const decoder = new TextDecoder();
  const trailer = packed.byteLength - 16;
  const magic = decoder.decode(new Uint8Array(packed, trailer, 8));
  const offset = Number(new DataView(packed).getBigUint64(trailer + 8, true));
  if (magic !== "FOLIABTW" || offset <= 0 || offset >= trailer) {
    throw new Error("Invalid Folia model trailer");
  }
  const manifest = JSON.parse(
    decoder.decode(new Uint8Array(packed, offset, trailer - offset)),
  ) as M & {
    bytes?: number;
  };
  if (manifest.bytes !== offset) throw new Error("Invalid Folia model tensor size");
  return { weights: new Uint8Array(packed, 0, offset), manifest };
}

const withValidation = async <T>(opened: GPUDevice, build: () => Promise<T>) => {
  opened.pushErrorScope("validation");
  let built: T;
  try {
    built = await build();
  } catch (error) {
    await opened.popErrorScope().catch(() => undefined);
    throw error;
  }
  const validation = await opened.popErrorScope();
  if (validation) {
    (built as { destroy?: () => void }).destroy?.();
    throw new Error(validation.message);
  }
  return built;
};

const release = (model: AnalysisModel) => {
  clearTimeout(idleTimers.get(model));
  idleTimers.delete(model);
  if (model === "beat_this") {
    beatThis?.destroy();
    beatThis = undefined;
  } else {
    htdemucs?.destroy();
    htdemucs = undefined;
  }
};

const touch = (model: AnalysisModel) => {
  clearTimeout(idleTimers.get(model));
  idleTimers.set(
    model,
    setTimeout(() => release(model), AUTOMIX_MODEL_IDLE_MS),
  );
};

self.onmessage = async ({ data }: MessageEvent<AnalysisWorkerRequest>) => {
  const { id } = data;
  try {
    if (data.kind === "probe") {
      await openDevice();
      reply({ id, kind: "probe" });
      return;
    }
    if (data.kind === "release") {
      if (data.model) release(data.model);
      else (["beat_this", "htdemucs"] as const).forEach(release);
      reply({ id, kind: "released" });
      return;
    }
    if (data.kind === "dispose") {
      (["beat_this", "htdemucs"] as const).forEach(release);
      device?.destroy();
      device = undefined;
      reply({ id, kind: "released" });
      return;
    }

    const opened = await openDevice();
    if (data.kind === "beatThis") {
      clearTimeout(idleTimers.get("beat_this"));
      if (!beatThis) {
        reply({ id, kind: "loadingModel", model: "beat_this" });
        const { weights, manifest } = await loadPacked<BeatThisWgslManifest>(
          AUTOMIX_BEAT_THIS_MODEL_URL,
        );
        beatThis = await withValidation(opened, () =>
          BeatThisWgsl.create(opened, weights, manifest, { f16: f16 ? "storage" : undefined }),
        );
      }
      const beat: Float32Array<ArrayBuffer>[] = [];
      const downbeat: Float32Array<ArrayBuffer>[] = [];
      for (const chunk of data.chunks) {
        if (lost) throw new Error(lost);
        const result = await beatThis.run(chunk, { slice: "paced", pacing: pacing() });
        beat.push(result.beat.slice());
        downbeat.push(result.downbeat.slice());
      }
      touch("beat_this");
      reply(
        { id, kind: "beatThis", beat, downbeat },
        [...beat, ...downbeat].map((track) => track.buffer),
      );
      return;
    }

    clearTimeout(idleTimers.get("htdemucs"));
    if (!htdemucs) {
      reply({ id, kind: "loadingModel", model: "htdemucs" });
      const { weights, manifest } = await loadPacked<HtdemucsWgslManifest>(
        AUTOMIX_HTDEMUCS_MODEL_URL,
      );
      htdemucs = await withValidation(opened, () =>
        HtdemucsWgsl.create(opened, weights, manifest, { sources: [0, 1, 2, 3] }),
      );
    }
    const { stems, wallMs } = await htdemucs.run(data.left, data.right, {
      slice: "paced",
      pacing: pacing(),
    });
    touch("htdemucs");
    reply({ id, kind: "htdemucs", stems, wallMs }, [stems[0].left.buffer]);
  } catch (error) {
    reply({
      id,
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
      unsupported: data.kind === "probe",
    });
  }
};
