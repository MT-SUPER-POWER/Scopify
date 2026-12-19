import { DesktopLyricHeader } from "@/components/lyrics/surfaces/subtitle/DesktopLyricHeader";
import { SubtitleCapsule } from "@/components/lyrics/surfaces/subtitle/SubtitleCapsule";
import { useCompanionCursorInside } from "@/hooks/desktopCompanion/useCompanionCursorInside";
import { useCompanionWindowDrag } from "@/hooks/desktopCompanion/useCompanionWindowDrag";
import { useDesktopLyricInteractiveRegion } from "@/hooks/lyrics/useDesktopLyricInteractiveRegion";
import { useDesktopLyricSurfaceMorph } from "@/hooks/lyrics/useDesktopLyricSurfaceMorph";
import { useDesktopSubtitle } from "@/hooks/lyrics/useDesktopSubtitle";
import { useInWindowShortcuts } from "@/hooks/shortcuts/useInWindowShortcuts";
import { useShortcutCommands } from "@/hooks/shortcuts/useShortcutCommands";
import { runtime } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import { useDesktopSubtitleControl } from "@/store/module/desktopSubtitleControl";
import { useTranslation } from "react-i18next";

const STAGE_JUSTIFY = {
  left: "justify-start",
  center: "justify-center",
  right: "justify-end",
} as const;

export function DesktopLyricView() {
  const { t } = useTranslation();
  const view = useDesktopSubtitle();
  const locked = useDesktopSubtitleControl((state) => Boolean(state.preferences?.locked));
  const hovered = useCompanionCursorInside(runtime.desktopLyrics.onCursorInsideChanged);
  const expanded = hovered && !locked;
  const morph = useDesktopLyricSurfaceMorph(expanded, view.settings);
  useDesktopLyricInteractiveRegion();
  const onPointerDown = useCompanionWindowDrag({
    disabled: locked,
    onMove: (x, y) =>
      runtime.desktopLyrics.sendCommand({ type: "move-desktop-lyric-window", x, y }),
    onEnd: () => runtime.desktopLyrics.sendCommand({ type: "save-desktop-lyric-window" }),
  });

  const executeCommand = useShortcutCommands({
    navigateTo: runtime.navigation.navigateMainWindow,
  });

  useInWindowShortcuts({
    commandIds: [
      "toggle-desktop-subtitle",
      "toggle-playback",
      "previous-track",
      "next-track",
      "increase-volume",
      "decrease-volume",
      "toggle-mute",
      "toggle-like",
    ],
    executeCommand,
  });

  const source = view.displaySource || t("subtitlePalette.waiting");

  return (
    <div
      ref={morph.rootRef}
      data-desktop-lyrics-root
      onPointerDown={onPointerDown}
      className={cn(
        "group/lyric relative flex h-screen w-full flex-col overflow-hidden bg-transparent select-none",
        !locked && "cursor-move",
      )}
    >
      <div
        ref={morph.shellRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-0 box-border border"
        style={{ opacity: 0, visibility: "hidden" }}
      />
      <DesktopLyricHeader hovered={hovered} locked={locked} />
      <div
        className={cn(
          "relative z-10 flex min-h-0 flex-1 items-start px-4 py-2",
          STAGE_JUSTIFY[view.settings.textAlign],
        )}
      >
        <div ref={morph.capsuleRef} className="flex w-fit max-w-full min-w-0 shrink">
          <SubtitleCapsule
            settings={{
              ...view.settings,
              entrance: view.activeLine && !view.isInterlude ? view.settings.entrance : "none",
              fillEnabled: view.settings.fillEnabled && Boolean(view.activeLine),
            }}
            payload={{
              source,
              target: view.activeLine?.translation ?? "",
              isChinese: view.isChinese,
            }}
            replayId={view.index}
            playback={view.playback}
            loop={false}
            fillLine={view.activeLine ?? undefined}
            singleLine
            lineDurationMs={view.lineDurationMs}
            frameless={morph.shellVisible}
          />
        </div>
      </div>
    </div>
  );
}
