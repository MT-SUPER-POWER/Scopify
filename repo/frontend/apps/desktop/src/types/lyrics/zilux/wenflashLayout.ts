import type { TemperaEnterStyle } from "@/types/lyrics/zilux/wenflashMotion";
import type { TemperaSegment } from "@/types/lyrics/zilux/wenflashProgram";
import type { TemperaShotKind } from "@/components/lyrics/folia/src/components/visualizer/tempera/types";
import type {
  WenflashLineDirection,
  WenflashLineDirectionMode,
} from "@/types/lyrics/zilux/wenflash";

export type TemperaTextArrangement = "horizontal" | "vertical" | "graphic";

export type TemperaGraphicShape = "ring" | "wave" | "burst";

export interface TemperaGlyphPlacement {
  tint?: string | null;
  char: string;
  rowIndex: number;
  lineIndex: number;
  segmentIndex: number;
  x: number;
  y: number;
  width: number;
  rotation: number;
  startTime: number;
  endTime: number;
  settleTime: number;
  fontSize: number;
  color: string | null;
  enterX: number;
  enterY: number;
  enterRotation: number;
  lineRotation: number;
  enterScale: number;
  enterStyle: TemperaEnterStyle;
  releaseTime: number;
  trackingX: number;
  trackingY: number;
}

export interface TemperaLineAnchor {
  left: number;
  bottom: number;
  lineLeft: number;
  lineRight: number;
  lineTop: number;
  lineBottom: number;
  centerX: number;
  centerY: number;
  fontSize: number;
}

export interface TemperaLayoutOptions {
  lines: TemperaSegment[][];
  centered?: boolean;
  shotKind: TemperaShotKind;
  width: number;
  height: number;
  baseFontSize: number;
  fontFamily: string;
  fontWeight: number;
  seed: number;
  segmentColors?: (string | null)[][];
  settleStretch?: number;
  arrangement?: TemperaTextArrangement;
  graphicShape?: TemperaGraphicShape;
  chained?: boolean;
  previousLineAnchor?: TemperaLineAnchor | null;
  linePlacement?: "follow" | "direction" | "random";
  lineDirection?: WenflashLineDirection;
  lineDirectionMode?: WenflashLineDirectionMode;
  entryRotation?: number;
  lineRotation?: number;
}

export interface LayoutRegion {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  align: "center" | "left" | "right";
  rotation: number;
  fontScale: number;
}

export interface LayoutRow {
  words: TemperaWordUnit[];
  width: number;
  height: number;
}

export interface TemperaFlowGlyph {
  char: string;
  startTime: number;
  endTime: number;
  lineIndex: number;
  segmentIndex: number;
  color: string | null;
  width: number;
}

export interface TemperaMeasureContext {
  cache: Map<string, number>;
  fontFamily: string;
  fontWeight: number;
}

export interface TemperaWordGlyph {
  char: string;
  startTime: number;
  endTime: number;
  offset: number;
  width: number;
}

export interface TemperaWordUnit {
  lineIndex: number;
  segmentIndex: number;
  text: string;
  startOffset: number;
  endOffset: number;
  leadingGap: number;
  scale: number;
  width: number;
  glyphs: TemperaWordGlyph[];
  startTime: number;
  endTime: number;
}

export interface TemperaPalette {
  paper: string;
  ink: string;
  blockA: string;
  blockB: string;
  blockC: string;
  accent: string;
  line: string;
  shadow: string;
  tone1: string;
  tone2: string;
  tone3: string;
  tone4: string;
  gradient: string[] | null;
  textGradient: string[] | null;
}
