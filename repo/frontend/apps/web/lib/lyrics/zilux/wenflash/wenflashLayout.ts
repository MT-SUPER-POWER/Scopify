import type { TemperaSegment, TemperaShotKind } from "./wenflashTypes";
import { temperaHash01 } from "./wenflashRandom";
import { resolveTemperaShotProfile } from "@/components/lyrics/folia/src/components/visualizer/tempera/temperaShotProfiles";
import { TEMPERA_ENTER_STYLES, type TemperaEnterStyle } from "./wenflashEnterStyles";
import {
  buildTemperaWordUnit,
  createTemperaMeasureContext,
  type TemperaMeasureContext,
  type TemperaWordUnit,
} from "./wenflashMeasure";
import type {
  WenflashLineDirection,
  WenflashLineDirectionMode,
} from "@/types/lyrics/zilux/wenflash";

export type TemperaTextArrangement = "horizontal" | "vertical" | "graphic";
export type TemperaGraphicShape = "ring" | "wave" | "burst";

/** 文闪的排列选择；mixed 按歌词行交替横排或竖排 */
export const resolveTemperaArrangement = (
  arrangement: TemperaTextArrangement | "mixed",
  lineIndex: number,
): TemperaTextArrangement =>
  arrangement === "mixed" ? (lineIndex % 2 === 0 ? "horizontal" : "vertical") : arrangement;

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

