// 可选本地 ONNX 运行时与 AutoMix 增强模型的纯逻辑：已安装汇总与大小格式化。
import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";

/** 清单里写死的大小，仅在主进程快照尚未到达时兜底。 */
const FALLBACK_BYTES: Record<AiModelId, number> = {
  onnx_runtime: 10566937,
  beat_this: 190911682,
  skey: 324536,
  mdx_vocal: 66762490,
};

export const ALL_MODEL_IDS: readonly AiModelId[] = [
  "onnx_runtime",
  "beat_this",
  "skey",
  "mdx_vocal",
];

export const AUTOMIX_ENHANCER_MODEL_IDS: readonly AiModelId[] = ["beat_this", "skey", "mdx_vocal"];

export interface InstalledModelsSummary {
  readyCount: number;
  totalCount: number;
  totalBytes: number;
}

export interface AutoMixEnhancersSummary {
  readyCount: number;
  totalCount: number;
  runtimeReady: boolean;
}

const findEntry = (snapshot: AiModelsSnapshot | null, id: AiModelId): AiModelEntrySnapshot | null =>
  snapshot?.entries.find((entry) => entry.id === id) ?? null;

export function formatMiB(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

/** 汇总已就绪的本地 AI 模型/运行时数量与总占用字节数。 */
export function summarizeInstalledModels(
  snapshot: AiModelsSnapshot | null,
): InstalledModelsSummary {
  let readyCount = 0;
  let totalBytes = 0;
  for (const id of ALL_MODEL_IDS) {
    const entry = findEntry(snapshot, id);
    if (entry?.state === "ready") {
      readyCount += 1;
      totalBytes += entry.bytes || FALLBACK_BYTES[id];
    }
  }
  return {
    readyCount,
    totalCount: ALL_MODEL_IDS.length,
    totalBytes,
  };
}

/** 汇总 AutoMix 可选 ONNX 增强模型就绪情况及运行时可用状态。 */
export function summarizeAutoMixEnhancers(
  snapshot: AiModelsSnapshot | null,
): AutoMixEnhancersSummary {
  let readyCount = 0;
  for (const id of AUTOMIX_ENHANCER_MODEL_IDS) {
    if (findEntry(snapshot, id)?.state === "ready") {
      readyCount += 1;
    }
  }
  return {
    readyCount,
    totalCount: AUTOMIX_ENHANCER_MODEL_IDS.length,
    runtimeReady: findEntry(snapshot, "onnx_runtime")?.state === "ready",
  };
}
