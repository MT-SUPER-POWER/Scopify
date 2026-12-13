import type { AudioBands } from "@/components/lyrics/folia/src/types";
import type { MotionValue } from "framer-motion";
import type { RefObject } from "react";

export interface ZiluxStageLoopTarget {
  isAnimating?: () => boolean;
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}

export interface UseZiluxStageLoopOptions {
  audioBands: AudioBands;
  audioPower: MotionValue<number>;
  currentTime: MotionValue<number>;
  paused: boolean;
  sceneRef: RefObject<ZiluxStageLoopTarget | null>;
  staticMode: boolean;
}
