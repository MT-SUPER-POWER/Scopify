import { Music2, PanelRightClose } from "lucide-react";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { useState } from "react";
import { NowPlayingLyricsView } from "./NowPlayingLyricsView";
import { NowPlayingOverview } from "./NowPlayingOverview";
import { NowPlayingProviderOverview } from "./NowPlayingProviderOverview";
import { NowPlayingPanelTabs } from "./NowPlayingPanelTabs";
import { NowPlayingQueueView } from "./NowPlayingQueueView";
import { NowPlayingScratchpadView } from "@/components/scratchpad/NowPlayingScratchpadView";
import { useCurrentNeteaseSong } from "@/hooks/player/useCurrentNeteaseSong";
import { resolveCoverUrl } from "@/lib/music/resolveCoverUrl";
import { cn } from "@/lib/utils";
import { usePlayerStore } from "@/store/module/player";
import { useTranslation } from "react-i18next";

import { selectIsAcrylicActive, useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useUiStore } from "@/store/module/ui";
import type { NowPlayingPanelView } from "@/types/player/nowPlayingComponents";

/**
 * 主布局右栏：在正在播放信息、滚动歌词与播放队列之间切换。
 * 正在播放视图下顶栏浮在封面上（与 Spotify 一致，不再单独占一条），滚过封面后变为实色。
 */
export function NowPlayingPanel({ isVisible = true }: { isVisible?: boolean } = {}) {
  const { t } = useTranslation();
  const track = usePlayerStore((s) => s.currentTrack);
  // The overview and lyrics views are NetEase-only; other platforms get title and artists.
  const song = useCurrentNeteaseSong();
  const isQueueOpen = useUiStore((s) => s.isQueueOpen);
  const tab = useUiStore((s) => s.nowPlayingPanelTab);
  const setIsOpen = useUiStore((s) => s.setIsNowPlayingPanelOpen);
  const acrylicEnabled = useAcrylicUiStore(selectIsAcrylicActive);
  const view: NowPlayingPanelView = isQueueOpen ? "queue" : tab;
  const isOverviewActive = view === "overview";
  const [isOverCover, setIsOverCover] = useState(true);
  const isFloating = isOverviewActive && Boolean(song);
  const isOverlay = isFloating && isOverCover;

  const panelBody = (
    <>
      <header
        className={cn(
          "flex h-14 shrink-0 items-center justify-between gap-2 px-4 transition-[background-color,box-shadow] duration-200",
          isFloating && "absolute inset-x-0 top-0 z-10",
          isFloating &&
            (isOverCover
              ? "bg-linear-to-b from-black/50 to-transparent"
              : acrylicEnabled
                ? "bg-[color-mix(in_srgb,var(--card)_82%,transparent)] backdrop-blur-[var(--scopify-shell-panel-blur,22px)] backdrop-saturate-[1.15]"
                : "bg-sidebar/95 shadow-sm backdrop-blur-md dark:bg-surface-sunken/95"),
        )}
      >
        <NowPlayingPanelTabs view={view} overlay={isOverlay} />
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label={t("nowPlaying.hide")}
          title={t("nowPlaying.hide")}
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
            isOverlay
              ? "text-white/85 hover:bg-black/30 hover:text-white"
              : "text-content-muted hover:bg-content/10 hover:text-content",
          )}
        >
          <PanelRightClose className="size-4.5" />
        </button>
      </header>

      {/* 正在播放视图常驻挂载，切到歌词/队列/速记簿时仅隐藏，保留内嵌 MV 的播放与暂停状态及滚动位置 */}
      {song && (
        <div
          aria-hidden={!isOverviewActive}
          inert={!isOverviewActive}
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            !isOverviewActive && "pointer-events-none invisible absolute inset-0 opacity-0",
          )}
        >
          <NowPlayingOverview
            song={song}
            isVisible={isVisible && isOverviewActive}
            onCoverVisibleChange={setIsOverCover}
          />
        </div>
      )}

      {view === "queue" ? (
        <NowPlayingQueueView />
      ) : view === "scratchpad" ? (
        <NowPlayingScratchpadView />
      ) : song ? (
        view === "lyrics" ? (
          <NowPlayingLyricsView artworkUrl={resolveCoverUrl(song.al?.picUrl, song.al?.coverUrl)} />
        ) : null
      ) : track ? (
        view === "lyrics" ? (
          <NowPlayingLyricsView artworkUrl={resolveCoverUrl(track.album?.coverUrl ?? undefined)} />
        ) : (
          <NowPlayingProviderOverview track={track} />
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
          <span className="mb-2 flex size-16 items-center justify-center rounded-2xl bg-content/5 text-content-muted">
            <Music2 aria-hidden className="size-8" />
          </span>
          <h3 className="text-base font-semibold text-content">{t("nowPlaying.empty.title")}</h3>
          <p className="max-w-64 text-sm leading-relaxed text-content-muted">
            {t("nowPlaying.empty.description")}
          </p>
        </div>
      )}
    </>
  );

  if (acrylicEnabled) {
    return (
      <Acrylic asChild elevation="none" radius="lg">
        <aside
          aria-label={t("nowPlaying.title")}
          className="relative flex size-full min-h-0 min-w-70 flex-col overflow-hidden bg-[color-mix(in_srgb,var(--card)_calc(var(--scopify-shell-panel-alpha,0.25)*72%),transparent)] backdrop-blur-[var(--scopify-shell-panel-blur,22px)] backdrop-saturate-[1.2] dark:bg-[color-mix(in_srgb,var(--card)_calc(var(--scopify-shell-panel-alpha,0.25)*100%),transparent)]"
        >
          {panelBody}
        </aside>
      </Acrylic>
    );
  }

  return (
    <aside
      aria-label={t("nowPlaying.title")}
      className="relative flex size-full min-h-0 min-w-70 flex-col overflow-hidden rounded-lg border border-border bg-sidebar shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:border-transparent dark:bg-surface-sunken dark:shadow-none"
    >
      {panelBody}
    </aside>
  );
}
