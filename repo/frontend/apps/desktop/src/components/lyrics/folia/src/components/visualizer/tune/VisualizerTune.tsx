import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useVisualizerPixiHost } from "@/hooks/lyrics/useVisualizerPixiHost";
import { useVisualizerSongCommit } from "@/hooks/lyrics/useVisualizerSongCommit";
import type { TuneTuning } from "@/types/lyrics/folia/tune";
import { useVideoLayerSettingsStore } from "../../../stores/useVideoLayerSettingsStore";
import type { Line } from "../../../types";
import { isMainAppSurface } from "../../../utils/appSurface";
import { resolveThemeFontStack, resolveThemeFontWeight } from "../../../utils/fontStacks";
import { getLineRenderEndTime } from "../../../utils/lyrics/renderHints";
import type { VisualizerSharedProps } from "../definition";
import { getLyricsBackgroundVocals } from "../harmonyRuntime";
import { getVisualizerFallbackText, useVisualizerRuntime } from "../runtime";
import { useFirstFrameDrawn } from "../styleTransition/firstFrame";
import { resolveSubtitleFontSizes } from "../subtitleFontSizes";
import { HARMONY_TOP_PX } from "../VisualizerHarmonyOverlay";
import VisualizerShell from "../VisualizerShell";
import VisualizerSubtitleOverlay from "../VisualizerSubtitleOverlay";
import { createRuntime, type RuntimeProps, type Song } from "./runtime";

// Keep the Pixi director mounted across song changes and use Folia's shared subtitle overlay.
const EMPTY_LINES: Line[] = [];

interface VisualizerTuneProps extends VisualizerSharedProps {
  tuneTuning: TuneTuning;
}

const VisualizerTune: React.FC<VisualizerTuneProps> = (props) => {
  const {
    tuneTuning,
    currentTime,
    currentLineIndex,
    lines,
    theme,
    audioPower,
    audioBands,
    showText = true,
    lyricsFontScale = 1,
    staticMode = false,
    paused = false,
    seed = "tune",
    isPlayerChromeHidden = false,
    hideTranslationSubtitle = false,
    showSubtitleTranslation,
    subtitleContentMode,
    subtitleTheme,
    subtitleFontScale,
    subtitleOverlayOpacity,
    subtitleOverlayBackground,
  } = props;
  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const [runtimeFailed, setRuntimeFailed] = useState(false);
  const firstFrameDrawn = useFirstFrameDrawn();
  const firstFrameDrawnRef = useRef(firstFrameDrawn);
  firstFrameDrawnRef.current = firstFrameDrawn;
  const video = useVideoLayerSettingsStore(
    (state) =>
      state.videoLayerEnabled &&
      state.videoLayerOpacity > 0 &&
      Boolean(state.localFileUrl ?? state.videoLayerUrl),
  );
  const transparent =
    !props.isPreviewMode &&
    (Boolean(props.background?.transparent) || (!staticMode && isMainAppSurface && video));
  // The shared harmony line sits over the top of the stage; banners start below it in songs that have one.
  const hasHarmony = useMemo(() => getLyricsBackgroundVocals(lines).length > 0, [lines]);
  const reserveTop =
    showText && props.showHarmonySubtitle !== false && hasHarmony
      ? HARMONY_TOP_PX + 64 * (subtitleFontScale ?? 1)
      : 0;
  const latest = useRef<RuntimeProps>({ ...props, ...tuneTuning, transparent, reserveTop });
  latest.current = { ...props, ...tuneTuning, transparent, reserveTop };

  const committedSong = useVisualizerSongCommit({ seed, lines, currentTime, readyGraceMs: 3000 });
  // The incoming clock can reset before its lyrics arrive. Never replay the previous song's opening.
  const waiting = committedSong.seed !== seed;
  // Same-track edits can change only timing or a later line, outside the handover signature.
  const committedLines =
    waiting || committedSong.isInstrumental || !lines.length ? EMPTY_LINES : lines;

  const { activeLine, recentCompletedLine, nextLines } = useVisualizerRuntime({
    currentTime,
    currentLineIndex,
    lines,
    getLineEndTime: getLineRenderEndTime,
  });

  const song = useMemo<Song>(
    () => ({
      seed,
      lines: committedLines,
    }),
    [committedLines, seed],
  );

  const runtimeRef = useVisualizerPixiHost<Awaited<ReturnType<typeof createRuntime>>, Song>({
    hostRef,
    label: "Tune",
    rebuildKey: [],
    song,
    create: (host, initial, signal) =>
      createRuntime(
        host,
        initial,
        signal,
        () => latest.current,
        () => firstFrameDrawnRef.current(),
      ),
    swap: (runtime, next) => runtime.swap(next),
    destroy: (runtime) => runtime.destroy(),
    onFailedChange: (failed) => {
      setRuntimeFailed(failed);
      if (failed) firstFrameDrawnRef.current();
    },
  });
  useEffect(() => {
    runtimeRef.current?.refresh();
  }, [
    runtimeRef,
    paused,
    staticMode,
    theme,
    showText,
    lyricsFontScale,
    currentLineIndex,
    tuneTuning.character,
    tuneTuning.scene,
    tuneTuning.keywordColors,
    props.isDaylight,
    transparent,
    currentTime,
    reserveTop,
  ]);

  useEffect(
    () =>
      currentTime.on("change", () => {
        if (paused) runtimeRef.current?.refresh();
      }),
    [currentTime, paused, runtimeRef],
  );

  const subtitleFontSizes = resolveSubtitleFontSizes(lyricsFontScale);

  return (
    <VisualizerShell
      theme={theme}
      audioPower={audioPower}
      audioBands={audioBands}
      sharedProps={props}
      renderBackground={false}
    >
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />
        {runtimeFailed && (
          <div
            className="absolute inset-0 flex items-center justify-center px-10 text-center"
            style={{
              color: theme.primaryColor,
              fontFamily: resolveThemeFontStack(theme),
              fontWeight: resolveThemeFontWeight(theme, 800),
              fontSize: `clamp(2rem, ${5.4 * lyricsFontScale}vw, 5.6rem)`,
            }}
          >
            {showText && !waiting && !committedSong.isInstrumental
              ? getVisualizerFallbackText(props, t)
              : null}
          </div>
        )}
      </div>

      <VisualizerSubtitleOverlay
        showText={showText}
        activeLine={activeLine}
        recentCompletedLine={recentCompletedLine}
        nextLines={nextLines}
        theme={theme}
        subtitleTheme={subtitleTheme}
        translationFontSize={subtitleFontSizes.translationFontSize}
        upcomingFontSize={subtitleFontSizes.upcomingFontSize}
        subtitleFontScale={subtitleFontScale}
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

export default VisualizerTune;
