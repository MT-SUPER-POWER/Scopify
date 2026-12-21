// 实验性音频 AI 模型的纯逻辑：已安装汇总与大小格式化。
import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";

/** 清单里写死的大小，仅在主进程快照尚未到达时兜底。 */
const FALLBACK_BYTES: Record<AiModelId, number> = {
  htdemucs: 91838176,
  beat_this: 41102271,
};

export const ALL_MODEL_IDS: readonly AiModelId[] = ["htdemucs", "beat_this"];

export interface InstalledModelsSummary {
  readyCount: number;
  totalCount: number;
  totalBytes: number;
}

const findEntry = (snapshot: AiModelsSnapshot | null, id: AiModelId): AiModelEntrySnapshot | null =>
  snapshot?.entries.find((entry) => entry.id === id) ?? null;

export function formatMiB(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

/** 汇总已就绪的本地 AI 模型数量与总占用字节数。 */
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
