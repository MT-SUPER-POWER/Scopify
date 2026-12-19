// 智能过渡（Automix）的偏好仓库；与分轨调音台在运行时互斥。
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { clampCrossfadeSeconds } from "@/lib/player/automix/crossfadePlanner";
import { releaseAnalysisGpu } from "@/lib/player/automix/analysisGpu";
import { useStemMixerStore } from "@/store/module/stemMixer";

export type AutomixMode = "automix" | "crossfade";

interface AutomixStore {
  experimentEnabled: boolean;
  enabled: boolean;
  mode: AutomixMode;
  crossfadeMaxSec: number;
  performance: boolean;
  transitionAnimation: boolean;
  setExperimentEnabled: (value: boolean) => void;
  setEnabled: (value: boolean) => void;
  setMode: (mode: AutomixMode) => void;
  setCrossfadeMaxSec: (seconds: number) => void;
  setPerformance: (value: boolean) => void;
  setTransitionAnimation: (value: boolean) => void;
}

export const useAutomixStore = create<AutomixStore>()(
  persist(
    (set, get) => ({
      experimentEnabled: false,
      enabled: false,
      mode: "automix",
      crossfadeMaxSec: clampCrossfadeSeconds(8),
      performance: false,
      transitionAnimation: true,
      setExperimentEnabled: (value) => {
        if (value) {
          set({ experimentEnabled: true });
          return;
        }
        set({ experimentEnabled: false, enabled: false });
        releaseAnalysisGpu();
      },
      setEnabled: (value) => {
        const enabled = value && get().experimentEnabled;
        set({ enabled });
        if (enabled) useStemMixerStore.getState().setEnabled(false);
        else releaseAnalysisGpu();
      },
      setMode: (mode) => set({ mode: mode === "crossfade" ? "crossfade" : "automix" }),
      setCrossfadeMaxSec: (seconds) => set({ crossfadeMaxSec: clampCrossfadeSeconds(seconds) }),
      setPerformance: (performance) => set({ performance }),
      setTransitionAnimation: (transitionAnimation) => set({ transitionAnimation }),
    }),
    {
      name: "scopify-automix",
      partialize: ({
        experimentEnabled,
        enabled,
        mode,
        crossfadeMaxSec,
        performance,
        transitionAnimation,
      }) => ({
        experimentEnabled,
        enabled,
        mode,
        crossfadeMaxSec,
        performance,
        transitionAnimation,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AutomixStore>;
        const experimentEnabled = saved.experimentEnabled === true;
        return {
          ...current,
          experimentEnabled,
          enabled: experimentEnabled && saved.enabled === true,
          mode: saved.mode === "crossfade" ? "crossfade" : "automix",
          crossfadeMaxSec:
            typeof saved.crossfadeMaxSec === "number" && Number.isFinite(saved.crossfadeMaxSec)
              ? clampCrossfadeSeconds(saved.crossfadeMaxSec)
              : current.crossfadeMaxSec,
          performance: saved.performance === true,
          transitionAnimation: saved.transitionAnimation !== false,
        };
      },
    },
  ),
);
