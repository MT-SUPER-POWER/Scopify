import type { TemperaGlyphPlacement } from "./wenflashLayout";
import type { TemperaPalette } from "./wenflashPalette";
import type { TemperaDecorFragment, TemperaDecorWatermark } from "./wenflashTypes";
import type { TemperaGlyphMotionInput } from "./wenflashMotion";
import { createWenflashGlowFilter, type WenflashGlowFilter } from "./wenflashGlowFilter";
import {
  wenflashGhostLayers,
  wenflashGlowChance,
  wenflashGlowColorMode,
  wenflashGlowColors,
} from "./wenflashConfig";
import { hashTemperaSeed, temperaHash01 } from "./wenflashRandom";

type PixiModule = typeof import("pixi.js");

export interface TemperaGlyphView {
  rowIndex: number;
  display: import("pixi.js").Text;
  shadow: import("pixi.js").Text | null;
  sungBlur?: {
    filter: import("pixi.js").BlurFilter | null;
    maximum: number;
    create: () => import("pixi.js").BlurFilter;
  };
  glow?: {
    display: import("pixi.js").Text;
    filter: import("pixi.js").BlurFilter | null;
    maximum: number;
    create: () => import("pixi.js").BlurFilter;
    keyword: boolean;
    colors: [string, string, string];
    gradient?: WenflashGlowFilter;
  };
  echoes: import("pixi.js").Text[];
  ghosts: import("pixi.js").Text[];
  motion: TemperaGlyphMotionInput;
  fill: string;
  keyword: string | null;
  /** 文闪镂空专用描边副本，避免篡改基字形填充导致残留 */
  outline?: import("pixi.js").Text;
  posterEcho?: import("pixi.js").Text;
  masked?: boolean;
  maskStep?: number;
  flashPaint?: "solid" | "outline";
  invertPainted?: boolean;
  flashOutlineWidth?: number;
  hollowUntil?: number;
  hollowRolled?: boolean;
  hollowSeen?: boolean;
  /** 落定后触发抽帧放大时锁定镂空至本句结束 */
  hollowLocked?: boolean;
  exitHollow?: boolean;
  flashBox?: import("pixi.js").Graphics;
  flashBoxRect?: { x: number; y: number; width: number; height: number };
  flashBoxColors?: { accent: string; ink: string; paper: string };
  flashBoxSignature?: string;
  baseX: number;
  baseY: number;
  shadowDX: number;
  shadowDY: number;
}

interface TemperaTextViewOptions {
  placements: TemperaGlyphPlacement[];
  palette: TemperaPalette;
  fontFamily: string;
  fontWeight: number;
  shadowEnabled: boolean;
  blurAfterSinging?: boolean;
  echoCount: number;
  textLayer: import("pixi.js").Container;
  echoLayer: import("pixi.js").Container;
  keywordLayer: import("pixi.js").Container;
  glowLayer: import("pixi.js").Container;
  glowAll?: boolean;
  flashBoxLayer?: import("pixi.js").Container;
}

const SHADOW_OFFSET_X = 0.06;
const SHADOW_OFFSET_Y = 0.08;