interface TemperaLayoutOptions {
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

interface LayoutRegion {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  align: "center" | "left" | "right";
  rotation: number;
  fontScale: number;
}

interface LayoutRow {
  words: TemperaWordUnit[];
  width: number;
  height: number;
}

export const isTemperaLayoutSegment = (segment: TemperaSegment) => segment.text.trim().length > 0;

const resolveRegion = (shotKind: TemperaShotKind, width: number, height: number): LayoutRegion => {
  const { region } = resolveTemperaShotProfile(shotKind);
  return {
    centerX: region.cx * width,
    centerY: region.cy * height,
    width: region.w * width,
    height: region.h * height,
    align: region.align,
    rotation: region.rotation,
    fontScale: region.fontScale,
  };
};

const resolveEnterVector = (shotKind: TemperaShotKind, fontSize: number) => {
  const { enter } = resolveTemperaShotProfile(shotKind);
  return { x: enter.x * fontSize, y: enter.y * fontSize };
};

const rotateAbout = (x: number, y: number, cx: number, cy: number, angle: number) => {
  if (angle === 0) return { x, y };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
};

const resolveWordScales = (segments: TemperaSegment[], seed: number, lineIndex: number) => {
  const lengths = segments.map((segment) => (segment.isWordLike ? segment.graphemes.length : 0));
  const maxLength = Math.max(0, ...lengths);
  const heroCandidates = lengths.flatMap((length, index) =>
    length > 0 && length >= maxLength - 1 ? [index] : [],
  );
  const heroIndex =
    heroCandidates.length > 0
      ? heroCandidates[
          Math.floor(temperaHash01(seed, lineIndex, 101) * heroCandidates.length) %
            heroCandidates.length
        ]
      : -1;
  return segments.map((_, index) =>
    index === heroIndex
      ? 1.34 + temperaHash01(seed, lineIndex * 31 + index, 103) * 0.26
      : 0.7 + temperaHash01(seed, lineIndex * 31 + index, 107) * 0.16,
  );
};

const packRows = (words: TemperaWordUnit[], maxWidth: number, seed: number): LayoutRow[] => {
  const rows: LayoutRow[] = [];
  let current: TemperaWordUnit[] = [];
  let currentWidth = 0;
  const budgetFor = (rowIndex: number) =>
    maxWidth * (0.72 + temperaHash01(seed, rowIndex, 109) * 0.28);
  const flush = () => {
    if (current.length === 0) return;
    rows.push({ words: current, width: currentWidth, height: 0 });
    current = [];
    currentWidth = 0;
  };

  words.forEach((word) => {
    const newLine = current.length > 0 && word.lineIndex !== current[0].lineIndex;
    const advance = current.length === 0 ? word.width : word.width + word.leadingGap;
    if (newLine || (current.length > 0 && currentWidth + advance > budgetFor(rows.length))) {
      flush();
    }
    currentWidth += current.length === 0 ? word.width : advance;
    current.push(word);
  });
  flush();
  return rows;
};

const buildWordUnits = (
  ctx: TemperaMeasureContext,
  lines: TemperaSegment[][],
  fontSize: number,
  seed: number,
) =>
  lines.flatMap((segments, lineIndex) => {
    const scales = resolveWordScales(segments, seed, lineIndex);
    let previousEnd: number | null = null;
    return segments.flatMap((segment, segmentIndex) => {
      const unit = buildTemperaWordUnit(
        ctx,
        segment,
        lineIndex,
        segmentIndex,
        fontSize,
        scales[segmentIndex],
      );
      if (!unit) return [];
      const spaced = previousEnd !== null && segment.startOffset > previousEnd;
      unit.leadingGap = previousEnd === null ? 0 : fontSize * (spaced ? 0.26 : 0.035);
      previousEnd = segment.endOffset;
      return [unit];
    });
  });

const MIN_SETTLE_SECONDS = 0.34;
const DEFAULT_SETTLE_STRETCH = 0.5;

const applyGlyphTiming = (placements: TemperaGlyphPlacement[], settleStretch: number) => {
  if (placements.length === 0) return placements;
  const stretch = Number.isFinite(settleStretch)
    ? Math.min(1, Math.max(0, settleStretch))
    : DEFAULT_SETTLE_STRETCH;
  const lineSpans = new Map<number, number>();
  placements.forEach((placement) => {
    const current = lineSpans.get(placement.lineIndex) ?? 0;
    lineSpans.set(placement.lineIndex, Math.max(current, placement.endTime));
  });
  const lineStarts = new Map<number, number>();
  placements.forEach((placement) => {
    const current = lineStarts.get(placement.lineIndex) ?? Number.POSITIVE_INFINITY;
    lineStarts.set(placement.lineIndex, Math.min(current, placement.startTime));
  });

  const shotLyricEnd = placements.reduce((latest, p) => Math.max(latest, p.endTime), 0);
  placements.forEach((placement) => {
    const reach = Math.max(0, shotLyricEnd - placement.startTime - MIN_SETTLE_SECONDS);
    placement.settleTime = placement.startTime + MIN_SETTLE_SECONDS + reach * stretch;
  });
  const centerX = placements.reduce((sum, placement) => sum + placement.x, 0) / placements.length;
  const centerY = placements.reduce((sum, placement) => sum + placement.y, 0) / placements.length;
  placements.forEach((placement) => {
    const span = Math.max(
      0.5,
      (lineSpans.get(placement.lineIndex) ?? placement.endTime) -
        (lineStarts.get(placement.lineIndex) ?? placement.startTime),
    );
    placement.releaseTime = Math.max(placement.endTime, placement.settleTime) + span;
    placement.trackingX = placement.x - centerX;
    placement.trackingY = placement.y - centerY;
  });

  return placements;
};

interface TemperaFlowGlyph {
  char: string;
  startTime: number;
  endTime: number;
  lineIndex: number;
  segmentIndex: number;
  color: string | null;
  width: number;
}

const collectTemperaLineGlyphs = (
  ctx: TemperaMeasureContext,
  segments: TemperaSegment[],
  lineIndex: number,
  fontSize: number,
  segmentColors?: (string | null)[][],
): TemperaFlowGlyph[] =>
  segments.flatMap((segment, segmentIndex) => {
    const unit = buildTemperaWordUnit(ctx, segment, lineIndex, segmentIndex, fontSize, 1);
    if (!unit) return [];
    const color = segmentColors?.[lineIndex]?.[segmentIndex] ?? null;
    return unit.glyphs
      .filter((glyph) => glyph.char.trim().length > 0)
      .map((glyph) => ({
        char: glyph.char,
        startTime: glyph.startTime,
        endTime: glyph.endTime,
        lineIndex,
        segmentIndex,
        color,
        width: glyph.width,
      }));
  });

const varyFlowGlyphSizes = (glyphs: TemperaFlowGlyph[], fontSize: number, seed: number) => {
  const letters = glyphs.filter((glyph) => /[\p{L}\p{N}]/u.test(glyph.char));
  const accent =
    letters.length >= 2 && temperaHash01(seed, 0, 503) < 0.6
      ? letters[Math.floor(temperaHash01(seed, 0, 509) * letters.length) % letters.length]
      : null;
  return glyphs.map((glyph, index) => {
    const scale =
      glyph === accent ? 1.32 : accent ? 0.88 + temperaHash01(seed, index, 521) * 0.12 : 1;
    return { ...glyph, width: glyph.width * scale, fontSize: fontSize * scale };
  });
};

export const glyphEntranceSalt = (line: number, index: number) => line * 997 + index * 37 + 7;
export const graphicEntranceSalt = (index: number) => index * 991 + 7;
export const randomGlyphEntryAngle = (seed: number, salt: number, magnitude: number) =>
  (temperaHash01(seed, salt, 167) - 0.5) * 2 * magnitude;

const resolveFlowEntrance = (
  shotKind: TemperaShotKind,
  fontSize: number,
  seed: number,
  salt: number,
  extraRotation = 0,
  lineRotation = 0,
) => {
  const base = resolveEnterVector(shotKind, fontSize);
  const baseAngle = Math.atan2(base.y, base.x);
  const baseMagnitude = Math.hypot(base.x, base.y);
  const spread = (temperaHash01(seed, salt, 149) - 0.5) * 1.7;
  const magnitude = baseMagnitude * (0.55 + temperaHash01(seed, salt, 151) * 1.05);
  const angle = baseAngle + spread;
  return {
    enterX: Math.cos(angle) * magnitude,
    enterY: Math.sin(angle) * magnitude,
    enterRotation:
      (temperaHash01(seed, salt, 157) - 0.5) * 0.7 +
      randomGlyphEntryAngle(seed, salt, extraRotation) +
      lineRotation,
    lineRotation,
    enterScale: 0.6 + temperaHash01(seed, salt, 163) * 0.3,
    enterStyle:
      TEMPERA_ENTER_STYLES[
        Math.floor(temperaHash01(seed, salt, 193) * TEMPERA_ENTER_STYLES.length) %
          TEMPERA_ENTER_STYLES.length
      ],
  };
};

/** 整句共享的入场旋转：同一句所有字取相同角度，使镜头跟随保持稳定倾斜 */
export const resolveLineEntranceRotation = (
  seed: number,
  lineIndex: number,
  magnitude: number,
): number => {
  if (!(magnitude > 0)) return 0;
  return (temperaHash01(seed, lineIndex * 977 + 31, 173) - 0.5) * 2 * magnitude;
};

const pushFlowPlacement = (
  placements: TemperaGlyphPlacement[],
  input: Omit<TemperaGlyphPlacement, "settleTime" | "releaseTime" | "trackingX" | "trackingY">,
) => {
  placements.push({
    ...input,
    settleTime: input.endTime,
    releaseTime: 0,
    trackingX: 0,
    trackingY: 0,
  });
};

const layoutVerticalFlow = (options: {
  lines: TemperaSegment[][];
  ctx: TemperaMeasureContext;
  baseFontSize: number;
  shotKind: TemperaShotKind;
  seed: number;
  segmentColors?: (string | null)[][];
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  entryRotation?: number;
  lineRotation?: number;
}): TemperaGlyphPlacement[] => {
  const active = options.lines
    .map((segments, lineIndex) => ({ segments, lineIndex }))
    .filter((entry) => entry.segments.some(isTemperaLayoutSegment));
  if (active.length === 0) return [];
  const counts = active.map((entry) =>
    entry.segments.reduce(
      (sum, segment) =>
        sum + segment.graphemes.filter((grapheme) => grapheme.char.trim().length > 0).length,
      0,
    ),
  );
  const maxCount = Math.max(1, ...counts);
  const areaWidth = options.width * 0.78;
  const areaHeight = options.height * 0.74;
  const fontSize = Math.max(
    18,
    Math.min(
      options.baseFontSize,
      (areaHeight * 0.94) / Math.max(1, maxCount * 1.06),
      (areaWidth * 0.94) / Math.max(1, active.length * 1.16),
    ),
  );
  const columnGap = fontSize * 1.16;
  const totalWidth = (active.length - 1) * columnGap;
  const placements: TemperaGlyphPlacement[] = [];
  active.forEach((entry, columnIndex) => {
    const glyphs = collectTemperaLineGlyphs(
      options.ctx,
      entry.segments,
      columnIndex,
      fontSize,
      options.segmentColors,
    );
    if (glyphs.length === 0) return;
    const lineTilt = resolveLineEntranceRotation(
      options.seed,
      entry.lineIndex,
      options.lineRotation ?? 0,
    );
    const advance = fontSize * 1.06;
    const totalHeight = glyphs.length * advance;
    const x = options.centerX - totalWidth / 2 + columnIndex * columnGap;
    let y = options.centerY - totalHeight / 2 + fontSize * 0.53;
    glyphs.forEach((glyph, glyphIndex) => {
      const entrance = resolveFlowEntrance(
        options.shotKind,
        fontSize,
        options.seed,
        glyphEntranceSalt(entry.lineIndex, glyphIndex),
        options.entryRotation ?? 0,
        lineTilt,
      );
      pushFlowPlacement(placements, {
        char: glyph.char,
        rowIndex: columnIndex,
        lineIndex: columnIndex,
        segmentIndex: glyph.segmentIndex,
        x,
        y,
        width: glyph.width,
        rotation: 0,
        startTime: glyph.startTime,
        endTime: glyph.endTime,
        fontSize,
        color: glyph.color,
        ...entrance,
      });
      y += advance;
    });
  });
  return placements;
};

const layoutGraphicFlow = (options: {
  lines: TemperaSegment[][];
  ctx: TemperaMeasureContext;
  baseFontSize: number;
  shotKind: TemperaShotKind;
  seed: number;
  segmentColors?: (string | null)[][];
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  shape: TemperaGraphicShape;
  entryRotation?: number;
  lineRotation?: number;
}): TemperaGlyphPlacement[] => {
  const count = options.lines.reduce(
    (total, segments) =>
      total +
      segments.reduce(
        (sum, segment) =>
          sum + segment.graphemes.filter((grapheme) => grapheme.char.trim().length > 0).length,
        0,
      ),
    0,
  );
  if (count === 0) return [];
  const areaWidth = options.width * 0.8;
  const areaHeight = options.height * 0.76;
  const minDim = Math.min(areaWidth, areaHeight);
  let fontSize = Math.min(options.baseFontSize, areaHeight * 0.18);
  if (options.shape === "ring") {
    fontSize = Math.min(fontSize, ((Math.PI * 2 * minDim * 0.33) / Math.max(1, count)) * 0.92);
  } else if (options.shape === "wave") {
    fontSize = Math.min(fontSize, ((areaWidth * 0.76) / Math.max(1, count)) * 0.92);
  } else {
    const spokes = Math.min(6, Math.max(3, Math.ceil(count / 4)));
    const perSpoke = Math.ceil(count / spokes);
    const startR = minDim * 0.1;
    const maxR = minDim * 0.36;
    const stepR = perSpoke > 1 ? (maxR - startR) / (perSpoke - 1) : maxR * 0.2;
    fontSize = Math.min(fontSize, stepR * 0.82);
  }
  fontSize = Math.max(18, fontSize);
  const glyphs = varyFlowGlyphSizes(
    options.lines.flatMap((segments, lineIndex) =>
      collectTemperaLineGlyphs(options.ctx, segments, lineIndex, fontSize, options.segmentColors),
    ),
    fontSize,
    options.seed,
  );
  const n = glyphs.length;
  const placements: TemperaGlyphPlacement[] = [];
  const spokes = Math.min(6, Math.max(3, Math.ceil(n / 4)));
  const perSpoke = Math.ceil(n / spokes);
  const startR = minDim * 0.1;
  const maxR = minDim * 0.36;
  const stepR = perSpoke > 1 ? (maxR - startR) / (perSpoke - 1) : 0;
  glyphs.forEach((glyph, index) => {
    let x = options.centerX;
    let y = options.centerY;
    let rotation = 0;
    if (n > 1 && options.shape === "ring") {
      const angle = -Math.PI / 2 + (index / n) * Math.PI * 2;
      const radius = minDim * 0.33;
      x = options.centerX + Math.cos(angle) * radius;
      y = options.centerY + Math.sin(angle) * radius;
      rotation = Math.sin(angle) * 0.18;
    } else if (n > 1 && options.shape === "wave") {
      const span = areaWidth * 0.76;
      const phase = (index / (n - 1)) * Math.PI * 2 * 1.15;
      x = options.centerX - span / 2 + (index / (n - 1)) * span;
      y = options.centerY + Math.sin(phase) * Math.min(areaHeight * 0.14, span * 0.09);
      rotation = Math.cos(phase) * 0.16;
    } else if (n > 1) {
      const spoke = index % spokes;
      const ring = Math.floor(index / spokes);
      const angle = -Math.PI / 2 + (spoke / spokes) * Math.PI * 2;
      const radius = startR + ring * stepR;
      x = options.centerX + Math.cos(angle) * radius;
      y = options.centerY + Math.sin(angle) * radius;
      rotation = Math.sin(angle) * 0.12;
    }
    const lineTilt = resolveLineEntranceRotation(
      options.seed,
      glyph.lineIndex,
      options.lineRotation ?? 0,
    );
    const entrance = resolveFlowEntrance(
      options.shotKind,
      fontSize,
      options.seed,
      graphicEntranceSalt(index),
      options.entryRotation ?? 0,
      lineTilt,
    );
    pushFlowPlacement(placements, {
      char: glyph.char,
      rowIndex: 0,
      lineIndex: glyph.lineIndex,
      segmentIndex: glyph.segmentIndex,
      x,
      y,
      width: glyph.width,
      rotation,
      startTime: glyph.startTime,
      endTime: glyph.endTime,
      fontSize: glyph.fontSize,
      color: glyph.color,
      ...entrance,
    });
  });
  return placements;
};

const LINE_DIRECTIONS: WenflashLineDirection[] = [
  "south",
  "southeast",
  "east",
  "northeast",
  "north",
  "northwest",
  "west",
  "southwest",
];

const resolveChainedDirection = (
  options: {
    seed: number;
    lineDirection?: WenflashLineDirection;
    lineDirectionMode?: WenflashLineDirectionMode;
  },
  lineOrdinal: number,
  lineClock: number,
): WenflashLineDirection => {
  const base = Math.max(0, LINE_DIRECTIONS.indexOf(options.lineDirection ?? "south"));
  if (options.lineDirectionMode === "rotate") {
    return LINE_DIRECTIONS[(base + lineOrdinal) % LINE_DIRECTIONS.length];
  }
  if (options.lineDirectionMode === "random") {
    const salt = lineClock * 17 + lineOrdinal * 131 + 29;
    return LINE_DIRECTIONS[
      Math.floor(temperaHash01(options.seed, salt, 251) * LINE_DIRECTIONS.length)
    ];
  }
  return LINE_DIRECTIONS[base];
};

const layoutChainedFlow = (options: {
  lines: TemperaSegment[][];
  ctx: TemperaMeasureContext;
  baseFontSize: number;
  shotKind: TemperaShotKind;
  seed: number;
  segmentColors?: (string | null)[][];
  width: number;
  height: number;
  direction: "horizontal" | "vertical";
  previousLineAnchor?: TemperaLineAnchor | null;
  linePlacement?: "follow" | "direction" | "random";
  lineDirection?: WenflashLineDirection;
  lineDirectionMode?: WenflashLineDirectionMode;
  entryRotation?: number;
  lineRotation?: number;
}): TemperaGlyphPlacement[] => {
  const active = options.lines
    .map((segments, lineIndex) => ({ segments, lineIndex }))
    .filter((entry) => entry.segments.some(isTemperaLayoutSegment));
  if (active.length === 0) return [];

  const placements: TemperaGlyphPlacement[] = [];
  let anchor = options.previousLineAnchor ?? null;
  active.forEach((entry, lineOrdinal) => {
    const glyphs = varyFlowGlyphSizes(
      collectTemperaLineGlyphs(
        options.ctx,
        entry.segments,
        entry.lineIndex,
        options.baseFontSize,
        options.segmentColors,
      ),
      options.baseFontSize,
      options.seed + entry.lineIndex * 997,
    );
    if (glyphs.length === 0) return;

    const fontSize = options.baseFontSize;
    const gap = Math.max(2, fontSize * 0.18);
    const totalWidth = glyphs.reduce((sum, glyph) => sum + glyph.width, 0);
    const totalHeight = glyphs.reduce((sum, glyph) => sum + glyph.fontSize * 1.06, 0);
    let cursorX: number;
    let cursorY: number;
    const randomPlacement = options.linePlacement === "random";
    const directionPlacement = options.linePlacement === "direction";
    if (randomPlacement) {
      // 用句子绝对时间作盐，保证拖动或重播不跳位
      const margin = Math.max(16, fontSize * 0.45);
      const lineClock = Math.round((glyphs[0]?.startTime ?? 0) * 1000);
      const salt = lineClock * 31 + entry.lineIndex * 131 + lineOrdinal * 541;
      if (options.direction === "horizontal") {
        const spanX = Math.max(0, options.width - totalWidth - margin * 2);
        const spanY = Math.max(0, options.height - fontSize - margin * 2);
        cursorX = margin + temperaHash01(options.seed, salt, 211) * spanX;
        cursorY = margin + fontSize / 2 + temperaHash01(options.seed, salt, 223) * spanY;
      } else {
        const spanX = Math.max(0, options.width - fontSize - margin * 2);
        const spanY = Math.max(0, options.height - totalHeight - margin * 2);
        cursorX = margin + fontSize / 2 + temperaHash01(options.seed, salt, 227) * spanX;
        cursorY = margin + fontSize / 2 + temperaHash01(options.seed, salt, 229) * spanY;
      }
    } else if (directionPlacement && anchor) {
      const lineClock = Math.round((glyphs[0]?.startTime ?? 0) * 1000);
      const direction = resolveChainedDirection(options, lineOrdinal, lineClock);
      if (options.direction === "horizontal") {
        switch (direction) {
          case "north":
            cursorX = anchor.left;
            cursorY = anchor.lineTop - gap - fontSize / 2;
            break;
          case "northeast":
            cursorX = anchor.lineRight + gap;
            cursorY = anchor.lineTop - gap - fontSize / 2;
            break;
          case "east":
            cursorX = anchor.lineRight + gap;
            cursorY = anchor.centerY;
            break;
          case "southeast":
            cursorX = anchor.lineRight + gap;
            cursorY = anchor.lineBottom + gap + fontSize / 2;
            break;
          case "south":
            cursorX = anchor.left;
            cursorY = anchor.bottom + gap + fontSize / 2;
            break;
          case "southwest":
            cursorX = anchor.lineLeft - gap - totalWidth;
            cursorY = anchor.lineBottom + gap + fontSize / 2;
            break;
          case "west":
            cursorX = anchor.lineLeft - gap - totalWidth;
            cursorY = anchor.centerY;
            break;
          default:
            cursorX = anchor.lineLeft - gap - totalWidth;
            cursorY = anchor.lineTop - gap - fontSize / 2;
            break;
        }
      } else {
        switch (direction) {
          case "north":
            cursorX = anchor.left;
            cursorY = anchor.lineTop - gap - totalHeight + fontSize / 2;
            break;
          case "northeast":
            cursorX = anchor.lineRight + gap;
            cursorY = anchor.lineTop - gap - totalHeight + fontSize / 2;
            break;
          case "east":
            cursorX = anchor.lineRight + gap;
            cursorY = anchor.centerY - totalHeight / 2 + fontSize / 2;
            break;
          case "southeast":
            cursorX = anchor.lineRight + gap;
            cursorY = anchor.lineBottom + gap + fontSize / 2;
            break;
          case "south":
            cursorX = anchor.left;
            cursorY = anchor.bottom + gap + fontSize / 2;
            break;
          case "southwest":
            cursorX = anchor.lineLeft - gap - fontSize;
            cursorY = anchor.lineBottom + gap + fontSize / 2;
            break;
          case "west":
            cursorX = anchor.lineLeft - gap - fontSize;
            cursorY = anchor.centerY - totalHeight / 2 + fontSize / 2;
            break;
          default:
            cursorX = anchor.lineLeft - gap - fontSize;
            cursorY = anchor.lineTop - gap - totalHeight + fontSize / 2;
            break;
        }
      }
    } else if (anchor) {
      cursorX = anchor.left;
      cursorY = anchor.bottom + gap + fontSize / 2;
    } else if (options.direction === "horizontal") {
      cursorX = options.width / 2 - totalWidth / 2;
      cursorY = options.height / 2;
    } else {
      cursorX = options.width / 2;
      cursorY = options.height / 2 - totalHeight / 2 + fontSize / 2;
    }

    let verticalTop = cursorY - fontSize / 2;
    let lastX = cursorX;
    let lastY = cursorY;
    let lineLeft = Number.POSITIVE_INFINITY;
    let lineRight = Number.NEGATIVE_INFINITY;
    let lineTop = Number.POSITIVE_INFINITY;
    let lineBottom = Number.NEGATIVE_INFINITY;
    const columnCenterX = cursorX + glyphs[0].width / 2;
    const lineTilt = resolveLineEntranceRotation(
      options.seed,
      entry.lineIndex,
      options.lineRotation ?? 0,
    );
    glyphs.forEach((glyph, glyphIndex) => {
      const entrance = resolveFlowEntrance(
        options.shotKind,
        fontSize,
        options.seed,
        glyphEntranceSalt(entry.lineIndex, glyphIndex),
        options.entryRotation ?? 0,
        lineTilt,
      );
      const x = options.direction === "horizontal" ? cursorX + glyph.width / 2 : columnCenterX;
      const y = options.direction === "horizontal" ? cursorY : verticalTop + glyph.fontSize / 2;
      pushFlowPlacement(placements, {
        char: glyph.char,
        rowIndex: lineOrdinal,
        lineIndex: glyph.lineIndex,
        segmentIndex: glyph.segmentIndex,
        x,
        y,
        width: glyph.width,
        rotation: 0,
        startTime: glyph.startTime,
        endTime: glyph.endTime,
        fontSize: glyph.fontSize,
        color: glyph.color,
        ...entrance,
      });
      if (options.direction === "horizontal") cursorX += glyph.width;
      else verticalTop += glyph.fontSize * 1.06;
      lastX = x;
      lastY = y;
      lineLeft = Math.min(lineLeft, x - glyph.width / 2);
      lineRight = Math.max(lineRight, x + glyph.width / 2);
      lineTop = Math.min(lineTop, y - glyph.fontSize / 2);
      lineBottom = Math.max(lineBottom, y + glyph.fontSize / 2);
    });

    const last = glyphs[glyphs.length - 1];
    anchor = {
      left: lastX - last.width / 2,
      bottom: lastY + last.fontSize / 2,
      lineLeft,
      lineRight,
      lineTop,
      lineBottom,
      centerX: (lineLeft + lineRight) / 2,
      centerY: (lineTop + lineBottom) / 2,
      fontSize,
    };
  });
  return placements;
};

export const resolveTemperaLayout = ({
  lines,
  shotKind,
  width,
  height,
  baseFontSize,
  fontFamily,
  fontWeight,
  seed,
  segmentColors,
  centered = false,
  settleStretch = DEFAULT_SETTLE_STRETCH,
  arrangement = "horizontal",
  graphicShape = "ring",
  chained = false,
  previousLineAnchor = null,
  linePlacement = "follow",
  lineDirection = "south",
  lineDirectionMode = "fixed",
  entryRotation = 0,
  lineRotation = 0,
}: TemperaLayoutOptions): TemperaGlyphPlacement[] => {
  const region = resolveRegion(shotKind, width, height);
  if (centered) {
    Object.assign(region, {
      centerX: width / 2,
      centerY: height / 2,
      width: width * 0.82,
      align: "center",
    });
  }
  const ctx = createTemperaMeasureContext(fontFamily, fontWeight);
  const areaFontSize = baseFontSize * region.fontScale;

  if (chained && arrangement !== "graphic") {
    return applyGlyphTiming(
      layoutChainedFlow({
        lines,
        ctx,
        baseFontSize: areaFontSize,
        shotKind,
        seed,
        segmentColors,
        width,
        height,
        direction: arrangement,
        previousLineAnchor,
        linePlacement,
        lineDirection,
        lineDirectionMode,
        entryRotation,
        lineRotation,
      }),
      settleStretch,
    );
  }

  if (arrangement !== "horizontal") {
    const flowPlacements =
      arrangement === "vertical"
        ? layoutVerticalFlow({
            lines,
            ctx,
            baseFontSize: areaFontSize,
            shotKind,
            seed,
            segmentColors,
            width,
            height,
            centerX: region.centerX,
            centerY: region.centerY,
            entryRotation,
            lineRotation,
          })
        : layoutGraphicFlow({
            lines,
            ctx,
            baseFontSize: areaFontSize,
            shotKind,
            seed,
            segmentColors,
            width,
            height,
            centerX: region.centerX,
            centerY: region.centerY,
            shape: graphicShape,
            entryRotation,
            lineRotation,
          });
    return applyGlyphTiming(flowPlacements, settleStretch);
  }

  let fontSize = Math.max(14, baseFontSize * region.fontScale);
  let rows: LayoutRow[] = [];
  let blockHeight = 0;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    rows = packRows(buildWordUnits(ctx, lines, fontSize, seed), region.width, seed);
    rows.forEach((row, rowIndex) => {
      const tallest = Math.max(...row.words.map((word) => word.scale));
      row.height = fontSize * tallest * (1.02 + temperaHash01(seed, rowIndex, 113) * 0.1);
    });
    blockHeight = rows.reduce((sum, row) => sum + row.height, 0);
    const maxRowWidth = Math.max(1, ...rows.map((row) => row.width));
    const fit = Math.min(
      1,
      blockHeight > region.height ? region.height / blockHeight : 1,
      maxRowWidth > region.width ? region.width / maxRowWidth : 1,
    );
    if (fit >= 0.999) break;
    fontSize *= fit;
  }

