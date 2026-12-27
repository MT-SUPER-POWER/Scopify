import { useImperativeHandle, useLayoutEffect, useRef, type PointerEvent } from "react";

import { mountRippleRenderer } from "@/lib/audioRecognition/rippleRenderer";
import { cn } from "@/lib/utils";
import type { AudioRippleCanvasProps } from "@/types/audioRecognition/components";

/**
 * 铺满整个模态视口的 3D+2D 流体波浪画布；点击任意位置均可向波场注入扩散水波。
 */
export function AudioRippleCanvas({ ref, history, phase, className }: AudioRippleCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<ReturnType<typeof mountRippleRenderer> | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      pulseCenter: () => rendererRef.current?.pulseCenter(),
    }),
    [],
  );

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const runtime = mountRippleRenderer(host, history);
    rendererRef.current = runtime;
    return () => {
      rendererRef.current = null;
      runtime.destroy();
    };
  }, [history]);

  useLayoutEffect(() => {
    rendererRef.current?.setPhase(phase);
  }, [history, phase]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    rendererRef.current?.pulse(event.clientX, event.clientY);
  };

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      onPointerDown={handlePointerDown}
      className={cn(
        "absolute inset-0 size-full cursor-pointer touch-manipulation bg-[#030a0e] select-none",
        className,
      )}
    />
  );
}
