import type { Theme } from "@/components/lyrics/folia/src/types";
import { resolveThemeFontStack } from "@/components/lyrics/folia/src/utils/fontStacks";
import { extractCoverColorsFromUrl } from "@/lib/lyrics/zilux/coverColors";
import { drawMessageMotif, lineMotifs } from "@/lib/lyrics/zilux/huayuMessageMotifs";
import { buildHuayuShapeSequence, normalizeHuayuTuning } from "@/lib/lyrics/zilux/huayuTuning";
import type {
  HuayuBubbleStyle,
  HuayuEnter,
  HuayuSceneHandle,
  HuayuSceneOptions,
  HuayuShape,
  HuayuSideMode,
  HuayuTuning,
} from "@/types/lyrics/zilux/huayu";
import type { ZiluxLineTiming, ZiluxSongInput, ZiluxWordTiming } from "@/types/lyrics/zilux/song";

type Site = "left" | "right";
type SkinId = Exclude<HuayuBubbleStyle, "auto">;
type EnterKind = Exclude<HuayuEnter, "auto">;

interface Glyph {
  text: string;
  width: number;
  startMs: number;
  endMs: number;
}

interface LaidRow {
  glyphs: Glyph[];
  width: number;
}

interface BubbleLayout {
  rows: LaidRow[];
  translationRows: LaidRow[];
  width: number;
  height: number;
  bodySize: number;
  bodyLineHeight: number;
  transSize: number;
  transLineHeight: number;
  padX: number;
  padY: number;
  metaH: number;
  quoteText: string;
  quoteH: number;
}

interface Entry {
  index: number;
  site: Site;
  layout: BubbleLayout;
  top: number;
  targetTop: number;
  phase: number;
  retiring: boolean;
  fade: number;
}

interface Palette {
  leftFill: string;
  leftText: string;
  leftMuted: string;
  rightFill: string;
  rightFillEdge: string;
  rightText: string;
  rightMuted: string;
  hotOnLeft: string;
  hotOnRight: string;
  avatarLeft: string;
  avatarLeftText: string;
  avatarRight: string;
  avatarRightText: string;
  tick: string;
  typingFill: string;
  typingDot: string;
  chromeInk: string;
  chromeMuted: string;
  hairline: string;
  surfaceSubtle: string;
  bubbleBorder: string;
  bubbleShadow: string;
  linearBody: string;
  linearHot: string;
  motifInkMix: string;
  darkSurface: boolean;
}

const FADE_TOP_RATIO = 0.14;
const DEFAULT_FONT_STACK = '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
const SKIN_ORDER: SkinId[] = ["jelly", "cream", "ink"];
const ENTER_ORDER: EnterKind[] = ["hop", "stretch", "swing"];
const LINEAR_SHAPES = new Set<HuayuShape>([
  "underline",
  "rail",
  "elbow",
  "orbit",
  "route",
  "brackets",
  "wave",
]);
const BUBBLE_COLORS: Record<SkinId, { left: string; right: string; text: string; hot: string }> = {
  jelly: { left: "#383a40", right: "#1764ce", text: "#f8fbff", hot: "#ffffff" },
  cream: { left: "#f6eee4", right: "#efd2bb", text: "#362b25", hot: "#692f16" },
  ink: { left: "#362e40", right: "#63476e", text: "#fff5ff", hot: "#ffe3fc" },
};
const FALLBACK_COLORS = {
  primaryColor: "#f5f1ea",
  accentColor: "#e6c184",
  secondaryColor: "#8f939b",
};

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);
const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

const clockText = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  const minute = Math.floor(total / 60);
  const second = total % 60;
  return `${minute}:${second < 10 ? "0" : ""}${second}`;
};

const hash32 = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
};

const spread32 = (seed: number): number => {
  let x = seed >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
};

