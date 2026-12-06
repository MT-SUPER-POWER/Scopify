"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import VisualizerShell from "@/components/lyrics/folia/src/components/visualizer/VisualizerShell";
import { useZiluxStageLoop } from "@/hooks/lyrics/useZiluxStageLoop";
import { createPoemScene } from "@/lib/lyrics/zilux/poemScene";
import { DEFAULT_POEM_TUNING, resolvePoemSceneStyle } from "@/lib/lyrics/zilux/poemTuning";
import { adaptFoliaLinesToZiluxSong } from "@/lib/lyrics/zilux/songAdapter";
import type { PoemSceneHandle, PoemTuning } from "@/types/lyrics/zilux/poem";

type VisualizerPoemProps = VisualizerSharedProps & {
  poemTuning?: PoemTuning;
};

const VisualizerPoem: React.FC<VisualizerPoemProps> = (props) => {
  const {
    audioBands,
    audioPower,
    background,
    coverUrl,
    currentTime,
    hideTranslationSubtitle = false,
    isDaylight = false,
    isPreviewMode = false,
    lines,
    lyricsFontScale = 1,
    onLyricLineSeek,
    paused = false,
    poemTuning = DEFAULT_POEM_TUNING,
    seed = "poem",
    showSubtitleTranslation = true,
    showText = true,
    songAlbum,
    songArtist,
    songDurationSeconds,
    songTitle,
    staticMode = false,
    subtitleContentMode,
    theme,
  } = props;

  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PoemSceneHandle | null>(null);
  const ambienceRef = useRef(0);
  const lastFrameTimeRef = useRef<number | null>(null);

  const transparentBackground = Boolean(background?.transparent);

  const resolvedStyle = useMemo(
    () =>
      resolvePoemSceneStyle(poemTuning, {
        isDaylight,
        isPreviewMode,
        lyricsFontScale,
        showText,
        staticMode,
        theme,
        transparentBackground,
      }),
    [
      isDaylight,
      isPreviewMode,
      lyricsFontScale,
      poemTuning,
      showText,
      staticMode,
      theme,
      transparentBackground,
    ],
  );

  const ziluxSong = useMemo(
    () =>
      adaptFoliaLinesToZiluxSong({
        coverUrl,
        hideTranslationSubtitle,
        lines,
        seed,
        showSubtitleTranslation,
        songAlbum,
        songArtist,
        songDurationSeconds,
        songTitle,
        subtitleContentMode,
      }),
    [
      coverUrl,
      hideTranslationSubtitle,
      lines,
      seed,
      showSubtitleTranslation,
      songAlbum,
      songArtist,
      songDurationSeconds,
      songTitle,
      subtitleContentMode,
    ],
  );

  const loopAdapter = useMemo(
    () => ({
      isAnimating: () => sceneRef.current?.isAnimating() ?? false,
      update: (positionMs: number, playing: boolean) => {
        const now = performance.now();
        if (lastFrameTimeRef.current !== null && playing) {
          ambienceRef.current += Math.min(100, Math.max(0, now - lastFrameTimeRef.current));
        }
        lastFrameTimeRef.current = now;
        sceneRef.current?.update(positionMs, ambienceRef.current);
      },
    }),
    [],
  );
  const loopAdapterRef = useRef(loopAdapter);
  loopAdapterRef.current = loopAdapter;

  // biome-ignore lint/correctness/useExhaustiveDependencies: Preserve the existing effect and callback dependencies during the Biome migration.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = createPoemScene({
      defaultTitle: t("folia.ui.visualizerPoem"),
      onSeek: onLyricLineSeek,
      style: resolvedStyle,
      waitingText: t("folia.ui.waitingForMusic"),
    });
    sceneRef.current = scene;
    host.appendChild(scene.root);
    scene.setSong(ziluxSong);
    scene.update(currentTime.get() * 1000, ambienceRef.current);

    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wakeLoop = useZiluxStageLoop({
    audioBands,
    audioPower,
    currentTime,
    paused,
    sceneRef: loopAdapterRef,
    staticMode,
  });

  useEffect(() => {
    sceneRef.current?.setOnSeek(onLyricLineSeek);
  }, [onLyricLineSeek]);

  useEffect(() => {
    sceneRef.current?.setStyle(resolvedStyle);
    wakeLoop();
  }, [resolvedStyle, wakeLoop]);

  useEffect(() => {
    sceneRef.current?.setSong(ziluxSong);
    sceneRef.current?.update(currentTime.get() * 1000, ambienceRef.current);
  }, [currentTime, ziluxSong]);

  return (
    <VisualizerShell
      theme={theme}
      audioPower={audioPower}
      audioBands={audioBands}
      sharedProps={props}
      renderBackground={false}
    >
      <div ref={hostRef} className="absolute inset-0 overflow-hidden" />
    </VisualizerShell>
  );
};

export default VisualizerPoem;
