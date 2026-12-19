// Pure color, preset lookup, and rotation helpers for the experimental frosted ambient glow engine.
import { ACRYLIC_BUILTIN_PRESETS } from "@/constants/acrylicUi";
import type {
  AcrylicCustomPreset,
  AcrylicPresetId,
  AcrylicTimeSlot,
  AcrylicUiState,
} from "@/types/settings/acrylicUi";

export interface ResolvedAcrylicPresetVisual {
  id: AcrylicPresetId;
  primary: string;
  secondary: string;
  previewGradient: string;
  isCover: boolean;
  customName?: string;
}

export function shiftHexHue(hex: string, amount = 42): string {
  const normalized = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return "#818cf8";
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const shiftedH = (h + amount / 360 + 1) % 1;
  const i = Math.floor(shiftedH * 6);
  const f = shiftedH * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const map = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][i % 6];
  const toHex = (n: number) =>
    Math.round(n * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(map[0])}${toHex(map[1])}${toHex(map[2])}`;
}

export function resolveAcrylicPresetVisual(
  id: AcrylicPresetId,
  customPresets: AcrylicCustomPreset[],
): ResolvedAcrylicPresetVisual {
  const custom = customPresets.find((item) => item.id === id);
  if (custom) {
    return {
      id: custom.id,
      primary: custom.primary,
      secondary: custom.secondary,
      previewGradient: `linear-gradient(135deg, ${custom.primary} 0%, ${custom.secondary} 100%)`,
      isCover: false,
      customName: custom.name,
    };
  }
  const builtin =
    ACRYLIC_BUILTIN_PRESETS.find((item) => item.id === id) ?? ACRYLIC_BUILTIN_PRESETS[0];
  return {
    id: builtin.id,
    primary: builtin.primary,
    secondary: builtin.secondary,
    previewGradient: builtin.previewGradient,
    isCover: builtin.id === "cover",
  };
}

export function resolveActiveAcrylicPresetId(
  state: Pick<AcrylicUiState, "preset" | "scheduleMode" | "dailyPresetIds" | "timeSlots">,
  date: Date,
): AcrylicPresetId {
  if (state.scheduleMode === "daily" && state.dailyPresetIds.length > 0) {
    const day = Math.floor(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
    );
    return state.dailyPresetIds[day % state.dailyPresetIds.length] ?? "aurora";
  }
  if (state.scheduleMode === "schedule" && state.timeSlots.length > 0) {
    const minute = date.getHours() * 60 + date.getMinutes();
    const matched = state.timeSlots.filter((slot) => slot.start <= minute).at(-1);
    return matched?.presetId ?? "aurora";
  }
  return state.preset;
}

export function isValidAcrylicTimeSlots(slots: AcrylicTimeSlot[]): boolean {
  return (
    slots.length > 0 &&
    slots[0].start === 0 &&
    slots.every(
      (slot, index) =>
        Number.isInteger(slot.start) &&
        slot.start >= 0 &&
        slot.start < 1440 &&
        (index === 0 || slot.start > slots[index - 1].start),
    )
  );
}

export function formatAcrylicMinute(minute: number): string {
  return `${Math.floor(minute / 60)
    .toString()
    .padStart(2, "0")}:${(minute % 60).toString().padStart(2, "0")}`;
}
