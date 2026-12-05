import type {
  WenflashArrangement,
  WenflashBackdropMode,
  WenflashEntryStyle,
  WenflashGlowColorMode,
  WenflashGlyphDecorStyle,
  WenflashGraphicShape,
  WenflashLineDirection,
  WenflashLineDirectionMode,
  WenflashLinePlacement,
  WenflashLyrics,
  WenflashOrder,
  WenflashTextColorMode,
  WenflashTuning,
} from "@/types/lyrics/zilux/wenflash";

export const WENFLASH_ORDERS: readonly WenflashOrder[] = ["time", "random", "all-random"];
export const WENFLASH_ENTRY_STYLES: readonly WenflashEntryStyle[] = ["wenflash", "overlap", "both"];
export const WENFLASH_ARRANGEMENTS: readonly WenflashArrangement[] = [
  "horizontal",
  "vertical",
  "mixed",
  "graphic",
];
export const WENFLASH_GRAPHIC_SHAPES: readonly WenflashGraphicShape[] = ["ring", "wave", "burst"];
export const WENFLASH_LINE_PLACEMENTS: readonly WenflashLinePlacement[] = [
  "follow",
  "direction",
  "random",
];
export const WENFLASH_LINE_DIRECTIONS: readonly WenflashLineDirection[] = [
  "south",
  "southeast",
  "east",
  "northeast",
  "north",
  "northwest",
  "west",
  "southwest",
];
export const WENFLASH_LINE_DIRECTION_MODES: readonly WenflashLineDirectionMode[] = [
  "fixed",
  "rotate",
  "random",
];
export const WENFLASH_TEXT_COLOR_MODES: readonly WenflashTextColorMode[] = [
  "cover",
  "custom",
  "complement",
  "invert",
];
export const WENFLASH_GLYPH_DECOR_STYLES: readonly WenflashGlyphDecorStyle[] = [
  "random",
  "sparkle",
  "bracket",
  "orbit",
  "dash",
];
export const WENFLASH_BACKDROP_MODES: readonly WenflashBackdropMode[] = [
  "cover",
  "custom",
  "black",
  "white",
];
export const WENFLASH_GLOW_COLOR_MODES: readonly WenflashGlowColorMode[] = ["keyword", "custom"];

export const defaultWenflashCurve = (): number[] => [1 / 3, 1 / 3, 2 / 3, 2 / 3];

export const DEFAULT_WENFLASH_TUNING: WenflashTuning = {
  sizeMin: 1,
  sizeMax: 3,
  enabled: true,
  decorIntensity: 80,
  phraseArtRun: 1.3,
  phraseArtBrake: 0.8,
  curve: [0, 0.9303026153635492, 0.7945436986962819, 1.0179378337669451],
  cameraCurve: [0.2601802671817158, -0.0001369300287552555, 0.5048285852245291, 1.002190880460085],
  cameraZoomCurve: [
    0.49839047159182354, 0.033410927016294556, 0.45010461934653145, 1.0193071340544981,
  ],
  cameraOverlap: 0.7,
  cameraOverlapLinked: false,
  cameraZoomOverlap: 0.35,
  cameraSteps: 0,
  renderFps: 0,
  exitSeconds: 0.8,
  entryStyle: "both",
  entryDelay: 0.1,
  entryZoom: 1,
  entryRotation: 223,
  lineRotation: 78,
  cameraRotation: 47,
  letterboxPercent: 25,
  entryBlurChance: 50,
  entryBlurAmount: 146,
  entryBlurDuration: 0.6,
  stretch: true,
  stretchAmount: 8,
  stretchDuration: 0.13,
  stretchSteps: 3,
  postZoomChance: 28,
  postZoomWaveChance: 24,
  postZoomScale: 2.25,
  postZoomDuration: 0.18,
  postZoomSteps: 3,
  splitLyrics: true,
  mixedLyrics: true,
  phraseSize: 3,
  order: "all-random",
  arrangement: "mixed",
  graphicShape: "ring",
  linePlacement: "follow",
  lineDirection: "northeast",
  lineDirectionMode: "random",
  blurDelay: 0.8,
  blurAmount: 73,
  glowStrength: 91,
  glowRadius: 300,
  glowPlain: 51,
  glowChance: 21,
  glowFlowSpeed: 100,
  glowFlowScale: 100,
  textColorMode: "cover",
  textColor: "#000000",
  textColorChance: 52,
  textColorCount: 10,
  invertDark: "#000000",
  invertLight: "#ffffff",
  invertFlash: true,
  invertKeyword: true,
  invertEveryMin: 3,
  invertEveryMax: 6,
  invertFlashCount: 2,
  invertFlashWindow: 0.2,
  invertFlashDark: 45,
  ghostLayers: 4,
  ghostOffset: 9,
  ghostAlpha: 26,
  glyphDecor: true,
  glyphDecorStyle: "random",
  glyphDecorChance: 35,
  glyphDecorSize: 130,
  glyphDecorSpeed: 124,
  kineticDecor: true,
  kineticChance: 36,
  kineticDensity: 56,
  kineticSpeed: 145,
  backdropMode: "white",
  backdropColor: "#0d0d12",
  stageMarks: true,
  stageInk: true,
  stageDecorIntensity: 58,
  stageDecorDensity: 55,
  stageDecorSpeed: 90,
  glowColorMode: "keyword",
  glowColorA: "#ff5c8a",
  glowColorB: "#ffd166",
  glowColorC: "#7bdff2",
  chance: 59,
  flashCount: 6,
  flashWindow: 0.3,
  flashDark: 35,
  flashDim: 60,
  solidChance: 34,
  outlineChance: 50,
  lineBlockChance: 29,
  lineBlockPadding: 0,
  lineBlockAlpha: 100,
  lineBlockSweep: 0.45,
  blockPadding: 0,
  blockAlpha: 100,
  outlineWidth: 3.5,
  hollowLinger: true,
  hollowLingerChance: 35,
  hollowLingerDuration: 0,
  shakeChance: 67,
  shakePx: 22,
  shakeElastic: 2.95,
  shakeX: 51,
  shakeY: 73,
  shakeZ: 18,
  shakeDepth: 0,
  shakeRollDeg: 6.5,
  shakeAttack: 0.32,
  shakeSwing: 0.35,
  shakeAt: 0,
  shakeDamping: 2.9,
  shakeSpeedDamp: 161,
  shakeSpeedFrom: 20,
  lensDistortion: 0.75,
  rgbShift: 0,
  grain: 0.05,
  contrast: 0,
  vignette: 0,
  marquee: true,
  marqueeChance: 25,
  marqueeDuration: 1.6,
  marqueeLength: 10,
  marqueePadding: 0.1,
  marqueeWidth: 6.5,
  marqueeGlow: 90,
  marqueeEntryDelay: 0.08,
  marqueeEntryFade: 0.32,
  marqueeEntryScale: 1.4,
  marqueeRun: 0.8,
  marqueeBrake: 1,
  bottomLine: true,
  bottomLineChance: 100,
  bottomLineLength: 52,
  bottomLineWidth: 5,
  bottomLineGlow: 82,
  bottomLineOffset: 0.4,
  bottomLineSpeed: 1.4,
  bottomLineFade: 0.42,
  bottomLineRun: 1,
  bottomLineBrake: 0.9,
};

