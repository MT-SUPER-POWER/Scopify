import type { Theme } from "@/components/lyrics/folia/src/types";
import {
  resolveThemeFontStack,
  resolveThemeFontWeight,
} from "@/components/lyrics/folia/src/utils/fontStacks";
import {
  buildWordColorRangesFromMatchers,
  prepareWordColorMatchers,
} from "@/components/lyrics/folia/src/components/visualizer/wordColoring";
import {
  wenflashArrangement,
  wenflashBackdropColor,
  wenflashBackdropMode,
  wenflashEntryRotation,
  wenflashGraphicShape,
  wenflashInvertDark,
  wenflashInvertLight,
  wenflashLineDirection,
  wenflashLineDirectionMode,
  wenflashLinePlacement,
  wenflashLineRotation,
  wenflashTextColor,
  wenflashTextColorChance,
  wenflashTextColorCount,
  wenflashTextColorMode,
} from "./wenflashConfig";
import { createWenflashDifferenceFilter } from "./wenflashDifferenceFilter";
import { createWenflashKineticDecor, type WenflashKineticDecor } from "./wenflashKineticDecor";
import {
  isTemperaLayoutSegment,
  resolveTemperaArrangement,
  resolveTemperaLayout,
  type TemperaGlyphPlacement,
  type TemperaLineAnchor,
} from "./wenflashLayout";
import { applyFlowPalette, resolveTemperaPalette, type TemperaPalette } from "./wenflashPalette";
import { buildPhraseArt } from "./wenflashPhraseArt";
import { buildPhraseScore, type PhraseScore } from "./wenflashPhraseScore";
import { hashTemperaSeed, temperaHash01 } from "./wenflashRandom";
import type { TemperaSceneFilterTarget } from "./wenflashSceneFilters";
import { buildTemperaTextViews, type TemperaGlyphView } from "./wenflashTextView";
import type {
  TemperaParagraph,
  TemperaShot,
  WenflashFlowStyle,
  WenflashRuntimeTuning,
} from "./wenflashTypes";

type PixiModule = typeof import("pixi.js");

export interface TemperaShotView {
  shot: TemperaShot;
  container: import("pixi.js").Container;
  glyphs: TemperaGlyphView[];
  baseX: number;
  baseY: number;
  frameX: number;
  frameY: number;
  frameScale: number;
  orientation: number;
  textLayer: import("pixi.js").Container;
  textInvertFilter: import("pixi.js").ColorMatrixFilter | null;
  lineFlashBox: import("pixi.js").Graphics | null;
  lineFlashVertical: boolean;
  lineFlashBoxRect: { x: number; y: number; width: number; height: number } | null;
  lineFlashOrder: TemperaGlyphView[];
  lineFlashBoxFontSize: number;
  lineFlashBoxColors: { accent: string; ink: string; paper: string } | null;
  lineFlashBoxSignature?: string;
  invertKeywordAt: number | null;
  phraseArt: ReturnType<typeof buildPhraseArt>;
  phraseScore: PhraseScore | null;
  glyphAccents: import("pixi.js").Graphics | null;
  kinetic: WenflashKineticDecor | null;
  marquee: {
    glow: import("pixi.js").Graphics;
    core: import("pixi.js").Graphics;
    blur: import("pixi.js").BlurFilter;
    rect: { x: number; y: number; width: number; height: number };
    fontSize: number;
  } | null;
  bottomLine: {
    glow: import("pixi.js").Graphics;
    core: import("pixi.js").Graphics;
    blur: import("pixi.js").BlurFilter;
    rect: { x: number; y: number; width: number; height: number };
    fontSize: number;
  } | null;
  revealDoneTime: number;
}

export interface TemperaSceneBuildProgress {
  container?: import("pixi.js").Container;
  postProcessFilters?: import("pixi.js").Filter[];
}

