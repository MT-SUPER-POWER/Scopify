import {
  mixColors,
  parseColorChannels,
} from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import type { Theme } from "@/components/lyrics/folia/src/types";
import {
  resolveThemeFontStack,
  resolveThemeFontWeight,
} from "@/components/lyrics/folia/src/utils/fontStacks";
import type { RoomPresetId, RoomSceneStyle, RoomTuning } from "@/types/lyrics/zilux/room";

export const DEFAULT_ROOM_TUNING: RoomTuning = {
  preset: "mint",
  spread: 1,
  glow: 1,
  particles: 1,
  cameraMotion: 1,
  rugVisible: true,
  keywordColors: true,
  neighborLines: 1,
};

export const ROOM_TUNING_LIMITS = {
  spread: { min: 0.5, max: 1.5, step: 0.05 },
  glow: { min: 0, max: 2, step: 0.05 },
  particles: { min: 0, max: 1.5, step: 0.05 },
  cameraMotion: { min: 0, max: 2, step: 0.05 },
} as const;

export const ROOM_PRESETS: readonly RoomPresetId[] = [
  "mint",
  "theme",
  "cream",
  "midnight",
  "sakura",
];

interface RoomPalette {
  activeColor: string;
  bgBottom: string;
  bgTop: string;
  centerGlow: number;
  color: string;
  glowColor: string;
  rugColor: string;
  sungColor: string;
  vignette: number;
}

