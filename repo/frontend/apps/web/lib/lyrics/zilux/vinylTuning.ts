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
  VinylLyricMotion,
  VinylPresetId,
  VinylSceneStyle,
  VinylTuning,
} from "@/types/lyrics/zilux/vinyl";

export const DEFAULT_VINYL_TUNING: VinylTuning = {
  preset: "vinyl",
  lyricMotion: "classic",
  discSize: 0.3,
  rpm: 33.33,
  showArm: true,
  armLiftOnPause: true,
  grooveStrength: 0.6,
  dust: 26,
  keywordColors: true,
  neighborLines: 1,
};

export const VINYL_TUNING_LIMITS = {
  discSize: { min: 0.2, max: 0.45, step: 0.01 },
  rpm: { min: 16, max: 78, step: 0.5 },
  grooveStrength: { min: 0, max: 1, step: 0.05 },
  dust: { min: 0, max: 60, step: 2 },
} as const;

export const VINYL_PRESETS: readonly VinylPresetId[] = [
  "vinyl",
  "theme",
  "midnight",
  "wine",
  "cream",
];

export const VINYL_LYRIC_MOTIONS: readonly VinylLyricMotion[] = [
  "classic",
  "rise",
  "wave",
  "swing",
  "typewriter",
  "spin",
];

interface VinylPalette {
  accentColor: string;
  activeColor: string;
  bgBottom: string;
  bgTop: string;
  color: string;
  discColor: string;
  glowColor: string;
  labelColor: string;
  sheen: number;
  spotGlow: number;
  sungColor: string;
  vignette: number;
}

