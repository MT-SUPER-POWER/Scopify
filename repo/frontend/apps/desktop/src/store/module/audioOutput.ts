import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AudioOutputStore } from "@/types/audio/output";

export const useAudioOutputStore = create<AudioOutputStore>()(
  persist(
    (set) => ({
      availability: null,
      devices: [],
      exclusiveMode: false,
      isPopoverOpen: false,
      lastFallbackReason: null,
      selectedDeviceId: "",
      selectedInputDeviceId: "",
      streamInfo: null,
      setAvailability: (availability) => set({ availability }),
      setDevices: (devices) => set({ devices }),
      setExclusiveMode: (exclusiveMode) => set({ exclusiveMode }),
      setLastFallbackReason: (lastFallbackReason) => set({ lastFallbackReason }),
      setPopoverOpen: (isPopoverOpen) => set({ isPopoverOpen }),
      setSelectedDeviceId: (selectedDeviceId) => set({ selectedDeviceId }),
      setSelectedInputDeviceId: (selectedInputDeviceId) => set({ selectedInputDeviceId }),
      setStreamInfo: (streamInfo) => set({ streamInfo }),
      togglePopover: () => set((state) => ({ isPopoverOpen: !state.isPopoverOpen })),
    }),
    {
      name: "audio-output-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        exclusiveMode: state.exclusiveMode,
        selectedDeviceId: state.selectedDeviceId,
        selectedInputDeviceId: state.selectedInputDeviceId,
      }),
    },
  ),
);
