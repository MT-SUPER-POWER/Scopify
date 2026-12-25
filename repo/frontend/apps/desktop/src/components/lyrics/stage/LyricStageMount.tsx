import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useState } from "react";
import type { DesktopPlaybackWallpaperModel } from "@shared/contract";

import { useUiStore } from "@/store/module/ui";

const loadLyricStage = () =>
  import("./LyricStage").then((module) => ({ default: module.LyricStage }));

const LyricStage = lazy(loadLyricStage);

/** 偏好显示桌面壁纸时提前拉取舞台代码，赶在主窗口切成壁纸形态之前。 */
export function preloadLyricStage() {
  return loadLyricStage();
}

const lyricStageEnterTransition = {
  type: "spring" as const,
  stiffness: 240,
  damping: 22,
  mass: 0.92,
};

const lyricStageExitTransition = {
  type: "spring" as const,
  stiffness: 300,
  damping: 30,
  mass: 0.86,
};

const INSTANT = { duration: 0 };

export function LyricStageMount({
  wallpaperModel = null,
}: {
  wallpaperModel?: DesktopPlaybackWallpaperModel | null;
}) {
  const isLyricsOpen = useUiStore((state) => state.isLyricsOpen);
  const closeLyrics = () => useUiStore.getState().setIsLyricsOpen(false);
  const isWallpaper = wallpaperModel !== null;
  const shouldShow = isWallpaper || isLyricsOpen;
  // Set once the stage has finished sliding in, and cleared as soon as it starts to leave.
  const [hasEntered, setHasEntered] = useState(false);
  if (!shouldShow && hasEntered) setHasEntered(false);
  // 壁纸形态没有滑入动画；退出后若应用内歌词仍开着，舞台已经就位
  if (isWallpaper && !hasEntered) setHasEntered(true);

  return (
    <AnimatePresence>
      {shouldShow ? (
        <motion.div
          key="lyric-stage"
          initial={isWallpaper ? false : { y: "100%", scale: 0.985 }}
          animate={{
            y: 0,
            scale: 1,
            transition: isWallpaper ? INSTANT : lyricStageEnterTransition,
          }}
          exit={
            isWallpaper
              ? { transition: INSTANT }
              : { y: "100%", scale: 0.985, transition: lyricStageExitTransition }
          }
          onAnimationComplete={() =>
            setHasEntered(isWallpaper || useUiStore.getState().isLyricsOpen)
          }
          className="fixed inset-0 z-100"
        >
          <Suspense
            fallback={
              isWallpaper ? (
                <div
                  data-desktop-playback-wallpaper-root=""
                  data-desktop-playback-wallpaper-loading="true"
                  className="fixed inset-0"
                />
              ) : null
            }
          >
            <LyricStage
              hasEntered={isWallpaper || hasEntered}
              onClose={closeLyrics}
              wallpaperModel={wallpaperModel}
            />
          </Suspense>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