  const base = resolveEnterVector(shotKind, fontSize);
  const baseAngle = Math.atan2(base.y, base.x);
  const baseMagnitude = Math.hypot(base.x, base.y);
  const placements: TemperaGlyphPlacement[] = [];
  let cursorY = region.centerY - blockHeight / 2;

  rows.forEach((row, rowIndex) => {
    const rowCenterY = cursorY + row.height / 2;
    cursorY += row.height;
    const drift = centered ? 0 : (temperaHash01(seed, rowIndex, 127) - 0.5) * region.width * 0.06;
    const rowRotation = centered ? 0 : (temperaHash01(seed, rowIndex, 131) - 0.5) * 0.06;
    const rowLeft =
      region.align === "center"
        ? region.centerX - row.width / 2 + drift
        : region.align === "left"
          ? region.centerX - region.width / 2 + Math.abs(drift) * 0.6
          : region.centerX + region.width / 2 - row.width - Math.abs(drift) * 0.6;
    const rowCenterX = rowLeft + row.width / 2;

    let cursorX = rowLeft;
    row.words.forEach((word, wordIndex) => {
      const salt = rowIndex * 37 + wordIndex;
      const enterStyle =
        TEMPERA_ENTER_STYLES[
          Math.floor(temperaHash01(seed, salt, 193) * TEMPERA_ENTER_STYLES.length) %
            TEMPERA_ENTER_STYLES.length
        ];
      const wordRotation = (temperaHash01(seed, salt, 137) - 0.5) * 0.07;
      const wordShiftY = (temperaHash01(seed, salt, 139) - 0.5) * fontSize * 0.09;
      const wordLeft = cursorX + (wordIndex === 0 ? 0 : word.leadingGap);
      cursorX = wordLeft + word.width;
      const wordCenterX = wordLeft + word.width / 2;
      const wordCenterY = rowCenterY + wordShiftY;
      const glyphSize = fontSize * word.scale;

      word.glyphs.forEach((glyph, glyphIndex) => {
        if (glyph.char.trim().length === 0) return;
        const localX = wordLeft + glyph.offset + glyph.width / 2;
        const rotatedWord = rotateAbout(
          localX,
          wordCenterY,
          wordCenterX,
          wordCenterY,
          wordRotation,
        );
        const rotatedRow = rotateAbout(
          rotatedWord.x,
          rotatedWord.y,
          rowCenterX,
          rowCenterY,
          rowRotation,
        );
        const finalPoint = rotateAbout(
          rotatedRow.x,
          rotatedRow.y,
          region.centerX,
          region.centerY,
          region.rotation,
        );

        const glyphSalt = salt * 53 + glyphIndex;
        const spread = (temperaHash01(seed, glyphSalt, 149) - 0.5) * 1.7;
        const magnitude = baseMagnitude * (0.55 + temperaHash01(seed, glyphSalt, 151) * 1.05);
        const angle = baseAngle + spread;
        placements.push({
          char: glyph.char,
          rowIndex,
          lineIndex: word.lineIndex,
          segmentIndex: word.segmentIndex,
          x: finalPoint.x,
          y: finalPoint.y,
          width: glyph.width,
          rotation: region.rotation + rowRotation + wordRotation,
          startTime: glyph.startTime,
          endTime: glyph.endTime,
          settleTime: glyph.endTime,
          fontSize: glyphSize,
          color: segmentColors?.[word.lineIndex]?.[word.segmentIndex] ?? null,
          enterX: Math.cos(angle) * magnitude,
          enterY: Math.sin(angle) * magnitude,
          enterRotation: (temperaHash01(seed, glyphSalt, 157) - 0.5) * 0.7,
          lineRotation: 0,
          enterScale: 0.6 + temperaHash01(seed, glyphSalt, 163) * 0.3,
          enterStyle,
          releaseTime: 0,
          trackingX: 0,
          trackingY: 0,
        });
      });
    });
  });

  return applyGlyphTiming(placements, settleStretch);
};
