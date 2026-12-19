export type AcrylicUiStyle = "classic" | "frosted";

export type AcrylicBuiltinPresetId = "aurora" | "cobalt" | "amber" | "sakura" | "cover";

export type AcrylicCustomPresetId = `custom:${string}`;

export type AcrylicPresetId = AcrylicBuiltinPresetId | AcrylicCustomPresetId;

export type AcrylicScheduleMode = "fixed" | "daily" | "schedule";

export type AcrylicLightStyle = "mesh" | "aurora" | "wash" | "rim" | "spotlight" | "corners";

export interface AcrylicCustomPreset {
  id: AcrylicCustomPresetId;
  name: string;
  primary: string;
  secondary: string;
}

export interface AcrylicTimeSlot {
  start: number;
  presetId: AcrylicPresetId;
}

export interface AcrylicUiState {
  experimentEnabled: boolean;
  uiStyle: AcrylicUiStyle;
  ambientGlowEnabled: boolean;
  preset: AcrylicPresetId;
  customPresets: AcrylicCustomPreset[];
  scheduleMode: AcrylicScheduleMode;
  dailyPresetIds: AcrylicPresetId[];
  timeSlots: AcrylicTimeSlot[];
  lightStyle: AcrylicLightStyle;
  intensity: number;
  panelOpacity: number;
  glassBlur: number;
  saturation: number;
  grainEnabled: boolean;
  motionEnabled: boolean;
}

export interface AcrylicUiStore extends AcrylicUiState {
  setExperimentEnabled: (enabled: boolean) => void;
  setUiStyle: (style: AcrylicUiStyle) => void;
  setAmbientGlowEnabled: (enabled: boolean) => void;
  setPreset: (preset: AcrylicPresetId) => void;
  saveCustomPreset: (preset: AcrylicCustomPreset) => void;
  deleteCustomPreset: (id: AcrylicCustomPresetId) => void;
  setScheduleMode: (mode: AcrylicScheduleMode) => void;
  setDailyPresetIds: (ids: AcrylicPresetId[]) => void;
  setTimeSlots: (slots: AcrylicTimeSlot[]) => void;
  setLightStyle: (lightStyle: AcrylicLightStyle) => void;
  setIntensity: (intensity: number) => void;
  setPanelOpacity: (panelOpacity: number) => void;
  setGlassBlur: (glassBlur: number) => void;
  setSaturation: (saturation: number) => void;
  setGrainEnabled: (grainEnabled: boolean) => void;
  setMotionEnabled: (motionEnabled: boolean) => void;
  reset: () => void;
}
