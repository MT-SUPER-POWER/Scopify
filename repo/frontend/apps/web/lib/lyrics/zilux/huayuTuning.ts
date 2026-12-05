import type {
  HuayuAvatarShape,
  HuayuBackdrop,
  HuayuBubbleStyle,
  HuayuEnter,
  HuayuExit,
  HuayuShape,
  HuayuSideMode,
  HuayuTuning,
} from "@/types/lyrics/zilux/huayu";

export const HUAYU_BACKDROPS: readonly HuayuBackdrop[] = ["cover", "off"];
export const HUAYU_AVATAR_SHAPES: readonly HuayuAvatarShape[] = ["circle", "squircle"];
export const HUAYU_SIDE_MODES: readonly HuayuSideMode[] = ["random", "alternate", "left", "right"];
export const HUAYU_STYLES: readonly HuayuBubbleStyle[] = ["auto", "jelly", "cream", "ink"];
export const HUAYU_ENTERS: readonly HuayuEnter[] = ["auto", "hop", "stretch", "swing"];
export const HUAYU_EXITS: readonly HuayuExit[] = ["gentle", "snappy"];

export const HUAYU_SHAPES: readonly HuayuShape[] = [
  "bubble",
  "pill",
  "card",
  "underline",
  "rail",
  "elbow",
  "orbit",
  "route",
  "brackets",
  "wave",
  "ticket",
  "receipt",
  "ribbon",
  "tab",
  "stack",
  "circuit",
  "comet",
  "needle",
  "stitch",
  "staff",
  "ruler",
  "braid",
  "morse",
  "postage",
  "bookmark",
  "film",
  "scroll",
  "cloud",
  "folder",
  "awning",
];

export const DEFAULT_HUAYU_TUNING: HuayuTuning = {
  chatWindow: true,
  cameraStrength: 1,
  cameraZoom: 0,
  cameraZoomSpeed: 2.25,
  fontScale: 1,
  visibleCount: 6,
  baseRatio: 0.755,
  widthRatio: 0.56,
  radius: 1,
  sideMode: "random",
  bubbleAlpha: 1,
  unlitOpacity: 0.4,
  glow: 1,
  showTranslation: true,
  showTicks: true,
  showTime: true,
  showAvatar: true,
  showTyping: true,
  splitWords: true,
  splitChars: 6,
  splitChance: 0.75,
  quoteChance: 0.34,
  revokeChance: 0.12,
  revokeMs: 340,
  enterMs: 700,
  enterRise: 2,
  enterDrift: 3,
  overshoot: 2.2,
  elasticity: 0.88,
  enterElastic: 0.74,
  popDepth: 0.5,
  swayAngle: 12,
  swaySpeed: 0.55,
  riseSpeed: 13,
  randomShapes: true,
  shapeChance: 100,
  shapePool: ["underline", "rail", "elbow", "orbit", "route", "brackets", "wave"],
  shape: "bubble",
  bubbleStyle: "auto",
  enter: "auto",
  exit: "gentle",
  tilt: 1,
  avatarLeftText: "话",
  avatarRightText: "语",
  avatarLeftImage: "",
  avatarRightImage: "",
  avatarShape: "circle",
  bgMode: "off",
};

const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

const readNumber = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;

const readInt = (value: unknown, fallback: number, min: number, max: number): number =>
  Math.round(readNumber(value, fallback, min, max));

const readBool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const readOneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

const readAvatarText = (value: unknown, fallback: string): string => {
  if (typeof value !== "string") return fallback;
  const text = Array.from(value.trim()).slice(0, 2).join("");
  return text.length > 0 ? text : fallback;
};

