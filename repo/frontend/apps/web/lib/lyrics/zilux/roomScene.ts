/*
 * Adapted from Zilux2 (https://github.com/KaFuuChino2006/Zilux2, MIT License).
 * 3D depth-tunnel lyric scene engine with receding rug, particles, meteors, and word scatter.
 */
import { parseColorChannels } from "@/components/lyrics/folia/src/components/visualizer/colorMix";
import { extractZiluxKeywords, matchZiluxKeyword } from "@/lib/lyrics/zilux/keywords";
import { DEFAULT_ROOM_TUNING, resolveRoomSceneStyle } from "@/lib/lyrics/zilux/roomTuning";
import type { RoomSceneHandle, RoomSceneOptions, RoomSceneStyle } from "@/types/lyrics/zilux/room";
import type {
  ZiluxKeyword,
  ZiluxLineTiming,
  ZiluxSongInput,
  ZiluxTint,
} from "@/types/lyrics/zilux/song";

const CAM_ROLL_DAMP = 3.6;
const SHAKE_YAW = 0.013;
const SHAKE_PITCH = 0.0095;
const SHAKE_ROLL = 0.0075;
const SHAKE_X = 0.055;
const SHAKE_Y = 0.038;
const FOV_Y = (50 * Math.PI) / 180;
const WORD_MAX_FRAC = 0.18;
const WORD_MIN_FRAC = 0.046;
const FOG_NEAR_DEPTH = 6;
const FOG_FAR_DEPTH = 34;
const TAU = Math.PI * 2;

const PUNCTUATION_ONLY = /^[\s，。！？、；：,.!?;:'"“”‘’（）()【】[\]…—~～·-]+$/;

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
  "vocals arrangement",
  "vocal production",
  "vocal editor",
  "配唱",
  "和音",
  "伴唱",
  "人声",
  "录音师",
  "混音师",
];

const CREDIT_ROLE_HINT =
  /(作词|作曲|编曲|制作|监制|出品|发行|录音|混音|母带|和声|吉他|贝斯|键盘|弦乐|统筹|策划|营销|文案|视觉|设计|演唱|原唱|配唱|人声|声明|版权|许可|授权|本作品|词|曲|lyric|compos|arrang|produc|mix|master|record|engineer|vocal|guitar|bass|drum|piano|string|program|design|promo|market|publish|director|studio|copyright)/i;

function hexChannels(color: string): [number, number, number] {
  const ch = parseColorChannels(color);
  if (ch) return [Math.round(ch.r), Math.round(ch.g), Math.round(ch.b)];
  return [127, 214, 189];
}

function rgba(color: string, alpha: number): string {
  const [r, g, b] = hexChannels(color);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexChannels(a);
  const [r2, g2, b2] = hexChannels(b);
  const k = clamp(t, 0, 1);
  const to = (x: number, y: number): string =>
    Math.round(x + (y - x) * k)
      .toString(16)
      .padStart(2, "0");
  return `#${to(r1, r2)}${to(g1, g2)}${to(b1, b2)}`;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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

function looksLikeCreditPrefix(text: string): boolean {
  const compact = text.trim().toLowerCase();
  if (compact.length === 0 || compact.length > 40) return false;
  return CREDIT_PREFIXES.some((prefix) => compact.startsWith(prefix));
}

function looksLikeCreditLabeled(text: string): boolean {
  const raw = text.trim();
  if (raw.length === 0 || raw.length > 60) return false;
  const colon = raw.search(/[:：]/);
  if (colon <= 0 || colon > 26) return false;
  return CREDIT_ROLE_HINT.test(raw.slice(0, colon));
}

function creditLabel(text: string): string | null {
  const colon = text.search(/[:：]/);
  if (colon <= 0 || colon > 16) return null;
  const label = text.slice(0, colon).toLowerCase().replace(/\s+/g, "").replace(/by$/, "");
  return CREDIT_LABELS.has(label) ? label : null;
}

function looksLikeCredit(text: string): boolean {
  const raw = text.trim();
  if (creditLabel(raw)) return true;
  const compact = raw.toLowerCase().replace(/\s+/g, "").replace(/[:：]/g, "");
  return compact.length > 0 && compact.length <= 10 && CREDIT_LABELS.has(compact);
}

function looksLikeMetadata(text: string, index: number, title: string, artist: string): boolean {
  const raw = text.trim();
  if (!raw) return true;
  if (index <= 6 && looksLikeCredit(raw)) return true;
  if (index > 1) return false;
  const normalize = (value: string): string =>
    value
      .toLowerCase()
      .replace(/[（(][^）)]*[）)]/g, "")
      .replace(/[^0-9a-z一-\u9fff]+/g, "");
  const normalized = normalize(raw);
  const normalizedTitle = normalize(title);
  const normalizedArtist = normalize(artist);
  const hasDash = /\s[-–—]\s/.test(raw);
  const titleHit =
    normalizedTitle.length >= 2 &&
    (normalized.includes(normalizedTitle.slice(0, Math.min(8, normalizedTitle.length))) ||
      normalizedTitle.includes(normalized.slice(0, Math.min(8, normalized.length))));
  const artistHit =
    normalizedArtist.length >= 2 &&
    normalized.includes(normalizedArtist.slice(0, Math.min(6, normalizedArtist.length)));
  return hasDash && (titleHit || artistHit);
}

function segmentWords(
  line: ZiluxLineTiming,
): Array<{ endMs: number; startMs: number; text: string }> {
  const provided = line.words.filter(
    (word) => word.text.trim().length > 0 && !PUNCTUATION_ONLY.test(word.text),
  );
  if (provided.length > 0) {
    let cursor = line.timeMs;
    return provided.map((word) => {
      const start = Number.isFinite(word.startMs) ? Math.max(line.timeMs, word.startMs) : cursor;
      const end =
        Number.isFinite(word.endMs) && word.endMs > start
          ? word.endMs
          : start + Math.max(80, line.durationMs / provided.length);
      cursor = end;
      return { text: word.text.trim(), startMs: start, endMs: end };
    });
  }
  const tokens = (line.text.match(/[A-Za-z0-9'’-]+|[^\sA-Za-z0-9'’-]/g) ?? []).filter(
    (token) => token.trim().length > 0 && !PUNCTUATION_ONLY.test(token),
  );
  if (tokens.length === 0) return [];
  const weights = tokens.map((token) => Math.max(1, token.length));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const total = Math.max(600, line.durationMs);
  let cursor = line.timeMs;
  return tokens.map((text, index) => {
    const span = (total * (weights[index] ?? 1)) / totalWeight;
    const startMs = cursor;
    cursor += span;
    return { text, startMs, endMs: index === tokens.length - 1 ? line.timeMs + total : cursor };
  });
}

interface WordLayout {
  depth: number;
  endMs: number;
  entDelayMs: number;
  entDx: number;
  entDy: number;
  entMs: number;
  entRot: number;
  keyword?: ZiluxKeyword | null;
  nx: number;
  ny: number;
  pop: number;
  rot: number;
  sizeFrac: number;
  span: HTMLSpanElement | null;
  startMs: number;
  state: number;
  text: string;
  tintKey?: string;
}