const NAMED_PALETTES: Record<Exclude<VinylPresetId, "theme">, VinylPalette> = {
  vinyl: {
    bgTop: "#1d1713",
    bgBottom: "#090807",
    discColor: "#171310",
    labelColor: "#e8d4ae",
    accentColor: "#c9a068",
    color: "#f2e7d8",
    sungColor: "#fff8ec",
    activeColor: "#ffe9c2",
    glowColor: "#ffcf8a",
    sheen: 0.55,
    spotGlow: 0.5,
    vignette: 0.52,
  },
  midnight: {
    bgTop: "#10151d",
    bgBottom: "#06080c",
    discColor: "#101318",
    labelColor: "#b9c9dc",
    accentColor: "#8ea8c4",
    color: "#dce6f2",
    sungColor: "#f3f7fc",
    activeColor: "#ffffff",
    glowColor: "#a9c7ff",
    sheen: 0.6,
    spotGlow: 0.48,
    vignette: 0.58,
  },
  wine: {
    bgTop: "#22100f",
    bgBottom: "#0b0505",
    discColor: "#1a0f0e",
    labelColor: "#e9c9b0",
    accentColor: "#c98a63",
    color: "#f4e1d4",
    sungColor: "#fff5ee",
    activeColor: "#ffd8bc",
    glowColor: "#ffb27d",
    sheen: 0.55,
    spotGlow: 0.5,
    vignette: 0.55,
  },
  cream: {
    bgTop: "#2b241b",
    bgBottom: "#120f0b",
    discColor: "#1c1712",
    labelColor: "#f1e4c6",
    accentColor: "#d8b27a",
    color: "#f5ebd8",
    sungColor: "#fffaf0",
    activeColor: "#ffeec9",
    glowColor: "#ffe6b0",
    sheen: 0.55,
    spotGlow: 0.42,
    vignette: 0.46,
  },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function toHex(color: string, fallback: string): string {
  const ch = parseColorChannels(color);
  if (!ch) return fallback;
  const h = (n: number) =>
    Math.round(clamp(n, 0, 255))
      .toString(16)
      .padStart(2, "0");
  return `#${h(ch.r)}${h(ch.g)}${h(ch.b)}`;
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

export function normalizeVinylTuning(candidate: unknown): VinylTuning {
  if (!candidate || typeof candidate !== "object") {
    return { ...DEFAULT_VINYL_TUNING };
  }
  const raw = candidate as Record<string, unknown>;
  const preset = VINYL_PRESETS.includes(raw.preset as VinylPresetId)
    ? (raw.preset as VinylPresetId)
    : DEFAULT_VINYL_TUNING.preset;
  const lyricMotion = VINYL_LYRIC_MOTIONS.includes(raw.lyricMotion as VinylLyricMotion)
    ? (raw.lyricMotion as VinylLyricMotion)
    : DEFAULT_VINYL_TUNING.lyricMotion;
  const neighborLines =
    raw.neighborLines === 0 || raw.neighborLines === 1 || raw.neighborLines === 2
      ? raw.neighborLines
      : DEFAULT_VINYL_TUNING.neighborLines;

  return {
    preset,
    lyricMotion,
    discSize: num(
      raw.discSize,
      DEFAULT_VINYL_TUNING.discSize,
      VINYL_TUNING_LIMITS.discSize.min,
      VINYL_TUNING_LIMITS.discSize.max,
    ),
    rpm: num(
      raw.rpm,
      DEFAULT_VINYL_TUNING.rpm,
      VINYL_TUNING_LIMITS.rpm.min,
      VINYL_TUNING_LIMITS.rpm.max,
    ),
    showArm: typeof raw.showArm === "boolean" ? raw.showArm : DEFAULT_VINYL_TUNING.showArm,
    armLiftOnPause:
      typeof raw.armLiftOnPause === "boolean"
        ? raw.armLiftOnPause
        : DEFAULT_VINYL_TUNING.armLiftOnPause,
    grooveStrength: num(
      raw.grooveStrength,
      DEFAULT_VINYL_TUNING.grooveStrength,
      VINYL_TUNING_LIMITS.grooveStrength.min,
      VINYL_TUNING_LIMITS.grooveStrength.max,
    ),
    dust: Math.round(
      num(
        raw.dust,
        DEFAULT_VINYL_TUNING.dust,
        VINYL_TUNING_LIMITS.dust.min,
        VINYL_TUNING_LIMITS.dust.max,
      ),
    ),
    keywordColors:
      typeof raw.keywordColors === "boolean"
        ? raw.keywordColors
        : DEFAULT_VINYL_TUNING.keywordColors,
    neighborLines,
  };
}

export function resolveVinylSceneStyle(
  tuning: VinylTuning,
  options: {
    isDaylight: boolean;
    isPreviewMode?: boolean;
    lyricsFontScale?: number;
    showText?: boolean;
    showTranslation?: boolean;
    staticMode?: boolean;
    theme: Theme;
    transparentBackground?: boolean;
  },
): VinylSceneStyle {
  const {
    isDaylight,
    isPreviewMode = false,
    lyricsFontScale = 1,
    showText = true,
    showTranslation = true,
    staticMode = false,
    theme,
    transparentBackground = false,
  } = options;

  let palette: VinylPalette;
  if (tuning.preset === "theme") {
    const bg = toHex(theme.backgroundColor, isDaylight ? "#efeae1" : "#141110");
    const accent = toHex(theme.accentColor, "#c9a068");
    const primary = toHex(theme.primaryColor, isDaylight ? "#1f1b18" : "#f2e7d8");
    const secondary = toHex(theme.secondaryColor, isDaylight ? "#6e655d" : "#a3988c");
    palette = {
      bgTop: toHex(mixColors(bg, accent, isDaylight ? 0.14 : 0.16), bg),
      bgBottom: toHex(mixColors(bg, isDaylight ? "#d8cfc2" : "#060607", 0.45), bg),
      discColor: isDaylight ? "#1d1a17" : "#141210",
      labelColor: toHex(mixColors(accent, "#ffffff", 0.35), "#e8d4ae"),
      accentColor: accent,
      color: secondary,
      sungColor: primary,
      activeColor: accent,
      glowColor: accent,
      sheen: 0.55,
      spotGlow: isDaylight ? 0.25 : 0.48,
      vignette: isDaylight ? 0.18 : 0.48,
    };
  } else {
    palette = NAMED_PALETTES[tuning.preset];
  }

  return {
    ...palette,
    fontFamilyStack: resolveThemeFontStack(theme),
    fontWeight: resolveThemeFontWeight(theme, 900),
    sizeScale: clamp(lyricsFontScale, 0.7, 1.8),
    letterSpacing: 0.012,
    glow: 0.9,
    keywordColors: tuning.keywordColors,
    showTranslation,
    introTitle: !isPreviewMode,
    unsungOpacity: 0.38,
    sungOpacity: 0.86,
    activeOpacity: 1,
    discSize: tuning.discSize,
    discX: 0.5,
    discY: 0.36,
    labelSize: 0.37,
    labelText: true,
    grooveStrength: tuning.grooveStrength,
    dust: staticMode || transparentBackground ? 0 : tuning.dust,
    dustSpeed: 1,
    grain: staticMode || transparentBackground ? 0 : 0.055,
    lyricY: 0.685,
    lyricX: 0.5,
    lyricWidth: 0.86,
    neighborLines: tuning.neighborLines,
    showArm: tuning.showArm,
    rpm: tuning.rpm,
    spinDirection: "cw",
    armLiftOnPause: tuning.armLiftOnPause,
    energy: staticMode ? 0 : 1,
    dpr: 1.75,
    lyricMotion: tuning.lyricMotion,
    isDaylight,
    isPreviewMode,
    showText,
    staticMode,
    transparentBackground,
  };
}
