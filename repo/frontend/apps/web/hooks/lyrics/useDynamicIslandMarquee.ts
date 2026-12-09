"use client";

import { useEffect, useRef } from "react";
import { computeMarqueeOffset } from "@/lib/lyrics/desktopLyricLayout";
import {
  buildMarqueeMaskImage,
  computeDynamicIslandLoopMarqueeOffset,
  resolveMarqueeFadeState,
} from "@/lib/lyrics/dynamicIslandLayout";
import { subtitlePlaybackPosition } from "@/lib/settings/subtitlePlayback";
import type { DynamicIslandMarqueeOptions, MarqueeFadeState } from "@/types/desktop/dynamicIsland";

/**
 * 灵动岛内部走马灯：宽度未超出目标槽位时保持居中静止；超出时按本句进度或柔和往返方式
 * 横向滚动，并同步更新边缘渐隐遮罩。
 * 不监听容器 ResizeObserver，避免 0.5s 伸缩动画把短句误判成溢出。
 */
export function useDynamicIslandMarquee({
  contentKey,
  durationMs,
  frozen,
  mode,
  playback,
  targetWidth,
}: DynamicIslandMarqueeOptions) {
  const viewportRef = useRef<HTMLParagraphElement | null>(null);
  const contentRef = useRef<HTMLSpanElement | null>(null);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  const loopStateRef = useRef({ contentKey: "", elapsedMs: 0 });

  useEffect(() => {
    if (frozen) return;
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;

    if (loopStateRef.current.contentKey !== contentKey) {
      loopStateRef.current = { contentKey, elapsedMs: 0 };
    }

    const effectiveMode = mode === "timed" && durationMs > 0 ? "timed" : "loop";
    let active = true;
    let frame = 0;
    let distance = 0;
    let lastFrameTime = performance.now();
    let lastFadeState: MarqueeFadeState | null = null;
    let lastTransform = "";

    const applyMask = (fadeState: MarqueeFadeState) => {
      if (lastFadeState === fadeState) return;
      lastFadeState = fadeState;
      const mask = buildMarqueeMaskImage(fadeState, targetWidth);
      viewport.style.maskImage = mask;
      viewport.style.setProperty("-webkit-mask-image", mask);
    };

    const applyOffset = (offset: number) => {
      const next = offset ? `translate3d(${offset.toFixed(2)}px, 0, 0)` : "";
      if (lastTransform === next) return;
      lastTransform = next;
      content.style.transform = next;
    };

    const measureDistance = () => {
      if (targetWidth <= 0) return 0;
      const contentWidth = content.getBoundingClientRect().width || content.scrollWidth;
      const overflow = Math.ceil(contentWidth - targetWidth);
      return overflow > 1 ? overflow : 0;
    };

    const draw = (now: number) => {
      if (!active) return;
      if (distance <= 0) {
        applyOffset(0);
        applyMask("none");
        return;
      }

      if (effectiveMode === "timed") {
        const elapsed = subtitlePlaybackPosition(playback, durationMs, false, now);
        const offset = computeMarqueeOffset(elapsed, durationMs, distance);
        applyOffset(offset);
        applyMask(resolveMarqueeFadeState(offset, distance));
        if (playback.startedAt !== null && elapsed < durationMs) {
          frame = requestAnimationFrame(draw);
        }
        return;
      }

      if (playback.startedAt !== null) {
        loopStateRef.current.elapsedMs += Math.max(0, now - lastFrameTime);
        lastFrameTime = now;
      }
      const offset = computeDynamicIslandLoopMarqueeOffset(
        loopStateRef.current.elapsedMs,
        distance,
      );
      applyOffset(offset);
      applyMask(resolveMarqueeFadeState(offset, distance));
      if (playback.startedAt !== null) {
        frame = requestAnimationFrame(draw);
      }
    };

    const restart = () => {
      if (!active) return;
      cancelAnimationFrame(frame);
      lastFadeState = null;
      lastFrameTime = performance.now();
      distance = measureDistance();
      draw(lastFrameTime);
    };

    const observer = new ResizeObserver(restart);
    observer.observe(content);
    void document.fonts?.ready.then(restart);
    restart();

    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (!frozenRef.current) {
        content.style.transform = "";
        viewport.style.maskImage = "";
        viewport.style.removeProperty("-webkit-mask-image");
      }
    };
  }, [contentKey, durationMs, frozen, mode, playback, targetWidth]);

  return { viewportRef, contentRef };
}