/** Baseline overlap stage defaults inherited by Wenflash's compiler/layout/frame stages. */
export const WENFLASH_OVERLAP_DEFAULTS = {
  paper: "#05080f",
  ink: "#e8f1f6",
  accent: "#5fd6c9",
  placement: "grid" as const,
  backdrop: "theme" as const,
  followCover: true,
  sizeScale: 1.12,
  lyricTint: 0.3,
  keywordGlow: 0.7,
  fontWeight: 700,
  glyphMotion: 0.82,
  glyphSettleStretch: 1.32,
  intensity: 1.82,
  followGain: 1.6,
  zoomRest: 1.35,
  zoomSwell: 0.095,
  zoomRelax: 0.15,
  panSoft: 0.6,
  zoomSoft: 0.56,
  rollSoft: 1.0,
  turnChance: 0.13,
  turnMinDeg: 30,
  turnMaxDeg: 360,
  scatter: 0.165,
  ghostDrift: 0.18,
  holdFade: 0.45,
  ghostBlur: 0.38,
  exitSeconds: 2.6,
  trailInk: 0.24,
  trailChance: 0.35,
  cameraOverlap: 0.8,
  cameraCurve: [1 / 3, 1 / 3, 2 / 3, 2 / 3],
  cameraZoomCurve: [1 / 3, 1 / 3, 2 / 3, 2 / 3],
  shakeChance: 0.35,
  shakePx: 47,
  shakeElastic: 5.0,
  shakeX: 30,
  shakeY: 45,
  shakeZ: 70,
  shakeDepth: 0.0,
  shakeDamping: 1.75,
  shakeSpeedDamp: 62,
  shakeSpeedFrom: 700,
  shakeRollDeg: 7.6,
  shakeAttack: 0.34,
  shakeSwing: 0.4,
  shakeAt: 0,
  titleCard: false,
  decorAlpha: 1.0,
  stagger: 0.55,
  showBracket: false,
  showSeal: false,
  showField: false,
  showProgressArc: false,
  showLyricMarks: false,
  showMould: false,
  showBreak: false,
  showArc: false,
  showTrail: false,
  showHud: false,
  showMask: false,
  showGrid: false,
  showUnderline: false,
  showSilhouette: false,
  showCrease: false,
  showWave: false,
  showDebris: false,
  showAmbient: false,
  rackFocus: 0,
  dollySplit: 0,
  handheld: 0,
  panStreak: 0,
  settle: 0,
} as const;

const unit = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

const readNumber = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;

const readInt = (value: unknown, fallback: number, min: number, max: number): number =>
  Math.round(readNumber(value, fallback, min, max));

const readBool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const readColor = (value: unknown, fallback: string): string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;

const readOneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && allowed.includes(value as T) ? (value as T) : fallback;

const readCurve = (value: unknown, fallback: readonly number[]): number[] => {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) {
    return [...fallback];
  }
  return value.map((v, i) => (i % 2 ? clamp(v, -1, 2) : unit(v)));
};

