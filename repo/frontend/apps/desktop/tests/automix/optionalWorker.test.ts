import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { AUTOMIX_ANALYSIS_SCHEMA_VERSION, type TrackAnalysis } from "@shared/contract/automix";
import type { AiModelId } from "@shared/contract/aiModels";
import type { NativeAudioHost } from "@/types/nativeAudio";
import type { AiModelsService } from "@main/service/aiModels";
import {
  enhanceTrackAnalysisWithOnnx,
  locateAutoMixWorker,
  locateOrtLibrary,
  parseBeatThisResult,
  parseMdxVocalResult,
  parseSKeyResult,
  type AutoMixWorkerRequest,
  type WorkerRunner,
} from "@main/service/audio/automix/optionalWorker";

function makeAnalysis(overrides: Partial<TrackAnalysis> = {}): TrackAnalysis {
  return {
    schemaVersion: AUTOMIX_ANALYSIS_SCHEMA_VERSION,
    trackKey: "ncm:test",
    analyzedAt: 1700000000000,
    durationSec: 40,
    firstAudibleSec: 0.1,
    lastAudibleSec: 39.5,
    trailingSilenceSec: 0.5,
    frameMs: 100,
    bpm: 120,
    bpmConfidence: 0.6,
    beatsSec: [0.5, 1.0, 1.5, 2.0],
    downbeatsSec: [0.5],
    tempoRuns: [],
    sections: [{ kind: "verse", startSec: 0, endSec: 40, energy: 0.4, novelty: 0 }],
    key: {
      pitchClass: "C",
      mode: "major",
      camelot: "8B",
      confidence: 0.5,
      chroma: [0.8, 0, 0, 0, 0.4, 0, 0, 0.5, 0, 0, 0, 0],
    },
    ending: {
      kind: "ring-out",
      confidence: 0.7,
      tailSlopeDbPerSec: -2,
      decayDurationSec: 2,
      trailingSilenceSec: 0.5,
    },
    loudness: {
      integratedRms: 0.3,
      integratedDb: -10.5,
      headRms: 0.2,
      tailRms: 0.1,
      dynamicRangeDb: 8,
      peakRms: 0.7,
    },
    energyCurve: new Array<number>(400).fill(0.3),
    onsetCurve: new Array<number>(400).fill(0.2),
    spectralCentroidNorm: new Array<number>(400).fill(0.5),
    dspVocalCurve: new Array<number>(400).fill(0.1),
    sources: { rhythm: "dsp", key: "dsp", vocal: "dsp" },
    ...overrides,
  };
}

function makeFakeAiModels(
  ready: Partial<Record<AiModelId, Record<string, string>>>,
): AiModelsService {
  return {
    getSnapshot: vi.fn(() => ({ directory: "/models", entries: [] })),
    getModelPaths: vi.fn((id: AiModelId) => {
      const files = ready[id];
      return files ? { directory: "/models", files } : null;
    }),
    scan: vi.fn(),
    download: vi.fn(),
    cancel: vi.fn(),
    remove: vi.fn(),
    removeAll: vi.fn(),
    openDirectory: vi.fn(),
    onChanged: vi.fn(() => () => {}),
    dispose: vi.fn(),
  };
}

function makeFakeNativeHost() {
  const exportMonoPcm = vi.fn<NativeAudioHost["exportMonoPcm"]>(async () => ({
    status: "accepted",
    sampleCount: 882_000,
  }));
  const exportAutoMixWindow = vi.fn<NativeAudioHost["exportAutoMixWindow"]>(async () => ({
    status: "accepted",
    sampleCount: 24 * 44_100,
  }));
  const host = {
    exportMonoPcm,
    exportAutoMixWindow,
  } as unknown as NativeAudioHost;
  return { host, exportMonoPcm, exportAutoMixWindow };
}

