"use client";

import { lazy, Suspense, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import type { VisualizerSharedProps } from "@/components/lyrics/folia/src/components/visualizer/definition";
import { useVisualizerRuntime } from "@/components/lyrics/folia/src/components/visualizer/runtime";
import { resolveSubtitleFontSizes } from "@/components/lyrics/folia/src/components/visualizer/subtitleFontSizes";
import { applyVisualizerTuning } from "@/components/lyrics/folia/src/components/visualizer/tuningRegistry";
import VisualizerShell from "@/components/lyrics/folia/src/components/visualizer/VisualizerShell";
import VisualizerSubtitleOverlay from "@/components/lyrics/folia/src/components/visualizer/VisualizerSubtitleOverlay";
import { getLineRenderEndTime } from "@/components/lyrics/folia/src/utils/lyrics/renderHints";
import { useWenflashStageScene } from "@/hooks/lyrics/useWenflashStageScene";

const ClassicVisualizer = lazy(
  () => import("@/components/lyrics/folia/src/components/visualizer/classic/Visualizer"),
);

export default function VisualizerWenflash(props: VisualizerSharedProps) {
  const {
    audioBands,
    audioPower,
    background,
    currentLineIndex,
    currentTime,
    hideTranslationSubtitle,
    isPlayerChromeHidden,
    lines,
    showSubtitleTranslation,
    showText = true,
    subtitleContentMode,
    subtitleFontScale,
    subtitleOverlayBackground,
    subtitleOverlayOpacity,
    subtitleTheme,
    theme,
  } = props;
  const { t } = useTranslation();
  const [renderFailed, setRenderFailed] = useState(false);
  const handleRenderFailure = useCallback(() => setRenderFailed(true), []);
  const hostRef = useWenflashStageScene(props, !renderFailed, handleRenderFailure);
  const { activeLine, recentCompletedLine, nextLines } = useVisualizerRuntime({
    currentTime,
    currentLineIndex,
    lines,
    getLineEndTime: getLineRenderEndTime,
  });
  const { translationFontSize, upcomingFontSize } = resolveSubtitleFontSizes(subtitleFontScale);

  if (renderFailed) {
    return (
      <>
        <Suspense fallback={null}>
          <ClassicVisualizer
            {...applyVisualizerTuning("classic", props, props.visualizerTunings)}
          />
        </Suspense>
        <button
          className="pointer-events-auto absolute top-6 right-14 z-40 rounded-full bg-black/75 px-3 py-1.5 text-sm text-white"
          type="button"
          onClick={() => setRenderFailed(false)}
        >
          {t("common.action.retry")}
        </button>
      </>
    );
  }

  return (
    <VisualizerShell
      theme={theme}
      audioPower={audioPower}
      audioBands={audioBands}
      sharedProps={props}
      renderBackground={!background?.transparent}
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
}
