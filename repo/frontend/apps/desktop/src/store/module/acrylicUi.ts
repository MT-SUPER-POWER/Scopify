import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  ACRYLIC_BUILTIN_PRESETS,
  ACRYLIC_UI_DEFAULTS,
  DEFAULT_ACRYLIC_DAILY_PRESETS,
  DEFAULT_ACRYLIC_TIME_SLOTS,
} from "@/constants/acrylicUi";
import { isValidAcrylicTimeSlots } from "@/lib/settings/acrylicGlow";
import type {
  AcrylicLightStyle,
  AcrylicPresetId,
  AcrylicUiState,
  AcrylicUiStore,
} from "@/types/settings/acrylicUi";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const LEGACY_POSITION_MAP: Record<string, AcrylicLightStyle> = {
  corners: "corners",
  center: "mesh",
  top: "spotlight",
};

const BUILTIN_IDS = new Set<string>(ACRYLIC_BUILTIN_PRESETS.map((item) => item.id));

function isKnownPresetId(id: string | undefined, customIds: Set<string>): id is AcrylicPresetId {
  return typeof id === "string" && (BUILTIN_IDS.has(id) || customIds.has(id));
}

export const selectIsAcrylicActive = (state: AcrylicUiState) =>
  state.experimentEnabled && state.uiStyle === "frosted";

export const useAcrylicUiStore = create<AcrylicUiStore>()(
  persist(
    (set) => ({
      ...ACRYLIC_UI_DEFAULTS,
      setExperimentEnabled: (experimentEnabled) => set({ experimentEnabled }),
      setUiStyle: (uiStyle) => set({ uiStyle }),
      setAmbientGlowEnabled: (ambientGlowEnabled) => set({ ambientGlowEnabled }),
      setPreset: (preset) => set({ preset, scheduleMode: "fixed" }),
      saveCustomPreset: (preset) =>
        set((state) => {
          const exists = state.customPresets.some((item) => item.id === preset.id);
          const customPresets = exists
            ? state.customPresets.map((item) => (item.id === preset.id ? preset : item))
            : [...state.customPresets, preset];
          return { customPresets, preset: preset.id, scheduleMode: "fixed" };
        }),
      deleteCustomPreset: (id) =>
        set((state) => {
          const customPresets = state.customPresets.filter((item) => item.id !== id);
          const nextDaily = state.dailyPresetIds.filter((presetId) => presetId !== id);
          return {
            customPresets,
            preset: state.preset === id ? "aurora" : state.preset,
            dailyPresetIds: nextDaily.length > 0 ? nextDaily : ["aurora"],
            timeSlots: state.timeSlots.map((slot) =>
              slot.presetId === id ? { ...slot, presetId: "aurora" } : slot,
            ),
          };
        }),
      setScheduleMode: (scheduleMode) => set({ scheduleMode }),
      setDailyPresetIds: (dailyPresetIds) =>
        set((state) => (dailyPresetIds.length > 0 ? { dailyPresetIds } : state)),
      setTimeSlots: (timeSlots) =>
        set((state) => (isValidAcrylicTimeSlots(timeSlots) ? { timeSlots } : state)),
      setLightStyle: (lightStyle) => set({ lightStyle }),
      setIntensity: (intensity) => set({ intensity: clamp(intensity, 0, 100) }),
      setPanelOpacity: (panelOpacity) => set({ panelOpacity: clamp(panelOpacity, 25, 92) }),
      setGlassBlur: (glassBlur) => set({ glassBlur: clamp(glassBlur, 8, 64) }),
      setSaturation: (saturation) => set({ saturation: clamp(saturation, 70, 160) }),
      setGrainEnabled: (grainEnabled) => set({ grainEnabled }),
      setMotionEnabled: (motionEnabled) => set({ motionEnabled }),
      reset: () =>
        set((state) => ({
          ...ACRYLIC_UI_DEFAULTS,
          experimentEnabled: true,
          uiStyle: "frosted",
          customPresets: state.customPresets,
        })),
    }),
    {
      name: "scopify-acrylic-ui",
      storage: createJSONStorage(() => localStorage),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<AcrylicUiState> & {
          enabled?: boolean;
          glowPosition?: string;
          colorSource?: string;
          customColor?: string;
          preset?: string;
        };
        const {
          enabled: legacyEnabled,
          glowPosition: legacyPosition,
          colorSource: legacyColorSource,
          customColor: _legacyCustomColor,
          preset: persistedPreset,
          ...rest
        } = persisted;
        const customPresets = Array.isArray(rest.customPresets) ? rest.customPresets : [];
        const customIds = new Set<string>(customPresets.map((item) => item.id));
        const mappedStyle =
          rest.lightStyle ?? (legacyPosition ? LEGACY_POSITION_MAP[legacyPosition] : undefined);
        const mappedPreset: AcrylicPresetId = isKnownPresetId(persistedPreset, customIds)
          ? persistedPreset
          : legacyColorSource === "cover"
            ? "cover"
            : "aurora";
        const dailyPresetIds =
          Array.isArray(rest.dailyPresetIds) && rest.dailyPresetIds.length > 0
            ? rest.dailyPresetIds.filter((id) => isKnownPresetId(id, customIds))
            : DEFAULT_ACRYLIC_DAILY_PRESETS;
        const timeSlots =
          Array.isArray(rest.timeSlots) && isValidAcrylicTimeSlots(rest.timeSlots)
            ? rest.timeSlots.map((slot) =>
                isKnownPresetId(slot.presetId, customIds)
                  ? slot
                  : { ...slot, presetId: "aurora" as const },
              )
            : DEFAULT_ACRYLIC_TIME_SLOTS;
        return {
          ...currentState,
          ...rest,
          customPresets,
          preset: mappedPreset,
          scheduleMode:
            rest.scheduleMode === "daily" || rest.scheduleMode === "schedule"
              ? rest.scheduleMode
              : "fixed",
          dailyPresetIds:
            dailyPresetIds.length > 0 ? dailyPresetIds : DEFAULT_ACRYLIC_DAILY_PRESETS,
          timeSlots,
          ...(mappedStyle ? { lightStyle: mappedStyle } : {}),
          ...(typeof rest.experimentEnabled === "boolean"
            ? {}
            : typeof legacyEnabled === "boolean"
              ? { experimentEnabled: legacyEnabled, uiStyle: "frosted" }
              : {}),
        };
      },
    },
  ),
);
