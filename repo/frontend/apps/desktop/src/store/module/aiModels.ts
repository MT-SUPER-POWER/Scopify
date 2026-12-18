// 本地 AI 模型（分轨 / 节拍分析）的下载状态仓库，镜像主进程 models-host 的快照。
import { create } from "zustand";

import { releaseAnalysisGpu, probeWebGpuAvailable } from "@/lib/player/automix/analysisGpu";
import { runtime } from "@/lib/runtime";
import type { AiModelId, AiModelsSnapshot } from "@shared/contract/aiModels";

interface AiModelsStore {
  snapshot: AiModelsSnapshot | null;
  webGpuSupported: boolean | null;
  refresh: () => Promise<void>;
  rescan: () => Promise<void>;
  download: (id: AiModelId) => Promise<boolean>;
  downloadMany: (ids: readonly AiModelId[]) => Promise<boolean>;
  cancel: (id: AiModelId) => Promise<void>;
  remove: (id: AiModelId) => Promise<void>;
  removeAll: () => Promise<void>;
  openDirectory: () => Promise<void>;
}

let webGpuProbe: Promise<void> | null = null;

function probeWebGpuOnce(set: (patch: Partial<AiModelsStore>) => void) {
  webGpuProbe ??= probeWebGpuAvailable()
    .catch(() => false)
    .then((webGpuSupported) => set({ webGpuSupported }));
}

export const useAiModelsStore = create<AiModelsStore>((set, get) => {
  const refreshSnapshot = async () => {
    set({ snapshot: await runtime.aiModels.getSnapshot() });
  };
  return {
    snapshot: null,
    webGpuSupported: null,
    refresh: async () => {
      probeWebGpuOnce(set);
      await refreshSnapshot();
    },
    rescan: async () => {
      set({ snapshot: await runtime.aiModels.rescan() });
    },
    download: async (id) => {
      const result = await runtime.aiModels.download(id);
      await refreshSnapshot();
      return result.ok;
    },
    downloadMany: async (ids) => {
      for (const id of ids) {
        if (!(await get().download(id))) return false;
      }
      return true;
    },
    cancel: (id) => runtime.aiModels.cancel(id),
    remove: async (id) => {
      const result = await runtime.aiModels.remove(id);
      set((state) =>
        state.snapshot ? { snapshot: { ...state.snapshot, entries: result.entries } } : state,
      );
      releaseAnalysisGpu();
    },
    removeAll: async () => {
      const result = await runtime.aiModels.removeAll();
      set((state) =>
        state.snapshot ? { snapshot: { ...state.snapshot, entries: result.entries } } : state,
      );
      releaseAnalysisGpu();
    },
    openDirectory: async () => {
      await runtime.aiModels.openDirectory();
    },
  };
});

let disposeSubscription: (() => void) | null = null;

/** 只调用一次：订阅主进程快照并拉取初始状态；返回的函数取消订阅。 */
export function initAiModelsStore(): () => void {
  disposeSubscription?.();
  disposeSubscription = runtime.aiModels.onChanged((snapshot) =>
    useAiModelsStore.setState({ snapshot }),
  );
  void useAiModelsStore.getState().refresh();
  return () => {
    disposeSubscription?.();
    disposeSubscription = null;
  };
}

export const isAiModelReady = (snapshot: AiModelsSnapshot | null, id: AiModelId): boolean =>
  snapshot?.entries.some((entry) => entry.id === id && entry.state === "ready") === true;
