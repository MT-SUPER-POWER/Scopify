// 可选本地 ONNX 运行时与 AutoMix 增强模型的纯逻辑：分组、选择汇总与大小格式化。
import type { AiModelEntrySnapshot, AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";
import type {
  AiModelGroupDefinition,
  AiModelGroupId,
  AiModelGroupSummary,
  AiModelSelectionState,
  AiModelSelectionSummary,
} from "@/types/settings/model";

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

export const AI_MODEL_GROUPS: readonly AiModelGroupDefinition[] = [
  { id: "runtime", modelIds: ["onnx_runtime"] },
  { id: "automix", modelIds: AUTOMIX_ENHANCER_MODEL_IDS },
];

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

const getGroupDefinition = (groupId: AiModelGroupId): AiModelGroupDefinition =>
  AI_MODEL_GROUPS.find((group) => group.id === groupId) ?? AI_MODEL_GROUPS[0];

export function formatMiB(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

export function isAiModelBusy(entry: AiModelEntrySnapshot): boolean {
  return entry.state === "downloading" || entry.state === "verifying";
}

export function isAiModelSelectable(entry: AiModelEntrySnapshot): boolean {
  return entry.supported !== false && !isAiModelBusy(entry);
}

export function isAiModelDownloadable(entry: AiModelEntrySnapshot): boolean {
  return isAiModelSelectable(entry) && (entry.state === "missing" || entry.state === "error");
}

export function isAiModelDeletable(entry: AiModelEntrySnapshot): boolean {
  return !isAiModelBusy(entry) && entry.state !== "missing";
}

/** 汇总单个模型分组的就绪数量、占用与可执行批量操作的目标。 */
export function getAiModelGroupSummary(
  groupId: AiModelGroupId,
  snapshot: AiModelsSnapshot | null,
): AiModelGroupSummary {
  const group = getGroupDefinition(groupId);
  let readyCount = 0;
  let installedBytes = 0;
  let totalBytes = 0;
  let busy = false;
  const downloadableIds: AiModelId[] = [];
  const deletableIds: AiModelId[] = [];
  const selectableIds: AiModelId[] = [];

  for (const id of group.modelIds) {
    const entry = findEntry(snapshot, id);
    const bytes = entry?.bytes || FALLBACK_BYTES[id];
    totalBytes += bytes;
    if (!entry) continue;
    if (isAiModelBusy(entry)) busy = true;
    if (isAiModelSelectable(entry)) selectableIds.push(id);
    if (isAiModelDownloadable(entry)) downloadableIds.push(id);
    if (isAiModelDeletable(entry)) deletableIds.push(id);
    if (entry.state === "ready") {
      readyCount += 1;
      installedBytes += bytes;
    }
  }

  return {
    readyCount,
    totalCount: group.modelIds.length,
    installedBytes,
    totalBytes,
    downloadableIds,
    deletableIds,
    selectableIds,
    busy,
  };
}

/** 计算模型分组复选框的三态（仅基于当前可勾选项）。 */
export function getAiModelGroupSelectionState(
  groupId: AiModelGroupId,
  selectedIds: ReadonlySet<AiModelId>,
  snapshot: AiModelsSnapshot | null,
): AiModelSelectionState {
  const { selectableIds } = getAiModelGroupSummary(groupId, snapshot);
  if (selectableIds.length === 0) {
    return { checked: false, indeterminate: false };
  }
  const selectedCount = selectableIds.filter((id) => selectedIds.has(id)).length;
  return {
    checked: selectedCount === selectableIds.length,
    indeterminate: selectedCount > 0 && selectedCount < selectableIds.length,
  };
}

/** 汇总当前勾选且可操作的模型，供底部悬浮批量操作条与删除确认使用。 */
export function summarizeSelectedAiModels(
  selectedIds: ReadonlySet<AiModelId>,
  snapshot: AiModelsSnapshot | null,
): AiModelSelectionSummary {
  let count = 0;
  let totalBytes = 0;
  let deletableBytes = 0;
  const downloadableIds: AiModelId[] = [];
  const deletableIds: AiModelId[] = [];

  for (const id of ALL_MODEL_IDS) {
    if (!selectedIds.has(id)) continue;
    const entry = findEntry(snapshot, id);
    if (!entry || !isAiModelSelectable(entry)) continue;
    const bytes = entry.bytes || FALLBACK_BYTES[id];
    count += 1;
    totalBytes += bytes;
    if (isAiModelDownloadable(entry)) downloadableIds.push(id);
    if (isAiModelDeletable(entry)) {
      deletableIds.push(id);
      deletableBytes += bytes;
    }
  }

  return {
    count,
    totalBytes,
    downloadableIds,
    deletableIds,
    deletableBytes,
  };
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
