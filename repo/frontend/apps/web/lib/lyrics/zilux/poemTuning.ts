import {
  mixColors,
  parseColorChannels,
} from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import type { Theme } from "@/components/lyrics/folia/src/types";
import {
  resolveThemeFontStack,
  resolveThemeFontWeight,
} from "@/components/lyrics/folia/src/utils/fontStacks";
import type {
  PoemPaletteMode,
  PoemRgb,
  PoemSceneStyle,
  PoemTuning,
} from "@/types/lyrics/zilux/poem";

export const DEFAULT_POEM_TUNING: PoemTuning = {
  paletteMode: "aurora",
  silkIntensity: 1,
  arcStrength: 1,
  lineSpacing: 1,
  glow: 0.6,
};

export const POEM_TUNING_LIMITS = {
  silkIntensity: { min: 0, max: 1.5, step: 0.05 },
  arcStrength: { min: 0, max: 2, step: 0.05 },
  lineSpacing: { min: 0.75, max: 1.35, step: 0.05 },
  glow: { min: 0, max: 1.5, step: 0.05 },
} as const;

export const POEM_PALETTE_MODES: readonly PoemPaletteMode[] = ["theme", "aurora", "dusk", "mist"];

const NAMED_PALETTES: Record<
  Exclude<PoemPaletteMode, "theme">,
  {
    backdropColor: string;
    litColor: string;
    palette: [PoemRgb, PoemRgb, PoemRgb];
    shadeInnerAlpha: number;
    shadeOuterAlpha: number;
    shadeRgb: PoemRgb;
    subtitleColor: string;
    titleColor: string;
    unlitColor: string;
  }
> = {
  aurora: {
    backdropColor: "#080e19",
    palette: [
      [100, 155, 172],
      [172, 121, 175],
      [215, 170, 116],
    ],
    shadeRgb: [5, 10, 19],
    shadeInnerAlpha: 0.12,
    shadeOuterAlpha: 0.72,
    unlitColor: "#8896aa",
    litColor: "#fff7e9",
    subtitleColor: "#bac4d2",
    titleColor: "#f0ede7",
  },
  dusk: {
    backdropColor: "#140b12",
    palette: [
      [212, 124, 108],
      [176, 98, 136],
      [230, 176, 118],
    ],
    shadeRgb: [16, 8, 14],
    shadeInnerAlpha: 0.12,
    shadeOuterAlpha: 0.74,
    unlitColor: "#a88f9b",
    litColor: "#fff4eb",
    subtitleColor: "#cbb8c2",
    titleColor: "#fcefe6",
  },
  mist: {
    backdropColor: "#101820",
    palette: [
      [134, 174, 196],
      [152, 168, 202],
      [182, 202, 212],
    ],
    shadeRgb: [10, 16, 24],
    shadeInnerAlpha: 0.1,
    shadeOuterAlpha: 0.68,
    unlitColor: "#8d9ead",
    litColor: "#f5f9fc",
    subtitleColor: "#bdcad6",
    titleColor: "#eef4f8",
  },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function toRgb(color: string, fallback: PoemRgb): PoemRgb {
  const ch = parseColorChannels(color);
  return ch ? [Math.round(ch.r), Math.round(ch.g), Math.round(ch.b)] : fallback;
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

export function normalizePoemTuning(candidate: unknown): PoemTuning {
  if (!candidate || typeof candidate !== "object") {
    return { ...DEFAULT_POEM_TUNING };
  }
  const raw = candidate as Record<string, unknown>;
  const paletteMode = POEM_PALETTE_MODES.includes(raw.paletteMode as PoemPaletteMode)
    ? (raw.paletteMode as PoemPaletteMode)
    : DEFAULT_POEM_TUNING.paletteMode;

  return {
    paletteMode,
    silkIntensity: num(
      raw.silkIntensity,
      DEFAULT_POEM_TUNING.silkIntensity,
      POEM_TUNING_LIMITS.silkIntensity.min,
      POEM_TUNING_LIMITS.silkIntensity.max,
    ),
    arcStrength: num(
      raw.arcStrength,
      DEFAULT_POEM_TUNING.arcStrength,
      POEM_TUNING_LIMITS.arcStrength.min,
      POEM_TUNING_LIMITS.arcStrength.max,
    ),
    lineSpacing: num(
      raw.lineSpacing,
      DEFAULT_POEM_TUNING.lineSpacing,
      POEM_TUNING_LIMITS.lineSpacing.min,
      POEM_TUNING_LIMITS.lineSpacing.max,
    ),
    glow: num(
      raw.glow,
      DEFAULT_POEM_TUNING.glow,
      POEM_TUNING_LIMITS.glow.min,
      POEM_TUNING_LIMITS.glow.max,
    ),
  };
}

export function resolvePoemSceneStyle(
  tuning: PoemTuning,
  options: {
    isDaylight: boolean;
    isPreviewMode?: boolean;
    lyricsFontScale?: number;
    showText?: boolean;
    staticMode?: boolean;
    theme: Theme;
    transparentBackground?: boolean;
  },
): PoemSceneStyle {
  const {
    isDaylight,
    isPreviewMode = false,
    lyricsFontScale = 1,
    showText = true,
    staticMode = false,
    theme,
    transparentBackground = false,
  } = options;

  let colors: (typeof NAMED_PALETTES)["aurora"];
  if (tuning.paletteMode === "theme") {
    const bg = theme.backgroundColor || (isDaylight ? "#f5f5f7" : "#080e19");
    const accent = theme.accentColor || "#649bac";
    const primary = theme.primaryColor || (isDaylight ? "#18181b" : "#fff7e9");
    const secondary = theme.secondaryColor || (isDaylight ? "#71717a" : "#8896aa");
    const c0 = toRgb(accent, [100, 155, 172]);
    const c1 = toRgb(mixColors(accent, primary, 0.35), [172, 121, 175]);
    const c2 = toRgb(mixColors(accent, secondary, 0.45), [215, 170, 116]);
    colors = {
      backdropColor: bg,
      palette: [c0, c1, c2],
      shadeRgb: toRgb(bg, isDaylight ? [242, 244, 247] : [5, 10, 19]),
      shadeInnerAlpha: isDaylight ? 0.08 : 0.12,
      shadeOuterAlpha: isDaylight ? 0.56 : 0.72,
      unlitColor: mixColors(secondary, bg, isDaylight ? 0.18 : 0.1),
      litColor: primary,
      subtitleColor: mixColors(secondary, primary, 0.32),
      titleColor: primary,
    };
  } else {
    colors = NAMED_PALETTES[tuning.paletteMode];
  }

  return {
    ...colors,
    arcStrength: tuning.arcStrength,
    fontFamilyStack: resolveThemeFontStack(theme),
    fontScale: clamp(lyricsFontScale, 0.7, 1.8),
    fontWeight: resolveThemeFontWeight(theme, 500),
    glow: tuning.glow,
    isDaylight,
    isPreviewMode,
    lineSpacing: tuning.lineSpacing,
    showText,
    silkIntensity: tuning.silkIntensity,
    staticMode,
    transparentBackground,
  };
}
