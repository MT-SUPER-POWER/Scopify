import type { Container, Graphics } from "pixi.js";
import type { WenflashRuntimeTuning } from "@/types/lyrics/zilux/wenflashProgram";

export interface WenflashDifferenceOptions {
  ink: string;
  paper: string;
  threshold?: number;
  tint?: string[] | null;
  tintAnchor?: import("pixi.js").Sprite;
  preserveColor?: boolean;
  inversion?: boolean;
}

export interface WenflashGlowFilter {
  filter: import("pixi.js").Filter;
  setTime: (time: number) => void;
  setScale: (scale: number) => void;
  setColors: (colors: readonly [string, string, string]) => void;
}

export interface WenflashKineticGlyph {
  x: number;
  y: number;
  width: number;
  height: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  finalX: number;
  finalY: number;
  finalRotation: number;
  color: string;
  startTime: number;
  endTime: number;
  settleTime: number;
  enterX: number;
  enterY: number;
  keyword: boolean;
  rowIndex: number;
  index: number;
}

export interface WenflashKineticPalette {
  ink: string;
  accent: string;
  paper: string;
}

export interface WenflashKineticDecor {
  container: import("pixi.js").Container;
  update(
    time: number,
    glyphs: WenflashKineticGlyph[],
    progress: number,
    enter: number,
    exit: number,
    impact: number,
    intensity: number,
    density: number,
    speed: number,
    flashAlpha: number,
  ): void;
  destroy(): void;
}

export type WenflashArtRect = { x: number; y: number; width: number; height: number };

export type WenflashArtContext = {
  rect: WenflashArtRect;
  box: WenflashArtRect;
  perimeter: number;
  phase: number;
  cycles: number;
  alpha: number;
  color: string;
  width: number;
  span: number;
  glow: number;
  fontSize: number;
  lineY: number;
};

export type WenflashLineStyle = {
  id: string;
  name: string;
  family: string;
  frame: (g: Graphics, c: WenflashArtContext) => void;
  line: (g: Graphics, c: WenflashArtContext) => void;
};

export type Pixi = typeof import("pixi.js");

export type Draw = (g: Graphics, i: number, ink: string, accent: string) => void;

export type Animate = (
  plate: Container,
  index: number,
  clock: number,
  weight: number,
  beat: number,
) => void;

export interface Motif {
  lettering?: (index: number) => { x: number; y: number; size: number; outline?: boolean };
  animate: Animate;
  chance: number;
  count: number;
  along: number;
  side: number;
  twist: number;
  flash: readonly number[];
  draw?: Draw;
}

export interface ScoreCell {
  start: number;
  end: number;
  color: string;
}

export interface PhraseScore {
  pen: Graphics;
  cells: ScoreCell[];
  unit: number;
  length: number;
  color: string;
}

export type TemperaResolutionTuning = Pick<WenflashRuntimeTuning, "postProcessTextureCompression">;

export interface TemperaSceneFilterTarget {
  container: import("pixi.js").Container;
  baseFilters: import("pixi.js").Filter[];
  transitionBlurFilter: import("pixi.js").BlurFilter | null;
  transitionBlurAttached: boolean;
}
