/*
 * Adapted from Zilux2 (https://github.com/KaFuuChino2006/Zilux2, MIT License).
 * Vinyl listening-room Canvas/DOM engine: spinning LP disc, cover label, brass tonearm,
 * floating dust motes, and word-by-word lyric animations.
 */
import { parseColorChannels } from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import { extractZiluxKeywords, matchZiluxKeyword } from "@/lib/lyrics/zilux/keywords";
import { DEFAULT_VINYL_TUNING, resolveVinylSceneStyle } from "@/lib/lyrics/zilux/vinylTuning";
import type {
  ZiluxKeyword,
  ZiluxLineTiming,
  ZiluxSongInput,
  ZiluxTint,
} from "@/types/lyrics/zilux/song";
import type {
  VinylSceneHandle,
  VinylSceneOptions,
  VinylSceneStyle,
} from "@/types/lyrics/zilux/vinyl";

interface Rgb {
  b: number;
  g: number;
  r: number;
}

interface Mote {
  alpha: number;
  drift: number;
  phase: number;
  size: number;
  speed: number;
  x: number;
  y: number;
}

interface LineView {
  charStarts: number[];
  charStates: number[];
  chars: HTMLSpanElement[];
  el: HTMLDivElement;
  kw: Array<string | null>;
  states: number[];
  words: HTMLSpanElement[];
}

const TAU = Math.PI * 2;
const CHAR_TIMING_MOTIONS = new Set(["rise", "swing", "typewriter", "spin"]);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const damp = (current: number, target: number, tau: number, dt: number): number =>
  current + (target - current) * (1 - Math.exp(-Math.max(0, dt) * tau));

function colorToRgb(color: string, fallback: Rgb = { r: 23, g: 19, b: 16 }): Rgb {
  const ch = parseColorChannels(color);
  return ch ? { r: Math.round(ch.r), g: Math.round(ch.g), b: Math.round(ch.b) } : fallback;
}

const rgbStr = (rgb: Rgb): string => `rgb(${rgb.r},${rgb.g},${rgb.b})`;