describe("optionalWorker", () => {
  it("returns unchanged analysis with zero error and zero exports when no models are installed", async () => {
    const analysis = makeAnalysis();
    const { host, exportMonoPcm, exportAutoMixWindow } = makeFakeNativeHost();
    const runWorker = vi.fn<WorkerRunner>();

    const result = await enhanceTrackAnalysisWithOnnx({
      analysis,
      localPath: "/music/track.flac",
      aiModels: makeFakeAiModels({}),
      nativeAudioHost: host,
      workerPath: "/bin/automix-worker",
      ortLibPath: "/lib/libonnxruntime.dylib",
      runWorker,
    });

    expect(result.changed).toBe(false);
    expect(result.applied).toEqual([]);
    expect(result.analysis).toBe(analysis);
    expect(exportMonoPcm).not.toHaveBeenCalled();
    expect(exportAutoMixWindow).not.toHaveBeenCalled();
    expect(runWorker).not.toHaveBeenCalled();
  });

  it("runs only installed unapplied enhancers, merges fields, and cleans up temp dir", async () => {
    const analysis = makeAnalysis();
    const { host, exportMonoPcm, exportAutoMixWindow } = makeFakeNativeHost();
    const capturedDirs: string[] = [];
    const requests: AutoMixWorkerRequest[] = [];

    const runWorker = vi.fn<WorkerRunner>(async (_workerPath, request) => {
      requests.push(request);
      capturedDirs.push(request.inputPath);
      if (request.kind === "beat_this") {
        return {
          kind: "beat_this",
          result: {
            bpm: 128,
            confidence: 0.94,
            beats: Array.from({ length: 16 }, (_, i) => 0.5 + i * (60 / 128)),
            downbeats: [0.5, 2.375, 4.25, 6.125],
          },
        };
      }
      if (request.kind === "skey") {
        return {
          kind: "skey",
          result: {
            key: 21, // A minor (8A)
            confidence: 0.89,
            camelot: "8A",
          },
        };
      }
      return {
        kind: "mdx_vocal",
        result: {
          offsetSec: request.offsetSeconds ?? 0,
          stepSec: 0.1,
          values: [0.9, 0.85, 0.8],
        },
      };
    });

    const aiModels = makeFakeAiModels({
      onnx_runtime: { "libonnxruntime.dylib": "/models/libonnxruntime.dylib" },
      beat_this: {
        "beat_this.onnx": "/models/beat_this.onnx",
        "mel-filterbank.bin": "/models/mel-filterbank.bin",
      },
      skey: { "skey.onnx": "/models/skey.onnx" },
      mdx_vocal: { "UVR-MDX-NET-Voc_FT.onnx": "/models/UVR-MDX-NET-Voc_FT.onnx" },
    });

    const result = await enhanceTrackAnalysisWithOnnx({
      analysis,
      localPath: "/music/track.flac",
      aiModels,
      nativeAudioHost: host,
      workerPath: "/bin/automix-worker",
      ortLibPath: "/models/libonnxruntime.dylib",
      runWorker,
    });

    expect(result.changed).toBe(true);
    expect(result.applied).toEqual(["beat_this", "skey", "mdx_vocal"]);
    expect(exportMonoPcm).toHaveBeenCalledTimes(1);
    expect(exportAutoMixWindow).toHaveBeenCalledTimes(1);
    expect(exportAutoMixWindow).toHaveBeenCalledWith(
      { kind: "file", path: "/music/track.flac" },
      16, // 40s - 24s matching Rust STEM_SECONDS
      40,
      true,
      expect.stringContaining("stereo-44100.f32"),
    );
    expect(requests.map((r) => r.kind)).toEqual(["beat_this", "skey", "mdx_vocal"]);
    expect(requests[0].auxPath).toBe("/models/mel-filterbank.bin");
    expect(requests[2].offsetSeconds).toBe(16);

    expect(result.analysis.bpm).toBe(128);
    expect(result.analysis.bpmConfidence).toBe(0.94);
    expect(result.analysis.tempoRuns.length).toBeGreaterThan(0);
    expect(result.analysis.sources).toEqual({
      rhythm: "beat-this",
      key: "skey",
      vocal: "uvr",
    });
    expect(result.analysis.key).toMatchObject({
      pitchClass: "A",
      mode: "minor",
      camelot: "8A",
      confidence: 0.89,
    });
    expect(result.analysis.enhancers).toEqual(["beat_this", "skey", "mdx_vocal"]);
    expect(result.analysis.uvrVocalCurve).toMatchObject({
      frameMs: 100,
      source: "uvr",
    });
    const uvr = result.analysis.uvrVocalCurve;
    if (uvr && !Array.isArray(uvr)) {
      expect(uvr.values[160]).toBe(0.9);
      expect(uvr.values[161]).toBe(0.85);
      expect(uvr.values[0]).toBe(0.1); // DSP baseline preserved outside MDX window
    }

    // Scoped temp dir must be cleaned up after completion.
    const tempParent = join(capturedDirs[0], "..");
    await expect(readdir(tempParent)).rejects.toThrow();

    // Original analysis must remain unmutated.
    expect(analysis.bpm).toBe(120);
    expect(analysis.enhancers).toBeUndefined();
  });

  it("gracefully falls back per model when one enhancer fails and skips already-applied ones", async () => {
    const analysis = makeAnalysis({
      enhancers: ["skey"],
      sources: { rhythm: "dsp", key: "skey", vocal: "dsp" },
    });
    const { host } = makeFakeNativeHost();
    const warnings: string[] = [];

    const runWorker = vi.fn<WorkerRunner>(async (_workerPath, request) => {
      if (request.kind === "beat_this") {
        throw new Error("worker failed at /secret/path/beat_this.onnx");
      }
      return {
        kind: "mdx_vocal",
        result: { offsetSec: 30, stepSec: 0.1, values: [0.7, 0.6] },
      };
    });

    const aiModels = makeFakeAiModels({
      beat_this: {
        "beat_this.onnx": "/models/beat_this.onnx",
        "mel-filterbank.bin": "/models/mel-filterbank.bin",
      },
      skey: { "skey.onnx": "/models/skey.onnx" },
      mdx_vocal: { "UVR-MDX-NET-Voc_FT.onnx": "/models/UVR-MDX-NET-Voc_FT.onnx" },
    });

    const result = await enhanceTrackAnalysisWithOnnx({
      analysis,
      localPath: "/music/track.flac",
      aiModels,
      nativeAudioHost: host,
      workerPath: "/bin/automix-worker",
      ortLibPath: "/models/libonnxruntime.dylib",
      runWorker,
      onLog: (_level, message) => warnings.push(message),
    });

    expect(runWorker).toHaveBeenCalledTimes(2);
    expect(result.applied).toEqual(["mdx_vocal"]);
    expect(result.analysis.enhancers).toEqual(["skey", "mdx_vocal"]);
    expect(result.analysis.bpm).toBe(120);
    expect(warnings[0]).not.toContain("/secret/path/beat_this.onnx");
  });

  it("derives mdx_vocal offsetSeconds from actual exported 44.1 kHz frame count", async () => {
    const analysis = makeAnalysis({ durationSec: 40 });
    const exportAutoMixWindow = vi.fn<NativeAudioHost["exportAutoMixWindow"]>(async () => ({
      status: "accepted",
      sampleCount: 20 * 44_100,
    }));
    const host = { exportAutoMixWindow } as unknown as NativeAudioHost;
    let seenOffset: number | undefined;
    const runWorker = vi.fn<WorkerRunner>(async (_workerPath, request) => {
      seenOffset = request.offsetSeconds;
      return {
        kind: "mdx_vocal",
        result: { offsetSec: request.offsetSeconds ?? 0, stepSec: 0.1, values: [0.8] },
      };
    });

    const result = await enhanceTrackAnalysisWithOnnx({
      analysis,
      localPath: "/music/track.flac",
      aiModels: makeFakeAiModels({
        mdx_vocal: { "UVR-MDX-NET-Voc_FT.onnx": "/models/UVR-MDX-NET-Voc_FT.onnx" },
      }),
      nativeAudioHost: host,
      workerPath: "/bin/automix-worker",
      ortLibPath: "/models/libonnxruntime.dylib",
      runWorker,
    });

    expect(seenOffset).toBe(20);
    const uvr = result.analysis.uvrVocalCurve;
    if (uvr && !Array.isArray(uvr)) {
      expect(uvr.values[200]).toBe(0.8);
    }
  });

  it("locates worker and ORT library and validates worker result schemas", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "automix-loc-"));
    try {
      const worker = locateAutoMixWorker({
        resourcesPath: tempDir,
        platform: "darwin",
        exists: (p) => p === join(tempDir, "native", "automix-worker", "automix-worker"),
      });
      expect(worker).toBe(join(tempDir, "native", "automix-worker", "automix-worker"));

      const winWorker = locateAutoMixWorker({
        resourcesPath: tempDir,
        platform: "win32",
        exists: (p) => p === join(tempDir, "native", "automix-worker", "automix-worker.exe"),
      });
      expect(winWorker).toBe(join(tempDir, "native", "automix-worker", "automix-worker.exe"));

      const legacyWorker = locateAutoMixWorker({
        resourcesPath: tempDir,
        platform: "darwin",
        exists: (p) => p === join(tempDir, "native", "automix-worker"),
      });
      expect(legacyWorker).toBe(join(tempDir, "native", "automix-worker"));

      const ortFromModels = locateOrtLibrary(
        makeFakeAiModels({
          onnx_runtime: { "libonnxruntime.dylib": "/models/libonnxruntime.dylib" },
        }),
        { platform: "darwin" },
      );
      expect(ortFromModels).toBe("/models/libonnxruntime.dylib");

      const ortFromEnv = locateOrtLibrary(makeFakeAiModels({}), {
        platform: "darwin",
        envPath: "/opt/ort/libonnxruntime.dylib",
        exists: () => true,
      });
      expect(ortFromEnv).toBe("/opt/ort/libonnxruntime.dylib");

      expect(parseBeatThisResult({ bpm: -1, confidence: 1, beats: [1], downbeats: [] })).toBeNull();
      expect(parseSKeyResult({ key: 24, confidence: 0.9 })).toBeNull();
      expect(parseMdxVocalResult({ offsetSec: 0, stepSec: 0.1, values: [] })).toBeNull();
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
