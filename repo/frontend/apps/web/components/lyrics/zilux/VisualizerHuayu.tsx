"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import VisualizerShell from "@/components/lyrics/folia/src/components/visualizer/VisualizerShell";
import { useZiluxStageLoop } from "@/hooks/lyrics/useZiluxStageLoop";
import { createHuayuScene } from "@/lib/lyrics/zilux/huayuScene";
import { DEFAULT_HUAYU_TUNING } from "@/lib/lyrics/zilux/huayuTuning";
import { adaptFoliaLinesToZiluxSong } from "@/lib/lyrics/zilux/songAdapter";
import type { HuayuSceneHandle, HuayuTuning } from "@/types/lyrics/zilux/huayu";

import "./ziluxHuayu.css";

type VisualizerHuayuProps = VisualizerSharedProps & {
  huayuTuning?: HuayuTuning;
};

const VisualizerHuayu: React.FC<VisualizerHuayuProps> = (props) => {
  const {
    audioBands,
    audioPower,
    background,
    coverUrl,
    currentTime,
    hideTranslationSubtitle = false,
    huayuTuning = DEFAULT_HUAYU_TUNING,
    isDaylight = false,
    isPreviewMode = false,
    lines,
    lyricsFontScale = 1,
    paused = false,
    seed = "huayu",
    showSubtitleTranslation = true,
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
  const sceneRef = useRef<HuayuSceneHandle | null>(null);
  const wakeLoopRef = useRef<() => void>(() => {});

  const transparentBackground = Boolean(background?.transparent);
  const interactive = !isPreviewMode && !staticMode && !transparentBackground;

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

  // biome-ignore lint/correctness/useExhaustiveDependencies: Preserve the existing effect and callback dependencies during the Biome migration.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = createHuayuScene({
      countUnitLabel: t("folia.options.huayuCountUnit"),
      defaultTitle: t("folia.ui.visualizerHuayu"),
      isDaylight,
      lyricsFontScale,
      onWake: () => {
        wakeLoopRef.current();
      },
      revokedLeftLabel: t("folia.options.huayuRevokedLeft"),
      revokedRightLabel: t("folia.options.huayuRevokedRight"),
      staticMode,
      transparentBackground,
      tuning: huayuTuning,
    });

    sceneRef.current = scene;
    host.appendChild(scene.root);
    scene.setTheme(theme);
    scene.setTuning(huayuTuning);
    scene.setInteractive(interactive);
    scene.setSong(ziluxSong);
    scene.update(currentTime.get() * 1000, !paused && !staticMode, 0);

    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
    // Scene mounts once per component lifecycle; dynamic props push via effects below.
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
  wakeLoopRef.current = wakeLoop;

  useEffect(() => {
    sceneRef.current?.setTheme(theme);
    sceneRef.current?.update(currentTime.get() * 1000, !paused && !staticMode, 0);
    wakeLoop();
  }, [currentTime, paused, staticMode, theme, wakeLoop]);

  useEffect(() => {
    sceneRef.current?.setTuning(huayuTuning);
    sceneRef.current?.update(currentTime.get() * 1000, !paused && !staticMode, 0);
    wakeLoop();
  }, [currentTime, huayuTuning, paused, staticMode, wakeLoop]);

  useEffect(() => {
    sceneRef.current?.setRenderFlags({
      isDaylight,
      lyricsFontScale,
      staticMode,
      transparentBackground,
    });
    sceneRef.current?.setInteractive(interactive);
    sceneRef.current?.update(currentTime.get() * 1000, !paused && !staticMode, 0);
    wakeLoop();
  }, [
    currentTime,
    interactive,
    isDaylight,
    lyricsFontScale,
    paused,
    staticMode,
    transparentBackground,
    wakeLoop,
  ]);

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
      renderBackground={huayuTuning.bgMode === "off" && !transparentBackground}
    >
      <div ref={hostRef} className="absolute inset-0 overflow-hidden" />
    </VisualizerShell>
  );
};

export default VisualizerHuayu;