export interface TemperaSceneView extends TemperaSceneFilterTarget {
  paragraph: TemperaParagraph;
  container: import("pixi.js").Container;
  shots: TemperaShotView[];
  palette: TemperaPalette;
  postProcessFilters: import("pixi.js").Filter[];
  activeShotIndex: number;
  lastLineAnchor: TemperaLineAnchor | null;
}

export interface TemperaSceneBuildOptions {
  programSeed: string;
  host: HTMLDivElement;
  theme: Theme;
  tuning: WenflashRuntimeTuning;
  renderResolution: number;
  lyricsFontScale: number;
  staticMode: boolean;
  previousLineAnchor?: TemperaLineAnchor | null;
  coverColors: string[];
  flowStyle?: WenflashFlowStyle;
}

const rgbOfHex = (value: string): [number, number, number] => {
  const clean = value.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean.slice(0, 6).padEnd(6, "0");
  return [0, 2, 4].map((index) => {
    const channel = parseInt(full.slice(index, index + 2), 16);
    return Number.isFinite(channel) ? channel / 255 : 0;
  }) as [number, number, number];
};

const luminanceOfHex = (value: string): number => {
  const [r, g, b] = rgbOfHex(value);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const backdropLuminance = (fallbackPaper: string): number => {
  const mode = wenflashBackdropMode();
  if (mode === "black") return 0;
  if (mode === "white") return 1;
  if (mode === "custom") return luminanceOfHex(wenflashBackdropColor());
  return luminanceOfHex(fallbackPaper);
};

const hslOfRgb = ([r, g, b]: [number, number, number]): [number, number, number] => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
};

