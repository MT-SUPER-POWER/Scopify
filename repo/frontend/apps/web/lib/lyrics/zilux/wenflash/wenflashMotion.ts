import { resolveTemperaEnterFrame, type TemperaEnterStyle } from "./wenflashEnterStyles";
import {
  clamp01,
  easeTemperaEnter,
  easeTemperaInOut,
  easeTemperaSoftBack,
  resolveCubicBezier,
} from "./wenflashMotionEasing";
import type { TemperaShot, WenflashFlowStyle } from "./wenflashTypes";

export { clamp01, easeTemperaEnter, easeTemperaInOut, easeTemperaSoftBack, resolveCubicBezier };

export interface TemperaGlyphMotionInput {
  startTime: number;
  settleTime: number;
  endTime: number;
  enterX: number;
  enterY: number;
  enterRotation: number;
  lineRotation: number;
  enterScale: number;
  rotation: number;
  enterStyle: TemperaEnterStyle;
  releaseTime: number;
  trackingX: number;
  trackingY: number;
}

export interface TemperaGlyphMotionFrame {
  visible: boolean;
  alpha: number;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  echoX: number;
  echoY: number;
  echoAlpha: number;
}

const CURRENT_EMPHASIS = 0.05;
const EMPHASIS_DECAY = 0.26;
const ECHO_ALPHA = 0.5;
const MAX_REVEAL_WINDOW = 1.35;
const MAX_SETTLE_SPRING = 0.62;
const RELEASE_TRACKING = 0.055;

export const resolveTemperaGlyphMotion = (
  glyph: TemperaGlyphMotionInput,
  time: number,
  motion: number,
  entryTime?: (progress: number) => number,
  enterStyle?: TemperaEnterStyle,
  entryMotion?: { delay: number; duration: number },
): TemperaGlyphMotionFrame => {
  const style = enterStyle ?? glyph.enterStyle;
  const window = Math.max(glyph.settleTime - glyph.startTime, 0.08);
  const elapsed = time - glyph.startTime;
  const entryElapsed =
    entryTime && elapsed > 0 && elapsed < window ? window * entryTime(elapsed / window) : elapsed;
  const linear = clamp01(entryElapsed / window);
  const excess = entryTime && elapsed > 0 && elapsed < window ? entryElapsed / window - linear : 0;
  const moveDelay = entryMotion ? Math.max(0, entryMotion.delay) : 0;
  const moveDuration = entryMotion ? Math.max(0.08, entryMotion.duration) : 0;
  const moveElapsed = entryMotion ? elapsed - moveDelay : 0;
  const moveLinear = entryMotion ? clamp01(moveElapsed / moveDuration) : linear;
  const travel = entryMotion
    ? 1 - easeTemperaEnter(moveLinear)
    : 1 - easeTemperaEnter(linear) - excess;
  const springLinear = entryMotion
    ? clamp01(moveElapsed / Math.max(Math.min(moveDuration, MAX_SETTLE_SPRING), 0.08))
    : clamp01(entryElapsed / Math.max(Math.min(window, MAX_SETTLE_SPRING), 0.08));
  const entrance = resolveTemperaEnterFrame(style, glyph, travel, moveLinear, springLinear);
  if (!entryMotion && excess && style !== "stamp") {
    entrance.scaleX += (1 - glyph.enterScale) * excess;
    entrance.scaleY += (1 - glyph.enterScale) * excess;
  }
  const revealElapsed = entryMotion
    ? Math.max(0, elapsed)
    : entryTime && elapsed > 0 && elapsed < window
      ? Math.max(entryElapsed, -entryElapsed)
      : entryElapsed;
  const reveal = entryMotion
    ? clamp01(elapsed / 0.22)
    : clamp01(revealElapsed / Math.min(window, MAX_REVEAL_WINDOW));
  const alpha = easeTemperaInOut(clamp01(reveal * 2.4));

  const sungWindow = glyph.endTime - glyph.startTime;
  const attack = Math.min(0.12, sungWindow * 0.5);
  const emphasis =
    sungWindow <= 0
      ? 0
      : easeTemperaInOut(clamp01((time - glyph.startTime) / Math.max(attack, 0.02))) *
        (1 - easeTemperaInOut(clamp01((time - glyph.endTime) / EMPHASIS_DECAY)));

  const releaseStart = Math.max(glyph.endTime, glyph.settleTime);
  const release = easeTemperaInOut(
    clamp01((time - releaseStart) / Math.max(glyph.releaseTime - releaseStart, 0.001)),
  );
  const spread = release * clamp01(motion) * RELEASE_TRACKING;
  const driftX = glyph.trackingX * spread;
  const driftY = glyph.trackingY * spread;

  const amount = clamp01(motion);
  const swell = emphasis * CURRENT_EMPHASIS * amount;
  return {
    visible: time >= glyph.startTime,
    alpha,
    x: entrance.x * motion + driftX,
    y: entrance.y * motion + driftY,
    rotation: glyph.rotation + entrance.rotation * motion,
    scaleX: entrance.scaleX + (1 - entrance.scaleX) * (1 - amount) + swell,
    scaleY: entrance.scaleY + (1 - entrance.scaleY) * (1 - amount) + swell,
    echoX: entrance.x * motion,
    echoY: entrance.y * motion,
    echoAlpha: Math.max(0, entrance.echo) * (1 - easeTemperaEnter(reveal)) * ECHO_ALPHA * amount,
  };
};