export function normalizeWenflashTuning(
  raw: unknown,
  fallback: WenflashTuning = DEFAULT_WENFLASH_TUNING,
): WenflashTuning {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const sizeMin = readNumber(source.sizeMin, fallback.sizeMin, 1, 3);
  const sizeMax = Math.max(sizeMin, readNumber(source.sizeMax, fallback.sizeMax, 1, 3));
  const mixedLyrics = readBool(source.mixedLyrics, fallback.mixedLyrics);
  const splitLyrics = mixedLyrics || readBool(source.splitLyrics, fallback.splitLyrics);
  const invertEveryMin = readInt(source.invertEveryMin, fallback.invertEveryMin, 1, 12);
  const invertEveryMax = Math.max(
    invertEveryMin,
    readInt(source.invertEveryMax, fallback.invertEveryMax, 1, 12),
  );
  const postZoomScale =
    source.postZoomScale === 1.12
      ? 1.6
      : readNumber(source.postZoomScale, fallback.postZoomScale, 1.05, 3);

  return {
    decorIntensity: readNumber(source.decorIntensity, fallback.decorIntensity, 0, 100),
    phraseArtRun: readNumber(source.phraseArtRun, fallback.phraseArtRun, 0, 30),
    phraseArtBrake: readNumber(source.phraseArtBrake, fallback.phraseArtBrake, 0.1, 8),
    sizeMin,
    sizeMax,
    enabled: readBool(source.enabled, fallback.enabled),
    curve: readCurve(source.curve, fallback.curve),
    cameraCurve: readCurve(source.cameraCurve, fallback.cameraCurve),
    cameraZoomCurve: readCurve(source.cameraZoomCurve, fallback.cameraZoomCurve),
    cameraOverlap: readNumber(source.cameraOverlap, fallback.cameraOverlap, 0, 2),
    cameraOverlapLinked: readBool(source.cameraOverlapLinked, fallback.cameraOverlapLinked),
    cameraZoomOverlap: readNumber(source.cameraZoomOverlap, fallback.cameraZoomOverlap, 0, 2),
    cameraSteps: readInt(source.cameraSteps, fallback.cameraSteps, 0, 24),
    renderFps: readInt(source.renderFps, fallback.renderFps, 0, 30),
    exitSeconds: readNumber(source.exitSeconds, fallback.exitSeconds, 0, 5),
    entryStyle: readOneOf(source.entryStyle, WENFLASH_ENTRY_STYLES, fallback.entryStyle),
    entryDelay: readNumber(source.entryDelay, fallback.entryDelay, 0, 1.5),
    entryZoom: readNumber(source.entryZoom, fallback.entryZoom, 0.2, 3),
    entryRotation: readNumber(source.entryRotation, fallback.entryRotation, 0, 360),
    lineRotation: readNumber(source.lineRotation, fallback.lineRotation, 0, 360),
    cameraRotation: readNumber(source.cameraRotation, fallback.cameraRotation, 0, 100),
    letterboxPercent: readInt(source.letterboxPercent, fallback.letterboxPercent, 0, 30),
    entryBlurChance: readNumber(source.entryBlurChance, fallback.entryBlurChance, 0, 100),
    entryBlurAmount: readNumber(source.entryBlurAmount, fallback.entryBlurAmount, 0, 200),
    entryBlurDuration: readNumber(source.entryBlurDuration, fallback.entryBlurDuration, 0.1, 1.2),
    stretch: readBool(source.stretch, fallback.stretch),
    stretchAmount: readNumber(source.stretchAmount, fallback.stretchAmount, 2, 40),
    stretchDuration: readNumber(source.stretchDuration, fallback.stretchDuration, 0.02, 0.4),
    stretchSteps: readInt(source.stretchSteps, fallback.stretchSteps, 0, 24),
    postZoomChance: readNumber(source.postZoomChance, fallback.postZoomChance, 0, 100),
    postZoomWaveChance: readNumber(source.postZoomWaveChance, fallback.postZoomWaveChance, 0, 100),
    postZoomScale,
    postZoomDuration: readNumber(source.postZoomDuration, fallback.postZoomDuration, 0.08, 1.5),
    postZoomSteps: readInt(source.postZoomSteps, fallback.postZoomSteps, 2, 24),
    splitLyrics,
    mixedLyrics,
    phraseSize: readInt(source.phraseSize, fallback.phraseSize, 1, 8),
    order: readOneOf(source.order, WENFLASH_ORDERS, fallback.order),
    arrangement: readOneOf(source.arrangement, WENFLASH_ARRANGEMENTS, fallback.arrangement),
    graphicShape: readOneOf(source.graphicShape, WENFLASH_GRAPHIC_SHAPES, fallback.graphicShape),
    linePlacement: readOneOf(
      source.linePlacement,
      WENFLASH_LINE_PLACEMENTS,
      fallback.linePlacement,
    ),
    lineDirection: readOneOf(
      source.lineDirection,
      WENFLASH_LINE_DIRECTIONS,
      fallback.lineDirection,
    ),
    lineDirectionMode: readOneOf(
      source.lineDirectionMode,
      WENFLASH_LINE_DIRECTION_MODES,
      fallback.lineDirectionMode,
    ),
    blurDelay: readNumber(source.blurDelay, fallback.blurDelay, 0, 8),
    blurAmount: readNumber(source.blurAmount, fallback.blurAmount, 0, 100),
    glowStrength: readNumber(source.glowStrength, fallback.glowStrength, 0, 200),
    glowRadius: readNumber(source.glowRadius, fallback.glowRadius, 20, 300),
    glowPlain: readNumber(source.glowPlain, fallback.glowPlain, 0, 100),
    glowChance: readNumber(source.glowChance, fallback.glowChance, 0, 100),
    glowFlowSpeed: readNumber(source.glowFlowSpeed, fallback.glowFlowSpeed, 0, 300),
    glowFlowScale: readNumber(source.glowFlowScale, fallback.glowFlowScale, 30, 300),
    textColorMode: readOneOf(
      source.textColorMode,
      WENFLASH_TEXT_COLOR_MODES,
      fallback.textColorMode,
    ),
    textColor: readColor(source.textColor, fallback.textColor),
    textColorChance: readNumber(source.textColorChance, fallback.textColorChance, 0, 100),
    textColorCount: readInt(source.textColorCount, fallback.textColorCount, 2, 32),
    invertDark: readColor(source.invertDark, fallback.invertDark),
    invertLight: readColor(source.invertLight, fallback.invertLight),
    invertFlash: readBool(source.invertFlash, fallback.invertFlash),
    invertKeyword: readBool(source.invertKeyword, fallback.invertKeyword),
    invertEveryMin,
    invertEveryMax,
    invertFlashCount: readInt(source.invertFlashCount, fallback.invertFlashCount, 1, 8),
    invertFlashWindow: readNumber(source.invertFlashWindow, fallback.invertFlashWindow, 0.05, 2),
    invertFlashDark: readNumber(source.invertFlashDark, fallback.invertFlashDark, 0, 100),
    ghostLayers: readInt(source.ghostLayers, fallback.ghostLayers, 0, 4),
    ghostOffset: readNumber(source.ghostOffset, fallback.ghostOffset, 0, 40),
    ghostAlpha: readNumber(source.ghostAlpha, fallback.ghostAlpha, 0, 100),
    glyphDecor: readBool(source.glyphDecor, fallback.glyphDecor),
    glyphDecorStyle: readOneOf(
      source.glyphDecorStyle,
      WENFLASH_GLYPH_DECOR_STYLES,
      fallback.glyphDecorStyle,
    ),
    glyphDecorChance: readNumber(source.glyphDecorChance, fallback.glyphDecorChance, 0, 100),
    glyphDecorSize: readNumber(source.glyphDecorSize, fallback.glyphDecorSize, 30, 220),
    glyphDecorSpeed: readNumber(source.glyphDecorSpeed, fallback.glyphDecorSpeed, 20, 200),
    kineticDecor: readBool(source.kineticDecor, fallback.kineticDecor),
    kineticChance: readNumber(source.kineticChance, fallback.kineticChance, 0, 100),
    kineticDensity: readNumber(source.kineticDensity, fallback.kineticDensity, 0, 100),
    kineticSpeed: readNumber(source.kineticSpeed, fallback.kineticSpeed, 20, 200),
    backdropMode: readOneOf(source.backdropMode, WENFLASH_BACKDROP_MODES, fallback.backdropMode),
    backdropColor: readColor(source.backdropColor, fallback.backdropColor),
    stageMarks: readBool(source.stageMarks, fallback.stageMarks),
    stageInk: readBool(source.stageInk, fallback.stageInk),
    stageDecorIntensity: readNumber(
      source.stageDecorIntensity,
      fallback.stageDecorIntensity,
      0,
      100,
    ),
    stageDecorDensity: readNumber(source.stageDecorDensity, fallback.stageDecorDensity, 0, 100),
    stageDecorSpeed: readNumber(source.stageDecorSpeed, fallback.stageDecorSpeed, 20, 200),
    glowColorMode: readOneOf(
      source.glowColorMode,
      WENFLASH_GLOW_COLOR_MODES,
      fallback.glowColorMode,
    ),
    glowColorA: readColor(source.glowColorA, fallback.glowColorA),
    glowColorB: readColor(source.glowColorB, fallback.glowColorB),
    glowColorC: readColor(source.glowColorC, fallback.glowColorC),
    chance: readNumber(source.chance, fallback.chance, 0, 100),
    flashCount: readInt(source.flashCount, fallback.flashCount, 1, 8),
    flashWindow: readNumber(source.flashWindow, fallback.flashWindow, 0.1, 1.2),
    flashDark: readNumber(source.flashDark, fallback.flashDark, 0, 100),
    flashDim: readNumber(source.flashDim, fallback.flashDim, 0, 100),
    solidChance: readNumber(source.solidChance, fallback.solidChance, 0, 100),
    outlineChance: readNumber(source.outlineChance, fallback.outlineChance, 0, 100),
    lineBlockChance: readNumber(source.lineBlockChance, fallback.lineBlockChance, 0, 100),
    lineBlockPadding: readNumber(source.lineBlockPadding, fallback.lineBlockPadding, 0, 20),
    lineBlockAlpha: readNumber(source.lineBlockAlpha, fallback.lineBlockAlpha, 0, 100),
    lineBlockSweep: readNumber(source.lineBlockSweep, fallback.lineBlockSweep, 0.1, 3),
    blockPadding: readNumber(source.blockPadding, fallback.blockPadding, 0, 20),
    blockAlpha: readNumber(source.blockAlpha, fallback.blockAlpha, 0, 100),
    outlineWidth: readNumber(source.outlineWidth, fallback.outlineWidth, 0.5, 10),
    hollowLinger: readBool(source.hollowLinger, fallback.hollowLinger),
    hollowLingerChance: readNumber(source.hollowLingerChance, fallback.hollowLingerChance, 0, 100),
    hollowLingerDuration: readNumber(
      source.hollowLingerDuration,
      fallback.hollowLingerDuration,
      0,
      8,
    ),
    shakeChance: readNumber(source.shakeChance, fallback.shakeChance, 0, 100),
    shakePx: readNumber(source.shakePx, fallback.shakePx, 0, 320),
    shakeElastic: readNumber(source.shakeElastic, fallback.shakeElastic, 0.3, 5),
    shakeX: readNumber(source.shakeX, fallback.shakeX, 0, 320),
    shakeY: readNumber(source.shakeY, fallback.shakeY, 0, 320),
    shakeZ: readNumber(source.shakeZ, fallback.shakeZ, 0, 400),
    shakeDepth: readNumber(source.shakeDepth, fallback.shakeDepth, 0, 24),
    shakeRollDeg: readNumber(source.shakeRollDeg, fallback.shakeRollDeg, 0, 8),
    shakeAttack: readNumber(source.shakeAttack, fallback.shakeAttack, 0.01, 0.6),
    shakeSwing: readNumber(source.shakeSwing, fallback.shakeSwing, 0, 4),
    shakeAt: readNumber(source.shakeAt, fallback.shakeAt, 0, 100),
    shakeDamping: readNumber(source.shakeDamping, fallback.shakeDamping, 0.2, 6),
    shakeSpeedDamp: readNumber(source.shakeSpeedDamp, fallback.shakeSpeedDamp, 0, 200),
    shakeSpeedFrom: readNumber(source.shakeSpeedFrom, fallback.shakeSpeedFrom, 0, 3000),
    lensDistortion: readNumber(source.lensDistortion, fallback.lensDistortion, 0, 2),
    rgbShift: readNumber(source.rgbShift, fallback.rgbShift, 0, 1),
    grain: readNumber(source.grain, fallback.grain, 0, 1),
    contrast: readNumber(source.contrast, fallback.contrast, 0, 1),
    vignette: readNumber(source.vignette, fallback.vignette, 0, 2),
    marquee: readBool(source.marquee, fallback.marquee),
    marqueeChance: readNumber(source.marqueeChance, fallback.marqueeChance, 0, 100),
    marqueeDuration: readNumber(source.marqueeDuration, fallback.marqueeDuration, 0.8, 12),
    marqueeLength: readNumber(source.marqueeLength, fallback.marqueeLength, 5, 45),
    marqueePadding: readNumber(source.marqueePadding, fallback.marqueePadding, 0, 2),
    marqueeWidth: readNumber(source.marqueeWidth, fallback.marqueeWidth, 1, 20),
    marqueeGlow: readNumber(source.marqueeGlow, fallback.marqueeGlow, 0, 100),
    marqueeEntryDelay: readNumber(source.marqueeEntryDelay, fallback.marqueeEntryDelay, 0, 2),
    marqueeEntryFade: readNumber(source.marqueeEntryFade, fallback.marqueeEntryFade, 0.05, 2),
    marqueeEntryScale: readNumber(source.marqueeEntryScale, fallback.marqueeEntryScale, 0.6, 1.4),
    marqueeRun: readNumber(source.marqueeRun, fallback.marqueeRun, 0, 30),
    marqueeBrake: readNumber(source.marqueeBrake, fallback.marqueeBrake, 0.1, 8),
    bottomLine: readBool(source.bottomLine, fallback.bottomLine),
    bottomLineChance: readNumber(source.bottomLineChance, fallback.bottomLineChance, 0, 100),
    bottomLineLength: readNumber(source.bottomLineLength, fallback.bottomLineLength, 10, 100),
    bottomLineWidth: readNumber(source.bottomLineWidth, fallback.bottomLineWidth, 1, 20),
    bottomLineGlow: readNumber(source.bottomLineGlow, fallback.bottomLineGlow, 0, 100),
    bottomLineOffset: readNumber(source.bottomLineOffset, fallback.bottomLineOffset, 0, 2),
    bottomLineSpeed: readNumber(source.bottomLineSpeed, fallback.bottomLineSpeed, 0.5, 20),
    bottomLineRun: readNumber(source.bottomLineRun, fallback.bottomLineRun, 0, 30),
    bottomLineBrake: readNumber(source.bottomLineBrake, fallback.bottomLineBrake, 0.1, 8),
    bottomLineFade: readNumber(source.bottomLineFade, fallback.bottomLineFade, 0.05, 2),
  };
}

