"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import { useVisualizerRuntime } from "@/components/lyrics/folia/src/components/visualizer/runtime";
import { resolveSubtitleFontSizes } from "@/components/lyrics/folia/src/components/visualizer/subtitleFontSizes";
import VisualizerShell from "@/components/lyrics/folia/src/components/visualizer/VisualizerShell";
import VisualizerSubtitleOverlay from "@/components/lyrics/folia/src/components/visualizer/VisualizerSubtitleOverlay";
import { getLineRenderEndTime } from "@/components/lyrics/folia/src/utils/lyrics/renderHints";
import { useZiluxStageLoop } from "@/hooks/lyrics/useZiluxStageLoop";
import { createRoomScene } from "@/lib/lyrics/zilux/roomScene";
import { DEFAULT_ROOM_TUNING, resolveRoomSceneStyle } from "@/lib/lyrics/zilux/roomTuning";
import { adaptFoliaLinesToZiluxSong } from "@/lib/lyrics/zilux/songAdapter";
import type { RoomSceneHandle, RoomTuning } from "@/types/lyrics/zilux/room";

import "./ziluxRoom.css";

type VisualizerRoomProps = VisualizerSharedProps & {
  roomTuning?: RoomTuning;
};

const VisualizerRoom: React.FC<VisualizerRoomProps> = (props) => {
  const {
    audioBands,
    audioPower,
    background,
    coverUrl,
    currentLineIndex,
    currentTime,
    hideTranslationSubtitle = false,
    isDaylight = false,
    isPlayerChromeHidden = false,
    isPreviewMode = false,
    lines,
    lyricsFontScale = 1,
    onLyricLineSeek,
    paused = false,
    roomTuning = DEFAULT_ROOM_TUNING,
    seed = "room",
    showSubtitleTranslation = true,
    showText = true,
    songAlbum,
    songArtist,
    songDurationSeconds,
    songTitle,
    staticMode = false,
    subtitleContentMode,
    subtitleFontScale,
    subtitleOverlayBackground,
    subtitleOverlayOpacity,
    subtitleTheme,
    theme,
  } = props;

  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RoomSceneHandle | null>(null);

  const { activeLine, recentCompletedLine, nextLines } = useVisualizerRuntime({
    currentTime,
    currentLineIndex,
    lines,
    getLineEndTime: getLineRenderEndTime,
  });

  const transparentBackground = Boolean(background?.transparent);

  const resolvedStyle = useMemo(
    () =>
      resolveRoomSceneStyle(roomTuning, {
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
      roomTuning,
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

  const { translationFontSize, upcomingFontSize } = resolveSubtitleFontSizes(subtitleFontScale);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Preserve the existing effect and callback dependencies during the Biome migration.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = createRoomScene({
      emptyMainText: t("folia.ui.waitingForMusic"),
      emptySubText: "",
      nowPlayingLabel: "NOW PLAYING",
      onSeek: onLyricLineSeek,
      style: resolvedStyle,
    });
    sceneRef.current = scene;
    host.appendChild(scene.root);
    scene.setTint({
      mode: roomTuning.preset === "theme" ? "theme" : "solid",
      palette: [theme.accentColor, theme.primaryColor, theme.secondaryColor],
    });
    scene.setSong(ziluxSong);
    scene.update(currentTime.get() * 1000, !paused && !staticMode, 0);

    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
    // Scene instance mounts once per component lifecycle; dynamic props push via effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setOnSeek(onLyricLineSeek);
  }, [onLyricLineSeek]);

  useEffect(() => {
    sceneRef.current?.setTint({
      mode: roomTuning.preset === "theme" ? "theme" : "solid",
      palette: [theme.accentColor, theme.primaryColor, theme.secondaryColor],
    });
  }, [roomTuning.preset, theme.accentColor, theme.primaryColor, theme.secondaryColor]);

  useEffect(() => {
    sceneRef.current?.setStyle(resolvedStyle);
  }, [resolvedStyle]);

  useEffect(() => {
    sceneRef.current?.setSong(ziluxSong);
    sceneRef.current?.update(currentTime.get() * 1000, !paused && !staticMode, 0);
  }, [currentTime, paused, staticMode, ziluxSong]);

  useZiluxStageLoop({
    audioBands,
    audioPower,
    currentTime,
    paused,
    sceneRef,
    staticMode,
  });

  return (
    <VisualizerShell
      theme={theme}
      audioPower={audioPower}
      audioBands={audioBands}
      sharedProps={props}
      renderBackground={false}
    >
      <div ref={hostRef} className="absolute inset-0 overflow-hidden" />
      <VisualizerSubtitleOverlay
        showText={showText}
        activeLine={activeLine}
        recentCompletedLine={recentCompletedLine}
        nextLines={nextLines}
        theme={theme}
        subtitleTheme={subtitleTheme}
        translationFontSize={translationFontSize}
        upcomingFontSize={upcomingFontSize}
        subtitleOverlayOpacity={subtitleOverlayOpacity}
        subtitleOverlayBackground={subtitleOverlayBackground}
        isPlayerChromeHidden={isPlayerChromeHidden}
        hideTranslationSubtitle={hideTranslationSubtitle}
        showSubtitleTranslation={showSubtitleTranslation}
        subtitleContentMode={subtitleContentMode}
      />
    </VisualizerShell>
  );
};

export default VisualizerRoom;
