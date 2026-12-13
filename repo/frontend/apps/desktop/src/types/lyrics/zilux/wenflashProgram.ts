import type { TEMPERA_DECOR_MOTIFS, TEMPERA_TRANSITION_KINDS } from "@/constants/wenflash";
import type { GraphemeTiming } from "@/components/lyrics/folia/src/utils/lyrics/graphemeTiming";
import type { Line, TemperaTuning } from "@/components/lyrics/folia/src/types";
import type { TemperaShotKind } from "@/components/lyrics/folia/src/components/visualizer/tempera/types";

export interface ParagraphDraft {
  lines: TemperaCompiledLine[];
  boundary: TemperaParagraphBoundary;
}

export interface ShotChunk {
  lineIndex: number;
  segmentStart: number;
  segmentEnd: number;
  startTime: number;
  endTime: number;
  lyricEndTime: number;
}

export interface TemperaProgramOptions {
  wholeLineLyrics?: boolean;
  shortPhrases?: boolean;
  mixedPhrases?: boolean;
  phraseSize?: number;
  glyphOrder?: "time" | "random" | "all-random";
}

export type TemperaParagraphKind = "breath" | "verse" | "lift" | "chorus" | "break" | "outro";

export type TemperaParagraphBoundary =
  "song-start" | "time-gap" | "metadata" | "duration-cap" | "line-cap";

export type TemperaTransitionKind = (typeof TEMPERA_TRANSITION_KINDS)[number];

export interface TemperaSegment {
  text: string;
  startOffset: number;
  endOffset: number;
  startTime: number;
  endTime: number;
  graphemes: GraphemeTiming[];
  isWordLike: boolean;
}

export interface TemperaCompiledLine {
  sourceIndex: number;
  line: Line;
  renderEndTime: number;
  splitPhrases: boolean;
  wenflashPhrases: boolean;
  segments: TemperaSegment[];
}

export interface TemperaCameraKey {
  x: number;
  y: number;
  zoom: number;
  rotation: number;
}

export type TemperaDecorMotif = (typeof TEMPERA_DECOR_MOTIFS)[number];

export interface TemperaDecorFragment {
  char: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

export interface TemperaDecorWatermark {
  text: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

export interface TemperaDecorSpec {
  motif: TemperaDecorMotif;
  hatchAngle: number;
  crossCount: number;
  scribbleSeed: number;
  fragments: TemperaDecorFragment[];
  watermark: TemperaDecorWatermark | null;
}

export interface TemperaShotSlice {
  lineIndex: number;
  segmentStart: number;
  segmentEnd: number;
}

export interface TemperaShot {
  id: string;
  kind: TemperaShotKind;
  mgVariants?: number[];
  drawOriginalComposition?: boolean;
  originalCompositionKind?: TemperaShotKind;
  startTime: number;
  endTime: number;
  lyricEndTime: number;
  holdUntil?: number;
  exitAt?: number;
  scatterAt?: number;
  slices: TemperaShotSlice[];
  isBridge: boolean;
  camera: TemperaCameraKey;
  cameraEnd: TemperaCameraKey;
  flowAngle: number;
  cameraMotion?: "slide" | "rotation";
  rotationSign?: 1 | -1;
  decor: TemperaDecorSpec;
}

export interface TemperaTransition {
  kind: TemperaTransitionKind;
  startTime: number;
  endTime: number;
}

export interface TemperaParagraph {
  id: string;
  kind: TemperaParagraphKind;
  boundary: TemperaParagraphBoundary;
  startTime: number;
  endTime: number;
  lines: TemperaCompiledLine[];
  shots: TemperaShot[];
  transitionOut: TemperaTransition | null;
}

export interface TemperaProgram {
  version: 1;
  seed: string;
  paragraphGapThreshold: number;
  paragraphs: TemperaParagraph[];
}

export interface WenflashFlowStyle {
  background: "original" | "cover" | "lyrics" | "custom";
  text: "original" | "cover" | "lyrics" | "custom";
  paper: string;
  ink: string;
  accent: string;
  motion: "vertical" | "mixed" | "horizontal" | "diagonal" | "rotation";
  intensity: number;
  inversion: boolean;
  horizontalDirection: "random" | "left" | "right";
  verticalDirection: "random" | "up" | "down";
  rotationDirection: "random" | "clockwise" | "counterclockwise";
  diagonalDirection: "random" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  rotationZoom: "none" | "in" | "out" | "random";
  sizeScale: number;
  fontWeight: number;
  glyphMotion: number;
  glyphSettleStretch: number;
  wholeLineLyrics: boolean;
  showBlocks: boolean;
  showDecor: boolean;
  showCornerMarks: boolean;
  enableTransitions: boolean;
  textureResolution: number;
  postProcessTextureCompression: boolean;
  postProcessGrain: number;
  postProcessContrast: number;
  postProcessRgbShift: number;
  postProcessVignette: number;
  postProcessLensDistortion: number;
}

export type WenflashRuntimeTuning = TemperaTuning & Partial<WenflashFlowStyle>;