/** Signature of fields requiring recompile/scene rebuild when changed. */
export function wenflashStructureSignature(value: WenflashTuning): string {
  return [
    value.splitLyrics,
    value.mixedLyrics,
    value.phraseSize,
    value.entryRotation,
    value.lineRotation,
    value.order,
    value.arrangement,
    value.graphicShape,
    value.linePlacement,
    value.lineDirection,
    value.lineDirectionMode,
    value.textColorMode,
    value.textColor,
    value.textColorChance,
    value.textColorCount,
    value.invertDark,
    value.invertLight,
    value.ghostLayers,
    value.backdropMode,
    value.backdropColor,
    value.stageMarks,
    value.stageInk,
    value.kineticDecor,
    value.kineticChance,
    value.kineticDensity,
    value.glyphDecor,
    value.glyphDecorStyle,
    value.glyphDecorChance,
    value.lensDistortion,
    value.rgbShift,
    value.grain,
    value.contrast,
    value.vignette,
    value.glowChance,
    value.glowRadius,
    value.glowColorMode,
    value.glowColorA,
    value.glowColorB,
    value.glowColorC,
    value.marquee,
    value.marqueeChance,
    value.marqueePadding,
    value.marqueeWidth,
    value.marqueeGlow,
    value.bottomLine,
    value.bottomLineChance,
    value.bottomLineLength,
    value.bottomLineWidth,
    value.bottomLineGlow,
    value.bottomLineOffset,
  ].join("|");
}

