import Image from "@/components/shared/AppImage";
import {
  Languages,
  Lock,
  LockOpen,
  Pause,
  Play,
  Settings2,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { DESKTOP_LYRIC_INTERACTIVE_ATTRIBUTE } from "@/hooks/lyrics/useDesktopLyricInteractiveRegion";
import { useDesktopSubtitleControlSync } from "@/hooks/player/useDesktopSubtitleControlSync";
import { usePlaybackCommands } from "@/hooks/player/usePlaybackCommands";
import { usePlaybackProjection } from "@/hooks/player/usePlaybackProjection";
import { DESKTOP_LYRIC_HEADER_HEIGHT } from "@/lib/lyrics/desktopLyricLayout";
import { runtime } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/module/appearance";
import { useDesktopSubtitleControl } from "@/store/module/desktopSubtitleControl";
import { useTranslation } from "react-i18next";

import type { DesktopLyricHeaderProps } from "@/types/desktop/lyric";

const BUTTON_CLASS =
  "flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white active:bg-white/30 disabled:opacity-50";

/**
 * 桌面歌词顶栏：左侧品牌标识与歌曲信息、中间播放控制、右侧设置与锁定。
 * 窗口尺寸固定，锁定按钮始终停在右上角；锁定后只有它在悬停时出现并可点击。
 */
export function DesktopLyricHeader({ hovered, locked }: DesktopLyricHeaderProps) {
  const { t } = useTranslation();
  const control = useDesktopSubtitleControl();
  const playback = usePlaybackProjection();
  const commands = usePlaybackCommands();
  const showTranslation = useAppearanceStore((state) => state.lyricsPreview.showTranslation);
  const updateLyricsPreview = useAppearanceStore((state) => state.updateLyricsPreview);
  useDesktopSubtitleControlSync();

  const section = cn(
    "flex min-w-0 items-center gap-1 transition-opacity duration-200",
    !locked && "group-focus-within/lyric:opacity-100",
    hovered && !locked ? "opacity-100" : "pointer-events-none opacity-0",
  );
  const artists = playback.track?.artistNames.join(" / ");
  const lockLabel = t(locked ? "desktopLyrics.unlock" : "desktopLyrics.lock");

  return (
    <header
      className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 text-white"
      style={{ height: DESKTOP_LYRIC_HEADER_HEIGHT }}
    >
      <div className={cn(section, "gap-2 leading-tight [text-shadow:0_0_4px_rgb(0_0_0/80%)]")}>
        <Image
          src="/scopify-monochrome.svg"
          alt="Scopify"
          width={28}
          height={28}
          loading="eager"
          draggable={false}
          className="size-7 shrink-0 drop-shadow-[0_1px_2px_rgb(0_0_0/60%)]"
        />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium">
            {playback.track?.title ?? t("subtitlePalette.waiting")}
          </p>
          {artists && <p className="truncate text-[11px] text-white/70">{artists}</p>}
        </div>
      </div>
      <div className={section}>
        <button
          type="button"
          aria-label={t("desktopLyrics.previous")}
          title={t("desktopLyrics.previous")}
          onClick={() => void commands.previous()}
          className={BUTTON_CLASS}
        >
          <SkipBack className="size-4 fill-current" />
        </button>
        <button
          type="button"
          aria-label={t("desktopLyrics.playPause")}
          title={t("desktopLyrics.playPause")}
          onClick={() => void commands.toggle()}
          className={cn(BUTTON_CLASS, "size-9")}
        >
          {playback.isPlaying ? (
            <Pause className="size-5 fill-current" />
          ) : (
            <Play className="size-5 fill-current" />
          )}
        </button>
        <button
          type="button"
          aria-label={t("desktopLyrics.next")}
          title={t("desktopLyrics.next")}
          onClick={() => void commands.next()}
          className={BUTTON_CLASS}
        >
          <SkipForward className="size-4 fill-current" />
        </button>
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1">
        <div className={section}>
          <button
            type="button"
            aria-label={t("subtitlePreview.translation")}
            aria-pressed={showTranslation}
            title={t("subtitlePreview.translation")}
            onClick={() => updateLyricsPreview({ showTranslation: !showTranslation })}
            className={cn(BUTTON_CLASS, "aria-pressed:bg-white/25")}
          >
            <Languages className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("subtitleControl.style")}
            title={t("subtitleControl.style")}
            onClick={() =>
              runtime.navigation.navigateMainWindow("/setting?tab=appearance#subtitle-style")
            }
            className={BUTTON_CLASS}
          >
            <Settings2 className="size-4" />
          </button>
        </div>
        <button
          type="button"
          {...{ [DESKTOP_LYRIC_INTERACTIVE_ATTRIBUTE]: "" }}
          aria-label={lockLabel}
          aria-pressed={locked}
          title={lockLabel}
          disabled={control.busy || !control.preferences}
          onClick={() => void control.configure({ locked: !locked })}
          className={cn(
            BUTTON_CLASS,
            "group/lock relative size-9 transition-[opacity,transform,background-color,border-color,box-shadow] duration-200 group-focus-within/lyric:opacity-100 motion-reduce:transition-none",
            hovered ? "opacity-100" : "opacity-0",
            locked &&
              "rounded-full border border-white/20 bg-zinc-900/75 shadow-[0_2px_10px_rgb(0_0_0/45%)] backdrop-blur-md hover:scale-105 hover:border-white/55 hover:bg-zinc-700/85 hover:shadow-[0_4px_16px_rgb(0_0_0/50%)] hover:ring-2 hover:ring-white/20 active:scale-95 active:bg-zinc-600/90 motion-reduce:hover:scale-100 motion-reduce:active:scale-100",
          )}
        >
          {locked ? (
            <>
              <Lock className="size-[18px] transition-[opacity,transform] duration-200 group-hover/lock:scale-75 group-hover/lock:-rotate-12 group-hover/lock:opacity-0 group-focus-visible/lock:scale-75 group-focus-visible/lock:-rotate-12 group-focus-visible/lock:opacity-0 motion-reduce:transition-none" />
              <LockOpen className="absolute size-[18px] scale-75 rotate-12 opacity-0 transition-[opacity,transform] duration-200 group-hover/lock:scale-100 group-hover/lock:rotate-0 group-hover/lock:opacity-100 group-focus-visible/lock:scale-100 group-focus-visible/lock:rotate-0 group-focus-visible/lock:opacity-100 motion-reduce:transition-none" />
            </>
          ) : (
            <LockOpen className="size-[18px]" />
          )}
        </button>
        <div className={section}>
          <button
            type="button"
            aria-label={t("desktopLyrics.close")}
            title={t("desktopLyrics.close")}
            disabled={control.busy}
            onClick={() => void control.close()}
            className={cn(BUTTON_CLASS, "hover:bg-red-600")}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
      {control.failed && (
        <span
          role="alert"
          className="absolute top-full right-3 z-10 w-40 rounded bg-black/90 p-2 text-xs text-white"
        >
          {t("subtitleControl.failed")}
        </span>
      )}
    </header>
  );
}
