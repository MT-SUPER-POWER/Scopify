import { clamp01, easeTemperaInOut } from "./wenflashMotion";
import type { TemperaParagraph, TemperaTransitionKind } from "./wenflashTypes";

export interface TemperaTransitionFrame {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  alpha: number;
  blur: number;
  wipe: number;
  wipeAngle: number;
}

export const IDLE_TEMPERA_TRANSITION_FRAME: TemperaTransitionFrame = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  alpha: 1,
  blur: 0,
  wipe: 0,
  wipeAngle: 0,
};

export const resolveTemperaTransitionEffectFrame = (
  kind: TemperaTransitionKind,
  phase: "enter" | "exit",
  progress: number,
  flowAngle: number,
): TemperaTransitionFrame => {
  const linear = clamp01(progress);
  const eased = easeTemperaInOut(linear);
  const flowX = Math.cos(flowAngle);
  const flowY = Math.sin(flowAngle);

  if (kind === "block-wipe") {
    return {
      ...IDLE_TEMPERA_TRANSITION_FRAME,
      wipe: phase === "exit" ? eased : 1 + eased,
      wipeAngle: flowAngle,
    };
  }

  if (kind === "camera-pan") {
    const travel = 0.5;
    const offset = phase === "exit" ? eased * travel : -(1 - eased) * travel;
    const alpha = phase === "exit" ? 1 - clamp01((linear - 0.72) / 0.28) : clamp01(linear / 0.3);
    return {
      ...IDLE_TEMPERA_TRANSITION_FRAME,
      x: flowX * offset,
      y: flowY * offset,
      scale: 1 + (phase === "exit" ? eased : 1 - eased) * 0.03,
      alpha,
      wipeAngle: flowAngle,
    };
  }

  const drift = (phase === "exit" ? eased : eased - 1) * 0.09;
  const away = phase === "exit" ? eased : 1 - eased;
  return {
    ...IDLE_TEMPERA_TRANSITION_FRAME,
    x: flowX * drift,
    y: flowY * drift,
    scale: 1 + away * 0.07,
    alpha: phase === "exit" ? 1 - clamp01((linear - 0.55) / 0.45) : clamp01(linear / 0.45),
    blur: away * 6,
    wipeAngle: flowAngle,
  };
};

export const resolveTemperaExitTransitionFrame = (
  paragraph: TemperaParagraph,
  time: number,
  enabled: boolean,
) => {
  const transition = paragraph.transitionOut;
  if (!enabled || !transition || time < transition.startTime) {
    return IDLE_TEMPERA_TRANSITION_FRAME;
  }
  const progress =
    (time - transition.startTime) / Math.max(transition.endTime - transition.startTime, 0.001);
  const flowAngle = paragraph.shots.at(-1)?.flowAngle ?? 0;
  return resolveTemperaTransitionEffectFrame(transition.kind, "exit", progress, flowAngle);
};

export const resolveTemperaEnterTransitionFrame = (
  kind: TemperaTransitionKind | null,
  timeSinceStart: number,
  duration: number,
  enabled: boolean,
  flowAngle: number,
) => {
  if (!enabled || !kind || timeSinceStart < 0 || timeSinceStart > duration) {
    return IDLE_TEMPERA_TRANSITION_FRAME;
  }
  return resolveTemperaTransitionEffectFrame(
    kind,
    "enter",
    timeSinceStart / Math.max(duration, 0.001),
    flowAngle,
  );
};