let activeConfig: WenflashTuning = DEFAULT_WENFLASH_TUNING;
let activeRevision = 0;

/**
 * Binds an instance-scoped `WenflashTuning` and revision synchronously during compile,
 * scene build, and frame evaluation so multiple Wenflash instances stay isolated without
 * relying on global `localStorage`.
 */
export function withWenflashConfig<T>(cfg: WenflashTuning, revision: number, fn: () => T): T {
  const previousConfig = activeConfig;
  const previousRevision = activeRevision;
  activeConfig = cfg;
  activeRevision = revision;
  try {
    return fn();
  } finally {
    activeConfig = previousConfig;
    activeRevision = previousRevision;
  }
}

export const getActiveWenflashConfig = (): WenflashTuning => activeConfig;
export const getActiveWenflashRevision = (): number => activeRevision;
export const getActiveOverlapFx = () => WENFLASH_OVERLAP_DEFAULTS;

export const wenflashRevision = (): number => activeRevision;
export const wenflashPhraseArtRun = (): number => activeConfig.phraseArtRun;
export const wenflashPhraseArtBrake = (): number => activeConfig.phraseArtBrake;
export const wenflashDecorIntensity = (): number => activeConfig.decorIntensity / 100;
export const wenflashEntryChance = (): number =>
  activeConfig.enabled ? activeConfig.chance / 100 : 0;