const NAMED_PALETTES: Record<Exclude<RoomPresetId, "theme">, RoomPalette> = {
  mint: {
    bgTop: "#a9e0cd",
    bgBottom: "#57bf9f",
    rugColor: "#faf6f0",
    color: "#fff9f2",
    sungColor: "#fffdfa",
    activeColor: "#ffffff",
    glowColor: "#ffffff",
    centerGlow: 0.3,
    vignette: 0.42,
  },
  cream: {
    bgTop: "#faf3e4",
    bgBottom: "#e7d8bb",
    rugColor: "#fffaf0",
    color: "#4d3d2f",
    sungColor: "#2f2419",
    activeColor: "#1f1710",
    glowColor: "#fff3d6",
    centerGlow: 0.36,
    vignette: 0.28,
  },
  midnight: {
    bgTop: "#2b3f4d",
    bgBottom: "#101c25",
    rugColor: "#d8e8f2",
    color: "#e6eef5",
    sungColor: "#f7fbff",
    activeColor: "#ffffff",
    glowColor: "#a9d4ff",
    centerGlow: 0.4,
    vignette: 0.52,
  },
  sakura: {
    bgTop: "#ffe1e8",
    bgBottom: "#f4b9c8",
    rugColor: "#fff6f8",
    color: "#fff8fa",
    sungColor: "#ffffff",
    activeColor: "#ffffff",
    glowColor: "#ffdbe5",
    centerGlow: 0.32,
    vignette: 0.34,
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

export function normalizeRoomTuning(candidate: unknown): RoomTuning {
  if (!candidate || typeof candidate !== "object") {
    return { ...DEFAULT_ROOM_TUNING };
  }
  const raw = candidate as Record<string, unknown>;
  const preset = ROOM_PRESETS.includes(raw.preset as RoomPresetId)
    ? (raw.preset as RoomPresetId)
    : DEFAULT_ROOM_TUNING.preset;
  const neighborLines =
    raw.neighborLines === 0 || raw.neighborLines === 1 || raw.neighborLines === 2
      ? raw.neighborLines
      : DEFAULT_ROOM_TUNING.neighborLines;

  return {
    preset,
    spread: num(
      raw.spread,
      DEFAULT_ROOM_TUNING.spread,
      ROOM_TUNING_LIMITS.spread.min,
      ROOM_TUNING_LIMITS.spread.max,
    ),
    glow: num(
      raw.glow,
      DEFAULT_ROOM_TUNING.glow,
      ROOM_TUNING_LIMITS.glow.min,
      ROOM_TUNING_LIMITS.glow.max,
    ),
    particles: num(
      raw.particles,
      DEFAULT_ROOM_TUNING.particles,
      ROOM_TUNING_LIMITS.particles.min,
      ROOM_TUNING_LIMITS.particles.max,
    ),
    cameraMotion: num(
      raw.cameraMotion,
      DEFAULT_ROOM_TUNING.cameraMotion,
      ROOM_TUNING_LIMITS.cameraMotion.min,
      ROOM_TUNING_LIMITS.cameraMotion.max,
    ),
    rugVisible:
      typeof raw.rugVisible === "boolean" ? raw.rugVisible : DEFAULT_ROOM_TUNING.rugVisible,
    keywordColors:
      typeof raw.keywordColors === "boolean"
        ? raw.keywordColors
        : DEFAULT_ROOM_TUNING.keywordColors,
    neighborLines,
  };
}

export function resolveRoomSceneStyle(
  tuning: RoomTuning,
  options: {
    isDaylight: boolean;
    isPreviewMode?: boolean;
    lyricsFontScale?: number;
    showText?: boolean;
    staticMode?: boolean;
    theme: Theme;
    transparentBackground?: boolean;
  },
): RoomSceneStyle {
  const {
    isDaylight,
    isPreviewMode = false,
    lyricsFontScale = 1,
    showText = true,
    staticMode = false,
    theme,
    transparentBackground = false,
  } = options;

  let palette: RoomPalette;
  if (tuning.preset === "theme") {
    const bg = toHex(theme.backgroundColor, isDaylight ? "#eef2f4" : "#11181c");
    const accent = toHex(theme.accentColor, "#7fd6bd");
    const primary = toHex(theme.primaryColor, isDaylight ? "#1f2428" : "#fff9f2");
    const bgTop = toHex(
      mixColors(bg, accent, isDaylight ? 0.35 : 0.42),
      isDaylight ? "#dce8ec" : "#254046",
    );
    const bgBottom = toHex(
      mixColors(bg, accent, isDaylight ? 0.14 : 0.22),
      isDaylight ? "#f5f7f8" : "#0e171b",
    );
    const rugColor = toHex(
      mixColors(primary, bg, isDaylight ? 0.12 : 0.72),
      isDaylight ? "#f8fafb" : "#d8e6e2",
    );
    palette = {
      bgTop,
      bgBottom,
      rugColor,
      color: toHex(mixColors(primary, accent, 0.18), primary),
      sungColor: primary,
      activeColor: primary,
      glowColor: accent,
      centerGlow: isDaylight ? 0.28 : 0.36,
      vignette: isDaylight ? 0.26 : 0.46,
    };
  } else {
    palette = NAMED_PALETTES[tuning.preset];
  }

  const camScale = staticMode ? 0 : tuning.cameraMotion;
  const particleScale = staticMode ? 0 : tuning.particles;

  return {
    ...palette,
    bgAngle: 53,
    grain: staticMode || transparentBackground ? 0 : 0.055,
    fontFamilyStack: resolveThemeFontStack(theme),
    fontWeight: resolveThemeFontWeight(theme, 900),
    sizeScale: clamp(lyricsFontScale, 0.7, 1.8),
    letterSpacing: 0.004,
    glow: tuning.glow,
    keywordColors: tuning.keywordColors,
    keywordScale: 1.12,
    introTitle: true,
    introTitleScale: 1,
    unsungOpacity: 0.92,
    sungOpacity: 0.98,
    activeOpacity: 1,
    spreadX: clamp(0.335 * tuning.spread, 0.16, 0.48),
    areaTop: clamp(0.275 * (0.7 + 0.3 * tuning.spread), 0.14, 0.44),
    areaBottom: 0.01,
    depthSpread: tuning.spread,
    rotation: 4.2 * (0.6 + 0.4 * tuning.spread),
    neighborLines: tuning.neighborLines,
    particleCount: Math.round(36 * particleScale),
    particleSize: 1,
    particleBrightness: 1,
    particleSpeed: 1,
    particleDrift: 1,
    streakStrength: staticMode ? 0 : clamp(particleScale, 0, 1.2),
    streakCount: staticMode ? 0 : Math.round(7 * clamp(particleScale, 0, 1.5)),
    streakSpeed: 1,
    streakLength: 0.28,
    streakWidth: 1,
    rugVisible: tuning.rugVisible,
    rugWidth: 0.95,
    rugNear: 1.3,
    rugFar: 30,
    rugBandGap: 1.1,
    rugOpacity: 1,
    camHeight: 0.9,
    focusDepth: 7.6,
    lineGap: 5.6,
    creep: 0.5,
    pullChance: 0.34,
    pullDistance: 9.4,
    rollMin: 6 * camScale,
    rollMax: 13 * camScale,
    shake: camScale,
    entrance: !staticMode,
    entranceMs: 320,
    fadeGhost: 1,
    energy: staticMode ? 0 : 1,
    dpr: 1.75,
    isDaylight,
    isPreviewMode,
    showText,
    staticMode,
    transparentBackground,
  };
}
