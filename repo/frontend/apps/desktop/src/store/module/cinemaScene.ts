import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { CinemaScenePreferences, CinemaSceneState } from "@/types/lyrics/cinema";

/** 旧版本只有 enabled，不能据此开启实验。关闭实验时也退出影厅。 */
function resolveCinemaPreferences(
  current: CinemaScenePreferences,
  patch: Partial<CinemaScenePreferences>,
) {
  const experimentEnabled = (patch.experimentEnabled ?? current.experimentEnabled) === true;
  return {
    ...patch,
    experimentEnabled,
    enabled: experimentEnabled && (patch.enabled ?? current.enabled) === true,
  };
}

export const useCinemaSceneStore = create<CinemaSceneState>()(
  persist(
    (set) => ({
      experimentEnabled: false,
      enabled: false,
      seatId: null,
      houseLights: false,
      curtainsOnPause: true,
      quality: "medium",
      cameraRevision: 0,
      recenter: () => set((state) => ({ cameraRevision: state.cameraRevision + 1 })),
      updatePreferences: (patch) => set((state) => resolveCinemaPreferences(state, patch)),
    }),
    {
      name: "scopify-cinema-scene",
      merge: (persisted, current) => ({
        ...current,
        ...resolveCinemaPreferences(current, (persisted ?? {}) as Partial<CinemaScenePreferences>),
      }),
      partialize: (state) => ({
        experimentEnabled: state.experimentEnabled,
        enabled: state.enabled,
        seatId: state.seatId,
        houseLights: state.houseLights,
        curtainsOnPause: state.curtainsOnPause,
        quality: state.quality,
      }),
    },
  ),
);