export const wenflashLayout = (): WenflashLyrics =>
  activeConfig.mixedLyrics ? "mixed" : activeConfig.splitLyrics ? "split" : "whole";
export const wenflashPhraseSize = (): number =>
  Math.max(1, Math.min(8, Math.round(activeConfig.phraseSize)));
export const wenflashArrangement = (): WenflashArrangement => activeConfig.arrangement;
export const wenflashLinePlacement = (): WenflashLinePlacement => activeConfig.linePlacement;
export const wenflashLineDirection = (): WenflashLineDirection => activeConfig.lineDirection;
export const wenflashLineDirectionMode = (): WenflashLineDirectionMode =>
  activeConfig.lineDirectionMode;
export const wenflashEntryStyle = (): WenflashEntryStyle => activeConfig.entryStyle;
export const wenflashEntryDelay = (): number => Math.max(0, activeConfig.entryDelay);
export const wenflashEntryZoom = (): number => Math.max(0.05, activeConfig.entryZoom);
export const wenflashEntryRotation = (): number =>
  (Math.max(0, Math.min(360, activeConfig.entryRotation)) * Math.PI) / 180;
export const wenflashLineRotation = (): number =>
  (Math.max(0, Math.min(360, activeConfig.lineRotation)) * Math.PI) / 180;
export const wenflashCameraRotation = (): number => unit(activeConfig.cameraRotation / 100);
export const wenflashLetterboxPercent = (): number => unit(activeConfig.letterboxPercent / 100);
export const wenflashEntryBlurChance = (): number => unit(activeConfig.entryBlurChance / 100);
export const wenflashEntryBlurAmount = (): number => unit(activeConfig.entryBlurAmount / 100);
export const wenflashEntryBlurDuration = (): number =>
  Math.max(0.1, activeConfig.entryBlurDuration);
export const wenflashStretchAmount = (): number =>
  activeConfig.stretch ? Math.max(1, activeConfig.stretchAmount) : 1;
export const wenflashStretchDuration = (): number =>
  activeConfig.stretch ? Math.max(0.02, activeConfig.stretchDuration) : 0;
export const wenflashStretchSteps = (): number =>
  activeConfig.stretch ? Math.max(0, Math.round(activeConfig.stretchSteps)) : 0;
export const wenflashPostZoomChance = (): number =>
  activeConfig.enabled ? unit(activeConfig.postZoomChance / 100) : 0;
export const wenflashPostZoomWaveChance = (): number =>
  activeConfig.enabled ? unit(activeConfig.postZoomWaveChance / 100) : 0;
export const wenflashPostZoomScale = (): number => Math.max(1.01, activeConfig.postZoomScale);
export const wenflashPostZoomDuration = (): number => Math.max(0.08, activeConfig.postZoomDuration);
export const wenflashPostZoomSteps = (): number =>
  Math.max(2, Math.round(activeConfig.postZoomSteps));
export const wenflashGraphicShape = (): WenflashGraphicShape => activeConfig.graphicShape;
export const wenflashBlurDelay = (): number => Math.max(0, activeConfig.blurDelay);
export const wenflashBlurAmount = (): number => unit(activeConfig.blurAmount / 100);
export const wenflashTextColorMode = (): WenflashTextColorMode => activeConfig.textColorMode;
export const wenflashTextColor = (): string => activeConfig.textColor;
export const wenflashTextColorChance = (): number => unit(activeConfig.textColorChance / 100);
export const wenflashTextColorCount = (): number => Math.round(activeConfig.textColorCount);
export const wenflashInvertDark = (): string => activeConfig.invertDark;
export const wenflashInvertLight = (): string => activeConfig.invertLight;
export const wenflashInvertFlash = (): boolean => activeConfig.invertFlash;
export const wenflashInvertKeyword = (): boolean => activeConfig.invertKeyword;
export const wenflashInvertEveryMin = (): number =>
  Math.max(1, Math.min(12, Math.round(activeConfig.invertEveryMin)));
export const wenflashInvertEveryMax = (): number =>
  Math.max(wenflashInvertEveryMin(), Math.min(12, Math.round(activeConfig.invertEveryMax)));
export const wenflashInvertFlashCount = (): number =>
  Math.max(1, Math.min(8, Math.round(activeConfig.invertFlashCount)));
export const wenflashInvertFlashWindow = (): number =>
  Math.max(0.05, Math.min(2, activeConfig.invertFlashWindow));
export const wenflashInvertFlashDark = (): number =>
  Math.max(0, Math.min(1, activeConfig.invertFlashDark / 100));
