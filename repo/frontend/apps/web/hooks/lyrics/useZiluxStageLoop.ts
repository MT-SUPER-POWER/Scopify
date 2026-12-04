"use client";

import type { MotionValue } from "framer-motion";
import { useEffect, useRef } from "react";
import type { AudioBands } from "@/components/lyrics/folia/src/types";
import { normalizeAudioEnergy } from "@/lib/lyrics/zilux/songAdapter";

export interface ZiluxStageLoopTarget {
  update: (positionMs: number, playing: boolean, energy?: number) => void;
}

export interface UseZiluxStageLoopOptions {
  audioBands: AudioBands;
  audioPower: MotionValue<number>;
  currentTime: MotionValue<number>;
  paused: boolean;
  sceneRef: React.RefObject<ZiluxStageLoopTarget | null>;
  staticMode: boolean;
}

/**
 * Drives an imperative Zilux2 Canvas/DOM scene from Framer Motion playback MotionValues.
 * Runs a RAF loop only while actively playing and non-static; when paused or static,
 * paints on mount and subscribes to currentTime changes so seeking updates immediately.
 */
export function useZiluxStageLoop({
  audioBands,
  audioPower,
  currentTime,
  paused,
  sceneRef,
  staticMode,
}: UseZiluxStageLoopOptions): void {
  const pausedRef = useRef(paused);
  const staticRef = useRef(staticMode);
  pausedRef.current = paused;
  staticRef.current = staticMode;

  useEffect(() => {
    const sampleEnergy = () => {
      const bass = audioBands.bass.get();
      const power = audioPower.get();
      return normalizeAudioEnergy(bass > 0 ? bass : power);
    };

    const paintOnce = () => {
      const scene = sceneRef.current;
      if (!scene) return;
      const posMs = currentTime.get() * 1000;
      scene.update(posMs, !pausedRef.current && !staticRef.current, sampleEnergy());
    };

    paintOnce();

    const unsubscribeTime = currentTime.on("change", () => {
      if (pausedRef.current || staticRef.current) {
        paintOnce();
      }
    });

    if (paused || staticMode) {
      return () => {
        unsubscribeTime();
      };
    }

    let rafId = 0;
    const tick = () => {
      paintOnce();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      unsubscribeTime();
      window.cancelAnimationFrame(rafId);
    };
  }, [audioBands.bass, audioPower, currentTime, paused, sceneRef, staticMode]);
}
