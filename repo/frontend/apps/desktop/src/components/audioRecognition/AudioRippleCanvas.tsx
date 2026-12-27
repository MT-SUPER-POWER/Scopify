import { useImperativeHandle, useLayoutEffect, useRef } from "react";

import { mountRippleRenderer } from "@/lib/audioRecognition/rippleRenderer";
import { cn } from "@/lib/utils";
import { headerStyles } from "@/styles";
import type { AudioRippleCanvasProps } from "@/types/audioRecognition/components";
import type { RippleRenderer } from "@/types/audioRecognition/visual";

/** 指针与逐帧绘制由渲染器管理，交互无需触发 React 更新。 */
export function AudioRippleCanvas({ ref, className }: AudioRippleCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<RippleRenderer | null>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = mountRippleRenderer(host);
    rendererRef.current = renderer;
    return () => {
      rendererRef.current = null;
      renderer.destroy();
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      injectDrop: (...args) => rendererRef.current?.injectDrop(...args),
      pulseCenter: () => rendererRef.current?.pulseCenter(),
      reveal: (...args) => rendererRef.current?.reveal(...args),
    }),
    [],
  );

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={cn(
        headerStyles.noDrag,
        "absolute inset-0 size-full cursor-pointer touch-none select-none",
        className,
      )}
    />
  );
}
