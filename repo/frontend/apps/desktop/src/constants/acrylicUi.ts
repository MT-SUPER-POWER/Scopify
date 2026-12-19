import type {
  AcrylicBuiltinPresetId,
  AcrylicLightStyle,
  AcrylicPresetId,
  AcrylicScheduleMode,
  AcrylicTimeSlot,
  AcrylicUiState,
  AcrylicUiStyle,
} from "@/types/settings/acrylicUi";

export interface AcrylicBuiltinPresetOption {
  id: AcrylicBuiltinPresetId;
  primary: string;
  secondary: string;
  previewGradient: string;
}

export const ACRYLIC_UI_STYLES: AcrylicUiStyle[] = ["classic", "frosted"];

export const ACRYLIC_SCHEDULE_MODES: AcrylicScheduleMode[] = ["fixed", "daily", "schedule"];

export const ACRYLIC_LIGHT_STYLES: AcrylicLightStyle[] = [
  "mesh",
  "aurora",
  "wash",
  "rim",
  "spotlight",
  "corners",
];

export const ACRYLIC_BUILTIN_PRESETS: AcrylicBuiltinPresetOption[] = [
  {
    id: "aurora",
    primary: "#10b981",
    secondary: "#0891b2",
    previewGradient: "linear-gradient(135deg, #10b981 0%, #0891b2 100%)",
  },
  {
    id: "cobalt",
    primary: "#3b82f6",
    secondary: "#6366f1",
    previewGradient: "linear-gradient(135deg, #3b82f6 0%, #6366f1 100%)",
  },
  {
    id: "amber",
    primary: "#f59e0b",
    secondary: "#ea580c",
    previewGradient: "linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)",
  },
  {
    id: "sakura",
    primary: "#f43f5e",
    secondary: "#a855f7",
    previewGradient: "linear-gradient(135deg, #f43f5e 0%, #a855f7 100%)",
  },
  {
    id: "cover",
    primary: "#10b981",
    secondary: "#38bdf8",
    previewGradient: "conic-gradient(from 120deg, #10b981, #38bdf8, #a855f7, #f43f5e, #10b981)",
  },
];

export const ACRYLIC_CUSTOM_SWATCHES = [
  "#10b981",
  "#06b6d4",
  "#38bdf8",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
  "#f43f5e",
  "#f59e0b",
  "#84cc16",
] as const;

export const DEFAULT_ACRYLIC_DAILY_PRESETS: AcrylicPresetId[] = [
  "aurora",
  "cobalt",
  "amber",
  "sakura",
];

export const DEFAULT_ACRYLIC_TIME_SLOTS: AcrylicTimeSlot[] = [
  { start: 0, presetId: "cobalt" },
  { start: 360, presetId: "aurora" },
  { start: 720, presetId: "sakura" },
  { start: 1080, presetId: "amber" },
];

export const ACRYLIC_UI_DEFAULTS: AcrylicUiState = {
  experimentEnabled: false,
  uiStyle: "frosted",
  ambientGlowEnabled: true,
  preset: "aurora",
  customPresets: [],
  scheduleMode: "fixed",
  dailyPresetIds: DEFAULT_ACRYLIC_DAILY_PRESETS,
  timeSlots: DEFAULT_ACRYLIC_TIME_SLOTS,
  lightStyle: "mesh",
  intensity: 60,
  panelOpacity: 25,
  glassBlur: 22,
  saturation: 104,
  grainEnabled: true,
  motionEnabled: true,
};