const hexOfHsl = ([h, s, l]: [number, number, number]): string => {
  const hue = (h + 1) % 1;
  const sat = Math.min(1, Math.max(0, s));
  const light = Math.min(1, Math.max(0, l));
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (offset: number) => {
    let t = hue + offset;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    const value =
      t < 1 / 6
        ? p + (q - p) * 6 * t
        : t < 1 / 2
          ? q
          : t < 2 / 3
            ? p + (q - p) * (2 / 3 - t) * 6
            : p;
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(1 / 3)}${channel(0)}${channel(-1 / 3)}`;
};

const complementHex = (value: string, lightnessFrom: string): string => {
  const [h, s] = hslOfRgb(rgbOfHex(value));
  const [, , l] = hslOfRgb(rgbOfHex(lightnessFrom));
  return hexOfHsl([(h + 0.5) % 1, Math.max(0.35, s), l]);
};

const buildWenflashTextColorPalette = (seed: string, count: number): string[] => {
  const [h, s, l] = hslOfRgb(rgbOfHex(seed));
  const n = Math.max(2, Math.min(32, Math.round(count)));
  return Array.from({ length: n }, (_, index) => {
    const hue = (h + index / n + 0.025 * Math.sin(index * 2.1)) % 1;
    const sat = Math.min(0.96, Math.max(0.55, s * 0.9 + 0.1));
    const light = Math.min(0.78, Math.max(0.42, l + ((index % 3) - 1) * 0.08));
    return hexOfHsl([hue, sat, light]);
  });
};

const applyWenflashInkTint = (
  placements: TemperaGlyphPlacement[],
  palette: { ink: string; accent: string; paper: string },
): TemperaGlyphPlacement[] => {
  const mode = wenflashTextColorMode();
  const chance = wenflashTextColorChance();
  const base =
    mode === "custom"
      ? wenflashTextColor()
      : mode === "complement"
        ? complementHex(palette.accent, palette.ink)
        : palette.ink;
  const seed =
    mode === "custom" ? wenflashTextColor() : mode === "complement" ? base : palette.accent;
  if (mode === "invert") {
    const invertBase =
      backdropLuminance(palette.paper) > 0.55 ? wenflashInvertDark() : wenflashInvertLight();
    return placements.map((placement) => ({ ...placement, color: null, tint: invertBase }));
  }
  if (mode === "custom" && chance <= 0.0001) {
    return placements.map((placement) => ({ ...placement, color: null, tint: base }));
  }
  if (mode === "cover" && chance <= 0.0001) {
    return placements;
  }
  const candidates = placements
    .map((placement, index) => ({ placement, index }))
    .filter(({ placement }) => !placement.color);
  const target = Math.round(candidates.length * chance);
  const ranked = candidates
    .map(({ placement, index }) => ({
      index,
      roll: temperaHash01(
        hashTemperaSeed(
          `${placement.rowIndex}:${placement.segmentIndex}:${placement.startTime.toFixed(3)}:${placement.char}:text-color-roll`,
        ),
        0,
        0,
      ),
    }))
    .sort((a, b) => a.roll - b.roll);
  const paletteColors = buildWenflashTextColorPalette(seed, wenflashTextColorCount());
  const chosen = new Map<number, string>();
  ranked.slice(0, target).forEach((entry, index) => {
    chosen.set(entry.index, paletteColors[index % paletteColors.length]!);
  });
  return placements.map((placement, index) => {
    if (placement.color) return placement;
    return { ...placement, tint: chosen.get(index) ?? base };
  });
};

function resolveLineFlashBoxGeometry(glyphs: TemperaGlyphView[]) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  let fontSize = 0;
  let colors: { accent: string; ink: string; paper: string } | null = null;
  for (const glyph of glyphs) {
    const ink = glyph.flashBoxRect;
    if (!ink) continue;
    left = Math.min(left, glyph.baseX + ink.x);
    top = Math.min(top, glyph.baseY + ink.y);
    right = Math.max(right, glyph.baseX + ink.x + ink.width);
    bottom = Math.max(bottom, glyph.baseY + ink.y + ink.height);
    fontSize = Math.max(fontSize, Number(glyph.display.style.fontSize) || 0);
    if (!colors && glyph.flashBoxColors) colors = glyph.flashBoxColors;
  }
  if (!Number.isFinite(left) || !Number.isFinite(top) || right <= left || bottom <= top) {
    return null;
  }
  return {
    rect: { x: left, y: top, width: right - left, height: bottom - top },
    fontSize,
    colors,
  };
}

/**
 * 分镜渐进生成器，允许运行时按帧预算构造段落场景而不阻塞主线程
 * @param pixi - PixiJS 模块引用
 * @param options - 场景构建配置
 * @param paragraph - 目标段落
 * @param holder - 用于中止时回收的容器引用
 */
export function* temperaSceneSteps(
  pixi: PixiModule,
  options: TemperaSceneBuildOptions,
  paragraph: TemperaParagraph,
  holder?: TemperaSceneBuildProgress,
): Generator<void, TemperaSceneView, void> {
  const { Container, Graphics } = pixi;
  const width = Math.max(options.host.clientWidth, 320);
  const height = Math.max(options.host.clientHeight, 240);
  const container = new Container();
  if (holder) holder.container = container;
  const { tuning } = options;
  const palette = resolveTemperaPalette(options.theme, tuning, options.coverColors);
  const sceneSeed = hashTemperaSeed(`${options.programSeed}:${paragraph.id}`);
  const flowStyle = options.flowStyle;
  if (flowStyle) applyFlowPalette(palette, flowStyle, options.coverColors ?? [], sceneSeed);
  const fontFamily = resolveThemeFontStack(options.theme);
  const fontWeight = resolveThemeFontWeight(options.theme, 600);

  const postProcessFilters: import("pixi.js").Filter[] = [];
  if (holder) holder.postProcessFilters = postProcessFilters;
  const wordColorMatchers = prepareWordColorMatchers(options.theme.wordColors);
  const colorRangesByLine = new Map(
    paragraph.lines.map((line) => [
      line.sourceIndex,
      wordColorMatchers.length > 0
        ? buildWordColorRangesFromMatchers(line.line.fullText, wordColorMatchers)
        : [],
    ]),
  );

  let previousLineAnchor: TemperaLineAnchor | null = options.previousLineAnchor ?? null;
  const shots: TemperaSceneView["shots"] = [];
  for (let shotIndex = 0; shotIndex < paragraph.shots.length; shotIndex += 1) {
    const shot = paragraph.shots[shotIndex]!;
    const shotContainer = new Container();
    const sliceSegments = shot.slices
      .map((slice) => {
        const segments =
          paragraph.lines
            .find((item) => item.sourceIndex === slice.lineIndex)
            ?.segments.slice(slice.segmentStart, slice.segmentEnd) ?? [];
        return { slice, segments: segments.filter(isTemperaLayoutSegment) };
      })
      .filter((entry) => entry.segments.length > 0);
    const linesSegments = sliceSegments.map((entry) => entry.segments);
    const segmentColors = sliceSegments.map((entry) => {
      const ranges = colorRangesByLine.get(entry.slice.lineIndex) ?? [];
      return entry.segments.map(
        (segment) =>
          ranges.find(
            (range) =>
              range.startOffset < segment.endOffset && segment.startOffset < range.endOffset,
          )?.color ?? null,
      );
    });

    const maxGraphemes = Math.max(
      3,
      ...linesSegments.map((segments) =>
        segments.reduce((sum, segment) => sum + segment.graphemes.length, 0),
      ),
    );
    const baseFontSize =
      Math.max(34, Math.min(150, (width / Math.max(5, maxGraphemes * 1.05)) * 1.5)) *
      options.lyricsFontScale *
      (flowStyle?.sizeScale ?? 1);

    const shotSeed = sceneSeed + shotIndex * 97;
    const kinetic = createWenflashKineticDecor(
      pixi,
      {
        ink: palette.ink,
        accent: palette.accent,
        paper: palette.paper,
      },
      shotSeed,
    );
    shotContainer.addChildAt(kinetic.container, 0);

    const textLayer = new Container();
    const echoLayer = new Container();
    const keywordLayer = new Container();
    const glowLayer = new Container();
    const flashBoxLayer = new Container();
    const glyphAccents = !options.staticMode ? new Graphics() : null;
    const marqueeLayer = new Container();

    shotContainer.addChild(
      textLayer,
      echoLayer,
      keywordLayer,
      glowLayer,
      flashBoxLayer,
      marqueeLayer,
    );
    if (glyphAccents)
      shotContainer.addChildAt(glyphAccents, shotContainer.getChildIndex(textLayer));

    const arrangement = resolveTemperaArrangement(
      wenflashArrangement(),
      shot.slices[0]?.lineIndex ?? shotIndex,
    );
    const placements = resolveTemperaLayout({
      centered: true,
      lines: linesSegments,
      shotKind: shot.kind,
      width,
      height,
      baseFontSize,
      fontFamily,
      fontWeight,
      seed: shotSeed,
      segmentColors,
      settleStretch: tuning.glyphSettleStretch,
      arrangement,
      graphicShape: wenflashGraphicShape(),
      chained: true,
      previousLineAnchor,
      linePlacement: wenflashLinePlacement(),
      lineDirection: wenflashLineDirection(),
      lineDirectionMode: wenflashLineDirectionMode(),
      entryRotation: wenflashEntryRotation(),
      lineRotation: wenflashLineRotation(),
    });
    const placedGlyphs = applyWenflashInkTint(placements, palette);
    const invertKeywordAt =
      wenflashTextColorMode() === "invert"
        ? (() => {
            const starts = placements
              .filter((glyph) => glyph.color)
              .map((glyph) => glyph.startTime);
            return starts.length ? Math.min(...starts) : null;
          })()
        : null;
    if (arrangement !== "graphic" && placedGlyphs.length > 0) {
      const last = placedGlyphs[placedGlyphs.length - 1]!;
      let lineLeft = Number.POSITIVE_INFINITY;
      let lineRight = Number.NEGATIVE_INFINITY;
      let lineTop = Number.POSITIVE_INFINITY;
      let lineBottom = Number.NEGATIVE_INFINITY;
      for (const glyph of placedGlyphs) {
        lineLeft = Math.min(lineLeft, glyph.x - glyph.width / 2);
        lineRight = Math.max(lineRight, glyph.x + glyph.width / 2);
        lineTop = Math.min(lineTop, glyph.y - glyph.fontSize / 2);
        lineBottom = Math.max(lineBottom, glyph.y + glyph.fontSize / 2);
      }
      previousLineAnchor = {
        left: last.x - last.width / 2,
        bottom: last.y + last.fontSize / 2,
        lineLeft,
        lineRight,
        lineTop,
        lineBottom,
        centerX: (lineLeft + lineRight) / 2,
        centerY: (lineTop + lineBottom) / 2,
        fontSize: last.fontSize,
      };
    }

    const glyphs = buildTemperaTextViews(pixi, {
      placements: placedGlyphs,
      palette,
      fontFamily,
      fontWeight,
      blurAfterSinging: shot.holdUntil !== undefined,
      shadowEnabled: tuning.showDecor,
      echoCount: tuning.showDecor && !options.staticMode ? 2 : 0,
      textLayer,
      echoLayer,
      keywordLayer,
      glowLayer,
      glowAll: true,
      flashBoxLayer,
    });

    const lineGeometry = resolveLineFlashBoxGeometry(glyphs);
    const phraseArt =
      lineGeometry && !options.staticMode
        ? buildPhraseArt(
            pixi,
            shotContainer,
            textLayer,
            shotSeed,
            lineGeometry.rect,
            lineGeometry.fontSize,
            arrangement === "vertical",
            glyphs[0]!.fill,
            palette.accent,
            Math.min(...glyphs.map((g) => g.motion.startTime)),
            (glyphs.find((g) => /[\p{L}\p{N}]/u.test(g.display.text)) ?? glyphs[0]!).display,
            glyphs.map((g) => g.motion.startTime).sort((a, b) => a - b),
          )
        : null;
    const phraseScore =
      lineGeometry && !options.staticMode && temperaHash01(shotSeed, 0, 1747) < 0.68
        ? buildPhraseScore(
            new Graphics(),
            glyphs,
            lineGeometry.rect,
            lineGeometry.fontSize,
            arrangement === "vertical",
          )
        : null;
    if (phraseScore) {
      shotContainer.addChildAt(phraseScore.pen, shotContainer.getChildIndex(textLayer));
    }
    const lineFlashOrder = lineGeometry
      ? glyphs
          .slice()
          .sort((a, b) => a.baseX + (a.flashBoxRect?.x ?? 0) - (b.baseX + (b.flashBoxRect?.x ?? 0)))
      : [];
    const lineFlashBox = lineGeometry ? new Graphics() : null;
    if (lineFlashBox) {
      lineFlashBox.visible = false;
      flashBoxLayer.addChild(lineFlashBox);
    }
    const marquee = lineGeometry
      ? (() => {
          const glow = new Graphics();
          const blur = new pixi.BlurFilter({ strength: 0, quality: 2, resolution: 1 });
          blur.padding = 24;
          glow.filters = [blur];
          const core = new Graphics();
          glow.visible = core.visible = false;
          marqueeLayer.addChild(glow, core);
          return { glow, core, blur, rect: lineGeometry.rect, fontSize: lineGeometry.fontSize };
        })()
      : null;
    const bottomLine = lineGeometry
      ? (() => {
          const glow = new Graphics();
          const blur = new pixi.BlurFilter({ strength: 0, quality: 2, resolution: 1 });
          blur.padding = 24;
          glow.filters = [blur];
          const core = new Graphics();
          glow.visible = core.visible = false;
          marqueeLayer.addChild(glow, core);
          return { glow, core, blur, rect: lineGeometry.rect, fontSize: lineGeometry.fontSize };
        })()
      : null;

    let tintAnchor: import("pixi.js").Sprite | undefined;
    if (palette.textGradient && glyphs.length) {
      const verticalText = arrangement === "vertical";
      const axisX = verticalText ? 0 : 1;
      const axisY = verticalText ? 1 : 0;
      let left = Infinity;
      let right = -Infinity;
      for (const glyph of glyphs) {
        const center = glyph.baseX * axisX + glyph.baseY * axisY;
        const half = (verticalText ? glyph.display.height : glyph.display.width) / 2;
        left = Math.min(left, center - half);
        right = Math.max(right, center + half);
      }
      tintAnchor = new pixi.Sprite(pixi.Texture.WHITE);
      tintAnchor.renderable = false;
      tintAnchor.position.set(left * axisX, left * axisY);
      tintAnchor.rotation = verticalText ? Math.PI / 2 : 0;
      tintAnchor.width = Math.max(1, right - left);
      textLayer.addChild(tintAnchor);
    }
    const textColorMode = wenflashTextColorMode();
    const preserveColor = textColorMode !== "cover" || wenflashTextColorChance() > 0.0001;
    const textFilter =
      !tuning.textInversion && !palette.textGradient
        ? null
        : createWenflashDifferenceFilter(pixi, {
            ink: palette.ink,
            paper: palette.paper,
            tint: palette.textGradient,
            tintAnchor,
            inversion: tuning.textInversion,
            preserveColor,
          });
    const textInvertFilter =
      textColorMode === "invert" && glyphs.length > 0 && !options.staticMode
        ? new pixi.ColorMatrixFilter()
        : null;
    if (textInvertFilter) {
      textInvertFilter.negative(false);
      textInvertFilter.enabled = false;
    }
    const textFilters = [textFilter, textInvertFilter].filter((filter) => filter !== null);
    if (textFilters.length > 0) {
      textLayer.filters = textFilters;
      postProcessFilters.push(...textFilters);
    }

    const revealDoneTime =
      glyphs.length > 0
        ? Math.max(...glyphs.map((glyph) => glyph.motion.settleTime))
        : shot.startTime;

    shotContainer.pivot.set(width / 2, height / 2);
    shotContainer.position.set(width / 2, height / 2);
    shotContainer.visible = false;
    container.addChild(shotContainer);
    shots.push({
      shot,
      container: shotContainer,
      glyphs,
      baseX: shotContainer.x,
      baseY: shotContainer.y,
      frameX: 0,
      frameY: 0,
      frameScale: 1,
      orientation: 0,
      textLayer,
      textInvertFilter,
      lineFlashBox,
      lineFlashVertical: arrangement === "vertical",
      lineFlashBoxRect: lineGeometry?.rect ?? null,
      lineFlashOrder,
      lineFlashBoxFontSize: lineGeometry?.fontSize ?? 0,
      lineFlashBoxColors: lineGeometry?.colors ?? null,
      invertKeywordAt,
      phraseArt,
      phraseScore,
      glyphAccents,
      kinetic,
      marquee,
      bottomLine,
      revealDoneTime,
    });
    yield;
  }

  container.visible = false;
  return {
    paragraph,
    container,
    shots,
    palette,
    postProcessFilters,
    baseFilters: [],
    transitionBlurFilter: null,
    transitionBlurAttached: false,
    activeShotIndex: -1,
    lastLineAnchor: previousLineAnchor,
  };
}

/** 同步构建单个段落场景 */
export const buildTemperaScene = (
  pixi: PixiModule,
  options: TemperaSceneBuildOptions,
  paragraph: TemperaParagraph,
): TemperaSceneView => {
  const steps = temperaSceneSteps(pixi, options, paragraph);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
};
