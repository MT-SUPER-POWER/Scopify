import { useEffect, useMemo, useRef } from "react";

import { buildAppStyle } from "@/components/lyrics/folia/src/components/app/presentation/buildAppStyle";
import VisualizerBackgroundRenderer from "@/components/lyrics/folia/src/components/visualizer/backgrounds/VisualizerBackgroundRenderer";
import VisualizerRenderer from "@/components/lyrics/folia/src/components/visualizer/VisualizerRenderer";
import VisualizerShell from "@/components/lyrics/folia/src/components/visualizer/VisualizerShell";
import { VISUALIZER_REGISTRY } from "@/components/lyrics/folia/src/components/visualizer/registry";
import { useSongChorus } from "@/hooks/lyrics/useSongChorus";
import { useDebouncedValue } from "@/hooks/ui/useDebouncedValue";
import { DEFAULT_INSTRUMENTAL_COMMIT_SECONDS } from "@/lib/lyrics/folia/songHandover";
import { buildFoliaTitleLines } from "@/lib/lyrics/foliaLyricAdapter";
import {
  pickRandomVisualizerMode,
  resolveRandomVisualizerPool,
} from "@/lib/lyrics/randomVisualizerPool";
import { useLyricStageStore } from "@/store/module/lyrics";
import type { FoliaPresentationSurfaceProps } from "@/types/lyrics/folia/stage";

