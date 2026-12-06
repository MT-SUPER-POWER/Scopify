"use client";

import { useEffect, useMemo, useRef } from "react";
import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import { useLyricRenderQuality } from "@/components/lyrics/folia/src/components/visualizer/renderQuality/useLyricRenderQuality";
import { useZiluxStageLoop } from "@/hooks/lyrics/useZiluxStageLoop";
import { adaptFoliaLinesToZiluxSong } from "@/lib/lyrics/zilux/songAdapter";
import { DEFAULT_WENFLASH_TUNING } from "@/lib/lyrics/zilux/wenflash/wenflashConfig";
import { createWenflashScene } from "@/lib/lyrics/zilux/wenflash/wenflashScene";
import type { WenflashSceneHandle, WenflashSceneOptions } from "@/types/lyrics/zilux/wenflash";

export function useWenflashStageScene(
  props: VisualizerSharedProps,
  enabled: boolean,
  onError: NonNullable<WenflashSceneOptions["onError"]>,
) {
  const {
    audioBands,
    audioPower,
    background,
    coverUrl,
    currentTime,
    isPreviewMode = false,
    lines,
    lyricsFontScale = 1,
    paused = false,
    seed = "wenflash",
    showText = true,
    songAlbum,
    songArtist,
    songDurationSeconds,
    songTitle,
    staticMode = false,
    theme,
    wenflashTuning = DEFAULT_WENFLASH_TUNING,
  } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<WenflashSceneHandle | null>(null);
  const { scale: renderScale, antialias: antialiasMode } = useLyricRenderQuality(
    undefined,
    isPreviewMode,
  );
  const transparentBackground = Boolean(background?.transparent);

  const song = useMemo(() => {
    const adapted = adaptFoliaLinesToZiluxSong({
      coverUrl,
      lines,
      seed,
      songAlbum,
      songArtist,
      songDurationSeconds,
      songTitle,
      subtitleContentMode: "none",
    });
    return showText ? adapted : { ...adapted, lines: [] };
  }, [coverUrl, lines, seed, showText, songAlbum, songArtist, songDurationSeconds, songTitle]);

  const wakeLoop = useZiluxStageLoop({
    audioBands,
    audioPower,
    currentTime,
    paused: paused || !enabled,
    sceneRef,
    staticMode,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!enabled || !host) return;

    const scene = createWenflashScene({ onError, onPainted: wakeLoop, onWake: wakeLoop });
    sceneRef.current = scene;
    host.appendChild(scene.root);
    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
  }, [enabled, onError, wakeLoop]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Preserve the existing effect and callback dependencies during the Biome migration.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    scene.setRenderFlags({
      antialiasMode,
      lyricsFontScale,
      renderScale,
      staticMode,
      transparentBackground,
    });
    scene.setTheme(theme);
    scene.setSong(song);
    scene.setTuning(wenflashTuning);
    scene.update(currentTime.get() * 1000, !paused && !staticMode);
    wakeLoop();
  }, [
    antialiasMode,
    currentTime,
    enabled,
    lyricsFontScale,
    onError,
    paused,
    renderScale,
    song,
    staticMode,
    theme,
    transparentBackground,
    wakeLoop,
    wenflashTuning,
  ]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Preserve the existing effect and callback dependencies during the Biome migration.
  useEffect(() => {
    void sceneRef.current?.ready();
  }, [enabled, onError, wakeLoop]);

  return hostRef;
}
