// 实验性音频设置的纯逻辑：缺失模型计算、依赖开关解析、下载进度汇总。
import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";

export type AudioExperiment = "stemMixer" | "automix";

/** 各实验功能运行所需的模型。 */
export const EXPERIMENT_MODELS: Record<AudioExperiment, readonly AiModelId[]> = {
  stemMixer: ["htdemucs"],
  automix: ["htdemucs", "beat_this"],
};

/** 清单里写死的大小，仅在主进程快照尚未到达时兜底。 */
const FALLBACK_BYTES: Record<AiModelId, number> = {
  htdemucs: 91838176,
  beat_this: 41102271,
};

export const ALL_MODEL_IDS: readonly AiModelId[] = ["htdemucs", "beat_this"];

export interface MissingModel {
  id: AiModelId;
  bytes: number;
}

export interface InstalledModelsSummary {
  readyCount: number;
  totalCount: number;
  totalBytes: number;
}

export type ExperimentFlags = Record<AudioExperiment, boolean>;

const findEntry = (snapshot: AiModelsSnapshot | null, id: AiModelId): AiModelEntrySnapshot | null =>
  snapshot?.entries.find((entry) => entry.id === id) ?? null;

/** 所需模型中尚未就绪的那些（只列缺的，已就绪的不出现）。 */
export function computeMissingModels(
  snapshot: AiModelsSnapshot | null,
  required: readonly AiModelId[],
): MissingModel[] {
  return required
    .filter((id) => findEntry(snapshot, id)?.state !== "ready")
    .map((id) => ({ id, bytes: findEntry(snapshot, id)?.bytes || FALLBACK_BYTES[id] }));
}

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

/** 依赖这些模型的、当前已开启的实验功能。 */
export function resolveDependentExperiments(
  modelIds: readonly AiModelId[],
  flags: ExperimentFlags,
): AudioExperiment[] {
  return (Object.keys(EXPERIMENT_MODELS) as AudioExperiment[]).filter(
    (experiment) =>
      flags[experiment] && EXPERIMENT_MODELS[experiment].some((id) => modelIds.includes(id)),
  );
}

/** 所需模型的合并下载进度，0..1；没有已知总量时为 null。 */
export function computeDownloadProgress(
  snapshot: AiModelsSnapshot | null,
  ids: readonly AiModelId[],
): number | null {
  let done = 0;
  let total = 0;
  for (const id of ids) {
    const entry = findEntry(snapshot, id);
    if (!entry) continue;
    total += entry.totalBytes || entry.bytes;
    done += entry.state === "ready" ? entry.bytes : entry.downloadedBytes;
  }
  return total > 0 ? Math.min(1, done / total) : null;
}

export const isDownloading = (
  snapshot: AiModelsSnapshot | null,
  ids: readonly AiModelId[],
): boolean => ids.some((id) => findEntry(snapshot, id)?.state === "downloading");