function lyricsTextDigest(lines: readonly ZiluxLineTiming[]): string {
  if (lines.length === 0) return "0";
  let hash = 0x811c9dc5;
  for (const line of lines) {
    const text = `${line.text}\u0000${line.translation}`;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return `${lines.length}:${hash.toString(16)}`;
}

function songSignature(input: ZiluxSongInput | null): string {
  if (!input) return "";
  const first = input.lines[0];
  const last = input.lines[input.lines.length - 1];
  return `${input.trackKey}|${input.coverUrl ?? ""}|${input.durationMs}|${input.lyricOffsetMs ?? 0}|${input.lines.length}|${first?.timeMs ?? 0}|${last?.timeMs ?? 0}|${lyricsTextDigest(input.lines)}`;
}

function siteOf(trackKey: string, index: number, previous: Site | null): Site {
  if (!previous) {
    let seed = 0x9e3779b9 ^ Math.imul(index + 1, 0x85ebca6b);
    for (let i = 0; i < trackKey.length; i += 1) {
      seed ^= trackKey.charCodeAt(i);
      seed = Math.imul(seed, 0x01000193) >>> 0;
    }
    return (seed & 1) === 0 ? "left" : "right";
  }
  let hash = 0x9e3779b9 ^ Math.imul(index + 1, 0x85ebca6b);
  for (let i = 0; i < trackKey.length; i += 1) {
    hash ^= trackKey.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2545f491) >>> 0;
  const flip = (hash >>> 8) % 10 >= 4;
  if (!flip) return previous;
  return previous === "left" ? "right" : "left";
}

function hexToRgb(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const raw = match[1]!;
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return a;
  const channel = (i: number): number => Math.round(lerp(ca[i]!, cb[i]!, t));
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

function parseColor(value: string): [number, number, number, number] | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const raw = hex[1]!;
    const full =
      raw.length === 3
        ? raw
            .split("")
            .map((ch) => ch + ch)
            .join("")
        : raw;
    const num = Number.parseInt(full, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 1];
  }
  const body = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (!body) return null;
  const parts = body[1]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const channel = (raw: string, max: number): number => {
    const parsed = raw.endsWith("%")
      ? (Number.parseFloat(raw) / 100) * max
      : Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return [
    channel(parts[0]!, 255),
    channel(parts[1]!, 255),
    channel(parts[2]!, 255),
    parts[3] ? channel(parts[3], 1) : 1,
  ];
}

function blendColor(from: string, to: string, t: number): string {
  const a = parseColor(from);
  const b = parseColor(to);
  if (!a || !b) return t < 0.5 ? from : to;
  const k = clamp01(t);
  const channel = (i: number): number => Math.round(lerp(a[i]!, b[i]!, k));
  const alpha = Math.round(lerp(a[3], b[3], k) * 1000) / 1000;
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)} / ${alpha})`;
}

function withAlpha(color: string, alpha: number): string {
  const parsed = parseColor(color);
  if (!parsed) return color;
  const value = Math.round(clamp01(alpha) * 1000) / 1000;
  return `rgb(${Math.round(parsed[0])} ${Math.round(parsed[1])} ${Math.round(parsed[2])} / ${value})`;
}

/**
 * Creates the Zilux2 "Huayu" Canvas 2D chat-history lyric stage, driven externally
 * by `useZiluxStageLoop` via `update()` and `isAnimating()`.
 */
export function createHuayuScene(options: HuayuSceneOptions = {}): HuayuSceneHandle {
  const countUnitLabel = options.countUnitLabel ?? "条";
  const defaultTitle = options.defaultTitle ?? "话语";
  const revokedLeftLabel = options.revokedLeftLabel ?? "对方撤回了一条消息";
  const revokedRightLabel = options.revokedRightLabel ?? "你撤回了一条消息";

  let cfg: HuayuTuning = normalizeHuayuTuning(options.tuning);
  let isDaylight = Boolean(options.isDaylight);
  let lyricsFontScale = options.lyricsFontScale ?? 1;
  let staticMode = Boolean(options.staticMode);
  let transparentBackground = Boolean(options.transparentBackground);
  let interactive = !staticMode && !transparentBackground;
  const onWake = options.onWake;

  const root = document.createElement("div");
  root.className = "zl-huayu-stage is-bg-off";

  const canvas = document.createElement("canvas");
  canvas.className = "zl-huayu-canvas";
  root.append(canvas);
  const ctx = canvas.getContext("2d");

  let disposed = false;
  let lastPlaying = false;

  let rawSong: ZiluxSongInput | null = null;
  let song: ZiluxSongInput | null = null;
  let songKey = "";
  let pieceOwner: number[] = [];
  let sides: Site[] = [];
  let sidesMode: HuayuSideMode | "" = "";
  let splitKey = "";
  let theme: Theme | null = null;
  let coverAccent: string | null = null;
  let coverAccentKey = "";

  let viewWidth = 1;
  let viewHeight = 1;
  let dpr = 1;
  let bodySize = 24;
  let padX = 20;
  let padY = 15;
  let gap = 16;
  let sideMargin = 40;
  let contentRight = 1000;
  let gutter = 40;
  let avatarSize = 34;
  let avatarGap = 10;
  let maxTextWidth = 420;
  let baseY = 400;
  let fadeTop = 80;
  let fontFamily = DEFAULT_FONT_STACK;

  let entries: Entry[] = [];
  let lineIndex = -1;
  let typingAlpha = 0;
  let typingSite: Site = "left";
  let layerAlpha = 0;
  let lastFrameAt = 0;
  let wantShowTypingFlag = false;

  let camX = 0;
  let camVX = 0;
  let camScroll = 0;
  let camScrollV = 0;
  let camSnap = true;
  let camClock = 0;
  let camZoom = 0;
  let camZoomV = 0;
  let camFx = 0;
  let camFy = 0;
  let camFxV = 0;
  let camFyV = 0;
  let lastWantX = 0;
  let lastWantScroll = 0;
  let lastZoomWant = 0;
  let lastAnchorX = 0;
  let lastAnchorY = 0;

  let spanKey = "";
  let spanTops: number[] = [0];
  let layoutKey = "";
  const layoutCache = new Map<number, BubbleLayout>();

  let skinId: SkinId = "jelly";
  let shapeSequence: HuayuShape[] = [];
  let sequenceSettings: HuayuTuning | null = null;
  let sequenceSong = "";

  let bgCache: HTMLCanvasElement | null = null;
  let bgCacheKey = "";
  let bgModeApplied: "cover" | "off" | null = null;
  const avatarImages = new Map<string, HTMLImageElement>();

  const reducedMotion =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  const isReducedMotion = () => Boolean(reducedMotion?.matches);

  const isLightSurface = () => (cfg.bgMode === "cover" && !transparentBackground) || isDaylight;

  const syncSurfaceClasses = (): void => {
    const coverOn = cfg.bgMode === "cover" && !transparentBackground;
    const modeClass = coverOn ? "cover" : "off";
    if (bgModeApplied !== modeClass) {
      bgModeApplied = modeClass;
      root.classList.toggle("is-bg-cover", coverOn);
      root.classList.toggle("is-bg-off", !coverOn);
    }
  };

  function buildPalette(source: Theme | null): Palette {
    const light = isLightSurface();
    const themed = source?.accentColor ?? FALLBACK_COLORS.accentColor;
    const accent =
      cfg.bubbleStyle === "auto" && coverAccent
        ? mixHex(coverAccent, light ? "#2b2530" : "#ffffff", light ? 0.12 : 0.08)
        : themed;
    const primary = source?.primaryColor ?? FALLBACK_COLORS.primaryColor;
    const rightFill = accent;
    const deepAccent = mixHex(accent, "#5a3a10", 0.22);

    if (light) {
      const ink = mixHex(primary, "#2b2530", 0.66);
      return {
        leftFill: "rgb(255 255 255 / 0.96)",
        leftText: ink,
        leftMuted: withAlpha(ink, 0.5),
        rightFill,
        rightFillEdge: deepAccent,
        rightText: "#2a1c08",
        rightMuted: "rgb(58 40 14 / 0.66)",
        hotOnLeft: mixHex(accent, ink, 0.45),
        hotOnRight: "#3b2708",
        avatarLeft: ink,
        avatarLeftText: "#fdfaf6",
        avatarRight: accent,
        avatarRightText: "#2a1c08",
        tick: withAlpha(ink, 0.4),
        typingFill: "rgb(255 255 255 / 0.94)",
        typingDot: withAlpha(ink, 0.45),
        chromeInk: "#2b2530",
        chromeMuted: "rgb(43 37 48 / 0.55)",
        hairline: "rgb(43 37 48 / 0.08)",
        surfaceSubtle: "rgb(43 37 48 / 0.055)",
        bubbleBorder: "rgb(43 37 48 / 0.07)",
        bubbleShadow: "rgb(58 44 24 / 0.12)",
        linearBody: "#322e36",
        linearHot: blendColor(rightFill, "#201927", 0.48),
        motifInkMix: "#514654",
        darkSurface: false,
      };
    }

    const lightInk = mixHex(primary, "#f5f1ea", 0.4);
    return {
      leftFill: "rgb(255 255 255 / 0.12)",
      leftText: lightInk,
      leftMuted: withAlpha(lightInk, 0.62),
      rightFill,
      rightFillEdge: deepAccent,
      rightText: "#2a1c08",
      rightMuted: "rgb(58 40 14 / 0.68)",
      hotOnLeft: blendColor(accent, "#ffffff", 0.35),
      hotOnRight: "#3b2708",
      avatarLeft: "rgb(255 255 255 / 0.22)",
      avatarLeftText: "#fdfaf6",
      avatarRight: accent,
      avatarRightText: "#2a1c08",
      tick: withAlpha(lightInk, 0.55),
      typingFill: "rgb(255 255 255 / 0.14)",
      typingDot: withAlpha(lightInk, 0.62),
      chromeInk: lightInk,
      chromeMuted: withAlpha(lightInk, 0.6),
      hairline: "rgb(255 255 255 / 0.12)",
      surfaceSubtle: "rgb(255 255 255 / 0.08)",
      bubbleBorder: "rgb(255 255 255 / 0.12)",
      bubbleShadow: "rgb(0 0 0 / 0.28)",
      linearBody: lightInk,
      linearHot: blendColor(accent, "#ffffff", 0.32),
      motifInkMix: "#e3dce9",
      darkSurface: true,
    };
  }

  let palette: Palette = buildPalette(null);

  const fontOf = (size: number, weight = 600): string => `${weight} ${size}px ${fontFamily}`;

  const metrics = (): void => {
    const chatFont = Math.max(17, Math.min(28, Math.min(viewWidth, viewHeight) * 0.028));
    bodySize = Math.max(12, Math.round(chatFont * cfg.fontScale * lyricsFontScale));
    padX = Math.round(bodySize * 0.73);
    padY = Math.round(bodySize * 0.4);
    gap = Math.round(bodySize * 0.6);
    gutter = Math.max(16, Math.round(viewWidth * 0.04));
    sideMargin = gutter;
    contentRight = viewWidth - gutter;
    avatarSize = cfg.showAvatar ? Math.round(bodySize * 1.78) : 0;
    avatarGap = cfg.showAvatar ? Math.max(14, Math.round(bodySize * 0.92)) : 0;
    maxTextWidth = Math.round(Math.min(viewWidth * cfg.widthRatio, bodySize * 26));
    maxTextWidth = Math.max(
      bodySize,
      Math.min(maxTextWidth, viewWidth - sideMargin - gutter - avatarSize - avatarGap - 2 * padX),
    );
    baseY = Math.round(viewHeight * cfg.baseRatio);
    baseY = Math.min(baseY, viewHeight - Math.round(gap * 2.4));
    if (cfg.chatWindow) baseY = Math.min(baseY, viewHeight - bodySize * 2.6);
    fadeTop = Math.round(viewHeight * FADE_TOP_RATIO);
  };

  const layoutKeyOf = (): string =>
    `${cfg.sideMode}|${cfg.chatWindow}|${cfg.fontScale}|${lyricsFontScale}|${cfg.widthRatio}|${cfg.showAvatar}|${cfg.showTime}|${cfg.showTicks}|${cfg.showTranslation}|${cfg.bubbleStyle}|${cfg.quoteChance}|${viewWidth}x${viewHeight}`;

  const metaHeightOf = (site: Site): number =>
    cfg.showTime || (cfg.showTicks && site === "right") ? Math.round(bodySize * 0.8) : 0;

  const lineStartMs = (line: ZiluxLineTiming): number => line.timeMs + (song?.lyricOffsetMs ?? 0);
  const lineEndMs = (line: ZiluxLineTiming): number =>
    lineStartMs(line) + Math.max(line.durationMs, 1200);

  const glyphsOf = (line: ZiluxLineTiming): Glyph[] => {
    if (!ctx) return [];
    if (line.words.length === 0) {
      const start = line.timeMs;
      const end = start + Math.max(400, line.durationMs);
      return [
        { text: line.text, width: ctx.measureText(line.text).width, startMs: start, endMs: end },
      ];
    }
    const cjkChar = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff01-\uff60]/;
    const glyphs: Glyph[] = [];
    let previousRaw = "";
    for (const word of line.words) {
      if (word.text.length === 0) continue;
      const needSpace =
        word.spaceBefore === true &&
        previousRaw.length > 0 &&
        !cjkChar.test(previousRaw.slice(-1)) &&
        !cjkChar.test(word.text.slice(0, 1));
      previousRaw = word.text;
      if (needSpace) {
        glyphs.push({
          text: " ",
          width: bodySize * 0.26,
          startMs: word.startMs,
          endMs: word.startMs + 1,
        });
      }
      glyphs.push({
        text: word.text,
        width: 0,
        startMs: word.startMs,
        endMs: Math.max(word.endMs, word.startMs + 1),
      });
    }
    return glyphs;
  };

  const splitWideGlyph = (glyph: Glyph, limit: number): Glyph[] => {
    if (!ctx || glyph.width <= limit) return [glyph];
    const chars = Array.from(glyph.text);
    if (chars.length <= 1) return [glyph];
    return chars.map((char) => ({
      text: char,
      width: ctx.measureText(char).width,
      startMs: glyph.startMs,
      endMs: glyph.endMs,
    }));
  };

  const wrapGlyphs = (glyphs: Glyph[], limit: number): LaidRow[] => {
    const rows: LaidRow[] = [];
    let row: Glyph[] = [];
    let width = 0;
    const flush = (): void => {
      if (row.length > 0) rows.push({ glyphs: row, width });
      row = [];
      width = 0;
    };
    for (const raw of glyphs) {
      for (const glyph of splitWideGlyph(raw, limit)) {
        if (row.length === 0) {
          const text = glyph.text.replace(/^\s+/, "");
          if (text.length === 0) continue;
          const trimmed =
            text === glyph.text
              ? glyph
              : { ...glyph, text, width: ctx ? ctx.measureText(text).width : glyph.width };
          row.push(trimmed);
          width = trimmed.width;
          continue;
        }
        if (width + glyph.width > limit) {
          flush();
          const text = glyph.text.replace(/^\s+/, "");
          if (text.length === 0) continue;
          const trimmed =
            text === glyph.text
              ? glyph
              : { ...glyph, text, width: ctx ? ctx.measureText(text).width : glyph.width };
          row.push(trimmed);
          width = trimmed.width;
          continue;
        }
        row.push(glyph);
        width += glyph.width;
      }
    }
    flush();
    return rows;
  };

  const fitQuote = (text: string, size: number, limit: number): string => {
    if (!ctx) return text;
    const saved = ctx.font;
    ctx.font = fontOf(size, 500);
    let out = text;
    if (ctx.measureText(out).width > limit) {
      const chars = Array.from(out);
      while (chars.length > 1 && ctx.measureText(`${chars.join("")}\u2026`).width > limit) {
        chars.pop();
      }
      out = `${chars.join("")}\u2026`;
    }
    ctx.font = saved;
    return out;
  };

  const quoteDraw = (index: number): number =>
    spread32(hash32(`${songKey}|quote`) + Math.imul(index, 0x9e3779b1)) / 4294967296;

  const revokeDraw = (index: number): number =>
    spread32(hash32(`${songKey}|revoke`) + Math.imul(index, 0x85ebca6b)) / 4294967296;

  const revokedProgress = (index: number, lyricMs: number): number => {
    const chance = clamp01(cfg.revokeChance);
    if (index < 0 || chance <= 0) return -1;
    if (revokeDraw(index) >= chance) return -1;
    const line = song?.lines[index];
    if (!line) return -1;
    const next = song?.lines[index + 1];
    const at = next ? lineStartMs(next) : lineEndMs(line);
    const ms = Math.max(80, cfg.revokeMs);
    if (lyricMs < at - ms) return -1;
    return clamp01((lyricMs - at) / ms);
  };

  const quoteSourceOf = (index: number): number => {
    const chance = clamp01(cfg.quoteChance);
    if (index <= 0 || chance <= 0) return -1;
    if (quoteDraw(index) >= chance) return -1;
    if (index > 1 && quoteDraw(index - 1) < chance) return -1;
    const site = sides[index] ?? "left";
    for (let back = index - 1; back >= 0 && back >= index - 3; back -= 1) {
      const source = song?.lines[back];
      if (!source || !source.text.trim()) continue;
      if (sides[back] !== site) return back;
    }
    return -1;
  };

  const layoutOf = (index: number): BubbleLayout => {
    const cached = layoutCache.get(index);
    if (cached) return cached;
    const line = song?.lines[index];
    const empty: BubbleLayout = {
      rows: [],
      translationRows: [],
      width: padX * 2 + bodySize,
      height: padY * 2 + bodySize * 1.4,
      bodySize,
      bodyLineHeight: Math.round(bodySize * 1.28),
      transSize: Math.round(bodySize * 0.82),
      transLineHeight: Math.round(bodySize * 1.05),
      padX,
      padY,
      metaH: 0,
      quoteText: "",
      quoteH: 0,
    };
    if (!ctx || !line) {
      layoutCache.set(index, empty);
      return empty;
    }

    ctx.save();
    ctx.font = fontOf(bodySize);
    const bodyGlyphs = glyphsOf(line).map((glyph) => ({
      ...glyph,
      width: glyph.width > 0 ? glyph.width : ctx.measureText(glyph.text).width,
    }));
    const rows = wrapGlyphs(bodyGlyphs, maxTextWidth);

    const transSize = empty.transSize;
    let translationRows: LaidRow[] = [];
    const translation = line.translation?.trim();
    if (translation && cfg.showTranslation) {
      ctx.font = fontOf(transSize, 500);
      const glyph: Glyph = {
        text: translation,
        width: ctx.measureText(translation).width,
        startMs: 0,
        endMs: 0,
      };
      translationRows = wrapGlyphs([glyph], maxTextWidth);
    }
    ctx.restore();

    const bodyLineHeight = empty.bodyLineHeight;
    const transLineHeight = empty.transLineHeight;
    let width = 0;
    for (const row of rows) width = Math.max(width, row.width);
    for (const row of translationRows) width = Math.max(width, row.width);

    const quoteSize = Math.round(bodySize * 0.78);
    const quoteLineHeight = Math.round(quoteSize * 1.24);
    const quotePadL = bodySize * 0.22;
    const quotePadR = bodySize * 0.3;
    const quoteBar = Math.max(2, bodySize * 0.085);
    const quoteGap = bodySize * 0.32;
    let quoteText = "";
    let quoteH = 0;
    let quoteWidth = 0;
    const quoteIndex = quoteSourceOf(index);
    if (quoteIndex >= 0) {
      const source = song?.lines[quoteIndex]?.text.trim() ?? "";
      if (source.length > 0) {
        const quoteLimit = Math.max(60, maxTextWidth - quotePadL - quoteBar - quoteGap - quotePadR);
        quoteText = fitQuote(source, quoteSize, quoteLimit);
        ctx.save();
        ctx.font = fontOf(quoteSize, 500);
        quoteWidth = ctx.measureText(quoteText).width + quotePadL + quoteBar + quoteGap + quotePadR;
        ctx.restore();
        quoteH = quoteLineHeight + bodySize * 0.86;
      }
    }

    if (quoteWidth > 0) width = Math.max(width, quoteWidth);

    const hasTrans = translationRows.length > 0;
    const metaH = metaHeightOf(sides[index] ?? "left");
    const height =
      padY * 2 +
      quoteH +
      rows.length * bodyLineHeight +
      (hasTrans ? Math.round(bodySize * 0.15) + translationRows.length * transLineHeight : 0) +
      metaH;

    const layout: BubbleLayout = {
      rows,
      translationRows,
      width: Math.max(width + padX * 2, bodySize * 2.4),
      height,
      bodySize,
      bodyLineHeight,
      transSize,
      transLineHeight,
      padX,
      padY,
      metaH,
      quoteText,
      quoteH,
    };
    layoutCache.set(index, layout);
    return layout;
  };

  const canvasTopOf = (index: number): number => {
    const key = layoutKeyOf();
    if (key !== spanKey) {
      spanKey = key;
      spanTops = [0];
    }
    for (let i = spanTops.length - 1; i < index; i += 1) {
      spanTops.push((spanTops[i] ?? 0) + layoutOf(i).height + gap);
    }
    return baseY + (spanTops[index] ?? 0);
  };

  const bubbleX = (layout: BubbleLayout, site: Site): number => {
    if (site === "left") return sideMargin + avatarSize + avatarGap;
    return contentRight - avatarSize - avatarGap - layout.width;
  };

  const avatarX = (site: Site): number =>
    site === "left" ? sideMargin : contentRight - avatarSize;
  const avatarCenterX = (site: Site) => avatarX(site) + avatarSize / 2;
  const avatarCenterY = (top: number) => top + avatarSize / 2 + bodySize * 0.1;

  const coverSkin = () => {
    const accent = coverAccent ?? FALLBACK_COLORS.accentColor;
    return {
      left: mixHex(accent, "#ffffff", 0.88),
      right: mixHex(accent, "#ffffff", 0.3),
      text: "#2a2418",
      hot: mixHex(accent, "#1d1710", 0.46),
    };
  };

  const skinColors = () => (cfg.bubbleStyle === "auto" ? coverSkin() : BUBBLE_COLORS[skinId]);
  const shapeForLine = (index: number): HuayuShape =>
    (cfg.randomShapes && shapeSequence[index]) || cfg.shape;
  const isLinear = (shape: HuayuShape) => lineMotifs.has(shape) || LINEAR_SHAPES.has(shape);
  const bodyColor = (shape: HuayuShape) =>
    isLinear(shape) ? palette.linearBody : skinColors().text;
  const hotColor = (shape: HuayuShape) => (isLinear(shape) ? palette.linearHot : skinColors().hot);
  const mutedColor = (shape: HuayuShape) => withAlpha(bodyColor(shape), 0.68);

  const roundRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    tail: Site,
  ): void => {
    if (!ctx) return;
    const r = Math.min(radius, w / 2, h / 2);
    ctx.save();
    ctx.translate(tail === "left" ? x : x + w, y);
    ctx.scale(tail === "left" ? 1 : -1, 1);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(w, 0, w, h, r);
    ctx.arcTo(w, h, 0, h, r);
    ctx.arcTo(0, h, 0, 0, r);
    const tipY = Math.min(h / 2, Math.max(r * 0.4, avatarCenterY(0)));
    ctx.lineTo(0, Math.min(h - r, tipY + r * 0.55));
    ctx.quadraticCurveTo(0, tipY + r * 0.18, -r * 0.22, tipY);
    ctx.quadraticCurveTo(0, tipY, r * 0.08, tipY - r * 0.24);
    ctx.quadraticCurveTo(r * 0.2, 0, r, 0);
    ctx.closePath();
    ctx.restore();
  };

  const paintChrome = (
    shape: HuayuShape,
    x: number,
    y: number,
    w: number,
    h: number,
    site: Site,
    alpha: number,
  ): void => {
    if (!ctx) return;
    const base = skinColors()[site];
    const unit = Math.min(bodySize, w / 2, h / 2);
    if (
      drawMessageMotif(
        ctx,
        shape,
        x,
        y,
        w,
        h,
        site === "right",
        unit,
        base,
        blendColor(base, palette.motifInkMix, 0.58),
        alpha * cfg.bubbleAlpha,
        avatarGap,
        palette.darkSurface,
      )
    ) {
      return;
    }
    if (isLinear(shape) && shape !== "underline" && shape !== "rail") {
      ctx.save();
      ctx.translate(site === "left" ? x : x + w, y);
      ctx.scale(site === "left" ? 1 : -1, 1);
      ctx.globalAlpha = alpha * cfg.bubbleAlpha;
      ctx.strokeStyle = ctx.fillStyle = blendColor(base, palette.motifInkMix, 0.5);
      ctx.lineWidth = Math.max(1.2, unit * 0.085);
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.beginPath();
      const foot = h - 2;
      const reach = cfg.showAvatar ? Math.max(0, avatarGap - 3) : 0;
      const origin = Math.min(h * 0.5, avatarCenterY(0));
      if (shape === "brackets") {
        for (const [cx, cy, dx, dy] of [
          [1, 1, 1, 1],
          [w - 1, 1, -1, 1],
          [1, h - 1, 1, -1],
          [w - 1, h - 1, -1, -1],
        ]) {
          ctx.moveTo(cx + dx * unit * 0.55, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + dy * unit * 0.45);
        }
      } else if (shape === "wave") {
        const count = Math.max(3, Math.floor(w / 5));
        for (let i = 0; i < count; i += 1) {
          const px = ((i + 0.5) * w) / count;
          ctx.moveTo(px, foot);
          ctx.lineTo(px, foot - unit * (0.08 + 0.22 * Math.sin(i * 0.69) ** 2));
        }
      } else {
        ctx.moveTo(-reach, origin);
        if (shape === "orbit") {
          ctx.bezierCurveTo(-reach * 0.5, origin, -unit * 0.3, foot, unit * 0.6, foot);
          ctx.lineTo(unit * 1.4, foot);
        } else {
          if (shape === "route") ctx.setLineDash([3, 3]);
          ctx.lineTo(-reach * 0.42, origin);
          ctx.lineTo(2, foot);
          ctx.lineTo(shape === "route" ? w - 3 : unit * 1.5, foot);
        }
      }
      ctx.stroke();
      if (shape === "route" || shape === "orbit" || shape === "elbow") {
        const end = shape === "route" ? w - 3 : unit * (shape === "orbit" ? 1.4 : 1.5);
        for (const [px, py] of [
          [-reach, origin],
          [end, foot],
        ]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }
    if (isLinear(shape)) {
      ctx.save();
      ctx.globalAlpha = alpha * cfg.bubbleAlpha;
      const horizontal = shape === "underline";
      const inset = Math.min(bodySize * 0.4, h / 4);
      const startX = site === "left" ? x + 2 : x + w - 2;
      const endX = horizontal ? x + w - (startX - x) : startX;
      const endY = y + h - (horizontal ? 2 : inset);
      ctx.strokeStyle = ctx.fillStyle = blendColor(base, palette.motifInkMix, 0.42);
      ctx.lineWidth = horizontal ? 1.4 : 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, horizontal ? endY : y + inset);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      if (horizontal) {
        ctx.beginPath();
        ctx.arc(startX, endY, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const glaze = ctx.createLinearGradient(x, y, x, y + h);
    const glazeTop = cfg.bubbleStyle === "auto" ? 0.18 : skinId === "cream" ? 0.22 : 0.07;
    glaze.addColorStop(0, blendColor(base, "#ffffff", glazeTop));
    glaze.addColorStop(1, base);
    ctx.beginPath();
    if (
      shape === "ticket" ||
      shape === "receipt" ||
      shape === "ribbon" ||
      shape === "tab" ||
      shape === "stack"
    ) {
      ctx.save();
      ctx.translate(site === "left" ? x : x + w, y);
      ctx.scale(site === "left" ? 1 : -1, 1);
      if (shape === "stack") {
        ctx.globalAlpha = alpha * cfg.bubbleAlpha;
        ctx.fillStyle = blendColor(base, "#70647c", 0.38);
        ctx.fillRect(3, 3, w, h);
        ctx.rect(0, 0, w, h);
      } else {
        ctx.moveTo(0, 0);
        if (shape === "tab") {
          ctx.lineTo(0, -3);
          ctx.lineTo(w * 0.34, -3);
          ctx.lineTo(w * 0.34 + 5, 0);
        }
        ctx.lineTo(w, 0);
        if (shape === "ribbon") ctx.lineTo(w - unit * 0.43, h / 2);
        if (shape === "ticket") {
          ctx.lineTo(w, h / 2 - unit * 0.25);
          ctx.arc(w, h / 2, unit * 0.25, -Math.PI / 2, Math.PI / 2, true);
        }
        ctx.lineTo(w, h);
        if (shape === "receipt") {
          const teeth = Math.max(3, Math.round(w / 8));
          for (let i = teeth; i > 0; i -= 1) {
            ctx.lineTo(((i - 0.5) * w) / teeth, h + 3);
            ctx.lineTo(((i - 1) * w) / teeth, h);
          }
        }
        ctx.lineTo(0, h);
        if (shape === "ticket") {
          ctx.lineTo(0, h / 2 + unit * 0.25);
          ctx.arc(0, h / 2, unit * 0.25, Math.PI / 2, -Math.PI / 2, true);
        }
        ctx.closePath();
      }
      ctx.restore();
    } else if (shape === "pill") {
      ctx.roundRect(x, y, w, h, Math.min(w / 2, h / 2, bodySize * 1.5 * cfg.radius));
    } else if (shape === "card") {
      const cut = Math.min(w / 4, h / 3, bodySize * 0.7);
      const leftCut = site === "right" ? cut : 0;
      const rightCut = cut - leftCut;
      ctx.moveTo(x + leftCut, y);
      ctx.lineTo(x + w - rightCut, y);
      ctx.lineTo(x + w, y + rightCut);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + leftCut);
      ctx.closePath();
    } else {
      roundRect(x, y, w, h, bodySize * 1.05 * cfg.radius, site);
    }

    ctx.save();
    ctx.globalAlpha = alpha * cfg.bubbleAlpha;
    ctx.shadowColor = palette.bubbleShadow;
    ctx.shadowOffsetY = 3;
    ctx.shadowBlur = 10;
    ctx.fillStyle = glaze;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = palette.bubbleBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (shape === "ticket") {
      const seamX = site === "left" ? x + w - unit * 0.42 : x + unit * 0.42;
      ctx.beginPath();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = withAlpha(bodyColor(shape), 0.35);
      ctx.moveTo(seamX, y + 2);
      ctx.lineTo(seamX, y + h - 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawGlyphRow = (
    shape: HuayuShape,
    row: LaidRow,
    x: number,
    y: number,
    lyricMs: number,
    alpha: number,
  ): void => {
    if (!ctx) return;
    const unlit = cfg.unlitOpacity;
    const body = bodyColor(shape);
    const hot = hotColor(shape);
    let cursor = x;
    for (const glyph of row.glyphs) {
      const span = Math.max(60, glyph.endMs - glyph.startMs);
      const litRamp = Math.min(150, Math.max(60, span * 0.55));
      const doneRamp = Math.min(260, Math.max(110, span * 0.85));
      const lit = clamp01((lyricMs - glyph.startMs) / litRamp);
      const done = clamp01((lyricMs - glyph.endMs) / doneRamp);
      const heat = lit * (1 - done);
      const level = Math.max(lit, done);
      if (heat > 0.004) {
        const cx = cursor + glyph.width / 2;
        const lift = heat * bodySize * 0.07;
        const pop = 1 + heat * 0.04;
        ctx.save();
        ctx.translate(cx, y - lift);
        ctx.scale(pop, pop);
        ctx.translate(-cx, -y);
        ctx.fillStyle = blendColor(body, hot, heat);
        ctx.globalAlpha = alpha * lerp(unlit, 1, level);
        ctx.shadowColor = hot;
        ctx.shadowBlur = heat * bodySize * 0.62 * cfg.glow;
        ctx.fillText(glyph.text, cursor, y);
        ctx.restore();
      } else {
        ctx.fillStyle = body;
        ctx.globalAlpha = alpha * lerp(unlit, 1, level);
        ctx.shadowBlur = 0;
        ctx.fillText(glyph.text, cursor, y);
      }
      cursor += glyph.width;
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = alpha;
  };

  const paintQuote = (
    shape: HuayuShape,
    x: number,
    top: number,
    layout: BubbleLayout,
    alpha: number,
  ): void => {
    if (!ctx || !layout.quoteText) return;
    const boxH = layout.quoteH - bodySize * 0.34;
    const qx = x + layout.padX;
    const qw = layout.width - layout.padX * 2;
    const qy = top + layout.padY + bodySize * 0.2;
    if (qw <= bodySize * 1.6 || boxH <= bodySize * 0.5) return;
    const padL = bodySize * 0.22;
    const barW = Math.max(2, bodySize * 0.085);
    const quoteGap = bodySize * 0.32;
    ctx.save();
    ctx.globalAlpha = alpha * 0.94;
    ctx.beginPath();
    ctx.roundRect(qx, qy, qw, boxH, Math.min(bodySize * 0.4, boxH / 2));
    ctx.fillStyle = withAlpha(bodyColor(shape), 0.06);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(qx + padL, qy + boxH * 0.24, barW, boxH * 0.52, barW / 2);
    ctx.fillStyle = withAlpha(theme?.accentColor ?? FALLBACK_COLORS.accentColor, 0.65);
    ctx.fill();
    ctx.font = fontOf(Math.round(bodySize * 0.78), 500);
    ctx.fillStyle = mutedColor(shape);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(layout.quoteText, qx + padL + barW + quoteGap, qy + boxH / 2);
    ctx.restore();
    ctx.font = fontOf(bodySize);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
  };

  interface Motion {
    dx: number;
    dy: number;
    sx: number;
    sy: number;
    rot: number;
  }

  const paintBubble = (
    shape: HuayuShape,
    line: ZiluxLineTiming,
    layout: BubbleLayout,
    site: Site,
    top: number,
    lyricMs: number,
    alpha: number,
    motion: Motion,
    sent: boolean,
  ): void => {
    if (!ctx || alpha <= 0.004) return;
    const x = bubbleX(layout, site);
    const centerX = avatarCenterX(site);
    const centerY = avatarCenterY(top);
    const tilt = cfg.tilt * (site === "left" ? -1 : 1) * 0.016;

    ctx.save();
    ctx.translate(centerX + motion.dx, centerY + motion.dy);
    const rot = motion.rot + tilt;
    if (rot !== 0) ctx.rotate(rot);
    ctx.scale(Math.max(0, motion.sx), Math.max(0, motion.sy));
    ctx.translate(-centerX, -centerY);
    ctx.globalAlpha = alpha;

    paintChrome(shape, x, top, layout.width, layout.height, site, alpha);
    if (layout.quoteH > 0) paintQuote(shape, x, top, layout, alpha);

    const textX = x + layout.padX;
    let cursorY = top + layout.padY + layout.quoteH + layout.bodyLineHeight / 2;
    ctx.font = fontOf(bodySize);
    ctx.textAlign = "left";
    for (const row of layout.rows) {
      drawGlyphRow(shape, row, textX, cursorY, lyricMs, alpha);
      cursorY += layout.bodyLineHeight;
    }

    if (cfg.showTranslation && layout.translationRows.length > 0) {
      cursorY +=
        Math.round(bodySize * 0.15) - layout.bodyLineHeight / 2 + layout.transLineHeight / 2;
      ctx.font = fontOf(layout.transSize, 500);
      ctx.fillStyle = mutedColor(shape);
      for (const row of layout.translationRows) {
        ctx.globalAlpha = alpha * 0.72;
        ctx.fillText(row.glyphs.map((glyph) => glyph.text).join(""), textX, cursorY);
        cursorY += layout.transLineHeight;
      }
      ctx.font = fontOf(bodySize);
      ctx.globalAlpha = alpha;
    }

    const contentH = layout.height - layout.padY * 2 - layout.metaH;
    const metaY = top + layout.padY + contentH + layout.metaH * 0.5;
    const metaFont = fontOf(Math.round(bodySize * 0.66), 500);
    const metaEdge = x + layout.width - layout.padX * 0.55;
    const step = bodySize * 0.3;
    const tickW = step * 2;
    const wantsTicks = layout.metaH > 0 && cfg.showTicks && sent && site === "right";
    const tickP = wantsTicks ? clamp01((lyricMs - lineEndMs(line)) / 260) : 0;
    const tickEase = tickP <= 0 ? 0 : 1 - Math.pow(1 - tickP, 3);
    const metaRight = metaEdge - tickW * clamp01(tickEase * 1.6);
    if (wantsTicks && tickEase > 0.001) {
      ctx.strokeStyle = mutedColor(shape);
      ctx.lineWidth = Math.max(1.2, bodySize * 0.075);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < 2; i += 1) {
        const local = clamp01((tickEase - i * 0.3) / 0.7);
        if (local <= 0.001) continue;
        const bx = metaEdge - step * 0.55 - i * step * 0.95;
        const pop = 0.55 + 0.45 * local + Math.sin(Math.PI * local) * 0.16;
        ctx.save();
        ctx.translate(bx, metaY);
        ctx.scale(pop, pop);
        ctx.translate(-bx, -metaY);
        ctx.globalAlpha = alpha * 0.9 * Math.min(1, local * 2.4);
        ctx.beginPath();
        ctx.moveTo(bx - step * 0.62, metaY);
        ctx.lineTo(bx - step * 0.2, metaY + step * 0.4);
        ctx.lineTo(bx + step * 0.55, metaY - step * 0.44);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = alpha;
    }
    if (layout.metaH > 0 && cfg.showTime) {
      ctx.font = metaFont;
      ctx.fillStyle = mutedColor(shape);
      ctx.globalAlpha = alpha * 0.72;
      ctx.textAlign = "right";
      ctx.fillText(clockText(line.timeMs + (song?.lyricOffsetMs ?? 0)), metaRight, metaY);
      ctx.textAlign = "left";
      ctx.font = fontOf(bodySize);
      ctx.globalAlpha = alpha;
    }

    ctx.restore();
  };

  const paintRevokeChip = (
    site: Site,
    top: number,
    layout: BubbleLayout,
    alpha: number,
    progress: number,
  ): void => {
    if (!ctx) return;
    const size = Math.round(bodySize * 0.78);
    const text = site === "right" ? revokedRightLabel : revokedLeftLabel;
    ctx.save();
    ctx.font = fontOf(size, 500);
    const textW = ctx.measureText(text).width;
    const padW = size * 0.78;
    const pillW = textW + padW * 2;
    const pillH = size * 1.92;
    const columnCenter = (sideMargin + contentRight) / 2;
    const x = columnCenter - pillW / 2;
    const y = top + layout.height / 2 - pillH / 2;
    const ease = easeOutCubic(clamp01((progress - 0.45) / 0.55));
    ctx.globalAlpha = alpha * ease;
    if (ease <= 0.004) {
      ctx.restore();
      return;
    }
    ctx.fillStyle = palette.surfaceSubtle;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = palette.leftMuted;
    ctx.textAlign = "center";
    ctx.fillText(text, x + pillW / 2, y + pillH / 2 + size * 0.02);
    ctx.textAlign = "left";
    ctx.restore();
  };

  const avatarImageOf = (src: string): HTMLImageElement | null => {
    if (!src) return null;
    const hit = avatarImages.get(src);
    if (hit) {
      avatarImages.delete(src);
      avatarImages.set(src, hit);
      return hit.complete && hit.naturalWidth > 0 ? hit : null;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.onload = () => {
      if (!disposed) onWake?.();
    };
    image.src = src;
    avatarImages.set(src, image);
    while (avatarImages.size > 20) {
      const oldest = avatarImages.keys().next().value;
      if (!oldest || oldest === src) break;
      avatarImages.delete(oldest);
    }
    return null;
  };

  const buildBackdrop = (image: HTMLImageElement, key: string): void => {
    const w = Math.max(2, Math.round(viewWidth / 3));
    const h = Math.max(2, Math.round(viewHeight / 3));
    const buffer = document.createElement("canvas");
    buffer.width = w;
    buffer.height = h;
    const paint = buffer.getContext("2d");
    if (!paint) return;
    const naturalW = Math.max(1, image.naturalWidth);
    const naturalH = Math.max(1, image.naturalHeight);
    const scale = Math.max(w / naturalW, h / naturalH) * 1.18;
    const dw = naturalW * scale;
    const dh = naturalH * scale;
    paint.filter = "blur(7px) saturate(1.06)";
    paint.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh);
    paint.filter = "none";
    const veil = paint.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, "rgb(248 246 243 / 0.84)");
    veil.addColorStop(0.55, "rgb(247 245 242 / 0.92)");
    veil.addColorStop(1, "rgb(244 241 237 / 0.88)");
    paint.fillStyle = veil;
    paint.fillRect(0, 0, w, h);
    bgCache = buffer;
    bgCacheKey = key;
  };

  const paintBackdrop = (): void => {
    if (!ctx) return;
    syncSurfaceClasses();
    if (cfg.bgMode === "off" || transparentBackground) return;
    const src = song?.coverUrl ?? "";
    const image = src ? avatarImageOf(src) : null;
    if (!image) return;
    const key = `${src}|${Math.round(viewWidth)}|${Math.round(viewHeight)}|${dpr}`;
    if (!bgCache || bgCacheKey !== key) buildBackdrop(image, key);
    if (bgCache) ctx.drawImage(bgCache, 0, 0, viewWidth, viewHeight);
  };

  const paintAvatar = (site: Site, top: number, alpha: number): void => {
    if (!ctx || !cfg.showAvatar || avatarSize <= 0) return;
    const r = avatarSize / 2;
    const cx = avatarCenterX(site);
    const cy = avatarCenterY(top);

    const shapePath = (): void => {
      ctx.beginPath();
      if (cfg.avatarShape === "squircle") {
        ctx.roundRect(cx - r, cy - r, avatarSize, avatarSize, avatarSize * 0.3);
      } else {
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
    };

    ctx.save();
    ctx.globalAlpha = alpha;

    const custom = site === "left" ? cfg.avatarLeftImage : cfg.avatarRightImage;
    const src = custom || (site === "left" ? (song?.coverUrl ?? "") : "");
    const picture = avatarImageOf(src);
    if (picture) {
      ctx.save();
      shapePath();
      ctx.clip();
      const ratio = Math.max(
        avatarSize / Math.max(1, picture.naturalWidth),
        avatarSize / Math.max(1, picture.naturalHeight),
      );
      const dw = picture.naturalWidth * ratio;
      const dh = picture.naturalHeight * ratio;
      ctx.drawImage(picture, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
    } else {
      shapePath();
      if (site === "right") {
        const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
        grad.addColorStop(0, palette.rightFill);
        grad.addColorStop(1, palette.rightFillEdge);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = palette.avatarLeft;
      }
      ctx.fill();
    }

    shapePath();
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!picture) {
      const text = site === "left" ? cfg.avatarLeftText : cfg.avatarRightText;
      const glyphSize = Math.round(avatarSize * (Array.from(text).length > 1 ? 0.34 : 0.5));
      ctx.fillStyle = site === "left" ? palette.avatarLeftText : palette.avatarRightText;
      ctx.font = fontOf(glyphSize, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cx, cy + 0.5);
    }
    ctx.restore();
    ctx.textAlign = "left";
  };

  const paintTyping = (site: Site, alpha: number, now: number): void => {
    if (!ctx || alpha <= 0.004) return;
    const padXTyping = bodySize * 0.86;
    const padYTyping = bodySize * 0.72;
    const dotR = bodySize * 0.15;
    const step = bodySize * 0.42;
    const width = padXTyping * 2 + step * 2;
    const height = padYTyping * 2 + dotR * 2 + bodySize * 0.5;
    const top = Math.min(baseY + gap, viewHeight - height - Math.round(bodySize * 0.5));
    const x =
      site === "left"
        ? sideMargin + avatarSize + avatarGap
        : contentRight - avatarSize - avatarGap - width;

    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(x, top, width, height, Math.round(bodySize * 0.9), site);
    ctx.fillStyle = palette.typingFill;
    ctx.fill();
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = palette.typingDot;
    const baseDotY = top + height / 2;
    for (let i = 0; i < 3; i += 1) {
      const phase = (now / 420 + i * 0.34) % 1;
      const lift = Math.sin(phase * Math.PI * 2) * bodySize * 0.12;
      const dotAlpha = 0.45 + 0.55 * Math.max(0, Math.sin(phase * Math.PI));
      ctx.globalAlpha = alpha * dotAlpha;
      ctx.beginPath();
      ctx.arc(x + padXTyping + dotR + i * step, baseDotY + lift, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const enterKindOf = (index: number, cfgEnter: HuayuEnter): EnterKind => {
    if (cfgEnter !== "auto") return cfgEnter;
    return ENTER_ORDER[hash32(`${songKey}|enter|${index}`) % ENTER_ORDER.length] ?? "hop";
  };

  const settleResponse = (p: number, w: number): number => Math.exp(-w * p) * (1 + w * p);

  const ringResponse = (p: number, w: number, zeta: number): number => {
    if (zeta >= 0.999) return settleResponse(p, w);
    const wd = w * Math.sqrt(1 - zeta * zeta);
    return Math.exp(-zeta * w * p) * (Math.cos(wd * p) + ((zeta * w) / wd) * Math.sin(wd * p));
  };

  const scaleResponse = (p: number, from: number, w: number, zeta: number): number =>
    1 - (1 - from) * ringResponse(p, w, zeta);

  const motionOf = (site: Site, phase: number, kind: EnterKind): Motion => {
    const p = isReducedMotion() || staticMode ? 1 : clamp01(phase);
    const dir = site === "left" ? -1 : 1;
    const enterElastic = Math.max(0, Math.min(2, cfg.enterElastic));
    const bounce = Math.max(0, Math.min(2, cfg.elasticity));

    const speed = 8.5 + enterElastic * 3.4;
    const approach = isReducedMotion() || staticMode ? 0 : settleResponse(p, speed);
    const travel = approach * (0.42 + Math.min(2.2, Math.max(0, cfg.overshoot)) * 0.15);

    const zeta = Math.max(0.18, Math.min(0.99, 0.95 - bounce * 0.53));
    const depth = Math.max(0, Math.min(0.5, cfg.popDepth)) + (enterElastic - 1) * 0.03;
    const from = Math.max(0.4, Math.min(0.98, 1 - depth - (kind === "stretch" ? 0.04 : 0)));
    const scaleW = 12 + enterElastic * 3;
    const grow = isReducedMotion() || staticMode ? 1 : scaleResponse(p, from, scaleW, zeta);

    const rotAmp =
      ((Math.max(0, Math.min(12, cfg.swayAngle)) * Math.PI) / 180) * (kind === "swing" ? 1.6 : 1);
    const rotW = (16 + enterElastic * 4) * Math.max(0.4, Math.min(2.2, cfg.swaySpeed));
    const rotZeta = Math.max(0.22, Math.min(0.62, zeta * 0.8));
    const sway = Math.exp(-rotZeta * rotW * p) * Math.sin(rotW * p);
    const tilt = isReducedMotion() || staticMode ? 0 : sway;

    const lateral = kind === "stretch" ? 1 : kind === "swing" ? 0.5 : 0.34;
    const vertical = kind === "hop" ? 1 : kind === "swing" ? 0.5 : 0.3;
    const squash = kind === "hop" ? approach * 0.06 : kind === "stretch" ? approach * 0.1 : 0;
    return {
      dx: -dir * bodySize * cfg.enterDrift * travel * lateral,
      dy: -bodySize * cfg.enterRise * travel * vertical,
      sx: grow * (1 + squash),
      sy: grow * (1 - squash * 0.7),
      rot: dir * rotAmp * tilt,
    };
  };

  const activeIndexAt = (songMs: number): number => {
    const lines = song?.lines ?? [];
    let index = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (songMs + 1e-6 >= (lines[i]?.timeMs ?? 0) + (song?.lyricOffsetMs ?? 0)) index = i;
      else break;
    }
    return index;
  };

  const splitDraw = (trackKey: string, index: number): number =>
    spread32(hash32(`${trackKey}|split`) + Math.imul(index, 0x9e3779b1)) / 4294967296;

  const splitKeyOf = (): string =>
    `${cfg.splitWords}|${Math.round(cfg.splitChars)}|${Math.round(cfg.splitChance * 100)}`;

  const splitSong = (input: ZiluxSongInput | null): ZiluxSongInput | null => {
    pieceOwner = [];
    if (!input) return null;
    if (!cfg.splitWords) {
      pieceOwner = input.lines.map((_, index) => index);
      return input;
    }
    const limit = Math.max(4, Math.round(cfg.splitChars));
    const offset = input.lyricOffsetMs ?? 0;
    const lines: ZiluxLineTiming[] = [];
    input.lines.forEach((line, lineIndex) => {
      const chars = Array.from(line.text).filter((char) => !/\s/.test(char)).length;
      const drawn = splitDraw(input.trackKey ?? "", lineIndex) < clamp01(cfg.splitChance);
      if (line.words.length < 2 || chars <= limit || !drawn) {
        lines.push(line);
        pieceOwner.push(lineIndex);
        return;
      }
      let bucket: ZiluxWordTiming[] = [];
      let count = 0;
      let firstPiece = true;
      const flush = (): void => {
        if (bucket.length === 0) return;
        const head = bucket[0]!;
        const tail = bucket[bucket.length - 1]!;
        lines.push({
          timeMs: Math.max(0, head.startMs - offset),
          durationMs: Math.max(600, tail.endMs - head.startMs),
          text: bucket
            .map((word) => (word.spaceBefore ? " " : "") + word.text)
            .join("")
            .trim(),
          translation: firstPiece ? line.translation : "",
          words: bucket,
        });
        pieceOwner.push(lineIndex);
        firstPiece = false;
        bucket = [];
        count = 0;
      };
      for (const word of line.words) {
        const size = Math.max(1, Array.from(word.text).length);
        if (count > 0 && count + size > limit) flush();
        bucket.push(word);
        count += size;
      }
      flush();
    });
    return { ...input, lines };
  };

  const buildSides = (input: ZiluxSongInput | null): Site[] => {
    const key = input?.trackKey ?? "";
    const mode = cfg.sideMode;
    const result: Site[] = [];
    let previous: Site | null = null;
    let altSlot = 0;
    for (let i = 0; i < (input?.lines.length ?? 0); i += 1) {
      const owner = pieceOwner[i] ?? i;
      const previousOwner = i > 0 ? (pieceOwner[i - 1] ?? i - 1) : -1;
      const sameAsPrevious = previous !== null && owner === previousOwner;
      let side: Site;
      if (mode === "left") side = "left";
      else if (mode === "right") side = "right";
      else if (sameAsPrevious && previous !== null) side = previous;
      else if (mode === "alternate") side = altSlot % 2 === 0 ? "left" : "right";
      else side = siteOf(key, i, previous);
      result.push(side);
      previous = side;
      if (!sameAsPrevious) altSlot += 1;
    }
    sidesMode = mode;
    return result;
  };

  const resetStream = (): void => {
    entries = [];
    lineIndex = -1;
    typingAlpha = 0;
    layerAlpha = staticMode ? 1 : 0;
    camSnap = true;
  };

  const syncEntries = (index: number): void => {
    const visible = Math.max(1, Math.round(cfg.visibleCount));
    const mine: number[] = [];
    if (index >= 0) {
      for (let i = index; i >= 0 && mine.length < visible; i -= 1) mine.push(i);
      mine.reverse();
    }
    const wanted = new Set(mine);
    const kept = new Map<number, Entry>();
    const next: Entry[] = [];
    for (const entry of entries) {
      if (wanted.has(entry.index)) {
        kept.set(entry.index, entry);
      } else if (!staticMode && entry.phase > 0.01) {
        entry.retiring = true;
        next.push(entry);
      }
    }
    const newest = mine[mine.length - 1];
    for (const i of mine) {
      const site = sides[i] ?? "left";
      const existing = kept.get(i);
      if (existing) {
        existing.retiring = false;
        existing.site = site;
        existing.layout = layoutOf(i);
        if (staticMode) existing.phase = 1;
        next.push(existing);
        continue;
      }
      const isNewest = i === newest;
      const layout = layoutOf(i);
      next.push({
        index: i,
        site,
        layout,
        top: baseY - layout.height,
        targetTop: baseY - layout.height,
        phase: staticMode || !isNewest ? 1 : 0,
        retiring: false,
        fade: 1,
      });
    }
    next.sort((a, b) => a.index - b.index);
    entries = next;

    for (const entry of entries) {
      if (entry.retiring) continue;
      const top = canvasTopOf(entry.index);
      entry.targetTop = top;
      entry.top = top;
    }
  };

  const camFocus = (line: number): { x: number; y: number } => {
    let target = entries[entries.length - 1];
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (entry && !entry.retiring && entry.index === line) {
        target = entry;
        break;
      }
    }
    if (!target) return { x: viewWidth * 0.5, y: baseY };
    const layout = target.layout;
    return {
      x: bubbleX(layout, target.site) + layout.width * 0.5,
      y: target.top + layout.height * 0.5,
    };
  };

  const fitText = (text: string, limit: number): string => {
    if (!ctx || limit <= 0) return "";
    if (ctx.measureText(text).width <= limit) return text;
    const chars = Array.from(text);
    let out = "";
    for (const ch of chars) {
      if (ctx.measureText(`${out}${ch}…`).width > limit) break;
      out += ch;
    }
    return out ? `${out}…` : "";
  };

  function drawWindow(c: CanvasRenderingContext2D, index: number, time: number): void {
    const divider = interactive ? Math.max(56, bodySize * 2.8) : Math.max(36, bodySize * 2.8);
    const centerY = divider / 2;
    const accent = theme?.accentColor || FALLBACK_COLORS.accentColor;
    const headerLeft = interactive ? Math.max(sideMargin, 88) : sideMargin;
    const rightSafeInset = interactive ? Math.max(gutter, 160) : gutter;
    const countText = `${Math.max(0, index + 1)} / ${song?.lines.length ?? 0} ${countUnitLabel}`;
    const countFont = fontOf(Math.max(10, bodySize * 0.58), 500);
    c.font = countFont;
    const countWidth = c.measureText(countText).width;
    const titleX = headerLeft + bodySize * 0.65;
    const countGap = Math.max(10, bodySize * 0.68);
    const maxTitleWidth = Math.max(48, viewWidth - rightSafeInset - titleX - countGap - countWidth);

    c.fillStyle = accent;
    c.beginPath();
    c.arc(headerLeft, centerY, bodySize * 0.2, 0, Math.PI * 2);
    c.fill();

    c.textAlign = "left";
    c.font = fontOf(Math.max(11, bodySize * 0.78));
    const titleText = fitText(song?.title || defaultTitle, maxTitleWidth);
    const titleWidth = c.measureText(titleText).width;
    c.fillStyle = palette.chromeInk;
    c.fillText(titleText, titleX, centerY);

    c.fillStyle = palette.chromeMuted;
    c.font = countFont;
    c.fillText(countText, titleX + titleWidth + countGap, centerY);

    c.fillStyle = accent;
    c.fillRect(0, divider - 2, viewWidth * clamp01(time / Math.max(1, song?.durationMs || 1)), 2);
    c.beginPath();
    c.rect(0, divider, viewWidth, Math.max(0, viewHeight - divider));
    c.clip();
  }

  const resize = (): void => {
    viewWidth = Math.max(1, Math.round(root.clientWidth || window.innerWidth));
    viewHeight = Math.max(1, Math.round(root.clientHeight || window.innerHeight));
    dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);
    canvas.style.width = `${viewWidth}px`;
    canvas.style.height = `${viewHeight}px`;
    metrics();
    layoutKey = layoutKeyOf();
    layoutCache.clear();
    for (const entry of entries) entry.layout = layoutOf(entry.index);
  };

  const sizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    resize();
    onWake?.();
  });
  sizeObserver.observe(root);

  function loadCoverAccent(input: ZiluxSongInput | null, key: string): void {
    coverAccentKey = key;
    const url = input?.coverUrl ?? null;
    if (!url) {
      if (coverAccent) {
        coverAccent = null;
        palette = buildPalette(theme);
      }
      return;
    }
    void extractCoverColorsFromUrl(url).then((colors) => {
      if (disposed || coverAccentKey !== key) return;
      const next = colors?.dominant ?? null;
      if (next === coverAccent) return;
      coverAccent = next;
      palette = buildPalette(theme);
      onWake?.();
    });
  }

  function renderFrame(positionMs: number, playing: boolean): void {
    if (disposed || !ctx) return;
    lastPlaying = playing;
    const now = performance.now();
    const dt = staticMode
      ? 1 / 60
      : lastFrameAt > 0
        ? Math.min(0.1, Math.max(0, (now - lastFrameAt) / 1000))
        : 1 / 60;
    lastFrameAt = now;
    const songMs = Number.isFinite(positionMs) ? Math.max(0, positionMs) : 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewWidth, viewHeight);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.globalAlpha = 1;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = fontOf(bodySize);

    paintBackdrop();

    if (cfg.randomShapes && (cfg !== sequenceSettings || songKey !== sequenceSong)) {
      sequenceSettings = cfg;
      sequenceSong = songKey;
      let seed = hash32(song?.trackKey ?? "");
      shapeSequence = buildHuayuShapeSequence(cfg, song?.lines.length ?? 0, () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 0x100000000;
      });
    }
    skinId =
      cfg.bubbleStyle === "auto"
        ? SKIN_ORDER[hash32(`${songKey}|skin`) % SKIN_ORDER.length]!
        : cfg.bubbleStyle;

    metrics();
    if (splitKeyOf() !== splitKey) {
      splitKey = splitKeyOf();
      song = splitSong(rawSong);
      sides = buildSides(song);
      layoutCache.clear();
      resetStream();
    }
    if (sidesMode !== cfg.sideMode) sides = buildSides(song);
    const stamp = layoutKeyOf();
    if (stamp !== layoutKey) {
      layoutKey = stamp;
      layoutCache.clear();
      for (const entry of entries) entry.layout = layoutOf(entry.index);
    }

    const lines = song?.lines ?? [];
    const index = activeIndexAt(songMs);
    if (index !== lineIndex) {
      const jump = lineIndex >= 0 && (index < lineIndex || index - lineIndex > 3);
      lineIndex = index;
      if (jump || staticMode) {
        entries = [];
        layerAlpha = staticMode ? 1 : 0;
        camX = 0;
        camVX = 0;
        camSnap = true;
      }
    }

    if (staticMode) {
      layerAlpha = 1;
    } else {
      layerAlpha += (1 - layerAlpha) * (1 - Math.exp(-dt * 9));
      if (layerAlpha > 0.998) layerAlpha = 1;
    }

    syncEntries(index);

    ctx.save();
    if (cfg.chatWindow) drawWindow(ctx, index, songMs);

    const camStrength = isReducedMotion() || staticMode ? 0 : clamp01(cfg.cameraStrength);
    const zoomWant = isReducedMotion() || staticMode ? 0 : clamp01(cfg.cameraZoom);
    camClock += playing ? dt : 0;
    const anchor = camFocus(index);
    const spanX = viewWidth * 0.085;
    const wantX =
      Math.max(-spanX, Math.min(spanX, (viewWidth * 0.5 - anchor.x) * 0.16)) * camStrength;

    const tail = entries[entries.length - 1];
    const tailBottom = tail ? tail.top + tail.layout.height : Number.NEGATIVE_INFINITY;
    const wantScroll = Number.isFinite(tailBottom) ? baseY - tailBottom : 0;

    lastWantX = wantX;
    lastWantScroll = wantScroll;
    lastZoomWant = zoomWant;
    lastAnchorX = anchor.x;
    lastAnchorY = anchor.y;

    const springK = 0.65 + Math.max(4, cfg.riseSpeed) * 0.35;
    const springC = 2 * Math.sqrt(springK) * 0.96;
    const springKv = Math.max(110, springK * 13);
    const springCv = 2 * Math.sqrt(springKv) * 1.02;
    const camStep = Math.min(1 / 30, Math.max(0, dt));
    camVX += (springK * (wantX - camX) - springC * camVX) * camStep;
    camX += camVX * camStep;

    const camEase = Math.max(0.15, cfg.cameraZoomSpeed);
    const camEase2 = camEase * camEase;
    const focusK = Math.max(1.9, springK * 0.62) * camEase2;
    const focusC = 2 * Math.sqrt(focusK) * 0.95;
    camFxV += (focusK * (anchor.x - camFx) - focusC * camFxV) * camStep;
    camFyV += (focusK * (anchor.y - camFy) - focusC * camFyV) * camStep;
    camFx += camFxV * camStep;
    camFy += camFyV * camStep;

    const zoomK = Math.max(1.7, springK * 0.5) * camEase2;
    const zoomC = 2 * Math.sqrt(zoomK) * 0.92;
    camZoomV += (zoomK * (zoomWant - camZoom) - zoomC * camZoomV) * camStep;
    camZoom += camZoomV * camStep;

    if (camSnap || staticMode) {
      camSnap = false;
      camX = wantX;
      camVX = 0;
      camScroll = wantScroll;
      camScrollV = 0;
      camFx = anchor.x;
      camFy = anchor.y;
      camFxV = 0;
      camFyV = 0;
      camZoom = zoomWant;
      camZoomV = 0;
    } else {
      camScrollV += (springKv * (wantScroll - camScroll) - springCv * camScrollV) * camStep;
      camScroll += camScrollV * camStep;
    }

    const breezeX = Math.sin(camClock * 0.11 + 1.6) * viewWidth * 0.0055 * camStrength;
    const breezeY = Math.cos(camClock * 0.083 + 0.7) * viewHeight * 0.0065 * camStrength;
    const camRoll = Math.sin(camClock * 0.062 + 2.2) * 0.0052 * camStrength;
    const zoomW = clamp01(camZoom);
    const camScale = 1 + zoomW * 1.15;
    const camOffX = camX + breezeX;
    const camOffY = (camScroll + breezeY) * (1 - zoomW);
    const aimX = camFx + (viewWidth * 0.5 - camFx) * zoomW;
    const aimY = camFy + (viewHeight * 0.44 - camFy) * zoomW + breezeY * zoomW;

    ctx.save();
    if (
      Math.abs(aimX + camOffX - camFx) > 0.01 ||
      Math.abs(aimY + camOffY - camFy) > 0.01 ||
      Math.abs(camScale - 1) > 1e-4 ||
      Math.abs(camRoll) > 1e-4
    ) {
      ctx.translate(aimX + camOffX, aimY + camOffY);
      ctx.rotate(camRoll);
      ctx.scale(camScale, camScale);
      ctx.translate(-camFx, -camFy);
    }
    const screenY = (y: number): number => (y - camFy) * camScale + aimY + camOffY;

    const lyricMs = songMs;
    const enterMs = Math.max(60, cfg.enterMs);

    for (const entry of entries) {
      if (!staticMode) {
        const rate = entry.retiring ? (cfg.exit === "snappy" ? -1.8 : -1) : 1;
        const avatarInView = screenY(avatarCenterY(entry.top)) <= viewHeight - bodySize;
        if (entry.retiring || entry.phase > 0 || avatarInView) {
          entry.phase = clamp01(entry.phase + (dt * 1000 * rate) / enterMs);
        }
      } else {
        entry.phase = entry.retiring ? 0 : 1;
      }
      const progress = entry.phase;
      const enterAlpha = staticMode ? 1 : easeOutCubic(clamp01(progress * 2.8));
      const above = fadeTop - screenY(entry.top);
      const exitFade =
        above <= 0 ? 1 : 1 - clamp01(above / Math.max(48, entry.layout.height * 0.85));
      const alpha = layerAlpha * enterAlpha * exitFade;
      entry.fade = alpha;
      if (alpha <= 0.004) continue;

      const line = lines[entry.index];
      if (!line) continue;
      const sent = lyricMs >= lineEndMs(line);
      const motion = motionOf(
        entry.site,
        Math.min(progress, exitFade),
        enterKindOf(entry.index, cfg.enter),
      );

      const revoke = revokedProgress(entry.index, lyricMs);
      if (revoke >= 0) {
        const left = 1 - revoke;
        if (left > 0.004) {
          const shrink = 0.9 + 0.1 * left;
          paintBubble(
            shapeForLine(entry.index),
            line,
            entry.layout,
            entry.site,
            entry.top,
            lyricMs,
            alpha * left,
            {
              dx: motion.dx * left,
              dy: motion.dy * left,
              sx: motion.sx * shrink,
              sy: motion.sy * shrink,
              rot: motion.rot * left,
            },
            sent,
          );
          paintAvatar(entry.site, entry.top, alpha * left * 0.95);
        }
        paintRevokeChip(entry.site, entry.top, entry.layout, alpha, revoke);
        continue;
      }

      paintBubble(
        shapeForLine(entry.index),
        line,
        entry.layout,
        entry.site,
        entry.top,
        lyricMs,
        alpha,
        motion,
        sent,
      );
      paintAvatar(entry.site, entry.top, alpha * 0.95);
    }

    ctx.restore();

    const nextLine = lines[index + 1];
    const currentLine = lines[index];
    const currentDone = currentLine ? lyricMs >= lineEndMs(currentLine) : true;
    const nextGap = nextLine ? lineStartMs(nextLine) - lyricMs : Number.POSITIVE_INFINITY;
    const showTyping =
      !staticMode && cfg.showTyping && currentDone && nextGap > 420 && nextGap < 9000;
    wantShowTypingFlag = showTyping;
    if (nextLine && showTyping) typingSite = sides[index + 1] ?? "left";
    typingAlpha = staticMode
      ? 0
      : lerp(typingAlpha, showTyping ? 1 : 0, 1 - Math.exp(-dt * (showTyping ? 11 : 8)));
    if (typingAlpha > 0.004) paintTyping(typingSite, typingAlpha * layerAlpha, songMs);
    ctx.restore();
  }

  resize();

  return {
    root,

    setSong(input: ZiluxSongInput | null): void {
      const nextKey = songSignature(input);
      rawSong = input;
      splitKey = splitKeyOf();
      song = splitSong(input);
      if (nextKey === songKey) {
        sides = buildSides(song);
        layoutCache.clear();
        return;
      }
      songKey = nextKey;
      sides = buildSides(song);
      layoutCache.clear();
      loadCoverAccent(input, nextKey);
      resetStream();
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    },

    setTheme(next: Theme): void {
      theme = next;
      palette = buildPalette(theme);
      fontFamily = resolveThemeFontStack(next) || DEFAULT_FONT_STACK;
      layoutCache.clear();
      for (const entry of entries) entry.layout = layoutOf(entry.index);
    },

    setTuning(next: HuayuTuning): void {
      cfg = normalizeHuayuTuning(next);
      palette = buildPalette(theme);
      syncSurfaceClasses();
    },

    setRenderFlags(flags): void {
      const surfaceChanged =
        isDaylight !== flags.isDaylight ||
        transparentBackground !== flags.transparentBackground ||
        staticMode !== flags.staticMode;
      isDaylight = flags.isDaylight;
      lyricsFontScale = flags.lyricsFontScale;
      staticMode = flags.staticMode;
      transparentBackground = flags.transparentBackground;
      if (surfaceChanged) {
        palette = buildPalette(theme);
        syncSurfaceClasses();
      }
    },

    setInteractive(next: boolean): void {
      interactive = next;
      syncSurfaceClasses();
    },

    update(positionMs: number, playing: boolean): void {
      renderFrame(positionMs, playing);
    },

    isAnimating(): boolean {
      if (staticMode) return false;
      if (layerAlpha < 0.998) return true;
      if (entries.some((e) => (e.retiring ? e.phase > 0.01 : e.phase < 0.999))) return true;
      if (Math.abs(lastWantScroll - camScroll) > 0.25 || Math.abs(camScrollV) > 0.5) return true;
      if (Math.abs(lastWantX - camX) > 0.25 || Math.abs(camVX) > 0.5) return true;
      if (Math.abs(lastZoomWant - camZoom) > 0.002 || Math.abs(camZoomV) > 0.01) return true;
      if (Math.abs(lastAnchorX - camFx) > 0.25 || Math.abs(lastAnchorY - camFy) > 0.25) {
        return true;
      }
      if (
        Math.abs(typingAlpha - (wantShowTypingFlag ? 1 : 0)) > 0.005 ||
        (typingAlpha > 0.005 && lastPlaying)
      ) {
        return true;
      }
      return false;
    },

    dispose(): void {
      disposed = true;
      sizeObserver.disconnect();
      bgCache = null;
      bgCacheKey = "";
      avatarImages.clear();
      layoutCache.clear();
      sides = [];
      entries = [];
      root.remove();
    },
  };
}
