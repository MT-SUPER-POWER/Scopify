"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import VisualizerShell from "@/components/lyrics/folia/src/components/visualizer/VisualizerShell";
import { resolveSubtitleContentMode } from "@/components/lyrics/folia/src/utils/lyrics/alternateText";
import { useZiluxStageLoop } from "@/hooks/lyrics/useZiluxStageLoop";
import { adaptFoliaLinesToZiluxSong } from "@/lib/lyrics/zilux/songAdapter";
import { createVinylScene } from "@/lib/lyrics/zilux/vinylScene";
import { DEFAULT_VINYL_TUNING, resolveVinylSceneStyle } from "@/lib/lyrics/zilux/vinylTuning";
import type { VinylSceneHandle, VinylTuning } from "@/types/lyrics/zilux/vinyl";

import "./ziluxVinyl.css";

type VisualizerVinylProps = VisualizerSharedProps & {
  vinylTuning?: VinylTuning;
};

const VisualizerVinyl: React.FC<VisualizerVinylProps> = (props) => {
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
    seed = "vinyl",
    showSubtitleTranslation = true,
    showText = true,
    songAlbum,
    songArtist,
    songDurationSeconds,
    songTitle,
    staticMode = false,
    subtitleContentMode,
    theme,
    vinylTuning = DEFAULT_VINYL_TUNING,
  } = props;

  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<VinylSceneHandle | null>(null);

  const transparentBackground = Boolean(background?.transparent);
  const showTranslation =
    !hideTranslationSubtitle &&
    resolveSubtitleContentMode(subtitleContentMode, showSubtitleTranslation) !== "none";

  const resolvedStyle = useMemo(
    () =>
      resolveVinylSceneStyle(vinylTuning, {
        isDaylight,
        isPreviewMode,
        lyricsFontScale,
        showText,
        showTranslation,
        staticMode,
        theme,
        transparentBackground,
      }),
    [
      isDaylight,
      isPreviewMode,
      lyricsFontScale,
      showText,
      showTranslation,
      staticMode,
      theme,
      transparentBackground,
      vinylTuning,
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

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = createVinylScene({
      fallbackTitle: t("folia.ui.visualizerVinyl"),
      onSeek: onLyricLineSeek,
      style: resolvedStyle,
    });
    sceneRef.current = scene;
    host.appendChild(scene.root);
    scene.setTint({
      mode: vinylTuning.preset === "theme" ? "theme" : "solid",
      palette: [theme.accentColor, theme.primaryColor, theme.secondaryColor],
    });
    scene.setSong(ziluxSong);
    scene.update(currentTime.get() * 1000, !paused && !staticMode, 0);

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
    sceneRef,
    staticMode,
  });

  useEffect(() => {
    sceneRef.current?.setOnSeek(onLyricLineSeek);
  }, [onLyricLineSeek]);

  useEffect(() => {
    sceneRef.current?.setTint({
      mode: vinylTuning.preset === "theme" ? "theme" : "solid",
      palette: [theme.accentColor, theme.primaryColor, theme.secondaryColor],
    });
    wakeLoop();
  }, [theme.accentColor, theme.primaryColor, theme.secondaryColor, vinylTuning.preset, wakeLoop]);

  useEffect(() => {
    sceneRef.current?.setStyle(resolvedStyle);
    wakeLoop();
  }, [resolvedStyle, wakeLoop]);

  useEffect(() => {
    sceneRef.current?.setSong(ziluxSong);
    sceneRef.current?.update(currentTime.get() * 1000, !paused && !staticMode, 0);
    wakeLoop();
  }, [currentTime, paused, staticMode, wakeLoop, ziluxSong]);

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

export default VisualizerVinyl;
