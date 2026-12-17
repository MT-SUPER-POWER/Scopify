import { useMemo, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { getFoliaStageTheme, getFoliaThemeColors } from "@scopify/ui/folia";
import { useTheme } from "@/components/providers/theme-provider";
import { useFoliaPlaybackBridge } from "@/hooks/player/useFoliaPlaybackBridge";
import { useFoliaPresentationAppearance } from "@/hooks/player/useFoliaPresentationAppearance";
import { useFontsEpoch } from "@/components/lyrics/folia/src/hooks/useFontsEpoch";
import { useLatticeLyricCanvas } from "@/hooks/playlist/useLatticeLyricCanvas";
import type { LatticeLyricsProps } from "@/types/playlist/latticeComponents";
import type { LatticeLyricInput } from "@/types/playlist/latticeLyrics";
import { posterCopyClass, posterSubtitleClass, posterTitleClass } from "./latticePosterCopy";

const POSTER_INK = { primaryColor: "#ffffff" };

export default function LatticeLyrics({ track, compact = false }: LatticeLyricsProps) {
  const bridge = useFoliaPlaybackBridge();
  const { theme, subtitleTheme, settings } = useFoliaPresentationAppearance();
  const { resolvedTheme } = useTheme();
  // Radio uses a light scrim in light mode. Lattice posters always shade their artwork.
  const colors =
    compact && resolvedTheme === "light"
      ? getFoliaThemeColors(getFoliaStageTheme(settings.themes, settings.themeId), "light")
      : POSTER_INK;
  const posterTheme = useMemo(() => ({ ...theme, ...colors }), [theme, colors]);
  const posterSubtitleTheme = useMemo(
    () => ({ ...subtitleTheme, ...colors }),
    [subtitleTheme, colors],
  );
  const reducedMotion = useReducedMotion();
  const fontsEpoch = useFontsEpoch();
  const host = useRef<HTMLDivElement>(null);
  const { showSubtitleTranslation, hideTranslationSubtitle, subtitleContentMode } = settings;
  const input = useMemo<LatticeLyricInput>(
    () => ({
      currentTime: bridge.lyricCurrentTime,
      currentLineIndex: bridge.currentLineIndex,
      lines: bridge.lines,
      paused: !bridge.isPlaying,
      theme: posterTheme,
      subtitleTheme: posterSubtitleTheme,
      showSubtitleTranslation,
      hideTranslationSubtitle,
      subtitleContentMode,
      songKey: track.ref.id,
      keywordColoringEnabled: true,
      reducedMotion: Boolean(reducedMotion),
      fontsEpoch,
    }),
    [
      bridge.lyricCurrentTime,
      bridge.currentLineIndex,
      bridge.lines,
      bridge.isPlaying,
      posterTheme,
      posterSubtitleTheme,
      showSubtitleTranslation,
      hideTranslationSubtitle,
      subtitleContentMode,
      track.ref.id,
      reducedMotion,
      fontsEpoch,
    ],
  );
  const ready = useLatticeLyricCanvas(host, input);
  const artist = track.artists.map((item) => item.name).join(" / ");
  return (
    <>
      {compact && ready && (
        <span className="absolute inset-0 bg-linear-to-b from-card/85 via-card/55 to-transparent dark:from-background/65 dark:via-background/35" />
      )}
      <span
        className={
          ready
            ? compact
              ? "absolute inset-x-[8%] top-[10%] flex flex-col gap-1"
              : "absolute top-18 right-18 left-10 flex flex-col gap-1.5"
            : compact
              ? "absolute inset-x-[8%] bottom-[8%] flex flex-col gap-1"
              : posterCopyClass
        }
      >
        <strong
          className={ready ? "truncate text-[22px] leading-tight font-semibold" : posterTitleClass}
          title={track.title}
        >
          {track.title}
        </strong>
        <small
          className={
            ready ? "leading-1.35 truncate text-[14px] font-medium opacity-65" : posterSubtitleClass
          }
          title={artist}
        >
          {artist}
        </small>
      </span>
      <div
        className={
          compact
            ? "pointer-events-none absolute inset-x-[7%] top-[31%] bottom-[6%] z-1 opacity-0 data-[ready=true]:opacity-100"
            : "pointer-events-none absolute inset-x-8 top-35 bottom-46 z-1 opacity-0 data-[ready=true]:opacity-100"
        }
        data-ready={ready}
      >
        <div
          ref={host}
          className="absolute inset-0 overflow-hidden [&_canvas]:block [&_canvas]:size-full"
          aria-hidden="true"
        />
        {ready && <span className="sr-only">{input.lines[input.currentLineIndex]?.fullText}</span>}
      </div>
    </>
  );
}
