import { getActiveOverlapFx } from "./wenflashConfig";
import type { TemperaCameraKey, TemperaShot } from "./wenflashTypes";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const easeInOut = (value: number) => {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

export interface TemperaCameraFrame {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export const resolveTemperaCameraFrame = (
  shot: TemperaShot,
  progress: number,
): TemperaCameraFrame => {
  const clamped = clamp01(progress);
  const eased = clamped * 0.5 + easeInOut(clamped) * 0.5;
  const overshoot = Math.max(0, progress - 1) * 0.35;
  const amount = eased + overshoot;
  const { camera: start, cameraEnd: end } = shot;
  return {
    x: lerp(start.x, end.x, amount),
    y: lerp(start.y, end.y, amount),
    scale: lerp(start.zoom, end.zoom, amount),
    rotation: lerp(start.rotation, end.rotation, amount),
  };
};

export const TEMPERA_CAMERA_BREATH_MAX_OFFSET = 0.006;
export const TEMPERA_CAMERA_BREATH_MAX_SCALE = 0.002;
export const TEMPERA_CAMERA_BREATH_MAX_ROTATION = 0.0015;

export const resolveTemperaCameraBreath = (time: number, phase = 0): TemperaCameraFrame => {
  const tau = time * Math.PI * 2;
  return {
    x:
      (Math.sin(tau * 0.13 + phase) * 0.65 + Math.sin(tau * 0.31 + phase * 1.7) * 0.35) *
      TEMPERA_CAMERA_BREATH_MAX_OFFSET,
    y:
      (Math.cos(tau * 0.11 + phase * 2.3) * 0.65 + Math.sin(tau * 0.29 + phase * 0.9) * 0.35) *
      TEMPERA_CAMERA_BREATH_MAX_OFFSET,
    scale: Math.sin(tau * 0.09 + phase * 1.3) * TEMPERA_CAMERA_BREATH_MAX_SCALE,
    rotation: Math.sin(tau * 0.07 + phase * 2.9) * TEMPERA_CAMERA_BREATH_MAX_ROTATION,
  };
};

export const resolveTemperaBreathWeight = (
  time: number,
  revealDoneTime: number,
  rampDuration = 1.2,
) => {
  if (rampDuration <= 0) return time >= revealDoneTime ? 1 : 0;
  return easeInOut(clamp01((time - revealDoneTime) / rampDuration));
};

export type { TemperaCameraKey };

const FOLLOW_GAP_SECONDS = 2.4;
const FOLLOW_MAX_SHIFT_X = 0.5;
const FOLLOW_MAX_SHIFT_Y = 0.5;

export interface TemperaFollowSource {
  glyphs: readonly {
    baseX: number;
    baseY: number;
    display?: { width: number; height: number; scale: { x: number; y: number } };
    motion: {
      startTime: number;
      settleTime?: number;
      enterRotation?: number;
      lineRotation?: number;
    };
  }[];
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  orientation?: number;
  roll?: number;
  rollStart?: number;
  rollEnd?: number;
}

export interface TemperaFollowOptions {
  gain?: number;
  clamp?: boolean;
  zoom?: number;
}

export function resolveLyricAnchor(
  source: TemperaFollowSource,
  time: number,
  width: number,
  height: number,
  options?: TemperaFollowOptions,
) {
  const { glyphs } = source;
  if (!glyphs.length) return { x: 0, y: 0 };
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  let nearest = Number.POSITIVE_INFINITY;
  for (const glyph of glyphs) {
    const startTime = glyph.motion.startTime;
    if (startTime < first) first = startTime;
    if (startTime > last) last = startTime;
    const distance = time - startTime;
    const squared = distance * distance;
    if (squared < nearest) nearest = squared;
  }
  const sigma = Math.max(0.55, (last - first) * 0.22);
  const falloff = 2 * sigma * sigma;
  let weight = 0;
  let x = 0;
  let y = 0;
  for (const glyph of glyphs) {
    const distance = time - glyph.motion.startTime;
    const sample = Math.exp(-(distance * distance - nearest) / falloff);
    weight += sample;
    x += glyph.baseX * sample;
    y += glyph.baseY * sample;
  }
  x /= weight;
  y /= weight;
  const shotScale = source.scale ?? 1;
  x = (x - width / 2) * shotScale + width / 2 + (source.offsetX ?? 0);
  y = (y - height / 2) * shotScale + height / 2 + (source.offsetY ?? 0);
  const gain = options?.gain ?? getActiveOverlapFx().followGain;
  const shiftX = (width * 0.5 - x) * gain;
  const shiftY = (height * 0.5 - y) * gain;
  if (options?.clamp === false) return { x: shiftX, y: shiftY };
  return {
    x: Math.max(-width * FOLLOW_MAX_SHIFT_X, Math.min(width * FOLLOW_MAX_SHIFT_X, shiftX)),
    y: Math.max(-height * FOLLOW_MAX_SHIFT_Y, Math.min(height * FOLLOW_MAX_SHIFT_Y, shiftY)),
  };
}

export function resolveFollowStart(source: TemperaFollowSource, fallback: number) {
  let first = Number.POSITIVE_INFINITY;
  for (const glyph of source.glyphs) {
    if (glyph.motion.startTime < first) first = glyph.motion.startTime;
  }
  return Number.isFinite(first) ? first : fallback;
}

export function resolveFollowRoll(source: TemperaFollowSource, time: number): number {
  const glyphs = source.glyphs;
  if (!glyphs.length) return 0;
  const start = source.rollStart ?? Math.min(...glyphs.map((glyph) => glyph.motion.startTime));
  const end =
    source.rollEnd ??
    Math.max(...glyphs.map((glyph) => glyph.motion.settleTime ?? glyph.motion.startTime + 0.5));
  const span = Math.max(0.08, end - start);
  const progress = clamp01((time - start) / span);
  const envelope = 1 - progress * progress * (3 - 2 * progress);
  return (source.roll ?? 0) * envelope;
}

const resolveFollowZoom = (
  glyphs: readonly { motion: { startTime: number } }[],
  time: number,
  start: number,
) => {
  let last = start;
  for (const glyph of glyphs) {
    const startTime = glyph.motion.startTime;
    if (startTime > last) last = startTime;
  }
  const span = Math.max(last - start, 0.35);
  const progress = clamp01((time - start) / span);
  const bell = Math.sin(Math.PI * progress) ** 2;
  const tail = clamp01((time - last) / FOLLOW_GAP_SECONDS);
  const relax = tail * tail * (3 - 2 * tail);
  const fx = getActiveOverlapFx();
  const rest = fx.zoomRest - 1;
  return 1 + rest + fx.zoomSwell * bell - fx.zoomRelax * relax;
};

const FOLLOW_TARGET_FILL = 0.62;
export const TEMPERA_COVERAGE_ZOOM_MIN = 0.55;
export const TEMPERA_COVERAGE_ZOOM_MAX = 1.25;

export function resolveLyricCoverageZoom(
  source: TemperaFollowSource,
  time: number,
  width: number,
  height: number,
) {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let counted = 0;
  for (const glyph of source.glyphs) {
    if (glyph.motion.startTime > time + 0.35) continue;
    const display = glyph.display;
    if (!display) continue;
    const scaleX = Math.abs(display.scale.x) || 1;
    const scaleY = Math.abs(display.scale.y) || 1;
    const halfWidth = (display.width / scaleX) * 0.5;
    const halfHeight = (display.height / scaleY) * 0.5;
    if (!Number.isFinite(halfWidth) || !Number.isFinite(halfHeight)) continue;
    minX = Math.min(minX, glyph.baseX - halfWidth);
    maxX = Math.max(maxX, glyph.baseX + halfWidth);
    minY = Math.min(minY, glyph.baseY - halfHeight);
    maxY = Math.max(maxY, glyph.baseY + halfHeight);
    counted += 1;
  }
  if (!counted) return 1;
  const shotScale = source.scale ?? 1;
  const coverage = Math.max(
    ((maxX - minX) * shotScale) / Math.max(1, width),
    ((maxY - minY) * shotScale) / Math.max(1, height),
  );
  if (!Number.isFinite(coverage) || coverage < 0.001) return 1;
  const zoom = FOLLOW_TARGET_FILL / coverage;
  return Math.max(TEMPERA_COVERAGE_ZOOM_MIN, Math.min(TEMPERA_COVERAGE_ZOOM_MAX, zoom));
}

export function resolveLyricFollow(
  current: TemperaFollowSource,
  time: number,
  start: number,
  width: number,
  height: number,
  options?: TemperaFollowOptions,
) {
  const target = resolveLyricAnchor(current, time, width, height, options);
  return {
    x: target.x,
    y: target.y,
    zoom: options?.zoom ?? resolveFollowZoom(current.glyphs, time, start),
  };
}
