import { useCallback, useEffect, useMemo, useState } from "react";

import { buildAppStyle } from "@/components/lyrics/folia/src/components/app/presentation/buildAppStyle";
import FloatingPlayerControls from "@/components/lyrics/folia/src/components/FloatingPlayerControls";
import { PlayerState } from "@/components/lyrics/folia/src/types";
import { CinemaSceneSurface } from "@/components/lyrics/scenes/CinemaSceneSurface";
import { useFoliaSettingsStore } from "@/store/module/foliaSettings";
import type { LyricStageProps } from "@/types/lyrics/components";
import { useFoliaPlaybackBridge } from "@/hooks/player/useFoliaPlaybackBridge";
import { useFoliaPresentationAppearance } from "@/hooks/player/useFoliaPresentationAppearance";
import { useFoliaStageControls } from "@/hooks/lyrics/useFoliaStageControls";
import { useLyricStageCover } from "@/hooks/lyrics/useLyricStageCover";
import { usePlaybackCommands } from "@/hooks/player/usePlaybackCommands";
import { usePlaybackProjection } from "@/hooks/player/usePlaybackProjection";
import { usePlaybackWakeLock } from "@/hooks/player/usePlaybackWakeLock";
import { useRuntimeWindowVisibility } from "@/hooks/useRuntimeWindowVisibility";
import { usePlayerStore } from "@/store/module/player";

import { FoliaPresentationSurface } from "./FoliaPresentationSurface";
import { FoliaStageSettings } from "../stagePanel/FoliaStageSettings";
import { playbackTrackId } from "@/lib/player/trackIdentity";

const BACKGROUND_CAPTURE_EVENT = "desktop-playback-wallpaper:capture-background";
const DEFAULT_WALLPAPER_LAYERS = { background: true, lyrics: true };