interface LineLayout {
  durationMs: number;
  timeMs: number;
  words: WordLayout[];
  z: number;
}

interface Particle {
  alpha: number;
  depth: number;
  drift: number;
  size: number;
  speed: number;
  x: number;
  y: number;
}

const DEFAULT_FALLBACK_STYLE: RoomSceneStyle = resolveRoomSceneStyle(DEFAULT_ROOM_TUNING, {
  isDaylight: false,
  theme: {
    name: "monochrome",
    backgroundColor: "#09090b",
    primaryColor: "#ffffff",
    accentColor: "#7fd6bd",
    secondaryColor: "#a1a1aa",
    fontStyle: "sans",
    animationIntensity: "normal",
  },
});

export function createRoomScene(options: RoomSceneOptions = {}): RoomSceneHandle {
  let cfg: RoomSceneStyle = { ...DEFAULT_FALLBACK_STYLE, ...options.style };
  let onSeekHandler = options.onSeek;
  let lyricTint: ZiluxTint | null = null;
  let lyricTintKey = "";
  let keywords: ZiluxKeyword[] = [];
  let keywordSourceLines: string[] = [];

  const skyTop = (): string => cfg.bgTop;
  const skyBottom = (): string => cfg.bgBottom;
  const rugTint = (): string => cfg.rugColor;

  const root = document.createElement("div");
  root.className = "zl-room-scene";

  const canvas = document.createElement("canvas");
  canvas.className = "zlr-canvas";
  const grain = document.createElement("div");
  grain.className = "zlr-grain";
  const wordsLayer = document.createElement("div");
  wordsLayer.className = "zlr-words";

  const emptyEl = document.createElement("div");
  emptyEl.className = "zlr-empty";
  emptyEl.setAttribute("aria-hidden", "true");
  const emptyMainEl = document.createElement("span");
  emptyMainEl.className = "zlr-empty-main";
  emptyMainEl.textContent = options.emptyMainText ?? "Waiting for music";
  const emptySubEl = document.createElement("span");
  emptySubEl.className = "zlr-empty-sub";
  emptySubEl.textContent = options.emptySubText ?? "";
  emptyEl.append(emptyMainEl, emptySubEl);

  const titleCardEl = document.createElement("div");
  titleCardEl.className = "zlr-titlecard";
  titleCardEl.setAttribute("aria-hidden", "true");
  const titleKickerEl = document.createElement("span");
  titleKickerEl.className = "zlr-titlecard-kicker";
  titleKickerEl.textContent = options.nowPlayingLabel ?? "NOW PLAYING";
  const titleNameEl = document.createElement("span");
  titleNameEl.className = "zlr-titlecard-name";
  const titleArtistEl = document.createElement("span");
  titleArtistEl.className = "zlr-titlecard-artist";
  titleCardEl.append(titleKickerEl, titleNameEl, titleArtistEl);

  root.append(canvas, grain, wordsLayer, titleCardEl, emptyEl);

  const applyCssVars = (): void => {
    const style = root.style;
    style.setProperty("--zlr-font", cfg.fontFamilyStack);
    style.setProperty("--zlr-weight", String(cfg.fontWeight));
    style.setProperty("--zlr-track", `${cfg.letterSpacing}em`);
    style.setProperty("--zlr-c0", cfg.color);
    style.setProperty("--zlr-c1", cfg.sungColor);
    style.setProperty("--zlr-c2", cfg.activeColor);
    style.setProperty("--zlr-grain", String(cfg.grain));
    style.setProperty(
      "--zlr-bg",
      cfg.transparentBackground ? "transparent" : mixHex(skyTop(), skyBottom(), 0.5),
    );
    const [gr, gg, gb] = hexChannels(cfg.glowColor);
    const glowA = clamp(cfg.glow, 0, 2);
    style.setProperty(
      "--zlr-glow-shadow",
      `0 0 ${(22 * glowA).toFixed(1)}px rgba(${gr},${gg},${gb},${(0.55 * glowA).toFixed(3)}),` +
        `0 0 ${(64 * glowA).toFixed(1)}px rgba(${gr},${gg},${gb},${(0.26 * glowA).toFixed(3)})`,
    );
    grain.style.display = cfg.transparentBackground || cfg.grain <= 0 ? "none" : "";
    wordsLayer.style.display = cfg.showText ? "" : "none";
    titleCardEl.style.display = cfg.showText ? "" : "none";
    emptyEl.style.display = cfg.showText ? "" : "none";
  };

  applyCssVars();

  const ctx = canvas.getContext("2d", { alpha: true });
  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");

  const measure = (text: string, sizePx: number): number => {
    if (!measureCtx) return text.length * sizePx * 0.72;
    measureCtx.font = `${cfg.fontWeight} ${sizePx.toFixed(2)}px ${cfg.fontFamilyStack}`;
    return measureCtx.measureText(text).width;
  };

  let disposed = false;
  let painted = false;
  let song: ZiluxSongInput | null = null;
  let lastSongKey = "";
  let lines: LineLayout[] = [];
  let songKey = "";
  let sizeW = 0;
  let sizeH = 0;
  let dpr = 1;
  let displayFocus = 0;
  let camZ: number | null = null;
  let camRoll = 0;
  let rolls: number[] = [];
  const camView = { x: 0, y: cfg.camHeight, z: 0 };
  let shakeX = 0;
  let shakeY = 0;
  let shakeRoll = 0;
  let camCosRoll = 1;
  let camSinRoll = 0;
  let camRollEff = 0;
  let camCosYaw = 1;
  let camSinYaw = 0;
  let camCosPitch = 1;
  let camSinPitch = 0;
  let lastPositionMs = 0;
  let lastPlaying = false;
  let lastNow = 0;
  let clockNow = 0;
  let energyNow = 0;
  let emptyTimer: number | null = null;
  let emptyShown = false;
  let introTitleShown = false;
  let titleSizeCached = -1;

  const setIntroTitleShown = (next: boolean): void => {
    const effective = next && cfg.showText;
    if (effective === introTitleShown) return;
    introTitleShown = effective;
    titleCardEl.classList.toggle("is-on", effective);
    titleCardEl.setAttribute("aria-hidden", effective ? "false" : "true");
  };

  const syncTitleCard = (): void => {
    const name = song?.title?.trim() ?? "";
    const artist = song?.artist?.trim() ?? "";
    if (titleNameEl.textContent !== name) titleNameEl.textContent = name;
    if (titleArtistEl.textContent !== artist) titleArtistEl.textContent = artist;
    titleCardEl.classList.toggle("is-empty", name.length === 0);
    if (name.length === 0) setIntroTitleShown(false);
  };

  const setEmptyShown = (next: boolean): void => {
    const effective = next && cfg.showText;
    if (effective === emptyShown) return;
    emptyShown = effective;
    emptyEl.classList.toggle("is-on", effective);
    emptyEl.setAttribute("aria-hidden", effective ? "false" : "true");
  };

  const syncEmptyState = (hasLyrics: boolean): void => {
    if (emptyTimer !== null) {
      window.clearTimeout(emptyTimer);
      emptyTimer = null;
    }
    if (hasLyrics || !cfg.showText) {
      setEmptyShown(false);
      return;
    }
    emptyTimer = window.setTimeout(() => {
      emptyTimer = null;
      if (disposed) return;
      setEmptyShown(true);
    }, 900);
  };

  const lineEls = new Map<number, HTMLDivElement>();
  const lineAlpha = new Map<number, number>();
  let particles: Particle[] = [];
  let particlesCount = -1;

  const rebuildParticles = (): void => {
    const random = mulberry32(0x51f3a2c7);
    particles = Array.from({ length: Math.max(0, cfg.particleCount) }, () => ({
      x: (random() * 2 - 1) * 2.4,
      y: (random() * 2 - 1) * 0.95 + 0.12,
      depth: random() * 30,
      speed: 0.5 + random() * 1.5,
      size: 0.014 + random() * 0.05,
      alpha: 0.1 + random() * 0.2,
      drift: 0.2 + random() * 0.8,
    }));
    particlesCount = Math.max(0, cfg.particleCount);
  };

  const readSize = (): boolean => {
    const width = root.clientWidth || 1200;
    const height = root.clientHeight || 800;
    const nextDpr = clamp(window.devicePixelRatio || 1, 1, cfg.dpr);
    if (width === sizeW && height === sizeH && nextDpr === dpr) return false;
    sizeW = width;
    sizeH = height;
    dpr = nextDpr;
    canvas.width = Math.max(2, Math.round(width * dpr));
    canvas.height = Math.max(2, Math.round(height * dpr));
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    for (const line of lines) {
      for (const word of line.words) {
        if (word.span) {
          word.span.style.fontSize = `${(
            word.sizeFrac *
            sizeH *
            (cfg.keywordColors && word.keyword ? cfg.keywordScale : 1)
          ).toFixed(2)}px`;
        }
      }
    }
    return true;
  };

  const handleWordsClick = (event: MouseEvent): void => {
    if (!onSeekHandler) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const wordEl = target?.closest<HTMLElement>("[data-line-time]");
    if (!wordEl) return;
    const timeMs = Number(wordEl.dataset.lineTime);
    if (Number.isFinite(timeMs)) {
      event.stopPropagation();
      onSeekHandler(timeMs / 1000);
    }
  };
  wordsLayer.addEventListener("click", handleWordsClick);

  const placeLine = (
    tokens: Array<{ endMs: number; startMs: number; text: string }>,
    seed: number,
    width: number,
    height: number,
  ): WordLayout[] => {
    if (tokens.length === 0) return [];
    const areaHalfW = cfg.spreadX * width;
    const top = -cfg.areaTop * height;
    const bottom = -cfg.areaBottom * height;
    const areaHeight = Math.max(1, bottom - top);
    const pad = height * 0.03;
    const rowsNeeded = tokens.length <= 4 ? 1 : tokens.length <= 8 ? 2 : 3;
    const sizeCap = (areaHeight / rowsNeeded - pad) / 1.16;
    let baseFrac =
      clamp(0.42 / Math.pow(tokens.length, 0.6), WORD_MIN_FRAC, WORD_MAX_FRAC) * cfg.sizeScale;
    baseFrac = Math.min(baseFrac, sizeCap / height);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const random = mulberry32((seed + attempt * 0x9e3779b1) >>> 0);
      const boxes: Array<{ h: number; w: number; x: number; y: number }> = [];
      const result: WordLayout[] = [];
      let failed = false;
      for (const token of tokens) {
        const sizeFrac = baseFrac * (0.94 + random() * 0.12);
        let sizePx = sizeFrac * height;
        let textWidth = measure(token.text, sizePx) + sizePx * 0.06;
        const maxWidth = width * 0.82;
        if (textWidth > maxWidth) {
          const scale = maxWidth / textWidth;
          sizePx *= scale;
          textWidth = maxWidth;
        }
        const textHeight = sizePx * 1.16;
        const halfW = Math.max(1, Math.min(areaHalfW - textWidth / 2, areaHalfW * 0.96));
        const usableTop = top + textHeight / 2;
        const usableBottom = bottom - textHeight / 2;
        let box: { h: number; w: number; x: number; y: number } | null = null;
        for (let tries = 0; tries < 700; tries += 1) {
          const cx = (random() * 2 - 1) * Math.max(0, halfW);
          const span = Math.max(1, usableBottom - usableTop);
          const cy = usableTop + random() * span;
          const candidate = { x: cx, y: cy, w: textWidth + pad * 1.2, h: textHeight + pad };
          let overlap = false;
          for (const placed of boxes) {
            if (
              Math.abs(placed.x - candidate.x) < (placed.w + candidate.w) / 2 &&
              Math.abs(placed.y - candidate.y) < (placed.h + candidate.h) / 2
            ) {
              overlap = true;
              break;
            }
          }
          if (!overlap) {
            box = candidate;
            break;
          }
        }
        if (!box) {
          failed = true;
          break;
        }
        boxes.push(box);
        result.push({
          text: token.text,
          startMs: token.startMs,
          endMs: token.endMs,
          nx: box.x / width,
          ny: box.y / height,
          sizeFrac: sizePx / height,
          depth: (random() * 1.6 - 0.7) * cfg.depthSpread,
          rot: (random() * 2 - 1) * cfg.rotation,
          entMs: cfg.entrance
            ? (200 + random() * 220) * Math.max(0.001, cfg.entranceMs / 320)
            : 0.001,
          entDelayMs: cfg.entrance ? random() * 70 : 0,
          entDx: (random() * 2 - 1) * 30,
          entDy: (random() * 2 - 1) * 24,
          entRot: (random() * 2 - 1) * 3.2,
          span: null,
          state: -1,
          pop: 0,
        });
      }
      if (!failed) return result;
      baseFrac *= 0.86;
    }

    const result: WordLayout[] = [];
    const count = Math.max(1, tokens.length);
    tokens.forEach((token, index) => {
      result.push({
        text: token.text,
        startMs: token.startMs,
        endMs: token.endMs,
        nx: count > 1 ? (index / (count - 1) - 0.5) * 0.72 : 0,
        ny: -0.14,
        sizeFrac: WORD_MIN_FRAC * cfg.sizeScale,
        depth: 0,
        rot: 0,
        entMs: cfg.entrance ? Math.max(1, cfg.entranceMs) : 0.001,
        entDelayMs: index * 40,
        entDx: 0,
        entDy: 18,
        entRot: 0,
        span: null,
        state: -1,
        pop: 0,
      });
    });
    return result;
  };

  const lineTextOf = (line: ZiluxLineTiming): string => {
    const raw = line.text.trim();
    if (raw) return raw;
    return line.words
      .map((word, index) => `${index > 0 && word.spaceBefore ? " " : ""}${word.text}`)
      .join("");
  };

  const refreshKeywords = (): void => {
    const palette =
      lyricTint && lyricTint.mode !== "solid" && lyricTint.palette.length > 0
        ? lyricTint.palette
        : null;
    keywords = extractZiluxKeywords(
      keywordSourceLines.map((text) => ({ text, words: [] })),
      palette,
    );
    for (const line of lines) {
      for (const word of line.words) word.keyword = matchZiluxKeyword(word.text, keywords);
    }
  };

  const buildLayout = (input: ZiluxSongInput): void => {
    const width = sizeW || 1200;
    const height = sizeH || 800;
    let inCreditBlock = false;
    const filtered = input.lines.filter((line, index) => {
      if (index <= 40 && looksLikeCreditPrefix(line.text)) {
        inCreditBlock = true;
        return false;
      }
      if (index <= 40 && looksLikeCreditLabeled(line.text)) {
        inCreditBlock = true;
        return false;
      }
      if (looksLikeMetadata(line.text, index, input.title ?? "", input.artist ?? "")) {
        inCreditBlock = true;
        return false;
      }
      if (index <= 20 && inCreditBlock) {
        const raw = line.text.trim();
        const short = raw.length > 0 && raw.length <= 12;
        const prose = /[，。！？、,.!?]/.test(raw);
        const lyricish =
          /[的了是在有我你他她它们吗呢吧啊这那都很又还也把被让给对从向于与和及就才再没不太过到说看想要会能可]/.test(
            raw,
          );
        if (short && !prose && !lyricish) return false;
      }
      inCreditBlock = false;
      return true;
    });
    const lyricLines = filtered.length > 0 ? filtered : [...input.lines];
    songKey = `${input.trackKey ?? ""}|${input.title}|${input.artist}|${lyricLines.length}`;
    const pathRandom = mulberry32(hashSeed(`${songKey}::camera`));
    let camPath = 0;
    const cameraPath = lyricLines.map((_, index) => {
      if (index > 0) camPath += pathRandom() < cfg.pullChance ? cfg.pullDistance : -cfg.lineGap;
      return camPath;
    });
    const rollRandom = mulberry32(hashSeed(`${songKey}::roll`));
    rolls = lyricLines.map((_, index) => {
      if (index === 0) return 0;
      const direction = rollRandom() < 0.5 ? -1 : 1;
      const rollMin = (cfg.rollMin * Math.PI) / 180;
      const rollMax = Math.max(rollMin, (cfg.rollMax * Math.PI) / 180);
      return direction * (rollMin + rollRandom() * (rollMax - rollMin));
    });
    lines = lyricLines.map((line, index) => ({
      timeMs: line.timeMs,
      durationMs: Math.max(300, line.durationMs),
      z: (cameraPath[index] ?? 0) - cfg.focusDepth,
      words: placeLine(segmentWords(line), hashSeed(`${songKey}#${index}`), width, height),
    }));
    keywordSourceLines = lyricLines.map(lineTextOf);
    refreshKeywords();
    camZ = null;
    particlesCount = -1;
    lineAlpha.clear();
    for (const el of lineEls.values()) el.remove();
    lineEls.clear();
  };

  const relayout = (): void => {
    if (song) {
      buildLayout(song);
      readSize();
    }
  };

  const handleFontsReady = () => {
    if (disposed) return;
    relayout();
  };
  if (typeof document !== "undefined" && document.fonts?.ready) {
    void document.fonts.ready.then(handleFontsReady);
  }

  const dropLineEl = (index: number): void => {
    const el = lineEls.get(index);
    if (!el) return;
    el.remove();
    lineEls.delete(index);
    const line = lines[index];
    if (line) for (const word of line.words) word.span = null;
    lineAlpha.delete(index);
  };

  const ensureLineEl = (index: number): HTMLDivElement | null => {
    const existing = lineEls.get(index);
    if (existing) return existing;
    const line = lines[index];
    if (!line) return null;
    const el = document.createElement("div");
    el.className = "zlr-line";
    el.style.zIndex = String(600 - index);
    for (const word of line.words) {
      const span = document.createElement("span");
      span.className = onSeekHandler ? "zlr-word is-seekable" : "zlr-word";
      span.textContent = word.text;
      span.dataset.lineTime = String(line.timeMs);
      span.style.fontSize = `${(
        word.sizeFrac *
        sizeH *
        (cfg.keywordColors && word.keyword ? cfg.keywordScale : 1)
      ).toFixed(2)}px`;
      span.style.opacity = "0";
      span.dataset.state = "0";
      el.appendChild(span);
      word.span = span;
      word.state = 0;
    }
    wordsLayer.appendChild(el);
    lineEls.set(index, el);
    return el;
  };

  const indexAt = (timeMs: number): number => {
    const first = lines[0];
    if (!first) return -1;
    const lyricTime = timeMs - 1;
    if (lyricTime < first.timeMs) return 0;
    let low = 0;
    let high = lines.length - 1;
    let answer = 0;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const line = lines[mid];
      if (line && line.timeMs <= lyricTime) {
        answer = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return answer;
  };

  const lineProgressAt = (index: number, timeMs: number): number => {
    const line = lines[index];
    if (!line) return 0;
    return clamp((timeMs - line.timeMs) / Math.max(360, line.durationMs), 0, 1);
  };

  let gradientCache: CanvasGradient | null = null;
  let glowCache: CanvasGradient | null = null;
  let bloomCache: CanvasGradient | null = null;
  let vignetteCache: CanvasGradient | null = null;
  let cacheW = 0;
  let cacheH = 0;

  const rebuildGradients = (width: number, height: number): void => {
    if (!ctx) return;
    const angle = (cfg.bgAngle * Math.PI) / 180;
    const dirX = Math.sin(angle);
    const dirY = Math.cos(angle);
    const span = Math.hypot(width, height) * 0.62;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const sky = ctx.createLinearGradient(
      cx - dirX * span,
      cy - dirY * span,
      cx + dirX * span,
      cy + dirY * span,
    );
    const top = skyTop();
    const bottom = skyBottom();
    sky.addColorStop(0, top);
    sky.addColorStop(0.35, mixHex(top, bottom, 0.35));
    sky.addColorStop(0.7, mixHex(top, bottom, 0.72));
    sky.addColorStop(1, bottom);
    gradientCache = sky;

    const glowStrength = clamp(cfg.centerGlow, 0, 1);
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.44,
      0,
      width * 0.5,
      height * 0.44,
      width * 0.32,
    );
    glow.addColorStop(0, `rgba(255,252,246,${(0.2 * glowStrength).toFixed(3)})`);
    glow.addColorStop(0.55, `rgba(255,252,246,${(0.075 * glowStrength).toFixed(3)})`);
    glow.addColorStop(1, "rgba(255,252,246,0)");
    glowCache = glow;

    const bloom = ctx.createRadialGradient(
      width * 0.12,
      height * 0.03,
      0,
      width * 0.12,
      height * 0.03,
      width * 0.62,
    );
    bloom.addColorStop(0, "rgba(255,255,252,.3)");
    bloom.addColorStop(0.4, "rgba(255,255,252,.12)");
    bloom.addColorStop(1, "rgba(255,255,252,0)");
    bloomCache = bloom;

    const vignetteStrength = clamp(cfg.vignette, 0, 1);
    const vignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      height * 0.24,
      width * 0.5,
      height * 0.5,
      width * 0.78,
    );
    vignette.addColorStop(0, "rgba(18,74,60,0)");
    vignette.addColorStop(0.55, `rgba(16,72,58,${(0.06 * (vignetteStrength / 0.42)).toFixed(3)})`);
    vignette.addColorStop(1, `rgba(10,58,47,${vignetteStrength.toFixed(3)})`);
    vignetteCache = vignette;

    cacheW = width;
    cacheH = height;
  };

  const projectWorld = (
    wx: number,
    wy: number,
    wz: number,
  ): { depth: number; x: number; y: number } => {
    const dx = wx - camView.x;
    const dy = wy - camView.y;
    const dz = wz - camView.z;
    const y1 = dy * camCosPitch - dz * camSinPitch;
    const z1 = dy * camSinPitch + dz * camCosPitch;
    const x2 = dx * camCosYaw - z1 * camSinYaw;
    const z2 = dx * camSinYaw + z1 * camCosYaw;
    const depth = Math.max(0.05, -z2);
    const focal = (sizeH * 0.5) / Math.tan(FOV_Y * 0.5);
    const rx = (focal * x2) / depth;
    const ry = (-focal * y1) / depth;
    return {
      x: sizeW * 0.5 + rx * camCosRoll - ry * camSinRoll,
      y: sizeH * 0.5 + rx * camSinRoll + ry * camCosRoll,
      depth,
    };
  };

  const drawMeteors = (time: number): void => {
    if (!ctx) return;
    const count = Math.round(cfg.streakCount);
    if (count <= 0 || cfg.streakStrength <= 0) return;
    const random = mulberry32(0x2f6e1b3d);
    const speed = clamp(cfg.streakSpeed, 0.05, 4);
    const tailScale = clamp(cfg.streakLength, 0.01, 1);
    const widthScale = clamp(cfg.streakWidth, 0.3, 2.5);
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 0; i < count; i += 1) {
      const angle = random() * TAU;
      const reach = 0.7 + random() * 5.2;
      const bx = Math.cos(angle) * reach;
      const by = Math.sin(angle) * reach * 0.72;
      const vx = (random() * 2 - 1) * 0.12;
      const vy = (random() * 2 - 1) * 0.08;
      const period = 2100 + random() * 3800;
      const phase0 = random();
      const toward = random() < 0.72;
      const strength = 0.55 + random() * 0.45;
      const tRaw = (time * speed) / period + phase0;
      const t = tRaw - Math.floor(tRaw);
      const envelope = Math.sin(Math.PI * t);
      if (envelope <= 0.02) continue;
      const nearDepth = 1.4;
      const farDepth = 30;
      const headDepth = toward
        ? farDepth - (farDepth - nearDepth) * t
        : nearDepth + (farDepth - nearDepth) * t;
      const trail = 2 + tailScale * 13;
      const tailDepth = toward ? headDepth + trail : Math.max(nearDepth * 0.9, headDepth - trail);
      const drift = time * 0.00012;
      const head = projectWorld(
        bx + vx * 40 + Math.sin(drift + i) * 0.12,
        by + vy * 40 + Math.cos(drift * 1.3 + i) * 0.1,
        camView.z - headDepth,
      );
      const tail = projectWorld(
        bx + vx * 40 + Math.sin(drift + i) * 0.12,
        by + vy * 40 + Math.cos(drift * 1.3 + i) * 0.1,
        camView.z - tailDepth,
      );
      const lengthPx = Math.hypot(head.x - tail.x, head.y - tail.y);
      if (lengthPx < 2) continue;
      const near = clamp(1 - (headDepth - nearDepth) / (farDepth - nearDepth), 0, 1);
      const alpha =
        (0.16 + near * 0.55) * cfg.streakStrength * envelope * strength * (toward ? 1 : 0.55);
      const farFade = clamp((farDepth - headDepth) / 6, 0, 1);
      const nearFade = clamp((headDepth - nearDepth) / 1.6, 0, 1);
      const fade = alpha * farFade * nearFade;
      if (fade <= 0.01) continue;
      const thickness = (0.7 + near * 2.2) * clamp(cfg.streakStrength, 0.2, 3) * 0.8 * widthScale;
      ctx.strokeStyle = `rgba(255,255,255,${(fade * 0.3).toFixed(3)})`;
      ctx.lineWidth = thickness * (2.4 + near * 3.2);
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();

      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.55, `rgba(255,255,255,${(fade * 0.5).toFixed(3)})`);
      grad.addColorStop(1, `rgba(255,255,255,${fade.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = thickness * (0.7 + near * 1.6);
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();

      const glowRadius = (2 + near * 6) * (0.6 + 0.4 * widthScale);
      if (glowRadius > 2.2) {
        const headGlow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, glowRadius);
        headGlow.addColorStop(0, `rgba(255,255,255,${Math.min(1, fade * 1.8).toFixed(3)})`);
        headGlow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = headGlow;
        ctx.beginPath();
        ctx.arc(head.x, head.y, glowRadius, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  const drawRug = (width: number, time: number): void => {
    if (!ctx || !cfg.rugVisible || cfg.rugOpacity <= 0) return;
    const rugOpacity = clamp(cfg.rugOpacity, 0, 1);
    const scroll = (time * 0.00018) % cfg.rugBandGap;
    const nearZ = camView.z - cfg.rugNear;
    const farZ = camView.z - cfg.rugFar;
    const halfW = cfg.rugWidth;
    const nearY = projectWorld(0, 0, nearZ).y;
    const farY = projectWorld(0, 0, farZ).y;
    ctx.save();

    const leftNear = projectWorld(-halfW, 0, nearZ);
    const rightNear = projectWorld(halfW, 0, nearZ);
    const leftFar = projectWorld(-halfW, 0, farZ);
    const rightFar = projectWorld(halfW, 0, farZ);
    const body = new Path2D();
    body.moveTo(leftNear.x, leftNear.y);
    body.lineTo(leftFar.x, leftFar.y);
    body.lineTo(rightFar.x, rightFar.y);
    body.lineTo(rightNear.x, rightNear.y);
    body.closePath();
    const bodyGradient = ctx.createLinearGradient(0, farY, 0, nearY);
    bodyGradient.addColorStop(0, rgba(rugTint(), 0));
    bodyGradient.addColorStop(0.12, rgba(rugTint(), 0.34 * rugOpacity));
    bodyGradient.addColorStop(0.42, rgba(rugTint(), 0.72 * rugOpacity));
    bodyGradient.addColorStop(1, rgba(rugTint(), 0.92 * rugOpacity));
    ctx.fillStyle = bodyGradient;
    ctx.shadowColor = rgba(rugTint(), 0.4 * rugOpacity);
    ctx.shadowBlur = Math.max(10, width * 0.014);
    ctx.fill(body);
    ctx.shadowBlur = 0;

    const bandHalf = cfg.rugBandGap * 0.14;
    const bandBase = camView.z - scroll;
    const firstBand = Math.ceil((bandBase - cfg.rugFar) / cfg.rugBandGap);
    const lastBand = Math.floor((bandBase - cfg.rugNear) / cfg.rugBandGap);
    const stripeTint = mixHex(rugTint(), "#7f9a8f", 0.55);
    for (let band = firstBand; band <= lastBand; band += 1) {
      const worldZ = band * cfg.rugBandGap + scroll;
      const depthMid = camView.z - worldZ;
      const fog = smoothstep(cfg.rugFar * 1.2, cfg.rugFar * 0.32, depthMid);
      const nearFade = smoothstep(cfg.rugNear * 0.92, cfg.rugNear * 1.9, depthMid);
      const accent = band % 4 === 0 ? 1.6 : 1;
      const alpha = 0.24 * accent * fog * nearFade * rugOpacity;
      if (alpha <= 0.004) continue;
      const bandFarL = projectWorld(-halfW, 0, worldZ - bandHalf);
      const bandFarR = projectWorld(halfW, 0, worldZ - bandHalf);
      const bandNearR = projectWorld(halfW, 0, worldZ + bandHalf);
      const bandNearL = projectWorld(-halfW, 0, worldZ + bandHalf);
      ctx.beginPath();
      ctx.moveTo(bandFarL.x, bandFarL.y);
      ctx.lineTo(bandFarR.x, bandFarR.y);
      ctx.lineTo(bandNearR.x, bandNearR.y);
      ctx.lineTo(bandNearL.x, bandNearL.y);
      ctx.closePath();
      ctx.fillStyle = rgba(stripeTint, alpha);
      ctx.fill();
    }

    for (const side of [-1, 1]) {
      const x = side * (halfW - 0.13);
      const edgeNear = projectWorld(x, 0, nearZ);
      const edgeFar = projectWorld(x, 0, farZ);
      const stitchGradient = ctx.createLinearGradient(0, farY, 0, nearY);
      stitchGradient.addColorStop(0, rgba(stripeTint, 0));
      stitchGradient.addColorStop(0.5, rgba(stripeTint, 0.2 * rugOpacity));
      stitchGradient.addColorStop(1, rgba(stripeTint, 0.42 * rugOpacity));
      ctx.strokeStyle = stitchGradient;
      ctx.lineWidth = Math.max(1.4, width * 0.002);
      ctx.beginPath();
      ctx.moveTo(edgeFar.x, edgeFar.y);
      ctx.lineTo(edgeNear.x, edgeNear.y);
      ctx.stroke();
    }

    if (!cfg.transparentBackground) {
      const haze = mixHex(skyTop(), skyBottom(), 0.45);
      const dissolve = ctx.createLinearGradient(0, farY, 0, farY + (nearY - farY) * 0.26);
      dissolve.addColorStop(0, rgba(haze, 0.96));
      dissolve.addColorStop(0.4, rgba(haze, 0.58));
      dissolve.addColorStop(1, rgba(haze, 0));
      ctx.save();
      ctx.clip(body);
      ctx.fillStyle = dissolve;
      ctx.fillRect(
        Math.min(leftFar.x, leftNear.x) - 2,
        farY - 40,
        Math.abs(rightFar.x - leftFar.x) + 4,
        nearY - farY + 80,
      );
      ctx.restore();
    }
    ctx.restore();
  };

  const drawParticles = (width: number, height: number, time: number): void => {
    if (!ctx) return;
    if (Math.round(cfg.particleCount) !== particlesCount) rebuildParticles();
    if (width < 2 || height < 2 || particles.length === 0) return;
    const focal = (height * 0.5) / Math.tan(FOV_Y / 2);
    const range = 30;
    const near = 1.2;
    const curZ = camView.z;
    ctx.save();
    for (const particle of particles) {
      const raw = curZ + particle.depth + time * 0.001 * particle.speed;
      const depth = ((((raw - near) % range) + range) % range) + near;
      const wobbleX = Math.sin(time * 0.00013 * particle.drift + particle.depth) * 0.07;
      const wobbleY =
        Math.cos(time * 0.00011 * particle.drift * cfg.particleDrift + particle.depth * 1.7) * 0.05;
      const projected = projectWorld(particle.x + wobbleX, particle.y + wobbleY, curZ - depth);
      const radius = Math.min(
        9,
        Math.max(0.35, (particle.size * cfg.particleSize * focal) / depth),
      );
      const nearFade = Math.min(1, Math.max(0, (depth - near) / 1.4));
      const farFade = Math.min(1, Math.max(0, (range - depth) / 9));
      const alpha = particle.alpha * cfg.particleBrightness * nearFade * farFade * 0.9;
      if (alpha <= 0.004) continue;
      const glow = radius * 2.6;
      const grad = ctx.createRadialGradient(
        projected.x,
        projected.y,
        0,
        projected.x,
        projected.y,
        glow,
      );
      grad.addColorStop(0, `rgba(255,252,246,${alpha.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255,252,246,${(alpha * 0.4).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255,252,246,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, glow, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  const drawBackground = (time: number): void => {
    if (!ctx) return;
    const width = sizeW;
    const height = sizeH;
    if (width < 2 || height < 2) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cfg.transparentBackground) {
      ctx.clearRect(0, 0, width, height);
      drawMeteors(time);
      drawRug(width, time);
      drawParticles(width, height, time);
      return;
    }
    if (
      cacheW !== width ||
      cacheH !== height ||
      !gradientCache ||
      !glowCache ||
      !vignetteCache ||
      !bloomCache
    ) {
      rebuildGradients(width, height);
    }
    if (gradientCache) {
      ctx.fillStyle = gradientCache;
      ctx.fillRect(0, 0, width, height);
    }
    drawMeteors(time);
    if (glowCache) {
      ctx.fillStyle = glowCache;
      ctx.fillRect(0, 0, width, height);
    }
    if (bloomCache) {
      ctx.fillStyle = bloomCache;
      ctx.fillRect(0, 0, width, height);
    }
    drawRug(width, time);
    drawParticles(width, height, time);
    if (vignetteCache) {
      ctx.fillStyle = vignetteCache;
      ctx.fillRect(0, 0, width, height);
    }
  };

  const renderWords = (timeMs: number, dt: number): void => {
    if (!cfg.showText) return;
    const width = sizeW;
    const height = sizeH;
    if (lines.length === 0 || camZ === null) return;
    const focal = (height * 0.5) / Math.tan(FOV_Y * 0.5);
    const planeUnit = cfg.focusDepth / focal;
    const active = displayFocus;
    const activeProgress = lineProgressAt(active, timeMs);
    const windowStart = Math.max(0, active - cfg.neighborLines - 1);
    const windowEnd = Math.min(lines.length - 1, active + cfg.neighborLines + 4);
    for (let index = windowStart; index <= windowEnd; index += 1) ensureLineEl(index);
    for (const index of [...lineEls.keys()]) {
      if (index < windowStart || index > windowEnd) dropLineEl(index);
    }

    for (let index = windowStart; index <= windowEnd; index += 1) {
      const line = lines[index];
      if (!line) continue;
      const depth = camZ - line.z;
      const distance = index - active;
      let base: number;
      if (distance === 0) base = 1;
      else if (distance > 0) {
        const anticipation = cfg.staticMode ? 0.85 : smoothstep(0.66, 1, activeProgress);
        base = Math.max(0.02, 0.1 * Math.pow(0.4, distance - 1)) * anticipation * cfg.fadeGhost;
      } else {
        base = Math.max(0, 0.18 * Math.pow(0.38, -distance - 1)) * cfg.fadeGhost;
      }
      const fog = smoothstep(FOG_FAR_DEPTH, FOG_NEAR_DEPTH, depth);
      const targetAlpha = base * fog;
      const previous = lineAlpha.get(index) ?? targetAlpha;
      const smoothed = damp(previous, targetAlpha, 6.5, dt);
      lineAlpha.set(index, smoothed);
      const lineEl = lineEls.get(index);
      if (lineEl) {
        const blurPx = index === active ? 0 : Math.min(2.4, (1 - smoothed) * 3.4);
        const blurValue = blurPx > 0.25 ? `blur(${blurPx.toFixed(2)}px)` : "";
        if (lineEl.style.filter !== blurValue) lineEl.style.filter = blurValue;
        const stacking = String(Math.max(1, 4000 - Math.round(depth * 40)));
        if (lineEl.style.zIndex !== stacking) lineEl.style.zIndex = stacking;
      }

      for (const word of line.words) {
        const span = word.span;
        if (!span) continue;
        const wordDepth = depth + word.depth;
        const nearFade = smoothstep(4.2, 6.4, wordDepth);
        const fade = smoothed * nearFade;
        if (wordDepth <= 1.2 || fade <= 0.012) {
          if (span.style.opacity !== "0") span.style.opacity = "0";
          continue;
        }
        const entrance =
          cfg.entrance && !cfg.staticMode && !cfg.isPreviewMode
            ? clamp((timeMs - word.startMs - word.entDelayMs) / word.entMs, 0, 1)
            : 1;
        if (entrance <= 0) {
          if (span.style.opacity !== "0") span.style.opacity = "0";
          if (span.style.filter !== "") span.style.filter = "";
          continue;
        }
        const ease = 1 - Math.pow(1 - entrance, 3);
        let state = 0;
        if (distance < 0) state = 1;
        else if (distance === 0) {
          if (timeMs >= word.endMs) state = 1;
          else if (timeMs >= word.startMs) state = 2;
        }
        if (state !== word.state) {
          span.dataset.state = String(state);
          word.state = state;
        }

        const keyword = cfg.keywordColors ? (word.keyword ?? null) : null;
        let finalColor = "";
        if (lyricTint && lyricTint.mode !== "solid" && lyricTint.palette.length > 0) {
          const palette = lyricTint.palette;
          const baseColor = keyword
            ? keyword.color
            : (palette[Math.min(state, palette.length - 1)] ?? palette[0] ?? "#ffffff");
          const lighten = keyword ? (state === 2 ? 0.22 : state === 1 ? 0.12 : 0.04) : 0;
          finalColor = lighten > 0 ? mixHex(baseColor, "#ffffff", lighten) : baseColor;
        } else if (keyword) {
          finalColor = mixHex(
            keyword.color,
            "#ffffff",
            state === 2 ? 0.22 : state === 1 ? 0.1 : 0.02,
          );
        }

        if (finalColor) {
          const tintKey = `${state}|${finalColor}|${cfg.glow}|${keyword ? 1 : 0}`;
          if (word.tintKey !== tintKey) {
            word.tintKey = tintKey;
            span.style.color = finalColor;
            if (state === 2) {
              const [tr, tg, tb] = hexChannels(finalColor);
              const glowA = clamp(cfg.glow, 0, 2);
              span.style.textShadow =
                `0 0 ${(22 * glowA).toFixed(1)}px rgba(${tr},${tg},${tb},${(0.55 * glowA).toFixed(3)}),` +
                `0 0 ${(64 * glowA).toFixed(1)}px rgba(${tr},${tg},${tb},${(0.26 * glowA).toFixed(3)}),` +
                "0 12px 32px rgba(19,83,66,0.24)";
            } else {
              span.style.textShadow = "";
            }
          }
        } else if (word.tintKey) {
          word.tintKey = undefined;
          span.style.color = "";
          span.style.textShadow = "";
        }

        word.pop = damp(word.pop, state === 2 ? 1 : 0, 14, dt);
        const enterScale = 1 + 0.22 * (1 - ease);
        const scale =
          (cfg.focusDepth / wordDepth) *
          enterScale *
          (1 + word.pop * (0.05 + energyNow * 0.03 * cfg.energy));
        const seedPhase = word.nx * 41.7 + word.ny * 23.3;
        const floatX = cfg.staticMode ? 0 : Math.sin(clockNow * 0.00042 + seedPhase) * 2.4;
        const floatY = cfg.staticMode ? 0 : Math.sin(clockNow * 0.00061 + seedPhase * 1.7) * 3.2;
        const projected = projectWorld(
          word.nx * width * planeUnit,
          cfg.camHeight - word.ny * height * planeUnit,
          line.z - word.depth,
        );
        const x = projected.x + floatX + word.entDx * (1 - ease);
        const y = projected.y + floatY + word.entDy * (1 - ease);
        const stateAlpha =
          state === 2 ? cfg.activeOpacity : state === 1 ? cfg.sungOpacity : cfg.unsungOpacity;
        const alpha = clamp(fade * stateAlpha * ease, 0, 1);
        span.style.opacity = alpha.toFixed(3);
        const blurPx = (1 - ease) * 4.5;
        const blurValue = blurPx > 0.2 ? `blur(${blurPx.toFixed(2)}px)` : "";
        if (span.style.filter !== blurValue) span.style.filter = blurValue;
        const angle = word.rot + word.entRot * (1 - ease) + camRollEff * (180 / Math.PI);
        span.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${angle.toFixed(2)}deg) translate(-50%, -50%)`;
      }
    }
  };

  const render = (positionMs: number, playing: boolean, energy: number): void => {
    const now = performance.now();
    const dt = lastNow > 0 ? clamp((now - lastNow) / 1000, 0.001, 0.08) : 0.016;
    lastNow = now;
    clockNow = now;
    energyNow = damp(energyNow, clamp(energy, 0, 1), 6, dt);
    readSize();
    if (sizeW < 2 || sizeH < 2) return;

    const safePosition = Number.isFinite(positionMs) ? positionMs : 0;
    const safeOffset = Number.isFinite(song?.lyricOffsetMs ?? 0) ? (song?.lyricOffsetMs ?? 0) : 0;
    const timeMs = safePosition + safeOffset;
    if (song && lines.length > 0) {
      const index = indexAt(timeMs);
      const firstWordStart = (i: number): number => {
        const l = lines[i];
        if (!l) return 0;
        return l.words[0]?.startMs ?? l.timeMs;
      };
      let focus = index;
      while (focus > 0 && timeMs < firstWordStart(focus) - 60) focus -= 1;
      displayFocus = focus;
      const progress = lineProgressAt(focus, timeMs);
      const line = lines[focus];
      if (line) {
        const creep = smoothstep(0, 1, progress) * cfg.creep;
        const targetZ = line.z + cfg.focusDepth - creep;
        const targetRoll = rolls[focus] ?? 0;
        const snap =
          camZ === null || !Number.isFinite(camZ) || Math.abs(safePosition - lastPositionMs) > 1500;
        if (snap) {
          camZ = targetZ;
          camRoll = targetRoll;
        } else {
          camZ = damp(camZ ?? targetZ, targetZ, playing ? 3.4 : 8, dt);
          camRoll = damp(camRoll, targetRoll, CAM_ROLL_DAMP, dt);
        }
      }
    } else if (camZ === null) {
      camZ = 0;
    }

    const shakeT = cfg.staticMode ? 0 : clockNow * 0.001;
    const shakeAmp = cfg.staticMode ? 0 : (playing ? 1 : 0.62) * clamp(cfg.shake, 0, 3);
    const wobble = (a: number, b: number, c: number): number =>
      Math.sin(shakeT * a) * 0.58 +
      Math.sin(shakeT * b + 1.3) * 0.29 +
      Math.sin(shakeT * c + 2.6) * 0.13;
    shakeX = wobble(0.61, 1.37, 2.53) * SHAKE_X * shakeAmp;
    shakeY = wobble(0.73, 1.61, 2.91) * SHAKE_Y * shakeAmp;
    shakeRoll = wobble(0.94, 2.21, 3.61) * SHAKE_ROLL * shakeAmp;
    const shakeYaw = wobble(0.83, 1.97, 3.11) * SHAKE_YAW * shakeAmp;
    const shakePitch = wobble(0.67, 1.79, 3.37) * SHAKE_PITCH * shakeAmp;

    camRollEff = camRoll + shakeRoll;
    camView.x = shakeX;
    camView.y = cfg.camHeight + shakeY;
    camView.z = camZ !== null && Number.isFinite(camZ) ? camZ : 0;
    camCosRoll = Math.cos(camRollEff);
    camSinRoll = Math.sin(camRollEff);
    camCosYaw = Math.cos(shakeYaw);
    camSinYaw = Math.sin(shakeYaw);
    camCosPitch = Math.cos(shakePitch);
    camSinPitch = Math.sin(shakePitch);

    drawBackground(clockNow);
    renderWords(timeMs, dt);

    if (cfg.introTitle && !cfg.isPreviewMode && !cfg.staticMode && lines[0]) {
      const firstStart = lines[0].words[0]?.startMs ?? lines[0].timeMs;
      const showTitle = timeMs < firstStart - 200;
      setIntroTitleShown(showTitle);
      if (showTitle) {
        const scale = clamp(cfg.introTitleScale, 0.5, 2.2);
        const nameSize = Math.round(sizeH * 0.062 * scale * 10) / 10;
        if (titleSizeCached !== nameSize) {
          titleSizeCached = nameSize;
          titleNameEl.style.fontSize = `${nameSize}px`;
          titleArtistEl.style.fontSize = `${Math.max(12, Math.round(nameSize * 0.3))}px`;
        }
      }
    } else {
      setIntroTitleShown(false);
    }

    lastPositionMs = positionMs;
    lastPlaying = playing;

    if (!painted) {
      painted = true;
      options.onPainted?.();
    }
  };

  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    if (readSize() && painted && sizeW >= 2 && sizeH >= 2) {
      const redrawPos =
        Number.isFinite(lastPositionMs) && lastPositionMs > -1e8 ? lastPositionMs : 0;
      render(redrawPos, lastPlaying, energyNow);
    }
  });
  resizeObserver.observe(root);

  return {
    root,

    setOnSeek(handler) {
      onSeekHandler = handler;
      for (const line of lines) {
        for (const word of line.words) {
          word.span?.classList.toggle("is-seekable", Boolean(handler));
        }
      }
    },

    setStyle(nextStyle: Partial<RoomSceneStyle>): void {
      if (disposed) return;
      cfg = { ...cfg, ...nextStyle };
      applyCssVars();
      camZ = null;
      cacheW = -1;
      cacheH = -1;
      readSize();
      if (song && song.lines.length > 0) {
        buildLayout(song);
        syncEmptyState(lines.length > 0);
      } else {
        syncEmptyState(false);
      }
      render(lastPositionMs, false, energyNow);
    },

    setTint(tint: ZiluxTint | null): void {
      if (disposed) return;
      const usable = tint && tint.palette.length > 0 ? tint : null;
      const key = usable ? `${usable.mode}|${usable.palette.join(",")}` : "";
      if (key === lyricTintKey) return;
      lyricTintKey = key;
      lyricTint = usable;
      for (const line of lines) {
        for (const word of line.words) word.tintKey = undefined;
      }
      refreshKeywords();
    },

    setSong(input: ZiluxSongInput | null): void {
      if (disposed) return;
      const nextKey = input
        ? `${input.trackKey}|${input.title}|${input.artist}|${input.lines.length}|${input.lines[0]?.timeMs ?? 0}|${input.lines[input.lines.length - 1]?.timeMs ?? 0}|${input.lyricOffsetMs ?? 0}`
        : "";
      if (nextKey === lastSongKey && input) {
        song = input;
        syncTitleCard();
        lastPositionMs = -1e9;
        return;
      }
      lastSongKey = nextKey;
      song = input;
      syncTitleCard();
      if (!input || input.lines.length === 0) {
        lines = [];
        songKey = "";
        camZ = null;
        rolls = [];
        camRoll = 0;
        for (const el of lineEls.values()) el.remove();
        lineEls.clear();
        lineAlpha.clear();
        syncEmptyState(!input);
        return;
      }
      readSize();
      buildLayout(input);
      syncEmptyState(lines.length > 0);
    },

    update(positionMs: number, playing: boolean, energy = 0): void {
      if (disposed) return;
      render(positionMs, playing, energy);
    },

    resize(): void {
      if (disposed) return;
      readSize();
      if (sizeW >= 2 && sizeH >= 2) {
        const redrawPos =
          Number.isFinite(lastPositionMs) && lastPositionMs > -1e8 ? lastPositionMs : 0;
        render(redrawPos, lastPlaying, energyNow);
      }
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (emptyTimer !== null) {
        window.clearTimeout(emptyTimer);
        emptyTimer = null;
      }
      wordsLayer.removeEventListener("click", handleWordsClick);
      resizeObserver.disconnect();
      for (const el of lineEls.values()) el.remove();
      lineEls.clear();
      lineAlpha.clear();
      lines = [];
      song = null;
      root.remove();
    },
  };
}
