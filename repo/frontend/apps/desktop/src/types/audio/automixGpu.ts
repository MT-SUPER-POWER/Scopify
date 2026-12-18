import type { StemChannels } from "@/types/audio/stemMixer";

// Messages between analysisGpu.ts and its worker. One worker, one GPUDevice, two models.
export type AnalysisModel = "beat_this" | "htdemucs";

export type AnalysisWorkerRequest =
  | { id: number; kind: "probe" }
  | { id: number; kind: "beatThis"; chunks: Float32Array<ArrayBuffer>[] }
  | {
      id: number;
      kind: "htdemucs";
      left: Float32Array<ArrayBuffer>;
      right: Float32Array<ArrayBuffer>;
    }
  | { id: number; kind: "release"; model?: AnalysisModel }
  | { id: number; kind: "dispose" };

export type AnalysisWorkerReply =
  | { id: number; kind: "probe" }
  | { id: number; kind: "loadingModel"; model: AnalysisModel }
  | {
      id: number;
      kind: "beatThis";
      beat: Float32Array<ArrayBuffer>[];
      downbeat: Float32Array<ArrayBuffer>[];
    }
  | { id: number; kind: "htdemucs"; stems: StemChannels[]; wallMs: number }
  | { id: number; kind: "released" }
  | {
      id: number;
      kind: "error";
      message: string;
      /** The machine cannot run WebGPU at all (as opposed to one model failing). */
      unsupported: boolean;
    };