export const resolveShotPacedDuration = (
  shotDuration: number,
  fraction: number,
  minSeconds: number,
  maxSeconds: number,
) => Math.min(maxSeconds, Math.max(minSeconds, shotDuration * fraction));

export function flowHash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  value ^= value >>> 16;
  value = Math.imul(value, 0x85ebca6b);
  value ^= value >>> 13;
  return value >>> 0;
}

export function applyFlowMotion(
  shot: TemperaShot,
  settings: WenflashFlowStyle,
  seed: string,
): void {
  const sample = flowHash(`${seed}:${shot.id}:motion`);
  const choose = <T>(items: readonly T[]) => items[sample % items.length]!;
  let direction: string;
  if (settings.motion === "horizontal") {
    direction =
      settings.horizontalDirection === "random"
        ? choose(["left", "right"])
        : settings.horizontalDirection;
  } else if (settings.motion === "vertical") {
    direction =
      settings.verticalDirection === "random" ? choose(["up", "down"]) : settings.verticalDirection;
  } else if (settings.motion === "diagonal") {
    direction =
      settings.diagonalDirection === "random"
        ? choose(["top-left", "top-right", "bottom-left", "bottom-right"])
        : settings.diagonalDirection;
  } else if (settings.motion === "rotation") {
    direction =
      settings.rotationDirection === "random"
        ? choose(["clockwise", "counterclockwise"])
        : settings.rotationDirection;
  } else {
    direction = choose([
      "left",
      "right",
      "up",
      "down",
      "top-left",
      "top-right",
      "bottom-left",
      "bottom-right",
      "clockwise",
      "counterclockwise",
    ]);
  }
  shot.cameraMotion =
    direction === "clockwise" || direction === "counterclockwise" ? "rotation" : "slide";
  if (shot.cameraMotion === "rotation") {
    const sign = direction === "clockwise" ? 1 : -1;
    const zoom =
      settings.rotationZoom === "random" || !settings.rotationZoom
        ? flowHash(`${seed}:${shot.id}:rotation-zoom`) % 2 === 0
          ? "in"
          : "out"
        : settings.rotationZoom;
    shot.flowAngle = 0;
    shot.rotationSign = sign;
    shot.camera = {
      x: 0,
      y: 0,
      zoom: zoom === "in" ? 1.02 : zoom === "out" ? 1.22 : 1.1,
      rotation: -sign * 0.24,
    };
    shot.cameraEnd = {
      x: 0,
      y: 0,
      zoom: zoom === "in" ? 1.22 : zoom === "out" ? 1.02 : 1.1,
      rotation: sign * 0.22,
    };
    return;
  }
  const angles: Record<string, number> = {
    left: 0,
    right: Math.PI,
    up: Math.PI / 2,
    down: -Math.PI / 2,
    "top-left": Math.PI / 4,
    "top-right": (Math.PI * 3) / 4,
    "bottom-left": -Math.PI / 4,
    "bottom-right": (-Math.PI * 3) / 4,
  };
  shot.flowAngle = angles[direction]!;
  shot.camera.x = -Math.cos(shot.flowAngle) * 0.06;
  shot.camera.y = -Math.sin(shot.flowAngle) * 0.06;
  shot.cameraEnd.x = Math.cos(shot.flowAngle) * 0.03;
  shot.cameraEnd.y = Math.sin(shot.flowAngle) * 0.03;
  shot.camera.rotation = shot.cameraEnd.rotation = 0;
  shot.rotationSign = undefined;
}
