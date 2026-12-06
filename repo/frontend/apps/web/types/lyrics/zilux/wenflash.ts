import type { LyricAntialias, LyricRenderScale, Theme } from "@/components/lyrics/folia/src/types";
import type { ZiluxSongInput } from "@/types/lyrics/zilux/song";

export type WenflashOrder = "time" | "random" | "all-random";
export type WenflashGlowColorMode = "keyword" | "custom";
export type WenflashTextColorMode = "cover" | "custom" | "complement" | "invert";
export type WenflashGlyphDecorStyle = "random" | "sparkle" | "bracket" | "orbit" | "dash";
export type WenflashBackdropMode = "cover" | "custom" | "black" | "white";
export type WenflashLyrics = "whole" | "split" | "mixed";
export type WenflashArrangement = "horizontal" | "vertical" | "mixed" | "graphic";
export type WenflashGraphicShape = "ring" | "wave" | "burst";
export type WenflashLinePlacement = "follow" | "direction" | "random";
export type WenflashLineDirection =
  | "south"
  | "southeast"
  | "east"
  | "northeast"
  | "north"
  | "northwest"
  | "west"
  | "southwest";
export type WenflashLineDirectionMode = "fixed" | "rotate" | "random";
export type WenflashEntryStyle = "wenflash" | "overlap" | "both";

/** Persisted user-configurable tuning for the Wenflash (文闪) PixiJS lyric visualizer. */
export interface WenflashTuning {
  decorIntensity: number;
  phraseArtRun: number;
  phraseArtBrake: number;
  sizeMin: number;
  sizeMax: number;
  enabled: boolean;
  curve: number[];
  cameraCurve: number[];
  cameraZoomCurve: number[];
  cameraOverlap: number;
  cameraOverlapLinked: boolean;
  cameraZoomOverlap: number;
  cameraSteps: number;
  renderFps: number;
  exitSeconds: number;
  entryStyle: WenflashEntryStyle;
  entryDelay: number;
  entryZoom: number;
  entryRotation: number;
  lineRotation: number;
  cameraRotation: number;
  letterboxPercent: number;
  entryBlurChance: number;
  entryBlurAmount: number;
  entryBlurDuration: number;
  stretch: boolean;
  stretchAmount: number;
  stretchDuration: number;
  stretchSteps: number;
  postZoomChance: number;
  postZoomWaveChance: number;
  postZoomScale: number;
  postZoomDuration: number;
  postZoomSteps: number;
  splitLyrics: boolean;
  mixedLyrics: boolean;
  phraseSize: number;
  order: WenflashOrder;
  arrangement: WenflashArrangement;
  graphicShape: WenflashGraphicShape;
  linePlacement: WenflashLinePlacement;
  lineDirection: WenflashLineDirection;
  lineDirectionMode: WenflashLineDirectionMode;
  blurDelay: number;
  blurAmount: number;
  glowStrength: number;
  glowRadius: number;
  glowPlain: number;
  glowChance: number;
  glowFlowSpeed: number;
  glowFlowScale: number;
  textColorMode: WenflashTextColorMode;
  textColor: string;
  textColorChance: number;
  textColorCount: number;
  invertDark: string;
  invertLight: string;
  invertFlash: boolean;
  invertKeyword: boolean;
  invertEveryMin: number;
  invertEveryMax: number;
  invertFlashCount: number;
  invertFlashWindow: number;
  invertFlashDark: number;
  ghostLayers: number;
  ghostOffset: number;
  ghostAlpha: number;
  glyphDecor: boolean;
  glyphDecorStyle: WenflashGlyphDecorStyle;
  glyphDecorChance: number;
  glyphDecorSize: number;
  glyphDecorSpeed: number;
  kineticDecor: boolean;
  kineticChance: number;
  kineticDensity: number;
  kineticSpeed: number;
  backdropMode: WenflashBackdropMode;
  backdropColor: string;
  stageMarks: boolean;
  stageInk: boolean;
  stageDecorIntensity: number;
  stageDecorDensity: number;
  stageDecorSpeed: number;
  glowColorMode: WenflashGlowColorMode;
  glowColorA: string;
  glowColorB: string;
  glowColorC: string;
  chance: number;
  flashCount: number;
  flashWindow: number;
  flashDark: number;
  flashDim: number;
  solidChance: number;
  outlineChance: number;
  lineBlockChance: number;
  lineBlockPadding: number;
  lineBlockAlpha: number;
  lineBlockSweep: number;
  blockPadding: number;
  blockAlpha: number;
  outlineWidth: number;
  hollowLinger: boolean;
  hollowLingerChance: number;
  hollowLingerDuration: number;
  shakeChance: number;
  shakePx: number;
  shakeElastic: number;
  shakeX: number;
  shakeY: number;
  shakeZ: number;
  shakeDepth: number;
  shakeRollDeg: number;
  shakeAttack: number;
  shakeSwing: number;
  shakeAt: number;
  shakeDamping: number;
  shakeSpeedDamp: number;
  shakeSpeedFrom: number;
  lensDistortion: number;
  rgbShift: number;
  grain: number;
  contrast: number;
  vignette: number;
  marquee: boolean;
  marqueeChance: number;
  marqueeDuration: number;
  marqueeLength: number;
  marqueePadding: number;
  marqueeWidth: number;
  marqueeGlow: number;
  marqueeEntryDelay: number;
  marqueeEntryFade: number;
  marqueeEntryScale: number;
  marqueeRun: number;
  marqueeBrake: number;
  bottomLine: boolean;
  bottomLineChance: number;
  bottomLineLength: number;
  bottomLineWidth: number;
  bottomLineGlow: number;
  bottomLineOffset: number;
  bottomLineSpeed: number;
  bottomLineRun: number;
  bottomLineBrake: number;
  bottomLineFade: number;
}

export interface WenflashSceneOptions {
  antialiasMode?: LyricAntialias;
  lyricsFontScale?: number;
  onError?: (error: unknown) => void;
  onPainted?: () => void;
  onWake?: () => void;
  renderScale?: LyricRenderScale;
  staticMode?: boolean;
  transparentBackground?: boolean;
  tuning?: Partial<WenflashTuning>;
}

export interface WenflashSceneHandle {
  readonly root: HTMLDivElement;
  dispose: () => void;
  isAnimating: () => boolean;
  ready: () => Promise<void>;
  resize: () => void;
  setRenderFlags: (flags: {
    antialiasMode?: LyricAntialias;
    lyricsFontScale: number;
    renderScale?: LyricRenderScale;
    staticMode: boolean;
    transparentBackground: boolean;
  }) => void;
  setSong: (input: ZiluxSongInput | null) => void;
  setTheme: (theme: Theme) => void;
  setTuning: (tuning: WenflashTuning) => void;
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}
