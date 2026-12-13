import {
  resolveTemperaEnterTransitionFrame,
  resolveTemperaExitTransitionFrame,
} from "./wenflashTransitions";
import type { TemperaSceneView } from "@/types/lyrics/zilux/wenflashRuntime";
import type {
  TemperaProgram,
  TemperaTransition,
  WenflashRuntimeTuning,
} from "@/types/lyrics/zilux/wenflashProgram";

/** 确定当前帧段落级转场姿态 */
export const resolveTemperaSceneTransitionFrame = (
  program: TemperaProgram,
  scene: TemperaSceneView,
  index: number,
  time: number,
  isIncoming: boolean,
  outgoingTransition: TemperaTransition | null,
  transitionsEnabled: boolean,
) => {
  const previousTransition = index > 0 ? program.paragraphs[index - 1]?.transitionOut : null;
  const enterDuration = previousTransition
    ? Math.max(0.35, Math.min(1, previousTransition.endTime - previousTransition.startTime))
    : 0;
  const entering =
    transitionsEnabled &&
    previousTransition !== null &&
    previousTransition.kind === "block-wipe" &&
    time >= scene.paragraph.startTime &&
    time <= scene.paragraph.startTime + enterDuration;
  return isIncoming && outgoingTransition
    ? resolveTemperaEnterTransitionFrame(
        outgoingTransition.kind,
        time - outgoingTransition.startTime,
        Math.max(0.001, outgoingTransition.endTime - outgoingTransition.startTime),
        true,
        scene.paragraph.shots[0]?.flowAngle ?? 0,
      )
    : entering && previousTransition
      ? resolveTemperaEnterTransitionFrame(
          previousTransition.kind,
          time - scene.paragraph.startTime,
          enterDuration,
          true,
          scene.paragraph.shots[0]?.flowAngle ?? 0,
        )
      : resolveTemperaExitTransitionFrame(scene.paragraph, time, transitionsEnabled);
};

/** 确定当前时间点处于活跃状态的分镜下标 */
export const findTemperaActiveShotIndex = (scene: TemperaSceneView, time: number) => {
  let activeShotIndex = 0;
  for (let i = scene.shots.length - 1; i >= 0; i--) {
    if (time >= scene.shots[i]!.shot.startTime) {
      activeShotIndex = i;
      break;
    }
  }
  return activeShotIndex;
};

/** 判断调音变化是否需要销毁重建段落场景缓存 */
export const requiresTemperaSceneRebuild = (
  previous: WenflashRuntimeTuning,
  next: WenflashRuntimeTuning,
) =>
  previous.colorMode !== next.colorMode ||
  previous.textureResolution !== next.textureResolution ||
  previous.glyphSettleStretch !== next.glyphSettleStretch ||
  previous.textInversion !== next.textInversion ||
  previous.postProcessEnabled !== next.postProcessEnabled ||
  previous.postProcessTextureCompression !== next.postProcessTextureCompression ||
  previous.postProcessGrain !== next.postProcessGrain ||
  previous.postProcessContrast !== next.postProcessContrast ||
  previous.postProcessRgbShift !== next.postProcessRgbShift ||
  previous.postProcessVignette !== next.postProcessVignette ||
  previous.postProcessLensDistortion !== next.postProcessLensDistortion;