const readImage = (value: unknown): string => {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (!text.startsWith("data:image/")) return "";
  return text.length > 900_000 ? "" : text;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Normalizes and clamps untrusted persisted or imported Huayu tuning inputs. */
export function normalizeHuayuTuning(candidate: unknown): HuayuTuning {
  const source = isRecord(candidate) ? candidate : {};
  const fallback = DEFAULT_HUAYU_TUNING;
  const rawShapeWeights = isRecord(source.shapeWeights) ? source.shapeWeights : null;

  let shapePool: HuayuShape[];
  if (Array.isArray(source.shapePool)) {
    const picked = new Set(
      source.shapePool.filter(
        (id): id is HuayuShape =>
          typeof id === "string" && (HUAYU_SHAPES as readonly string[]).includes(id),
      ),
    );
    shapePool = HUAYU_SHAPES.filter((id) => picked.has(id));
  } else if (rawShapeWeights) {
    shapePool = HUAYU_SHAPES.filter((id) => {
      const weight = rawShapeWeights[id];
      return typeof weight === "number" ? weight > 0 : true;
    });
  } else {
    shapePool = [...fallback.shapePool];
  }

  return {
    chatWindow: readBool(source.chatWindow, fallback.chatWindow),
    cameraStrength: readNumber(source.cameraStrength, fallback.cameraStrength, 0, 1),
    cameraZoom: readNumber(source.cameraZoom, fallback.cameraZoom, 0, 1),
    cameraZoomSpeed: readNumber(source.cameraZoomSpeed, fallback.cameraZoomSpeed, 0.15, 3),
    fontScale: readNumber(source.fontScale, fallback.fontScale, 0.7, 1.7),
    visibleCount: readInt(source.visibleCount, fallback.visibleCount, 3, 14),
    baseRatio: readNumber(source.baseRatio, fallback.baseRatio, 0.45, 0.92),
    widthRatio: readNumber(source.widthRatio, fallback.widthRatio, 0.3, 0.82),
    radius: readNumber(source.radius, fallback.radius, 0.15, 1.3),
    sideMode: readOneOf(source.sideMode, HUAYU_SIDE_MODES, fallback.sideMode),
    bubbleAlpha: readNumber(source.bubbleAlpha, fallback.bubbleAlpha, 0.25, 1),
    unlitOpacity: readNumber(source.unlitOpacity, fallback.unlitOpacity, 0.1, 0.75),
    glow: readNumber(source.glow, fallback.glow, 0, 2),
    showTranslation: readBool(source.showTranslation, fallback.showTranslation),
    showTicks: readBool(source.showTicks, fallback.showTicks),
    showTime: readBool(source.showTime, fallback.showTime),
    showAvatar: readBool(source.showAvatar, fallback.showAvatar),
    showTyping: readBool(source.showTyping, fallback.showTyping),
    splitWords: readBool(source.splitWords, fallback.splitWords),
    splitChars: readInt(source.splitChars, fallback.splitChars, 4, 20),
    splitChance: readNumber(source.splitChance, fallback.splitChance, 0, 1),
    quoteChance: readNumber(source.quoteChance, fallback.quoteChance, 0, 1),
    revokeChance: readNumber(source.revokeChance, fallback.revokeChance, 0, 1),
    revokeMs: readInt(source.revokeMs, fallback.revokeMs, 120, 900),
    enterMs: readInt(source.enterMs, fallback.enterMs, 100, 700),
    enterRise: readNumber(source.enterRise, fallback.enterRise, 0, 3),
    enterDrift: readNumber(source.enterDrift, fallback.enterDrift, 0, 3),
    overshoot: readNumber(source.overshoot, fallback.overshoot, 0, 2.2),
    elasticity: readNumber(source.elasticity, fallback.elasticity, 0, 2),
    enterElastic: readNumber(source.enterElastic, fallback.enterElastic, 0, 2),
    popDepth: readNumber(source.popDepth, fallback.popDepth, 0, 0.5),
    swayAngle: readNumber(source.swayAngle, fallback.swayAngle, 0, 12),
    swaySpeed: readNumber(source.swaySpeed, fallback.swaySpeed, 0.4, 2.2),
    riseSpeed: readNumber(source.riseSpeed, fallback.riseSpeed, 4, 28),
    randomShapes: readBool(source.randomShapes, fallback.randomShapes),
    shapeChance: readInt(source.shapeChance, fallback.shapeChance, 0, 100),
    shapePool,
    shape: readOneOf(source.shape, HUAYU_SHAPES, fallback.shape),
    bubbleStyle: readOneOf(source.bubbleStyle, HUAYU_STYLES, fallback.bubbleStyle),
    enter: readOneOf(source.enter, HUAYU_ENTERS, fallback.enter),
    exit: readOneOf(source.exit, HUAYU_EXITS, fallback.exit),
    tilt: readNumber(source.tilt, fallback.tilt, 0, 2),
    avatarLeftText: readAvatarText(source.avatarLeftText, fallback.avatarLeftText),
    avatarRightText: readAvatarText(source.avatarRightText, fallback.avatarRightText),
    avatarLeftImage: readImage(source.avatarLeftImage),
    avatarRightImage: readImage(source.avatarRightImage),
    avatarShape: readOneOf(source.avatarShape, HUAYU_AVATAR_SHAPES, fallback.avatarShape),
    bgMode: readOneOf(source.bgMode, HUAYU_BACKDROPS, fallback.bgMode),
  };
}

/**
 * Generates deterministic per-line bubble/motif shapes weighted by recency so
 * repeated shapes are avoided while jumps/replays stay consistent.
 */
export function buildHuayuShapeSequence(
  cfg: Readonly<HuayuTuning>,
  count: number,
  random: () => number,
): HuayuShape[] {
  const pool = cfg.shapePool;
  const lastSeen = pool.map(() => -1);
  return Array.from({ length: count }, (_, line) => {
    let chosen = cfg.shape;
    if (cfg.randomShapes && pool.length > 0 && random() * 100 < cfg.shapeChance) {
      const weights = lastSeen.map((last) => Math.max(1, line - last - 5));
      let point = random() * weights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < pool.length; i += 1) {
        point -= weights[i] ?? 0;
        if (point < 0) {
          chosen = pool[i] ?? cfg.shape;
          break;
        }
      }
    }
    const index = pool.indexOf(chosen);
    if (index >= 0) lastSeen[index] = line;
    return chosen;
  });
}