export const wenflashGhostLayers = (): number => Math.round(activeConfig.ghostLayers);
export const wenflashGhostOffset = (): number => activeConfig.ghostOffset;
export const wenflashGhostAlpha = (): number => unit(activeConfig.ghostAlpha / 100);
export const wenflashGlyphDecor = (): boolean => activeConfig.glyphDecor;
export const wenflashGlyphDecorStyle = (): WenflashGlyphDecorStyle => activeConfig.glyphDecorStyle;
export const wenflashGlyphDecorChance = (): number => unit(activeConfig.glyphDecorChance / 100);
export const wenflashGlyphDecorSize = (): number => activeConfig.glyphDecorSize / 100;
export const wenflashGlyphDecorSpeed = (): number => activeConfig.glyphDecorSpeed / 100;
export const wenflashKineticDecor = (): boolean => activeConfig.kineticDecor;
export const wenflashKineticChance = (): number => unit(activeConfig.kineticChance / 100);
export const wenflashKineticDensity = (): number => unit(activeConfig.kineticDensity / 100);
export const wenflashKineticSpeed = (): number => activeConfig.kineticSpeed / 100;
export const wenflashBackdropMode = (): WenflashBackdropMode => activeConfig.backdropMode;
export const wenflashBackdropColor = (): string => activeConfig.backdropColor;
export const wenflashStageMarks = (): boolean => activeConfig.stageMarks;
export const wenflashStageInk = (): boolean => activeConfig.stageInk;
export const wenflashStageDecorIntensity = (): number =>
  unit(activeConfig.stageDecorIntensity / 100);
export const wenflashStageDecorDensity = (): number => unit(activeConfig.stageDecorDensity / 100);
export const wenflashStageDecorSpeed = (): number => activeConfig.stageDecorSpeed / 100;
export const wenflashGlowStrength = (): number => Math.max(0, activeConfig.glowStrength / 100);
export const wenflashGlowRadius = (): number => Math.max(0.2, activeConfig.glowRadius / 100);
export const wenflashGlowPlain = (): number => unit(activeConfig.glowPlain / 100);
export const wenflashGlowChance = (): number => unit(activeConfig.glowChance / 100);
export const wenflashGlowFlowSpeed = (): number => Math.max(0, activeConfig.glowFlowSpeed / 100);
export const wenflashGlowFlowScale = (): number => Math.max(0.3, activeConfig.glowFlowScale / 100);
export const wenflashGlowColorMode = (): WenflashGlowColorMode => activeConfig.glowColorMode;
export const wenflashGlowColors = (): [string, string, string] => [
  activeConfig.glowColorA,
  activeConfig.glowColorB,
  activeConfig.glowColorC,
];
export const wenflashFlashCount = (): number => Math.max(1, Math.round(activeConfig.flashCount));
export const wenflashFlashWindow = (): number => Math.max(0.05, activeConfig.flashWindow);
export const wenflashFlashDark = (): number => unit(activeConfig.flashDark / 100);
export const wenflashFlashDim = (): number => unit(activeConfig.flashDim / 100);
export const wenflashSolidChance = (): number => unit(activeConfig.solidChance / 100);
export const wenflashOutlineChance = (): number => unit(activeConfig.outlineChance / 100);
export const wenflashHollowLinger = (): boolean =>
  activeConfig.enabled && activeConfig.hollowLinger;
export const wenflashHollowLingerChance = (): number => unit(activeConfig.hollowLingerChance / 100);
export const wenflashHollowLingerDuration = (): number =>
  Math.max(0, activeConfig.hollowLingerDuration);
export const wenflashMarquee = (): boolean => activeConfig.enabled && activeConfig.marquee;
export const wenflashMarqueeChance = (): number => unit(activeConfig.marqueeChance / 100);
export const wenflashMarqueeDuration = (): number => Math.max(0.8, activeConfig.marqueeDuration);
export const wenflashMarqueeLength = (): number =>
  Math.max(0.03, Math.min(0.45, activeConfig.marqueeLength / 100));
export const wenflashMarqueePadding = (): number => Math.max(0, activeConfig.marqueePadding);
export const wenflashMarqueeWidth = (): number => Math.max(0.005, activeConfig.marqueeWidth / 100);
export const wenflashMarqueeGlow = (): number => unit(activeConfig.marqueeGlow / 100);
export const wenflashMarqueeEntryDelay = (): number => Math.max(0, activeConfig.marqueeEntryDelay);
export const wenflashMarqueeEntryFade = (): number => Math.max(0.05, activeConfig.marqueeEntryFade);
export const wenflashMarqueeEntryScale = (): number =>
  Math.max(0.6, Math.min(1.4, activeConfig.marqueeEntryScale));
export const wenflashMarqueeRun = (): number => Math.max(0, activeConfig.marqueeRun);
export const wenflashMarqueeBrake = (): number => Math.max(0.1, activeConfig.marqueeBrake);
export const wenflashBottomLine = (): boolean => activeConfig.enabled && activeConfig.bottomLine;
export const wenflashBottomLineChance = (): number => unit(activeConfig.bottomLineChance / 100);
export const wenflashBottomLineLength = (): number => unit(activeConfig.bottomLineLength / 100);
export const wenflashBottomLineWidth = (): number =>
  Math.max(0.005, activeConfig.bottomLineWidth / 100);