export function FoliaPresentationSurface({
  appearance,
  bridge,
  isPlayerChromeHidden = true,
  layers,
  onBack,
  onLyricLineSeek,
  staticMode = false,
  track,
}: FoliaPresentationSurfaceProps) {
  const chorusRanges = useSongChorus(track?.id ?? null).data;
  const observedTrackIdRef = useRef<string | null>(null);
  const wasRandomEnabledRef = useRef(appearance.settings.randomVisualizerMode);

  useEffect(() => {
    const trackId = track?.id ? String(track.id) : null;
    const wasEnabled = wasRandomEnabledRef.current;
    wasRandomEnabledRef.current = appearance.settings.randomVisualizerMode;
    if (!appearance.settings.randomVisualizerMode || !wasEnabled) {
      observedTrackIdRef.current = trackId;
      return;
    }
    if (!trackId || observedTrackIdRef.current === null) {
      observedTrackIdRef.current = trackId;
      return;
    }
    if (observedTrackIdRef.current === trackId) return;
    observedTrackIdRef.current = trackId;
    const pool = resolveRandomVisualizerPool(
      appearance.settings.randomVisualizerModes,
      VISUALIZER_REGISTRY.map((entry) => entry.mode),
    );
    const nextMode = pickRandomVisualizerMode(pool, appearance.settings.mode);
    if (nextMode !== appearance.settings.mode) {
      useLyricStageStore.getState().requestVisualizerMode(nextMode);
    }
  }, [
    appearance.settings.mode,
    appearance.settings.randomVisualizerMode,
    appearance.settings.randomVisualizerModes,
    track?.id,
  ]);
  const { assets, isDaylight, settings, subtitleTheme, theme } = appearance;
  const transparentBackground = !layers.background;
  const hostBackground =
    layers.background &&
    (settings.background.mode === "rhine" || settings.background.mode === "facet");
  const appStyle = useMemo(
    () =>
      buildAppStyle({
        bgMode: "default",
        daylightTheme: theme,
        defaultTheme: theme,
        isDaylight,
        theme,
        transparentBackground,
      }),
    [isDaylight, theme, transparentBackground],
  );
  const background = {
    ...settings.background,
    customImage: assets.monetBackgroundImage,
    transparent: transparentBackground,
    common: {
      ...settings.background.common,
      disableGeometricBackground: settings.background.common?.disableGeometricBackground,
    },
  };
  // Song-keyed lyric directors (and random mode changes) can remount their entire shell.
  // These backgrounds' canvases and scenes belong to the stage so track changes reach the running animation.
  const lyricBackground = hostBackground ? { ...background, renderedByHost: true } : background;

  const songDurationSeconds =
    bridge.durationSeconds > 0
      ? bridge.durationSeconds
      : track?.durationMs
        ? track.durationMs / 1_000
        : undefined;
  // A track switch clears lyrics before the new ones arrive. Give them time to load,
  // but show a confirmed instrumental title immediately.
  const settledTrackId = useDebouncedValue(track?.id, DEFAULT_INSTRUMENTAL_COMMIT_SECONDS * 1_000);
  const waitingForLyrics = !bridge.lyrics && track?.id !== settledTrackId;
  const title =
    layers.lyrics && !waitingForLyrics && bridge.lines.length === 0
      ? track?.title.trim()
      : undefined;
  const titleLines = useMemo(
    () => (title ? buildFoliaTitleLines(title, songDurationSeconds) : null),
    [title, songDurationSeconds],
  );

  if (!layers.background && !layers.lyrics) return null;

  const sharedProps = {
    alwaysShowBackButton: false,
    background: lyricBackground,
    backgroundStaticMode: staticMode,
    coverUrl: track?.artworkUrl ?? null,
    songDurationSeconds,
    songTitle: track?.title ?? null,
    isDaylight,
    onBack,
    paused: !bridge.isPlaying,
    seed: track?.id ?? `geometry-${settings.mode}`,
    staticMode,
    visualizerOpacity: settings.visualizerOpacity,
    currentTime: bridge.lyricCurrentTime,
  };

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        ...appStyle,
        backgroundColor: transparentBackground ? "transparent" : theme.backgroundColor,
      }}
    >
      {hostBackground ? (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ opacity: settings.visualizerOpacity }}
        >
          <VisualizerBackgroundRenderer
            config={background}
            theme={theme}
            isDaylight={isDaylight}
            coverUrl={track?.artworkUrl ?? null}
            songTitle={track?.title ?? null}
            audioPower={bridge.audioPower}
            audioBands={bridge.audioBands}
            seed={track?.id}
            staticMode={staticMode}
            paused={!bridge.isPlaying}
            lyric={{
              lines: bridge.lines,
              currentLineIndex: bridge.currentLineIndex,
              currentTime: bridge.lyricCurrentTime,
              chorusRanges,
            }}
          />
        </div>
      ) : null}
      {layers.lyrics ? (
        <VisualizerRenderer
          mode={settings.mode}
          harmonySubtitleBackground={settings.harmonySubtitleBackground}
          showHarmonySubtitle={settings.showHarmonySubtitle}
          currentTime={titleLines ? bridge.currentTime : bridge.lyricCurrentTime}
          currentLineIndex={titleLines ? 0 : bridge.currentLineIndex}
          lines={titleLines ?? bridge.lines}
          theme={theme}
          subtitleTheme={subtitleTheme}
          isDaylight={isDaylight}
          audioPower={bridge.audioPower}
          audioBands={bridge.audioBands}
          showText
          songTitle={track?.title ?? null}
          songArtist={track?.artistNames.join(", ") ?? null}
          songAlbum={track?.albumTitle ?? null}
          songDurationSeconds={songDurationSeconds}
          coverUrl={track?.artworkUrl ?? null}
          seed={sharedProps.seed}
          staticMode={staticMode}
          backgroundStaticMode={staticMode}
          visualizerOpacity={settings.visualizerOpacity}
          background={lyricBackground}
          lyricsFontScale={settings.fontScale}
          subtitleFontScale={settings.subtitleFontScale}
          subtitleOverlay={{
            layout: settings.subtitleOverlayLayout,
            blurUpcoming: settings.subtitleUpcomingLyricsBlur,
          }}
          subtitleOverlayOpacity={settings.subtitleOverlayOpacity}
          subtitleOverlayBackground={settings.subtitleOverlayBackground}
          isPlayerChromeHidden={isPlayerChromeHidden}
          hideTranslationSubtitle={settings.hideTranslationSubtitle}
          showSubtitleTranslation={settings.showSubtitleTranslation}
          subtitleContentMode={settings.subtitleContentMode}
          paused={!bridge.isPlaying}
          onBack={onBack}
          monetPortraitImage={assets.monetPortraitImage}
          onLyricLineSeek={titleLines ? undefined : onLyricLineSeek}
          visualizerTunings={settings.tunings}
          onCladdaghTuningChange={(patch) => settings.patchTuning("claddagh", patch)}
          onHuayuTuningChange={(patch) => settings.patchTuning("huayu", patch)}
          onMonetTuningChange={(patch) => settings.patchTuning("monet", patch)}
          onMachiTuningChange={(patch) => settings.patchTuning("machi", patch)}
          onWenflashTuningChange={(patch) => settings.patchTuning("wenflash", patch)}
        />
      ) : (
        <VisualizerShell
          audioBands={bridge.audioBands}
          audioPower={bridge.audioPower}
          sharedProps={sharedProps}
          theme={theme}
        >
          {null}
        </VisualizerShell>
      )}
    </div>
  );
}