let flashInkContext: CanvasRenderingContext2D | null | undefined;
const resolveFlashInkRect = (
  pixi: PixiModule,
  char: string,
  style: import("pixi.js").TextStyle,
): { x: number; y: number; width: number; height: number } => {
  const metrics = pixi.CanvasTextMetrics.measureText(char, style);
  const fontProperties = metrics.fontProperties;
  if (flashInkContext === undefined) {
    flashInkContext =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  let inkLeft = 0;
  let inkRight = metrics.width;
  let inkAscent = fontProperties.ascent;
  let inkDescent = fontProperties.descent;
  if (flashInkContext) {
    flashInkContext.font = pixi.fontStringFromTextStyle(style);
    const ink = flashInkContext.measureText(char);
    inkLeft = ink.actualBoundingBoxLeft ?? inkLeft;
    inkRight = ink.actualBoundingBoxRight ?? inkRight;
    inkAscent = ink.actualBoundingBoxAscent ?? inkAscent;
    inkDescent = ink.actualBoundingBoxDescent ?? inkDescent;
  }
  const baseline =
    fontProperties.ascent + Math.max(0, (metrics.lineHeight - fontProperties.fontSize) / 2);
  return {
    x: -metrics.width / 2 - inkLeft,
    y: -metrics.height / 2 + baseline - inkAscent,
    width: Math.max(1, inkLeft + inkRight),
    height: Math.max(1, inkAscent + inkDescent),
  };
};

/**
 * 构建单个分镜的字形、镂空描边、色块与发光视图节点
 * @param pixi - PixiJS 模块引用
 * @param options - 排版落点与各层容器配置
 * @returns 字形视图列表
 */
export const buildTemperaTextViews = (
  pixi: PixiModule,
  options: TemperaTextViewOptions,
): TemperaGlyphView[] => {
  const { Text, TextStyle } = pixi;
  const { palette, fontFamily, fontWeight } = options;
  const views: TemperaGlyphView[] = [];
  const weightToken = String(fontWeight) as import("pixi.js").TextStyleFontWeight;

  options.placements.forEach((placement) => {
    if (placement.char.trim().length === 0) return;
    const baseStyle = {
      fontFamily,
      fontWeight: weightToken,
      fontSize: placement.fontSize,
    };
    const display = new Text({
      text: placement.char,
      style: new TextStyle({
        ...baseStyle,
        fill: placement.color ?? placement.tint ?? palette.ink,
      }),
    });
    display.anchor.set(0.5);
    if (placement.color && options.blurAfterSinging) {
      display.style.fill = 0xffffff;
      display.tint = placement.color;
    }
    display.position.set(placement.x, placement.y);
    display.rotation = placement.rotation;

    const ghosts: import("pixi.js").Text[] = [];
    if (options.glowAll) {
      const count = wenflashGhostLayers();
      for (let index = 0; index < count; index += 1) {
        const ghost = new Text({
          text: placement.char,
          style: new TextStyle({
            ...baseStyle,
            fill: placement.color ?? placement.tint ?? palette.ink,
          }),
        });
        ghost.anchor.set(0.5);
        ghost.rotation = placement.rotation;
        ghost.visible = false;
        options.textLayer.addChildAt(ghost, 0);
        ghosts.push(ghost);
      }
    }

    let flashBox: import("pixi.js").Graphics | undefined;
    let flashBoxRect: TemperaGlyphView["flashBoxRect"];
    let flashBoxColors: TemperaGlyphView["flashBoxColors"];
    if (options.flashBoxLayer) {
      const ink = resolveFlashInkRect(pixi, placement.char, display.style);
      flashBox = new pixi.Graphics();
      flashBox.visible = false;
      options.flashBoxLayer.addChild(flashBox);
      flashBoxRect = ink;
      flashBoxColors = { accent: palette.accent, ink: palette.ink, paper: palette.paper };
    }

    const outline = options.flashBoxLayer
      ? new Text({
          text: placement.char,
          style: new TextStyle({
            ...baseStyle,
            fill: { color: 0xffffff, alpha: 0 },
            stroke: {
              color: placement.color ?? placement.tint ?? palette.ink,
              width: 1,
              join: "round",
            },
          }),
        })
      : undefined;
    if (outline) {
      outline.anchor.set(0.5);
      outline.visible = false;
    }

    let shadow: import("pixi.js").Text | null = null;
    if (options.shadowEnabled) {
      shadow = new Text({
        text: placement.char,
        style: new TextStyle({
          ...baseStyle,
          fill: placement.color ?? placement.tint ?? palette.ink,
        }),
      });
      shadow.anchor.set(0.5);
      shadow.rotation = placement.rotation;
      options.textLayer.addChildAt(shadow, 0);
    }

    const echoes: import("pixi.js").Text[] = [];
    const echoFill =
      placement.color ?? placement.tint ?? (options.glowAll ? palette.ink : palette.tone4);
    for (let index = 0; index < options.echoCount; index += 1) {
      const echo = new Text({
        text: placement.char,
        style: new TextStyle({ ...baseStyle, fill: echoFill }),
      });
      echo.anchor.set(0.5);
      echo.rotation = placement.rotation;
      echo.visible = false;
      options.echoLayer.addChild(echo);
      echoes.push(echo);
    }

    const keyword = placement.color;
    const glowRoll =
      options.glowAll && !keyword
        ? temperaHash01(
            hashTemperaSeed(
              `${placement.lineIndex}:${placement.rowIndex}:${placement.segmentIndex}:${placement.startTime.toFixed(3)}:${placement.char}`,
            ),
            0,
            0,
          )
        : 0;
    const plainGlow = options.glowAll && !keyword && glowRoll < wenflashGlowChance();
    let glow: TemperaGlyphView["glow"];
    if (plainGlow || keyword) {
      const glowColor = keyword ?? placement.tint ?? palette.ink;
      const halo = new Text({
        text: placement.char,
        style: new TextStyle({
          ...baseStyle,
          fill: keyword && !options.glowAll ? "#ffffff" : glowColor,
          stroke: options.blurAfterSinging
            ? { color: glowColor, width: Math.max(1.5, placement.fontSize * 0.05), join: "round" }
            : undefined,
        }),
      });
      halo.anchor.set(0.5);
      halo.rotation = placement.rotation;
      halo.alpha = 0;
      halo.visible = false;
      halo.blendMode = options.glowAll || !options.blurAfterSinging ? "add" : "normal";
      const createGlowFilter = () =>
        new pixi.BlurFilter({ strength: 0, quality: 3, resolution: 1 });
      options.glowLayer.addChild(halo);
      const gradientColors =
        options.glowAll && wenflashGlowColorMode() === "custom"
          ? wenflashGlowColors()
          : ([keyword!, palette.accent, palette.ink] as [string, string, string]);
      const gradient = keyword
        ? createWenflashGlowFilter(pixi, gradientColors, glowColor)
        : undefined;
      glow = {
        display: halo,
        filter: null,
        create: createGlowFilter,
        maximum: Math.min(9, Math.max(3.5, placement.fontSize * 0.05)),
        keyword: !!keyword,
        colors: gradientColors,
        gradient,
      };
    }
    const glyphLayer = placement.color ? options.keywordLayer : options.textLayer;
    glyphLayer.addChild(display);
    if (outline) glyphLayer.addChild(outline);
    views.push({
      rowIndex: placement.rowIndex,
      display,
      outline,
      shadow,
      echoes,
      ghosts,
      glow,
      sungBlur: options.blurAfterSinging
        ? {
            filter: null,
            create: () => new pixi.BlurFilter({ strength: 0, quality: 2, resolution: 1 }),
            maximum: Math.min(7, Math.max(1.5, placement.fontSize * 0.034)),
          }
        : undefined,
      fill: placement.color ?? placement.tint ?? palette.ink,
      keyword: placement.color,
      flashBox,
      flashBoxRect,
      flashBoxColors,
      motion: {
        startTime: placement.startTime,
        settleTime: placement.settleTime,
        endTime: placement.endTime,
        enterX: placement.enterX,
        enterY: placement.enterY,
        enterRotation: placement.enterRotation,
        lineRotation: placement.lineRotation,
        enterScale: placement.enterScale,
        rotation: placement.rotation,
        enterStyle: placement.enterStyle,
        releaseTime: placement.releaseTime,
        trackingX: placement.trackingX,
        trackingY: placement.trackingY,
      },
      baseX: placement.x,
      baseY: placement.y,
      shadowDX: placement.fontSize * SHADOW_OFFSET_X,
      shadowDY: placement.fontSize * SHADOW_OFFSET_Y,
    });
  });

  if (options.glowAll) {
    let lead: TemperaGlyphView | undefined;
    let best = -1;
    for (const glyph of views) {
      if (!/[\p{L}\p{N}]/u.test(glyph.display.text)) continue;
      const score =
        (glyph.keyword ? 2 : 0) + Math.min(1, glyph.motion.endTime - glyph.motion.startTime);
      if (score <= best) continue;
      best = score;
      lead = glyph;
    }
    if (lead) {
      const fontSize = Number(lead.display.style.fontSize);
      const echo = new Text({
        text: lead.display.text,
        style: {
          fontFamily,
          fontWeight: weightToken,
          fontSize,
          fill: { color: 0xffffff, alpha: 0 },
          stroke: { color: lead.fill, width: Math.max(0.75, fontSize * 0.014), join: "round" },
        },
      });
      echo.anchor.set(0.5);
      echo.visible = false;
      options.textLayer.addChildAt(echo, 0);
      lead.posterEcho = echo;
    }
  }
  return views;
};

interface TemperaFragmentViewOptions {
  fragments: TemperaDecorFragment[];
  palette: TemperaPalette;
  fontFamily: string;
  fontWeight: number;
  baseFontSize: number;
  width: number;
  height: number;
  layer: import("pixi.js").Container;
}

/** 稀疏构图边缘的装饰性零散字形 */
export const buildTemperaFragmentViews = (
  pixi: PixiModule,
  options: TemperaFragmentViewOptions,
) => {
  const { Text, TextStyle } = pixi;
  options.fragments.forEach((fragment) => {
    const node = new Text({
      text: fragment.char,
      style: new TextStyle({
        fontFamily: options.fontFamily,
        fontWeight: String(options.fontWeight) as import("pixi.js").TextStyleFontWeight,
        fontSize: Math.max(12, options.baseFontSize * fragment.scale),
        fill: options.palette.ink,
      }),
    });
    node.anchor.set(0.5);
    node.position.set(fragment.x * options.width, fragment.y * options.height);
    node.rotation = fragment.rotation;
    node.alpha = 0.42;
    options.layer.addChild(node);
  });
};

interface TemperaWatermarkOptions {
  watermark: TemperaDecorWatermark;
  palette: TemperaPalette;
  fontFamily: string;
  fontWeight: number;
  baseFontSize: number;
  width: number;
  height: number;
  layer: import("pixi.js").Container;
}

/** 背景底层大号水印词汇 */
export const buildTemperaWatermark = (pixi: PixiModule, options: TemperaWatermarkOptions) => {
  const { watermark } = options;
  if (!watermark.text.trim()) return;
  const node = new pixi.Text({
    text: watermark.text,
    style: new pixi.TextStyle({
      fontFamily: options.fontFamily,
      fontWeight: String(options.fontWeight) as import("pixi.js").TextStyleFontWeight,
      fontSize: Math.max(48, options.baseFontSize * watermark.scale),
      fill: options.palette.tone4,
    }),
  });
  node.anchor.set(0.5);
  node.position.set(watermark.x * options.width, watermark.y * options.height);
  node.rotation = watermark.rotation;
  node.alpha = 0.16;
  options.layer.addChild(node);
};