const rgba = (rgb: Rgb, alpha: number): string =>
  `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(alpha, 0, 1).toFixed(3)})`;

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp(t, 0, 1);
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k),
  };
}

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatterHash(lineText: string, index: number): number {
  let hash = 2166136261;
  const key = `${index}:${lineText}`;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function scatterRandom(hash: number, salt: number): number {
  let value = (hash ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35) >>> 0;
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

const truncate = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

const CREDIT_LABELS = new Set([
  "作词",
  "作曲",
  "编曲",
  "制作人",
  "监制",
  "出品",
  "发行",
  "录音",
  "混音",
  "母带",
  "和声",
  "吉他",
  "贝斯",
  "鼓",
  "键盘",
  "弦乐",
  "统筹",
  "策划",
  "美术",
  "设计",
  "词",
  "曲",
  "op",
  "sp",
  "composed",
  "produced",
  "written",
  "arranged",
  "mixed",
  "mastered",
  "recorded",
  "engineered",
  "performed",
  "lyrics",
  "lyric",
  "music",
  "vocals",
  "vocal",
  "guitar",
  "bass",
  "drums",
  "drum",
  "piano",
  "keyboards",
  "keyboard",
  "strings",
  "programming",
  "producer",
  "composer",
  "composers",
  "lyricist",
  "lyricists",
  "additional",
  "background",
]);

const CREDIT_PREFIXES: readonly string[] = [
  "作曲",
  "作词",
  "编曲",
  "制作人",
  "制作",
  "监制",
  "出品",
  "发行",
  "录音",
  "混音",
  "母带",
  "和声",
  "吉他",
  "贝斯",
  "键盘",
  "弦乐",
  "统筹",
  "策划",
  "原唱",
  "演唱",
  "词作者",
  "曲作者",
  "composed",
  "composer",
  "producer",
  "produced",
  "lyrics",
  "written",
  "arranged",
  "mix",
  "master",
  "recorded",
  "engineered",
  "performed",
  "vocals",
  "guitar",
  "bass",
  "drums",
  "piano",
  "strings",
  "programming",
  "music by",
  "op",
  "sp",
  "backing",
  "chorus",
  "project",
  "vocal",
  "配唱",
  "和音",
  "伴唱",
  "人声",
  "录音师",
  "混音师",
];

const CREDIT_ROLE_HINT =
  /(作词|作曲|编曲|制作|监制|出品|发行|录音|混音|母带|和声|吉他|贝斯|键盘|弦乐|统筹|策划|营销|文案|视觉|设计|演唱|原唱|配唱|人声|声明|版权|许可|授权|本作品|词|曲|lyric|compos|arrang|produc|mix|master|record|engineer|vocal|guitar|bass|drum|piano|string|program|design|promo|market|publish|director|studio|copyright)/i;

const computeLinesSignature = (input: ZiluxSongInput): string => {
  let hash = 0x811c9dc5;
  const feed = (str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const line of input.lines) {
    feed(
      `${line.timeMs}:${line.durationMs}:${line.words.length}:${line.text}\n${line.translation}\0`,
    );
  }
  return `${input.lines.length}:${hash >>> 0}`;
};

const DEFAULT_FALLBACK_STYLE: VinylSceneStyle = resolveVinylSceneStyle(DEFAULT_VINYL_TUNING, {
  isDaylight: false,
  theme: {
    name: "monochrome",
    backgroundColor: "#090807",
    primaryColor: "#fff8ec",
    accentColor: "#c9a068",
    secondaryColor: "#f2e7d8",
    fontStyle: "sans",
    animationIntensity: "normal",
  },
});

export function createVinylScene(options: VinylSceneOptions = {}): VinylSceneHandle {
  let cfg: VinylSceneStyle = { ...DEFAULT_FALLBACK_STYLE, ...options.style };
  let onSeekHandler = options.onSeek;
  let disposed = false;

  const root = document.createElement("div");
  root.className = `zl-vinyl-scene zvs-style-${cfg.lyricMotion}`;

  const canvas = document.createElement("canvas");
  canvas.className = "zvs-canvas";
  const ctx = canvas.getContext("2d");

  const wordsLayer = document.createElement("div");
  wordsLayer.className = "zvs-words";

  const titleCard = document.createElement("div");
  titleCard.className = "zvs-title-card";
  const titleEl = document.createElement("div");
  titleEl.className = "zvs-title";
  const artistEl = document.createElement("div");
  artistEl.className = "zvs-artist";
  titleCard.append(titleEl, artistEl);

  root.append(canvas, titleCard, wordsLayer);

  let width = 0;
  let height = 0;
  let dpr = 1;
  let cacheW = -1;
  let cacheH = -1;
  let cacheVersion = -1;
  let styleVersion = 0;
  let bgGradient: CanvasGradient | null = null;
  let spotGradient: CanvasGradient | null = null;
  let vignetteGradient: CanvasGradient | null = null;
  let shadowGradient: CanvasGradient | null = null;
  let grainPattern: CanvasPattern | null = null;
  let grainBuilt = false;

  let grooveKey = "";
  let grooveMain: Path2D | null = null;
  let grooveAccent: Path2D | null = null;
  let grooveGlints: Array<{ alpha: number; path: Path2D; width: number }> = [];

  let song: ZiluxSongInput | null = null;
  let songKey = "";
  let lines: readonly ZiluxLineTiming[] = [];
  let views: LineView[] = [];
  let keywords: ZiluxKeyword[] = [];
  let lyricTint: ZiluxTint | null = null;
  let tintKey = "";
  let motes: Mote[] = [];

  let coverImg: HTMLImageElement | null = null;
  let coverSrc = "";
  let coverReady = false;

  let activeIndex = -1;
  let introShown = false;
  let rotation = 0.25;
  let omega = 0;
  let armProgress = 0.14;
  let armLift = 0;
  let energyNow = 0;
  let lastNow = 0;
  let lastPositionMs = 0;
  let lastPlaying = false;
  let painted = false;

  const looksLikeCreditLine = (text: string, index: number): boolean => {
    const raw = text.trim();
    if (!raw) return true;
    if (index <= 40) {
      const compact = raw.toLowerCase();
      if (compact.length <= 40 && CREDIT_PREFIXES.some((prefix) => compact.startsWith(prefix))) {
        return true;
      }
      const colon = raw.search(/[:：]/);
      if (
        colon > 0 &&
        colon <= 26 &&
        raw.length <= 60 &&
        CREDIT_ROLE_HINT.test(raw.slice(0, colon))
      ) {
        return true;
      }
    }
    if (index <= 6) {
      const colon = raw.search(/[:：]/);
      if (colon > 0 && colon <= 16) {
        const label = raw.slice(0, colon).toLowerCase().replace(/\s+/g, "").replace(/by$/, "");
        if (CREDIT_LABELS.has(label)) return true;
      }
      const compact = raw.toLowerCase().replace(/\s+/g, "").replace(/[:：]/g, "");
      if (compact.length > 0 && compact.length <= 10 && CREDIT_LABELS.has(compact)) return true;
    }
    if (index <= 1 && song) {
      const normalize = (value: string): string =>
        value
          .toLowerCase()
          .replace(/[（(][^）)]*[）)]/g, "")
          .replace(/[^0-9a-z一-\u9fff]+/g, "");
      const normalized = normalize(raw);
      const normalizedTitle = normalize(song.title);
      const normalizedArtist = normalize(song.artist);
      const hasDash = /\s[-–—]\s/.test(raw);
      const titleHit =
        normalizedTitle.length >= 2 &&
        (normalized.includes(normalizedTitle.slice(0, Math.min(8, normalizedTitle.length))) ||
          normalizedTitle.includes(normalized.slice(0, Math.min(8, normalized.length))));
      const artistHit =
        normalizedArtist.length >= 2 &&
        normalized.includes(normalizedArtist.slice(0, Math.min(6, normalizedArtist.length)));
      if (hasDash && (titleHit || artistHit)) return true;
    }
    return false;
  };

  const filterCreditLines = (input: ZiluxSongInput): ZiluxLineTiming[] => {
    const kept: ZiluxLineTiming[] = [];
    for (let i = 0; i < input.lines.length; i += 1) {
      const line = input.lines[i];
      if (!line) continue;
      const text = line.text.trim();
      if (!text) continue;
      if (looksLikeCreditLine(text, i)) continue;
      kept.push(line);
    }
    return kept.length > 0 ? kept : [...input.lines];
  };

  let rgbDisc: Rgb = colorToRgb(cfg.discColor);
  let rgbAccent: Rgb = colorToRgb(cfg.accentColor);
  let rgbLabel: Rgb = colorToRgb(cfg.labelColor);
  let rgbGlow: Rgb = colorToRgb(cfg.glowColor);
  let rgbWarm: Rgb = { r: 255, g: 224, b: 178 };
  const rgbWhite: Rgb = { r: 255, g: 248, b: 236 };
  const rgbBlack: Rgb = { r: 0, g: 0, b: 0 };

  const refreshPalette = (): void => {
    styleVersion += 1;
    rgbDisc = colorToRgb(cfg.discColor);
    rgbAccent = colorToRgb(cfg.accentColor);
    rgbLabel = colorToRgb(cfg.labelColor);
    rgbGlow = colorToRgb(cfg.glowColor);
    rgbWarm = mixRgb(rgbGlow, { r: 255, g: 236, b: 208 }, 0.55);
  };

  const applyCssVars = (): void => {
    const style = root.style;
    root.className = `zl-vinyl-scene zvs-style-${cfg.lyricMotion}`;
    style.setProperty("--vs-font", cfg.fontFamilyStack);
    style.setProperty("--vs-weight", String(cfg.fontWeight));
    style.setProperty("--vs-track", `${cfg.letterSpacing}em`);
    style.setProperty("--vs-color", cfg.color);
    style.setProperty("--vs-sung", cfg.sungColor);
    style.setProperty("--vs-active", cfg.activeColor);
    style.setProperty("--vs-glow-color", cfg.glowColor);
    style.setProperty("--vs-glow", cfg.glow.toFixed(2));
    style.setProperty("--vs-accent", cfg.accentColor);
    style.setProperty("--vs-bg-bottom", cfg.transparentBackground ? "transparent" : cfg.bgBottom);
    style.setProperty("--vs-unsung-op", cfg.unsungOpacity.toFixed(2));
    style.setProperty("--vs-sung-op", cfg.sungOpacity.toFixed(2));
    style.setProperty("--vs-active-op", cfg.activeOpacity.toFixed(2));
    wordsLayer.style.letterSpacing = `${cfg.letterSpacing}em`;
    wordsLayer.style.fontFamily = cfg.fontFamilyStack;
    wordsLayer.style.fontWeight = String(cfg.fontWeight);
    wordsLayer.style.display = cfg.showText ? "" : "none";
    titleCard.style.display = cfg.showText ? "" : "none";
  };

  const handleWordsClick = (event: MouseEvent): void => {
    if (!onSeekHandler) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const lineEl = target?.closest<HTMLElement>("[data-line-time]");
    if (!lineEl) return;
    const timeMs = Number(lineEl.dataset.lineTime);
    if (Number.isFinite(timeMs)) {
      event.stopPropagation();
      onSeekHandler(timeMs / 1000);
    }
  };
  wordsLayer.addEventListener("click", handleWordsClick);

  const refreshKeywords = (): void => {
    if (!cfg.keywordColors || lines.length === 0) {
      keywords = [];
      return;
    }
    const tintPalette =
      lyricTint && lyricTint.mode !== "solid" && lyricTint.palette.length > 0
        ? lyricTint.palette
        : null;
    const palette = tintPalette ?? [cfg.accentColor, cfg.labelColor, cfg.glowColor];
    keywords = extractZiluxKeywords(lines, palette);
  };

  const kwColorFor = (li: number, wi: number): string | null => {
    if (!cfg.keywordColors || keywords.length === 0) return null;
    const word = lines[li]?.words[wi];
    if (!word) return null;
    return matchZiluxKeyword(word.text, keywords)?.color ?? null;
  };

  const rebuildLines = (): void => {
    wordsLayer.textContent = "";
    views = [];
    activeIndex = -1;
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      if (!line) continue;
      const el = document.createElement("div");
      el.className = onSeekHandler ? "zvs-line is-seekable" : "zvs-line";
      el.dataset.lineTime = String(line.timeMs);
      const spans: HTMLSpanElement[] = [];
      const chars: HTMLSpanElement[] = [];
      const charStarts: number[] = [];
      let ci = 0;
      for (let wi = 0; wi < line.words.length; wi += 1) {
        const word = line.words[wi];
        if (!word) continue;
        const span = document.createElement("span");
        span.className = "zvs-word";
        span.dataset.state = "0";
        charStarts.push(chars.length);
        if (wi > 0 && word.spaceBefore) span.append(document.createTextNode(" "));
        for (const ch of word.text) {
          const cs = document.createElement("span");
          cs.className = "zvs-char";
          cs.textContent = ch;
          cs.style.setProperty("--ci", String(ci));
          const hash = scatterHash(line.text, ci);
          cs.style.setProperty("--drift-x", `${(scatterRandom(hash, 0) * 3.2 - 1.6).toFixed(2)}em`);
          cs.style.setProperty("--drift-y", `${(scatterRandom(hash, 1) * 2.2 - 1.1).toFixed(2)}em`);
          cs.style.setProperty(
            "--drift-rot",
            `${(scatterRandom(hash, 2) * 60 - 30).toFixed(1)}deg`,
          );
          cs.style.setProperty(
            "--drift-dur",
            `${(0.5 + scatterRandom(hash, 3) * 0.35).toFixed(2)}s`,
          );
          span.append(cs);
          chars.push(cs);
          ci += 1;
        }
        if (word.text.length === 0) span.append(document.createTextNode(" "));
        spans.push(span);
        el.appendChild(span);
      }
      if (cfg.showTranslation && line.translation && line.translation.trim()) {
        const tr = document.createElement("div");
        tr.className = "zvs-tr";
        tr.textContent = line.translation;
        el.appendChild(tr);
      }
      wordsLayer.appendChild(el);
      views.push({
        el,
        words: spans,
        chars,
        charStarts,
        states: spans.map(() => -1),
        charStates: chars.map(() => -1),
        kw: spans.map((_, wi) => kwColorFor(li, wi)),
      });
    }
  };

  const baseFontPx = (): number => {
    const portrait = width < height * 0.92;
    const raw = Math.min(width * (portrait ? 0.082 : 0.055), height * (portrait ? 0.043 : 0.058));
    return clamp(raw, 19, portrait ? 46 : 68) * cfg.sizeScale;
  };

  const syncLayout = (): void => {
    if (width <= 0 || views.length === 0) return;
    const focus = activeIndex >= 0 ? activeIndex : 0;
    const base = baseFontPx();
    const gap = base * 1.88;
    const centerY = height * cfg.lyricY;
    const boxWidth = Math.round(width * cfg.lyricWidth);
    const left = Math.round(width * cfg.lyricX - boxWidth / 2);
    for (let i = 0; i < views.length; i += 1) {
      const view = views[i];
      if (!view) continue;
      const k = i - focus;
      const visible = activeIndex >= 0 ? Math.abs(k) <= cfg.neighborLines : i === 0;
      const y = centerY + k * gap;
      view.el.style.transform = `translateY(${y.toFixed(1)}px) translateY(-50%)`;
      view.el.style.left = `${left}px`;
      view.el.style.width = `${boxWidth}px`;
      view.el.style.fontSize = `${base.toFixed(2)}px`;
      const scatter = activeIndex < 0 || k < 0 ? 0 : k === 0 ? 0.6 : Math.min(1, 0.6 + k * 0.15);
      view.el.style.setProperty("--scatter", scatter.toFixed(2));
      view.el.classList.toggle("is-visible", visible && (activeIndex < 0 ? i === 0 : i > focus));
      view.el.classList.toggle("is-focus", activeIndex >= 0 && visible && i === focus);
      view.el.classList.toggle("is-sung", activeIndex >= 0 && visible && i < focus);
    }
  };

  const setCharState = (view: LineView, index: number, state: number): void => {
    if (view.charStates[index] === state) return;
    const el = view.chars[index];
    if (!el) return;
    view.charStates[index] = state;
    el.classList.toggle("is-sung", state >= 1);
    el.classList.toggle("is-hot", state === 2);
  };

  const clearCharStates = (view: LineView): void => {
    for (let i = 0; i < view.chars.length; i += 1) setCharState(view, i, -1);
  };

  const applyLineStates = (li: number, effectivePositionMs: number): void => {
    const view = views[li];
    const line = lines[li];
    if (!view || !line) return;
    const passed = effectivePositionMs === Number.POSITIVE_INFINITY;
    const future = effectivePositionMs === Number.NEGATIVE_INFINITY;
    const karaoke = line.words.some((word) => word.endMs - word.startMs > 20);
    for (let wi = 0; wi < line.words.length; wi += 1) {
      const word = line.words[wi];
      if (!word) continue;
      let state: number;
      if (passed) {
        state = 1;
      } else if (!karaoke) {
        state = effectivePositionMs >= line.timeMs ? 2 : 0;
      } else if (word.endMs > 0 && word.endMs <= effectivePositionMs) {
        state = 1;
      } else if (word.startMs <= effectivePositionMs) {
        state = 2;
      } else {
        state = 0;
      }
      if (view.states[wi] !== state) {
        view.states[wi] = state;
        const span = view.words[wi];
        if (!span) continue;
        span.dataset.state = String(state);
        const kwColor = cfg.keywordColors ? (view.kw[wi] ?? null) : null;
        span.style.color =
          state === 2
            ? (kwColor ?? cfg.activeColor)
            : state === 1
              ? (kwColor ?? cfg.sungColor)
              : (kwColor ?? cfg.color);
      }
    }

    const needsCharTiming = karaoke || CHAR_TIMING_MOTIONS.has(cfg.lyricMotion);
    if (!needsCharTiming) {
      if (view.charStates.some((state) => state !== -1)) clearCharStates(view);
      return;
    }
    const total = view.chars.length;
    if (total === 0) return;
    const spanMs = Math.max(400, line.durationMs || 2600);
    const lineRatio = clamp((effectivePositionMs - line.timeMs) / spanMs, 0, 1);
    const sung = lineRatio * total;
    for (let wi = 0; wi < line.words.length; wi += 1) {
      const start = view.charStarts[wi] ?? 0;
      const end = (wi + 1 < line.words.length ? view.charStarts[wi + 1] : total) ?? total;
      const count = end - start;
      if (count <= 0) continue;
      const word = line.words[wi];
      if (!word) continue;
      if (passed) {
        for (let j = start; j < end; j += 1) setCharState(view, j, 1);
      } else if (future) {
        for (let j = start; j < end; j += 1) setCharState(view, j, 0);
      } else if (karaoke) {
        const wordStart = word.startMs;
        const wordEnd = Math.max(word.endMs, wordStart + 1);
        for (let j = start; j < end; j += 1) {
          const local = (j - start) / count;
          const charStart = wordStart + (wordEnd - wordStart) * local;
          const charEnd = wordStart + (wordEnd - wordStart) * ((j - start + 1) / count);
          const state =
            effectivePositionMs >= charEnd ? 1 : effectivePositionMs >= charStart ? 2 : 0;
          setCharState(view, j, state);
        }
      } else {
        for (let j = start; j < end; j += 1) {
          const state = sung >= j + 1 ? 1 : sung > j ? 2 : 0;
          setCharState(view, j, state);
        }
      }
    }
  };

  const refreshCharStates = (): void => {
    if (views.length === 0) return;
    const position = lastPositionMs - safeOffset();
    for (let i = 0; i < views.length; i += 1) {
      if (i !== activeIndex) {
        applyLineStates(i, i < activeIndex ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
      }
    }
    if (activeIndex >= 0) applyLineStates(activeIndex, position);
  };

  const resetWordStates = (): void => {
    for (let li = 0; li < views.length; li += 1) {
      const view = views[li];
      if (!view) continue;
      for (let wi = 0; wi < view.words.length; wi += 1) view.states[wi] = -1;
      view.charStates.fill(-1);
      for (const ch of view.chars) ch.classList.remove("is-sung", "is-hot");
    }
    refreshKeywords();
    for (let li = 0; li < views.length; li += 1) {
      const view = views[li];
      if (!view) continue;
      view.kw = view.words.map((_, wi) => kwColorFor(li, wi));
    }
  };

  const syncTrackText = (): void => {
    const hasSong = !!song;
    titleEl.textContent = song?.title?.trim() || options.fallbackTitle || "Vinyl";
    artistEl.textContent = song?.artist?.trim() || "";
    titleCard.classList.toggle(
      "is-visible",
      hasSong && cfg.showText && (lines.length === 0 || cfg.introTitle),
    );
  };

  const safeOffset = (): number => {
    const offset = song?.lyricOffsetMs ?? 0;
    return Number.isFinite(offset) ? offset : 0;
  };

  const indexAt = (effectivePositionMs: number): number => {
    const first = lines[0];
    if (!first) return -1;
    if (effectivePositionMs < first.timeMs - 350) return -1;
    let found = 0;
    let lo = 0;
    let hi = lines.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const midLine = lines[mid];
      if (midLine && midLine.timeMs <= effectivePositionMs) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return found;
  };

  const syncTitleCard = (effectivePositionMs: number): void => {
    const intro =
      !!song &&
      cfg.showText &&
      cfg.introTitle &&
      (lines.length === 0 || effectivePositionMs < (lines[0]?.timeMs ?? 0) - 250);
    introShown = intro;
    titleCard.classList.toggle("is-visible", intro);
  };

  const ensureCaches = (): void => {
    if (!ctx) return;
    if (cacheW === width && cacheH === height && cacheVersion === styleVersion) return;
    cacheW = width;
    cacheH = height;
    cacheVersion = styleVersion;

    const minSide = Math.min(width, height);
    const radius = minSide * cfg.discSize;
    const cx = width * cfg.discX;
    const cy = height * cfg.discY;

    const bgTopRgb = colorToRgb(cfg.bgTop);
    const bgBottomRgb = colorToRgb(cfg.bgBottom);
    bgGradient = ctx.createLinearGradient(0, 0, 0, height);
    bgGradient.addColorStop(0, rgbStr(bgTopRgb));
    bgGradient.addColorStop(0.62, rgbStr(mixRgb(bgTopRgb, bgBottomRgb, 0.6)));
    bgGradient.addColorStop(1, rgbStr(bgBottomRgb));

    spotGradient = ctx.createRadialGradient(
      cx,
      cy - radius * 0.25,
      radius * 0.05,
      cx,
      cy,
      minSide * 0.92,
    );
    spotGradient.addColorStop(0, rgba(rgbWarm, cfg.spotGlow * 0.2));
    spotGradient.addColorStop(0.45, rgba(rgbWarm, cfg.spotGlow * 0.06));
    spotGradient.addColorStop(1, rgba(rgbWarm, 0));

    vignetteGradient = ctx.createRadialGradient(
      width * 0.5,
      height * 0.44,
      minSide * 0.18,
      width * 0.5,
      height * 0.52,
      Math.max(width, height) * 0.78,
    );
    vignetteGradient.addColorStop(0, "rgba(0,0,0,0)");
    vignetteGradient.addColorStop(1, rgba(rgbBlack, cfg.vignette));

    shadowGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.6);
    shadowGradient.addColorStop(0, "rgba(0,0,0,0.55)");
    shadowGradient.addColorStop(0.6, "rgba(0,0,0,0.28)");
    shadowGradient.addColorStop(1, "rgba(0,0,0,0)");
  };

  const ensureGrain = (): void => {
    if (!ctx || grainBuilt) return;
    grainBuilt = true;
    const size = 160;
    const noise = document.createElement("canvas");
    noise.width = size;
    noise.height = size;
    const noiseCtx = noise.getContext("2d");
    if (!noiseCtx) return;
    const image = noiseCtx.createImageData(size, size);
    const rand = mulberry32(0x9e3779b9);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.floor(rand() * 255);
      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
    noiseCtx.putImageData(image, 0, 0);
    grainPattern = ctx.createPattern(noise, "repeat");
  };

  const readSize = (): boolean => {
    const rect = root.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(rect.width || root.clientWidth || 1200));
    const nextHeight = Math.max(1, Math.round(rect.height || root.clientHeight || 800));
    const nextDpr = clamp(window.devicePixelRatio || 1, 1, cfg.dpr);
    if (nextWidth === width && nextHeight === height && nextDpr === dpr) return false;
    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cacheW = -1;
    cacheH = -1;
    syncLayout();
    return true;
  };

  const ensureMotes = (): void => {
    const target = Math.max(0, cfg.dust);
    if (motes.length === target) return;
    const rand = mulberry32(hashSeed(song?.trackKey ?? "vinyl"));
    motes = [];
    for (let i = 0; i < target; i += 1) {
      motes.push({
        x: rand() * Math.max(1, width || 1200),
        y: rand() * Math.max(1, height || 800),
        size: 0.5 + rand() * 1.6,
        speed: 0.35 + rand() * 1,
        drift: 0.25 + rand() * 0.8,
        phase: rand() * TAU,
        alpha: 0.16 + rand() * 0.36,
      });
    }
  };

  const drawDisc = (cx: number, cy: number, radius: number): void => {
    if (!ctx) return;
    const light = mixRgb(rgbDisc, rgbWhite, 0.09);
    const deep = mixRgb(rgbDisc, rgbBlack, 0.45);
    const gradient = ctx.createRadialGradient(
      cx - radius * 0.34,
      cy - radius * 0.42,
      radius * 0.04,
      cx,
      cy,
      radius * 1.02,
    );
    gradient.addColorStop(0, rgbStr(light));
    gradient.addColorStop(0.52, rgbStr(rgbDisc));
    gradient.addColorStop(1, rgbStr(deep));
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba(mixRgb(rgbDisc, rgbWhite, 0.24), 0.5);
    ctx.lineWidth = Math.max(1, radius * 0.0035);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.997, 0, TAU);
    ctx.stroke();
  };

  const buildGroovePaths = (radius: number): void => {
    const key = radius.toFixed(1);
    if (key === grooveKey) return;
    grooveKey = key;
    const rand = mulberry32(0x51ed270b);
    const main = new Path2D();
    const accent = new Path2D();
    const count = 46;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const base = radius * (0.455 + t * 0.535);
      const amp = radius * (0.0018 + rand() * 0.0042) * (i % 9 === 4 ? 1.7 : 1);
      const k1 = 2 + Math.floor(rand() * 3);
      const p1 = rand() * TAU;
      const k2 = 5 + Math.floor(rand() * 4);
      const p2 = rand() * TAU;
      const k3 = 11 + Math.floor(rand() * 5);
      const p3 = rand() * TAU;
      const path = i % 7 === 0 ? accent : main;
      const segments = 168;
      for (let s = 0; s <= segments; s += 1) {
        const angle = (s / segments) * TAU;
        const r =
          base +
          Math.sin(angle * k1 + p1) * amp +
          Math.sin(angle * k2 + p2) * amp * 0.52 +
          Math.sin(angle * k3 + p3) * amp * 0.24;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (s === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      path.closePath();
    }
    grooveMain = main;
    grooveAccent = accent;

    grooveGlints = [];
    for (let g = 0; g < 4; g += 1) {
      const startAngle = rand() * TAU;
      const span = 0.16 + rand() * 0.42;
      const ringRadius = radius * (0.58 + rand() * 0.4);
      const path = new Path2D();
      path.arc(0, 0, ringRadius, startAngle, startAngle + span);
      grooveGlints.push({
        path,
        width: Math.max(1, radius * (0.003 + rand() * 0.006)),
        alpha: 0.045 + rand() * 0.065,
      });
    }
  };

  const drawGrooves = (cx: number, cy: number, radius: number): void => {
    if (!ctx || cfg.grooveStrength <= 0.01) return;
    buildGroovePaths(radius);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    if (grooveMain) {
      ctx.strokeStyle = rgba(mixRgb(rgbDisc, rgbWhite, 0.42), cfg.grooveStrength * 0.055);
      ctx.lineWidth = Math.max(0.8, radius * 0.0026);
      ctx.stroke(grooveMain);
    }
    if (grooveAccent) {
      ctx.strokeStyle = rgba(mixRgb(rgbDisc, rgbWhite, 0.62), cfg.grooveStrength * 0.085);
      ctx.lineWidth = Math.max(1, radius * 0.0042);
      ctx.stroke(grooveAccent);
    }
    for (const glint of grooveGlints) {
      ctx.strokeStyle = rgba(mixRgb(rgbWhite, rgbWarm, 0.4), glint.alpha * cfg.grooveStrength);
      ctx.lineWidth = glint.width;
      ctx.stroke(glint.path);
    }
    ctx.restore();
  };

  const ensureCover = (): void => {
    const url = song?.coverUrl ?? "";
    if (url === coverSrc) return;
    coverSrc = url;
    coverReady = false;
    coverImg = null;
    if (!url) return;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (disposed || coverSrc !== url || img.naturalWidth <= 0) return;
      coverImg = img;
      coverReady = true;
      if (width > 0 && ctx) draw(lastPositionMs - safeOffset(), 1 / 60);
    };
    img.onerror = () => {
      if (coverSrc !== url) return;
      coverImg = null;
      coverReady = false;
    };
    img.src = url;
  };

  const drawLabel = (cx: number, cy: number, radius: number): void => {
    if (!ctx) return;
    const labelRadius = radius * cfg.labelSize;
    const cover = coverReady && coverImg ? coverImg : null;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, labelRadius, 0, TAU);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);

    if (cover && cover.naturalWidth > 0 && cover.naturalHeight > 0) {
      const iw = cover.naturalWidth;
      const ih = cover.naturalHeight;
      const side = Math.min(iw, ih);
      ctx.globalAlpha = introShown ? 0.72 : 1;
      ctx.drawImage(
        cover,
        (iw - side) / 2,
        (ih - side) / 2,
        side,
        side,
        -labelRadius,
        -labelRadius,
        labelRadius * 2,
        labelRadius * 2,
      );
      ctx.globalAlpha = 1;
      const edge = ctx.createRadialGradient(0, 0, labelRadius * 0.58, 0, 0, labelRadius);
      edge.addColorStop(0, "rgba(0,0,0,0)");
      edge.addColorStop(0.86, "rgba(0,0,0,0.16)");
      edge.addColorStop(1, "rgba(0,0,0,0.5)");
      ctx.fillStyle = edge;
      ctx.fillRect(-labelRadius, -labelRadius, labelRadius * 2, labelRadius * 2);
      const gloss = ctx.createLinearGradient(
        -labelRadius,
        -labelRadius,
        labelRadius * 0.55,
        labelRadius,
      );
      gloss.addColorStop(0, rgba(rgbWhite, 0.14 * cfg.sheen));
      gloss.addColorStop(0.46, rgba(rgbWhite, 0));
      ctx.fillStyle = gloss;
      ctx.fillRect(-labelRadius, -labelRadius, labelRadius * 2, labelRadius * 2);
    } else {
      const gradient = ctx.createRadialGradient(
        -labelRadius * 0.32,
        -labelRadius * 0.38,
        labelRadius * 0.08,
        0,
        0,
        labelRadius * 1.08,
      );
      gradient.addColorStop(0, rgbStr(mixRgb(rgbLabel, rgbWhite, 0.24)));
      gradient.addColorStop(0.72, rgbStr(rgbLabel));
      gradient.addColorStop(1, rgbStr(mixRgb(rgbLabel, rgbBlack, 0.18)));
      ctx.fillStyle = gradient;
      ctx.fillRect(-labelRadius, -labelRadius, labelRadius * 2, labelRadius * 2);

      ctx.strokeStyle = rgba(mixRgb(rgbLabel, rgbBlack, 0.36), 0.28);
      ctx.lineWidth = 1;
      for (const ring of [0.84, 0.66]) {
        ctx.beginPath();
        ctx.arc(0, 0, labelRadius * ring, 0, TAU);
        ctx.stroke();
      }

      if (cfg.labelText && song && !introShown) {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const titleFont = Math.max(9, labelRadius * 0.155);
        const ink = rgba(mixRgb(rgbLabel, rgbBlack, 0.74), 0.94);
        ctx.fillStyle = ink;
        ctx.font = `${cfg.fontWeight} ${titleFont.toFixed(2)}px ${cfg.fontFamilyStack}`;
        ctx.fillText(
          truncate(song.title.trim() || options.fallbackTitle || "Vinyl", 16),
          0,
          -labelRadius * 0.13,
        );
        if (song.artist.trim()) {
          ctx.globalAlpha = 0.68;
          ctx.font = `400 ${(titleFont * 0.6).toFixed(2)}px ${cfg.fontFamilyStack}`;
          ctx.fillText(truncate(song.artist.trim(), 22), 0, labelRadius * 0.16);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = rgba(rgbAccent, 0.7);
        ctx.fillRect(
          -labelRadius * 0.12,
          labelRadius * 0.34,
          labelRadius * 0.24,
          Math.max(1, labelRadius * 0.014),
        );
        ctx.textAlign = "left";
      }
    }
    ctx.restore();

    ctx.strokeStyle = rgba(rgbBlack, 0.55);
    ctx.lineWidth = Math.max(1, radius * 0.005);
    ctx.beginPath();
    ctx.arc(cx, cy, labelRadius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba(rgbAccent, cover ? 0.42 : 0.18);
    ctx.lineWidth = Math.max(1, radius * 0.0022);
    ctx.beginPath();
    ctx.arc(cx, cy, labelRadius * 0.994, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = rgba(colorToRgb(cfg.bgBottom), 0.94);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, labelRadius * 0.05), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(rgbAccent, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  const drawSheen = (cx: number, cy: number, radius: number): void => {
    if (!ctx || cfg.sheen <= 0.01) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.996, 0, TAU);
    ctx.clip();
    const main = ctx.createRadialGradient(
      cx - radius * 0.38,
      cy - radius * 0.47,
      radius * 0.02,
      cx - radius * 0.06,
      cy - radius * 0.1,
      radius * 1.32,
    );
    main.addColorStop(0, rgba(rgbWhite, cfg.sheen * 0.17));
    main.addColorStop(0.42, rgba(rgbWhite, cfg.sheen * 0.05));
    main.addColorStop(1, rgba(rgbWhite, 0));
    ctx.fillStyle = main;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    const lower = ctx.createRadialGradient(
      cx + radius * 0.34,
      cy + radius * 0.52,
      0,
      cx + radius * 0.22,
      cy + radius * 0.34,
      radius * 0.86,
    );
    lower.addColorStop(0, rgba(rgbGlow, cfg.sheen * 0.06));
    lower.addColorStop(1, rgba(rgbGlow, 0));
    ctx.fillStyle = lower;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  };

  const drawArm = (cx: number, cy: number, radius: number): void => {
    if (!ctx) return;
    const pivotAngle = -0.34;
    const pivotDist = radius * 1.34;
    const armLength = radius * 1.48;
    const outerRadius = radius * 0.9;
    const innerRadius = radius * 0.44;
    const pivotX = cx + Math.cos(pivotAngle) * pivotDist;
    const pivotY = cy + Math.sin(pivotAngle) * pivotDist;
    const reach = outerRadius + (innerRadius - outerRadius) * clamp(armProgress, 0, 1);
    const cosValue = clamp(
      (reach * reach + pivotDist * pivotDist - armLength * armLength) / (2 * reach * pivotDist),
      -1,
      1,
    );
    const stylusAngle = pivotAngle - Math.acos(cosValue);
    const contactX = cx + Math.cos(stylusAngle) * reach;
    const contactY = cy + Math.sin(stylusAngle) * reach;
    const armAngle = Math.atan2(contactY - pivotY, contactX - pivotX);
    const liftAngle = armLift * 0.14;
    const ux = Math.cos(armAngle);
    const uy = Math.sin(armAngle);
    const px = -uy;
    const py = ux;
    const tubeWidth = Math.max(1.1, radius * 0.0115);
    const brass = mixRgb(rgbAccent, rgbWhite, 0.32);
    const metalMid = mixRgb(rgbAccent, rgbBlack, 0.16);
    const metalDark = mixRgb(rgbAccent, rgbBlack, 0.58);
    const ink = mixRgb(rgbBlack, mixRgb(rgbAccent, rgbBlack, 0.12), 0.55);
    const tangent = stylusAngle + Math.PI / 2;
    const headAngle = tangent + 0.38;
    const headX = contactX + Math.cos(headAngle) * radius * 0.1;
    const headY = contactY + Math.sin(headAngle) * radius * 0.1;
    const baseRadius = radius * 0.086;

    const baseShadow = ctx.createRadialGradient(
      pivotX + radius * 0.012,
      pivotY + radius * 0.024,
      baseRadius * 0.2,
      pivotX + radius * 0.012,
      pivotY + radius * 0.024,
      baseRadius * 1.35,
    );
    baseShadow.addColorStop(0, rgba(rgbBlack, 0.5));
    baseShadow.addColorStop(1, rgba(rgbBlack, 0));
    ctx.fillStyle = baseShadow;
    ctx.beginPath();
    ctx.arc(pivotX + radius * 0.012, pivotY + radius * 0.024, baseRadius * 1.35, 0, TAU);
    ctx.fill();

    const plateGradient = ctx.createRadialGradient(
      pivotX - baseRadius * 0.3,
      pivotY - baseRadius * 0.34,
      baseRadius * 0.1,
      pivotX,
      pivotY,
      baseRadius,
    );
    plateGradient.addColorStop(0, rgbStr(mixRgb(rgbAccent, rgbBlack, 0.34)));
    plateGradient.addColorStop(0.72, rgbStr(mixRgb(rgbAccent, rgbBlack, 0.56)));
    plateGradient.addColorStop(1, rgbStr(ink));
    ctx.fillStyle = plateGradient;
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, baseRadius, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(rgbWarm, 0.12);
    ctx.lineWidth = Math.max(1, radius * 0.0035);
    ctx.stroke();
    ctx.strokeStyle = rgba(brass, 0.4);
    ctx.lineWidth = Math.max(0.8, radius * 0.0045);
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, baseRadius * 0.66, 0, TAU);
    ctx.stroke();

    const bearingGradient = ctx.createRadialGradient(
      pivotX,
      pivotY,
      0,
      pivotX,
      pivotY,
      baseRadius * 0.36,
    );
    bearingGradient.addColorStop(0, rgbStr(ink));
    bearingGradient.addColorStop(1, rgbStr(metalDark));
    ctx.fillStyle = bearingGradient;
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, baseRadius * 0.36, 0, TAU);
    ctx.fill();

    ctx.fillStyle = rgbStr(mixRgb(rgbBlack, metalDark, 0.18));
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, baseRadius * 0.14, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(brass, 0.42);
    ctx.lineWidth = Math.max(0.7, radius * 0.0028);
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, baseRadius * 0.14, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = rgba(rgbBlack, 0.55);
    for (const screwAngle of [0.8, 2.5]) {
      ctx.beginPath();
      ctx.arc(
        pivotX + Math.cos(screwAngle) * baseRadius * 0.85,
        pivotY + Math.sin(screwAngle) * baseRadius * 0.85,
        Math.max(0.8, radius * 0.006),
        0,
        TAU,
      );
      ctx.fill();
    }

    const bend = radius * 0.016;
    const startX = pivotX + ux * baseRadius * 0.28;
    const startY = pivotY + uy * baseRadius * 0.28;
    const midX = (startX + headX) / 2 + px * bend;
    const midY = (startY + headY) / 2 + py * bend;
    const shadowOffset = radius * (0.022 + 0.03 * armLift);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.995, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = rgba(rgbBlack, 0.3 - 0.1 * armLift);
    ctx.lineWidth = tubeWidth * (2.3 + 1.1 * armLift);
    ctx.beginPath();
    ctx.moveTo(startX + radius * 0.01, startY + shadowOffset);
    ctx.quadraticCurveTo(
      midX + radius * 0.01,
      midY + shadowOffset,
      headX + radius * 0.008,
      headY + shadowOffset + radius * 0.005,
    );
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(liftAngle);
    ctx.translate(-pivotX, -pivotY);

    ctx.strokeStyle = rgbStr(metalDark);
    ctx.lineWidth = tubeWidth * 1.25;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(pivotX - ux * baseRadius * 0.5, pivotY - uy * baseRadius * 0.5);
    ctx.lineTo(pivotX - ux * radius * 0.2, pivotY - uy * radius * 0.2);
    ctx.stroke();

    const weightCenterX = pivotX - ux * radius * 0.24;
    const weightCenterY = pivotY - uy * radius * 0.24;
    ctx.save();
    ctx.translate(weightCenterX, weightCenterY);
    ctx.rotate(armAngle);
    const weightHalf = radius * 0.082;
    const weightR = radius * 0.054;
    const weightGradient = ctx.createLinearGradient(0, -weightR, 0, weightR);
    weightGradient.addColorStop(0, rgbStr(mixRgb(rgbAccent, rgbBlack, 0.58)));
    weightGradient.addColorStop(0.34, rgbStr(mixRgb(rgbAccent, rgbBlack, 0.42)));
    weightGradient.addColorStop(0.72, rgbStr(metalDark));
    weightGradient.addColorStop(1, rgbStr(ink));
    ctx.fillStyle = weightGradient;
    ctx.beginPath();
    ctx.roundRect(-weightHalf, -weightR, weightHalf * 2, weightR * 2, weightR * 0.42);
    ctx.fill();
    ctx.strokeStyle = rgba(rgbBlack, 0.55);
    ctx.lineWidth = Math.max(0.7, radius * 0.003);
    ctx.stroke();
    ctx.strokeStyle = rgba(brass, 0.42);
    ctx.lineWidth = Math.max(0.8, radius * 0.0042);
    for (const offset of [-0.62, 0.62]) {
      ctx.beginPath();
      ctx.moveTo(weightHalf * offset, -weightR * 0.74);
      ctx.lineTo(weightHalf * offset, weightR * 0.74);
      ctx.stroke();
    }
    ctx.fillStyle = rgbStr(mixRgb(rgbAccent, rgbBlack, 0.62));
    ctx.beginPath();
    ctx.ellipse(-weightHalf * 0.96, 0, weightR * 0.16, weightR * 0.86, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    const tubeGradient = ctx.createLinearGradient(
      midX - px * tubeWidth * 1.6,
      midY - py * tubeWidth * 1.6,
      midX + px * tubeWidth * 1.6,
      midY + py * tubeWidth * 1.6,
    );
    tubeGradient.addColorStop(0, rgbStr(mixRgb(rgbAccent, rgbBlack, 0.5)));
    tubeGradient.addColorStop(0.3, rgbStr(mixRgb(brass, rgbWhite, 0.18)));
    tubeGradient.addColorStop(0.58, rgbStr(metalMid));
    tubeGradient.addColorStop(1, rgbStr(ink));
    ctx.strokeStyle = rgba(rgbBlack, 0.55);
    ctx.lineWidth = tubeWidth * 1.7;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, headX, headY);
    ctx.stroke();
    ctx.strokeStyle = tubeGradient;
    ctx.lineWidth = tubeWidth;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, headX, headY);
    ctx.stroke();
    ctx.strokeStyle = rgba(rgbWhite, 0.3);
    ctx.lineWidth = Math.max(0.6, tubeWidth * 0.26);
    ctx.beginPath();
    ctx.moveTo(startX - px * tubeWidth * 0.26, startY - py * tubeWidth * 0.26);
    ctx.quadraticCurveTo(
      midX - px * tubeWidth * 0.26,
      midY - py * tubeWidth * 0.26,
      headX - px * tubeWidth * 0.26,
      headY - py * tubeWidth * 0.26,
    );
    ctx.stroke();

    ctx.save();
    ctx.translate(contactX, contactY);
    ctx.rotate(headAngle);
    const shellFrontX = radius * 0.012;
    const shellRearX = radius * 0.126;
    const shellGradient = ctx.createLinearGradient(0, -radius * 0.036, 0, radius * 0.036);
    shellGradient.addColorStop(0, rgbStr(mixRgb(rgbAccent, rgbBlack, 0.64)));
    shellGradient.addColorStop(0.5, rgbStr(mixRgb(metalDark, rgbBlack, 0.46)));
    shellGradient.addColorStop(1, rgbStr(ink));
    ctx.fillStyle = shellGradient;
    ctx.beginPath();
    ctx.moveTo(shellFrontX, -radius * 0.024);
    ctx.lineTo(shellRearX, -radius * 0.035);
    ctx.lineTo(shellRearX, radius * 0.035);
    ctx.lineTo(shellFrontX, radius * 0.024);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(rgbBlack, 0.6);
    ctx.lineWidth = Math.max(0.7, radius * 0.003);
    ctx.stroke();
    ctx.strokeStyle = rgba(brass, 0.38);
    ctx.lineWidth = Math.max(0.7, radius * 0.0026);
    ctx.beginPath();
    ctx.moveTo(shellFrontX + radius * 0.002, -radius * 0.023);
    ctx.lineTo(shellFrontX + radius * 0.002, radius * 0.023);
    ctx.stroke();
    ctx.strokeStyle = rgba(rgbWarm, 0.16);
    ctx.beginPath();
    ctx.moveTo(shellRearX - radius * 0.002, -radius * 0.034);
    ctx.lineTo(shellRearX - radius * 0.002, radius * 0.034);
    ctx.stroke();

    ctx.fillStyle = rgbStr(mixRgb(rgbBlack, ink, 0.4));
    ctx.beginPath();
    ctx.roundRect(radius * 0.022, -radius * 0.017, radius * 0.07, radius * 0.034, radius * 0.006);
    ctx.fill();
    ctx.strokeStyle = rgba(rgbWarm, 0.12);
    ctx.lineWidth = Math.max(0.6, radius * 0.0022);
    ctx.stroke();

    ctx.strokeStyle = rgbStr(brass);
    ctx.lineWidth = Math.max(0.8, radius * 0.003);
    ctx.beginPath();
    ctx.moveTo(radius * 0.03, 0);
    ctx.lineTo(radius * 0.003, 0);
    ctx.stroke();

    const tipGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.013);
    tipGlow.addColorStop(0, rgba(rgbWarm, 0.24 * (1 - armLift * 0.85)));
    tipGlow.addColorStop(1, rgba(rgbWarm, 0));
    ctx.fillStyle = tipGlow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.013, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(rgbWarm, 0.58 * (1 - armLift * 0.8));
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.8, radius * 0.0036), 0, TAU);
    ctx.fill();

    ctx.fillStyle = rgba(brass, 0.34);
    for (const screwX of [radius * 0.05, radius * 0.105]) {
      ctx.beginPath();
      ctx.arc(screwX, radius * 0.024, Math.max(0.7, radius * 0.0032), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  };

  const drawMotes = (dt: number): void => {
    if (!ctx || motes.length === 0) return;
    const speedScale = (lastPlaying ? 1 : 0.22) * cfg.dustSpeed;
    for (const mote of motes) {
      mote.phase += dt * 0.55;
      mote.y -= (5 + mote.speed * 12) * dt * speedScale;
      mote.x += Math.sin(mote.phase * 1.3) * mote.drift * 7 * dt * speedScale;
      if (mote.y < -12) {
        mote.y = height + 12;
        mote.x = (mote.x * 1.37 + width * 0.41) % Math.max(1, width);
      }
      if (mote.x < -12) mote.x = width + 12;
      if (mote.x > width + 12) mote.x = -12;
      const shimmer = 0.5 + 0.5 * Math.sin(mote.phase * 1.7 + mote.speed * 3);
      ctx.fillStyle = rgba(rgbWarm, mote.alpha * (0.35 + 0.65 * shimmer));
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.size, 0, TAU);
      ctx.fill();
    }
  };

  const drawProgressRing = (
    cx: number,
    cy: number,
    radius: number,
    effectivePositionMs: number,
  ): void => {
    if (!ctx || !song) return;
    const duration = song.durationMs;
    if (!(duration > 0)) return;
    const progress = clamp(effectivePositionMs / duration, 0, 1);
    const ringRadius = radius * 1.028;
    const start = -Math.PI / 2;
    ctx.lineWidth = Math.max(1.4, radius * 0.011);
    ctx.strokeStyle = rgba(rgbAccent, 0.16);
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius, 0, TAU);
    ctx.stroke();
    if (progress > 0.001) {
      ctx.strokeStyle = rgba(rgbAccent, 0.88);
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, start, start + progress * TAU);
      ctx.stroke();
      const headAngle = start + progress * TAU;
      const headX = cx + Math.cos(headAngle) * ringRadius;
      const headY = cy + Math.sin(headAngle) * ringRadius;
      const headGlow = ctx.createRadialGradient(headX, headY, 0, headX, headY, radius * 0.062);
      headGlow.addColorStop(
        0,
        rgba(mixRgb(rgbGlow, rgbWarm, 0.35), 0.72 * clamp(progress / 0.05, 0.2, 1)),
      );
      headGlow.addColorStop(1, rgba(rgbGlow, 0));
      ctx.fillStyle = headGlow;
      ctx.beginPath();
      ctx.arc(headX, headY, radius * 0.062, 0, TAU);
      ctx.fill();
    }
  };

  const draw = (effectivePositionMs: number, dt: number): void => {
    if (!ctx || width <= 0 || height <= 0) return;
    ensureCaches();
    ensureGrain();

    const minSide = Math.min(width, height);
    const cx = width * cfg.discX;
    const cy = height * cfg.discY;
    const radius = minSide * cfg.discSize * (1 + energyNow * 0.004 * cfg.energy);

    ctx.clearRect(0, 0, width, height);
    if (!cfg.transparentBackground) {
      if (bgGradient) {
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, width, height);
      }
      if (spotGradient) {
        ctx.fillStyle = spotGradient;
        ctx.fillRect(0, 0, width, height);
      }
    }

    if (shadowGradient) {
      ctx.save();
      ctx.translate(cx, cy + radius * 1.02);
      ctx.scale(1, 0.22);
      ctx.fillStyle = shadowGradient;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    drawDisc(cx, cy, radius);
    drawGrooves(cx, cy, radius);
    drawLabel(cx, cy, radius);
    drawSheen(cx, cy, radius);
    drawProgressRing(cx, cy, radius, effectivePositionMs);
    if (cfg.showArm) drawArm(cx, cy, radius);
    drawMotes(dt);

    if (!cfg.transparentBackground) {
      if (vignetteGradient) {
        ctx.fillStyle = vignetteGradient;
        ctx.fillRect(0, 0, width, height);
      }
      if (cfg.grain > 0.001 && grainPattern) {
        ctx.save();
        ctx.globalCompositeOperation = "overlay";
        ctx.globalAlpha = clamp(cfg.grain * 2.4, 0, 1);
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }
  };

  const update = (positionMs: number, playing: boolean, energy = 0): void => {
    if (disposed) return;
    const now = performance.now();
    const rawDt = lastNow > 0 ? (now - lastNow) / 1000 : 1 / 60;
    const dt = rawDt > 0.25 ? 1 / 60 : clamp(rawDt, 0, 0.1);
    lastNow = now;
    lastPlaying = playing;
    if (width <= 0) readSize();
    if (width <= 0) return;

    const safePosition = Number.isFinite(positionMs) ? Math.max(0, positionMs) : 0;
    lastPositionMs = safePosition;
    ensureCover();
    energyNow = damp(energyNow, clamp(Number.isFinite(energy) ? energy : 0, 0, 1), 5, dt);
    if (!playing && energyNow < 0.002) energyNow = 0;

    const spinSign = cfg.spinDirection === "ccw" ? -1 : 1;
    const targetOmega = playing && !cfg.staticMode ? (spinSign * cfg.rpm * TAU) / 60 : 0;
    omega = damp(omega, targetOmega, playing ? 3.1 : 1.5, dt);
    if (!playing && Math.abs(omega) < 0.005) omega = 0;
    rotation = (rotation + omega * dt) % TAU;

    if (song && song.durationMs > 0) {
      const targetArmProgress = clamp(safePosition / song.durationMs, 0, 1);
      armProgress = damp(armProgress, targetArmProgress, 2.6, dt);
      if (Math.abs(armProgress - targetArmProgress) < 0.001) {
        armProgress = targetArmProgress;
      }
    }
    const targetArmLift =
      cfg.isPreviewMode || cfg.staticMode ? 0 : cfg.armLiftOnPause && !playing ? 1 : 0;
    armLift = damp(armLift, targetArmLift, 8, dt);
    if (Math.abs(armLift - targetArmLift) < 0.002) {
      armLift = targetArmLift;
    }

    const effectivePosition = safePosition - safeOffset();
    const nextIndex = indexAt(effectivePosition);
    if (nextIndex !== activeIndex) {
      activeIndex = nextIndex;
      syncLayout();
      if (activeIndex >= 0) {
        for (let i = 0; i < views.length; i += 1) {
          if (i !== activeIndex) {
            applyLineStates(
              i,
              i < activeIndex ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY,
            );
          }
        }
        applyLineStates(activeIndex, effectivePosition);
      }
    } else if (activeIndex >= 0) {
      applyLineStates(activeIndex, effectivePosition);
    }
    syncTitleCard(effectivePosition);
    draw(effectivePosition, dt);

    if (!painted) {
      painted = true;
      options.onPainted?.();
    }
  };

  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    if (readSize() && width > 0 && ctx) {
      draw(lastPositionMs - safeOffset(), 0);
    }
  });
  resizeObserver.observe(root);

  refreshPalette();
  applyCssVars();
  ensureMotes();

  return {
    root,

    setOnSeek(handler) {
      onSeekHandler = handler;
      for (const view of views) {
        view.el.classList.toggle("is-seekable", Boolean(handler));
      }
    },

    setStyle(next: Partial<VinylSceneStyle>): void {
      if (disposed) return;
      const prevShowTranslation = cfg.showTranslation;
      cfg = { ...cfg, ...next };
      if (cfg.staticMode || cfg.isPreviewMode) {
        armLift = 0;
        omega = 0;
      }
      refreshPalette();
      applyCssVars();
      ensureMotes();
      if (prevShowTranslation !== cfg.showTranslation && song) {
        rebuildLines();
      } else {
        resetWordStates();
      }
      refreshCharStates();
      syncLayout();
      syncTrackText();
      if (width > 0 && ctx) draw(lastPositionMs - safeOffset(), 1 / 60);
    },

    setTint(tint: ZiluxTint | null): void {
      if (disposed) return;
      const usable = tint && tint.palette.length > 0 ? tint : null;
      const key = usable ? `${usable.mode}|${usable.palette.join(",")}` : "";
      if (key === tintKey) return;
      tintKey = key;
      lyricTint = usable;
      refreshPalette();
      applyCssVars();
      resetWordStates();
      refreshCharStates();
      syncLayout();
      if (width > 0 && ctx) draw(lastPositionMs - safeOffset(), 1 / 60);
    },

    setSong(input: ZiluxSongInput | null): void {
      if (disposed) return;
      const nextKey = input
        ? `${input.trackKey}|${input.lyricOffsetMs ?? 0}|${input.lines.length}|${computeLinesSignature(input)}`
        : "";
      if (nextKey === songKey && input) {
        song = input;
        lines = filterCreditLines(input);
        ensureCover();
        syncTrackText();
        if (width > 0 && ctx) draw(lastPositionMs - safeOffset(), 0);
        return;
      }
      songKey = nextKey;
      song = input;
      ensureCover();
      lines = input ? filterCreditLines(input) : [];
      keywords = [];
      refreshKeywords();
      rebuildLines();
      ensureMotes();
      const effectivePosition = lastPositionMs - safeOffset();
      activeIndex = indexAt(effectivePosition);
      syncTrackText();
      syncLayout();
      refreshCharStates();
      if (width > 0 && ctx) draw(effectivePosition, 0);
    },

    update,

    isAnimating(): boolean {
      if (disposed || cfg.staticMode || cfg.isPreviewMode) return false;
      const targetArmLift = cfg.armLiftOnPause && !lastPlaying ? 1 : 0;
      if (Math.abs(armLift - targetArmLift) > 0.002) return true;
      if (!lastPlaying && Math.abs(omega) > 0.005) return true;
      if (song && song.durationMs > 0) {
        const targetArm = clamp(lastPositionMs / song.durationMs, 0, 1);
        if (Math.abs(armProgress - targetArm) > 0.001) return true;
      }
      return false;
    },

    resize(): void {
      if (disposed) return;
      readSize();
      if (width > 0 && ctx) draw(lastPositionMs - safeOffset(), 0);
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      wordsLayer.removeEventListener("click", handleWordsClick);
      resizeObserver.disconnect();
      wordsLayer.textContent = "";
      views = [];
      lines = [];
      song = null;
      coverImg = null;
      coverReady = false;
      motes = [];
      root.remove();
    },
  };
}
