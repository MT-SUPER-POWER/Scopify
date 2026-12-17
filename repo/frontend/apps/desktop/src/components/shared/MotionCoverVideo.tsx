import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { MotionCoverVideoProps } from "@/types/player/nowPlayingComponents";

/** 每个地址独立管理首帧和失败状态，切源时先释放旧视频。 */
export function MotionCoverVideo(props: MotionCoverVideoProps) {
  return props.src ? <MotionCoverMedia key={props.src} {...props} /> : null;
}

function MotionCoverMedia({
  src,
  isPlaying,
  isVisible = true,
  className,
  onInvalidated,
}: MotionCoverVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const loadTimeout = useRef<number | undefined>(undefined);
  const [isReady, setIsReady] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src || hasFailed) return;

    // 由同一个 effect 设置与释放地址，StrictMode 重挂载后也能恢复加载。
    video.src = src;
    const timeout = window.setTimeout(() => setHasFailed(true), 5_000);
    loadTimeout.current = timeout;
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer?.observe(video);

    return () => {
      window.clearTimeout(timeout);
      observer?.disconnect();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [src, hasFailed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!isReady || hasFailed || !isVisible || !inView || !isPlaying) {
      video.pause();
      return;
    }

    const pause = () => video.pause();
    const syncPlayback = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) {
        void video.play().catch(() => undefined);
      } else {
        pause();
      }
    };
    document.addEventListener("visibilitychange", syncPlayback);
    window.addEventListener("focus", syncPlayback);
    window.addEventListener("blur", pause);
    syncPlayback();
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
      window.removeEventListener("focus", syncPlayback);
      window.removeEventListener("blur", pause);
    };
  }, [hasFailed, inView, isPlaying, isReady, isVisible]);

  if (hasFailed) return null;
  return (
    <video
      ref={videoRef}
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden
      onLoadedData={() => {
        window.clearTimeout(loadTimeout.current);
        setIsReady(true);
      }}
      onError={() => {
        setHasFailed(true);
        if (src?.startsWith("scopify-cache://")) onInvalidated?.(src);
      }}
      className={cn(
        className,
        "transition-opacity duration-700 motion-reduce:hidden",
        isReady ? "opacity-100" : "opacity-0",
      )}
    />
  );
}