export const wenflashBottomLineGlow = (): number => unit(activeConfig.bottomLineGlow / 100);
export const wenflashBottomLineOffset = (): number => Math.max(0, activeConfig.bottomLineOffset);
export const wenflashBottomLineSpeed = (): number => Math.max(0, activeConfig.bottomLineSpeed);
export const wenflashBottomLineFade = (): number => Math.max(0.05, activeConfig.bottomLineFade);
export const wenflashBottomLineRun = (): number => Math.max(0, activeConfig.bottomLineRun);
export const wenflashBottomLineBrake = (): number => Math.max(0.1, activeConfig.bottomLineBrake);
export const wenflashLineBlockChance = (): number =>
  activeConfig.enabled ? unit(activeConfig.lineBlockChance / 100) : 0;
export const wenflashLineBlockPadding = (): number => unit(activeConfig.lineBlockPadding / 100);
export const wenflashLineBlockAlpha = (): number => unit(activeConfig.lineBlockAlpha / 100);
export const wenflashLineBlockSweep = (): number => Math.max(0.05, activeConfig.lineBlockSweep);
export const wenflashBlockPadding = (): number => unit(activeConfig.blockPadding / 100);
export const wenflashBlockAlpha = (): number => unit(activeConfig.blockAlpha / 100);
export const wenflashOutlineWidth = (): number => Math.max(0.005, activeConfig.outlineWidth / 100);

export function wenflashEntryTime(t: number, cfg: WenflashTuning = activeConfig): number {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = cfg.curve;
  if (t <= 0 || t >= 1 || (x1 === y1 && x2 === y2)) return unit(t);
  const cubic = (s: number, a: number, b: number) =>
    s * (3 * (1 - s) * ((1 - s) * a + s * b) + s * s);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i += 1) {
    const mid = (low + high) / 2;
    if (cubic(mid, x1, x2) < t) low = mid;
    else high = mid;
  }
  return cubic((low + high) / 2, y1, y2);
}

export function wenflashEntrySize(
  sample: number,
  progress: number,
  cfg: WenflashTuning = activeConfig,
): number {
  const initial = cfg.sizeMin + (cfg.sizeMax - cfg.sizeMin) * sample;
  return initial ** (1 - wenflashEntryTime(progress, cfg));
}

function cameraCurveSpeed(curve: number[], t: number): number {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = curve;
  const at = unit(t);
  const cubic = (s: number, a: number, b: number) =>
    s * (3 * (1 - s) * ((1 - s) * a + s * b) + s * s);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i += 1) {
    const mid = (low + high) / 2;
    if (cubic(mid, x1, x2) < at) low = mid;
    else high = mid;
  }
  const s = (low + high) / 2;
  const dx = 3 * (1 - s) * (1 - s) * x1 + 6 * (1 - s) * s * (x2 - x1) + 3 * s * s * (1 - x2);
  const dy = 3 * (1 - s) * (1 - s) * y1 + 6 * (1 - s) * s * (y2 - y1) + 3 * s * s * (1 - y2);
  if (dx <= 1e-4) return 1;
  return Math.max(0.35, Math.min(2, dy / dx));
}

export function wenflashCameraSpeed(t: number, cfg: WenflashTuning = activeConfig): number {
  return cameraCurveSpeed(cfg.cameraCurve, t);
}

export function wenflashCameraZoomSpeed(t: number, cfg: WenflashTuning = activeConfig): number {
  return Math.max(0.25, Math.min(2.5, Math.pow(cameraCurveSpeed(cfg.cameraZoomCurve, t), 1.6)));
}

export function wenflashCameraBlend(
  time: number,
  nextStart: number,
  overlap = activeConfig.cameraOverlap,
): number {
  if (!(overlap > 0)) return time >= nextStart ? 1 : 0;
  const t = unit((time - (nextStart - overlap)) / overlap);
  return t * t * (3 - 2 * t);
}

export const wenflashCameraOverlap = (): number => activeConfig.cameraOverlap;
export const wenflashCameraOverlapLinked = (): boolean => activeConfig.cameraOverlapLinked;
export const wenflashCameraSteps = (): number =>
  activeConfig.cameraSteps > 1 ? Math.max(2, Math.round(activeConfig.cameraSteps)) : 0;
export const wenflashRenderFps = (cfg: WenflashTuning = activeConfig): number =>
  cfg.renderFps > 1 ? Math.max(2, Math.min(30, Math.round(cfg.renderFps))) : 0;
export const wenflashCameraZoomOverlap = (): number => activeConfig.cameraZoomOverlap;
export const wenflashExitSeconds = (): number => activeConfig.exitSeconds;
export const wenflashCameraZoomBlend = (time: number, nextStart: number): number => {
  const overlap = activeConfig.cameraOverlapLinked
    ? activeConfig.cameraOverlap
    : activeConfig.cameraZoomOverlap;
  return wenflashCameraBlend(time, nextStart, overlap);
};

export function wenflashImpact(cfg: WenflashTuning = activeConfig) {
  return {
    shakeChance: unit(cfg.shakeChance / 100),
    shakePx: cfg.shakePx,
    shakeElastic: cfg.shakeElastic,
    shakeX: cfg.shakeX,
    shakeY: cfg.shakeY,
    shakeZ: cfg.shakeZ,
    shakeDepth: cfg.shakeDepth,
    shakeRollDeg: cfg.shakeRollDeg,
    shakeAttack: cfg.shakeAttack,
    shakeSwing: cfg.shakeSwing,
    shakeAt: cfg.shakeAt,
    shakeDamping: cfg.shakeDamping,
    shakeSpeedDamp: cfg.shakeSpeedDamp,
    shakeSpeedFrom: cfg.shakeSpeedFrom,
  };
}
