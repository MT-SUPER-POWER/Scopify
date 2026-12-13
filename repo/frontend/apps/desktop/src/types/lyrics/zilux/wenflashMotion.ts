import type { TEMPERA_ENTER_STYLES } from "@/constants/wenflash";

export interface TemperaCameraFrame {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export interface TemperaFollowSource {
  glyphs: readonly {
    baseX: number;
    baseY: number;
    display?: { width: number; height: number; scale: { x: number; y: number } };
    motion: {
      startTime: number;
      settleTime?: number;
      enterRotation?: number;
      lineRotation?: number;
    };
  }[];
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  orientation?: number;
  roll?: number;
  rollStart?: number;
  rollEnd?: number;
}

export interface TemperaFollowOptions {
  gain?: number;
  clamp?: boolean;
  zoom?: number;
}

export type TemperaEnterStyle = (typeof TEMPERA_ENTER_STYLES)[number];

export interface TemperaEnterInput {
  enterX: number;
  enterY: number;
  enterRotation: number;
  enterScale: number;
}

export interface TemperaEnterFrame {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  echo: number;
}

export interface TemperaGlyphMotionInput {
  startTime: number;
  settleTime: number;
  endTime: number;
  enterX: number;
  enterY: number;
  enterRotation: number;
  lineRotation: number;
  enterScale: number;
  rotation: number;
  enterStyle: TemperaEnterStyle;
  releaseTime: number;
  trackingX: number;
  trackingY: number;
}

export interface TemperaGlyphMotionFrame {
  visible: boolean;
  alpha: number;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  echoX: number;
  echoY: number;
  echoAlpha: number;
}

export interface Key {
  time: number;
  angle: number;
  start?: number;
  earliestStart?: number;
}

export interface TemperaTransitionFrame {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  alpha: number;
  blur: number;
  wipe: number;
  wipeAngle: number;
}