/** Scopify host for Folia's pinned playback-stage presentation runtime. */
export function LyricStage({ hasEntered, onClose, wallpaperModel = null }: LyricStageProps) {
  // 桌面壁纸与应用内舞台共用同一棵树：进出壁纸只切换外壳形态，着色器与画布不重建。
  const isWallpaper = wallpaperModel !== null;
  const {
    isBorderVisible,
    isCursorHidden,
    isPlayerChromeHidden,
    isSettingsOpen,
    isTransparent,
    setIsSettingsOpen,
  } = useFoliaStageControls({ enabled: !isWallpaper, onClose });
  useLyricStageCover(!isWallpaper && hasEntered && !isTransparent);
  const isSettingsModalOpen = useFoliaSettingsStore(
    (state) => state.visualSection !== null || state.themeLibraryOpen,
  );
  const isWindowVisible = useRuntimeWindowVisibility();
  // 壁纸接管时主窗口会被藏起来再挂到桌面上，这期间不能把画面卸掉
  const isSurfaceVisible = isWallpaper || isWindowVisible;
  const isMainSurfaceActive = isWallpaper || (!isSettingsModalOpen && isWindowVisible);
  const appearance = useFoliaPresentationAppearance();
  const bridge = useFoliaPlaybackBridge(isMainSurfaceActive);
  const playback = usePlaybackProjection();
  const commands = usePlaybackCommands();
  const currentSong = usePlayerStore((state) => state.currentTrack);
  const currentSongUrl = usePlayerStore((state) => state.currentSongUrl);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  usePlaybackWakeLock(!isWallpaper && bridge.isPlaying && isWindowVisible);
  const { isDaylight, settings, theme } = appearance;
  const [captureBackgroundOnly, setCaptureBackgroundOnly] = useState(false);

  useEffect(() => {
    if (!isWallpaper) {
      setCaptureBackgroundOnly(false);
      return;
    }
    document.documentElement.classList.add("desktop-playback-wallpaper-html");
    document.body.classList.add("desktop-playback-wallpaper-body");
    const onCaptureBackground = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: unknown }>).detail;
      if (typeof detail?.enabled === "boolean") setCaptureBackgroundOnly(detail.enabled);
    };
    window.addEventListener(BACKGROUND_CAPTURE_EVENT, onCaptureBackground);
    return () => {
      window.removeEventListener(BACKGROUND_CAPTURE_EVENT, onCaptureBackground);
      document.documentElement.classList.remove("desktop-playback-wallpaper-html");
      document.body.classList.remove("desktop-playback-wallpaper-body");
    };
  }, [isWallpaper]);

  const stageStyle = useMemo(
    () =>
      buildAppStyle({
        bgMode: "default",
        daylightTheme: theme,
        defaultTheme: theme,
        isDaylight,
        theme,
        transparentBackground: isTransparent || isWallpaper,
      }),
    [isDaylight, isTransparent, isWallpaper, theme],
  );

  const playerState = bridge.isPlaying ? PlayerState.PLAYING : PlayerState.PAUSED;
  const seekToSeconds = useCallback(
    (timeSeconds: number) => {
      void commands.seek(Math.max(0, timeSeconds) * 1_000);
    },
    [commands],
  );
  const seekToAndResume = useCallback(
    (timeSeconds: number) => {
      seekToSeconds(timeSeconds);
      if (!playback.isPlaying) void commands.play();
    },
    [commands, playback.isPlaying, seekToSeconds],
  );

  const wallpaperLayers = captureBackgroundOnly
    ? { background: true, lyrics: false }
    : (wallpaperModel?.preferences.layers ?? DEFAULT_WALLPAPER_LAYERS);
  const hasWallpaperLayer = wallpaperLayers.background || wallpaperLayers.lyrics;
  const stageTrack = isWallpaper
    ? playback.track
      ? { ...playback.track, durationMs: playback.durationMs }
      : null
    : currentSong
      ? {
          albumTitle: currentSong.album?.title,
          artistNames: currentSong.artists.map((artist) => artist.name),
          artworkUrl: currentSong.album?.coverUrl ?? undefined,
          durationMs: playback.durationMs,
          id: playbackTrackId(currentSong),
          title: currentSong.title,
        }
      : null;

  return (
    <section
      aria-label="Lyrics"
      data-desktop-playback-wallpaper-root={isWallpaper ? "" : undefined}
      data-desktop-playback-wallpaper-capture-background={
        isWallpaper ? (captureBackgroundOnly ? "true" : "false") : undefined
      }
      data-desktop-playback-wallpaper-content-ready={isWallpaper ? "true" : undefined}
      className={`fixed inset-0 z-100 overflow-hidden text-white ${
        isTransparent || isWallpaper ? "bg-transparent" : ""
      } ${isBorderVisible && !isWallpaper ? "border border-white/30" : ""}`}
      style={isWallpaper ? undefined : stageStyle}
    >
      {/* Reclaim the full title bar before stage controls opt out of window dragging. */}
      {isWallpaper ? null : (
        <div aria-hidden className="absolute inset-x-0 top-0 h-14 [-webkit-app-region:drag]" />
      )}

      {isSurfaceVisible ? (
        // Only the visual layer hides the pointer; controls and settings stay outside this scope.
        <div
          className={
            isCursorHidden && !isWallpaper
              ? "folia-cursor-auto-hidden absolute inset-0"
              : "absolute inset-0"
          }
        >
          <CinemaSceneSurface
            accentColor={theme.accentColor}
            active={!isWallpaper && isMainSurfaceActive}
            artworkUrl={currentSong?.album?.coverUrl ?? null}
            bridge={bridge}
            disabled={isWallpaper}
            isChromeHidden={isWallpaper || isPlayerChromeHidden}
            onBack={onClose}
            preserveScreenDrag={settings.mode === "machi" || settings.mode === "nebbia"}
          >
            {(projected) =>
              isWallpaper && !hasWallpaperLayer ? null : (
                <FoliaPresentationSurface
                  appearance={appearance}
                  bridge={bridge}
                  isPlayerChromeHidden={isWallpaper || isPlayerChromeHidden}
                  layers={
                    isWallpaper
                      ? wallpaperLayers
                      : { background: projected || !isTransparent, lyrics: true }
                  }
                  onBack={isWallpaper || projected ? undefined : onClose}
                  onLyricLineSeek={
                    !isWallpaper && settings.mode === "monet" ? seekToAndResume : undefined
                  }
                  track={stageTrack}
                />
              )
            }
          </CinemaSceneSurface>
        </div>
      ) : null}

      {!isWallpaper && isWindowVisible ? (
        <FloatingPlayerControls
          currentSong={currentSong ? { name: currentSong.title } : null}
          playerState={playerState}
          currentTime={bridge.currentTime}
          lyricCurrentTime={bridge.lyricCurrentTime}
          duration={bridge.durationSeconds}
          loopMode={repeatMode}
          currentView="player"
          audioSrc={currentSongUrl}
          canTogglePlay={playback.canControl}
          lyrics={bridge.lyrics}
          onSeek={seekToSeconds}
          onTogglePlay={() => void commands.toggle()}
          onToggleLoop={cycleRepeatMode}
          onNavigateToPlayer={() => undefined}
          primaryColor={theme.primaryColor}
          secondaryColor={theme.secondaryColor}
          theme={theme}
          isDaylight={isDaylight}
          isHidden={isPlayerChromeHidden}
          controlsDisabled={!playback.canControl}
        />
      ) : null}

      {!isWallpaper && isWindowVisible ? (
        <FoliaStageSettings
          assets={appearance.assets}
          isChromeHidden={isPlayerChromeHidden}
          isOpen={isSettingsOpen}
          onOpenChange={setIsSettingsOpen}
          theme={theme}
        />
      ) : null}
    </section>
  );
}

function cycleRepeatMode() {
  const player = usePlayerStore.getState();
  const nextMode =
    player.repeatMode === "off" ? "all" : player.repeatMode === "all" ? "one" : "off";
  player.setRepeatMode(nextMode);
}
