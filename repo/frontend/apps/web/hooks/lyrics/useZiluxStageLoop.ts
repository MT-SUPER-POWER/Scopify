"use client";

import type { MotionValue } from "framer-motion";
import { useCallback, useEffect, useRef } from "react";
import type { AudioBands } from "@/components/lyrics/folia/src/types";
import { normalizeAudioEnergy } from "@/lib/lyrics/zilux/songAdapter";

export interface ZiluxStageLoopTarget {
  isAnimating?: () => boolean;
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
 * Runs a continuous RAF loop while actively playing and non-static; when paused and
 * non-static, repaints immediately on seek/wake and runs a self-terminating settle RAF
 * until the scene reports `isAnimating() === false`.
 */
export function useZiluxStageLoop({
  audioBands,
  audioPower,
  currentTime,
  paused,
  sceneRef,
  staticMode,
}: UseZiluxStageLoopOptions): () => void {
  const pausedRef = useRef(paused);
  const staticRef = useRef(staticMode);
  const wakeRef = useRef<(() => void) | null>(null);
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

    if (paused || staticMode) {
      let settleRafId = 0;

      const scheduleSettle = () => {
        if (settleRafId !== 0 || staticRef.current || !pausedRef.current) return;
        if (!sceneRef.current?.isAnimating?.()) return;
        settleRafId = window.requestAnimationFrame(() => {
          settleRafId = 0;
          paintOnce();
          if (pausedRef.current && !staticRef.current && sceneRef.current?.isAnimating?.()) {
            scheduleSettle();
          }
        });
      };

      wakeRef.current = staticMode ? null : scheduleSettle;
      paintOnce();
      if (!staticMode) {
        scheduleSettle();
      }

      const unsubscribeTime = currentTime.on("change", () => {
        if (pausedRef.current || staticRef.current) {
          paintOnce();
          if (pausedRef.current && !staticRef.current) {
            scheduleSettle();
          }
        }
      });

      return () => {
        wakeRef.current = null;
        if (settleRafId !== 0) {
          window.cancelAnimationFrame(settleRafId);
        }
        unsubscribeTime();
      };
    }

    wakeRef.current = null;
    paintOnce();

    const unsubscribeTime = currentTime.on("change", () => {
      if (pausedRef.current || staticRef.current) {
        paintOnce();
      }
    });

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

  return useCallback(() => {
    wakeRef.current?.();
  }, []);
}
