import Image from "@/components/shared/AppImage";
import Link from "@/components/shared/AppLink";
import { Ban, Check, ImageIcon, MessageCircle, MonitorPlay, NotebookPen } from "lucide-react";
import { PiHeartBold, PiHeartFill } from "react-icons/pi";
import { NowPlayingDynamicCover } from "./NowPlayingDynamicCover";
import { NowPlayingMvPlayer } from "./NowPlayingMvPlayer";
import { SongVipBadge } from "@/components/shared/SongVipBadge";
import { useNowPlayingDislike } from "@/hooks/player/useNowPlayingDislike";
import { usePlaybackCommands } from "@/hooks/player/usePlaybackCommands";
import { usePlaybackProjection } from "@/hooks/player/usePlaybackProjection";
import { useSongMvId } from "@/hooks/song/useSongMvId";
import { useNowPlayingMv } from "@/hooks/ui/useNowPlayingMv";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { resolveCoverUrl } from "@/lib/music/resolveCoverUrl";
import { playerTrackKey } from "@/lib/player/trackIdentity";
import { adaptNeteaseTrack } from "@/lib/providers/netease/adapters/track";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { selectIsAcrylicActive, useAcrylicUiStore } from "@/store/module/acrylicUi";
import { collectTracksToScratchpad, useScratchpadStore } from "@/store/module/scratchpad";
import { useUiStore } from "@/store/module/ui";
import type { NowPlayingSectionProps } from "@/types/player/nowPlayingComponents";

const ACTION_BTN =
  "flex size-9 shrink-0 items-center justify-center rounded-full transition-all hover:scale-110";

/**
 * 面板顶部通栏的沉浸式封面：有动态封面时播放视频，底部渐隐到面板底色，标题与操作叠在其上。
 * 歌曲有 MV 时可在同一媒体位切换为 16:9 的 MV 播放器，标题随之移到画面下方。
 */
export function NowPlayingHero({ song, isVisible = true }: NowPlayingSectionProps) {
  const { t } = useTranslation();
  const acrylicEnabled = useAcrylicUiStore(selectIsAcrylicActive);
  const playback = usePlaybackProjection();
  const commands = usePlaybackCommands();
  const songMvId = useSongMvId(song);
  const mv = useNowPlayingMv(song.id);
  const isMvOpen = mv.activeMvId !== null;
  const artworkUrl = resolveCoverUrl(song.al?.picUrl, song.al?.coverUrl);
  const isLiked = playback.liked;
  const likeLabel = isLiked ? t("common.action.unlike") : t("common.action.like");
  const { canDislike, dislike, isDisliking } = useNowPlayingDislike(song);
  const adaptedTrack = adaptNeteaseTrack(song);
  const trackKey = playerTrackKey(adaptedTrack);
  const isInScratchpad = useScratchpadStore((s) =>
    s.entries.some((entry) => entry.key === trackKey),
  );
  const scratchpadLabel = isInScratchpad ? t("scratchpad.open") : t("contextMenu.addToScratchpad");

  return (
    <section className="relative -mx-4">
      <div
        data-now-playing-media
        className={cn(
          "relative w-full overflow-hidden",
          isMvOpen
            ? "aspect-video bg-black"
            : acrylicEnabled
              ? "aspect-square bg-transparent [mask-image:linear-gradient(to_bottom,black_52%,transparent_100%)]"
              : "aspect-square bg-surface-elevated",
        )}
      >
        {mv.activeMvId !== null ? (
          <NowPlayingMvPlayer key={mv.activeMvId} mvId={mv.activeMvId} onClose={mv.close} />
        ) : (
          <>
            {artworkUrl && (
              <Image
                fill
                sizes="480px"
                src={getSizedImageUrl(artworkUrl, 640)}
                alt={song.al?.name ?? song.name}
                className="object-cover"
              />
            )}
            <NowPlayingDynamicCover
              key={`${song.id}`}
              track={{
                provider: "netease",
                id: song.id,
                title: song.name,
                artists: (song.ar ?? []).map((artist) => artist.name.trim()).filter(Boolean),
                album: song.al?.name ?? null,
                durationMs: Number.isFinite(song.dt) ? song.dt : null,
              }}
              isPlaying={playback.isPlaying}
              isVisible={isVisible}
            />
            {!acrylicEnabled && (
              <div
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-b from-transparent to-surface-raised dark:to-surface-sunken"
              />
            )}
          </>
        )}
      </div>

      <div
        className={cn(
          "flex items-end gap-1 px-4",
          isMvOpen ? "pt-3" : "absolute inset-x-0 bottom-0",
        )}
      >
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => useUiStore.getState().setNowPlayingPanelTab("lyrics")}
            className="flex max-w-full min-w-0 items-center gap-2 text-left"
          >
            <span className="truncate text-2xl font-bold text-content drop-shadow-sm hover:underline">
              {song.name}
            </span>
            <SongVipBadge fee={song.fee} />
          </button>
          <p className="mt-1 truncate text-sm text-content-muted">
            {song.ar?.map((artist, index) => (
              <span key={artist.id || artist.name}>
                {index > 0 && ", "}
                <Link
                  href={`/artist?id=${artist.id}`}
                  className="hover:text-content hover:underline"
                >
                  {artist.name}
                </Link>
              </span>
            ))}
          </p>
        </div>
        {(songMvId > 0 || isMvOpen) && (
          <button
            type="button"
            onClick={() => (isMvOpen ? mv.close() : mv.open(songMvId))}
            aria-label={t(isMvOpen ? "nowPlaying.closeMv" : "nowPlaying.watchMv")}
            title={t(isMvOpen ? "nowPlaying.closeMv" : "nowPlaying.watchMv")}
            className={cn(ACTION_BTN, "text-content-muted hover:text-content")}
          >
            {isMvOpen ? <ImageIcon className="size-5" /> : <MonitorPlay className="size-5" />}
          </button>
        )}
        <Link
          href={`/comment?songId=${song.id}`}
          aria-label={t("contextMenu.comments")}
          title={t("contextMenu.comments")}
          className={cn(ACTION_BTN, "text-content-muted hover:text-content")}
        >
          <MessageCircle className="size-5" />
        </Link>
        <button
          type="button"
          onClick={() => {
            if (isInScratchpad) useUiStore.getState().setNowPlayingPanelTab("scratchpad");
            else collectTracksToScratchpad([adaptedTrack], { label: t("nowPlaying.title") });
          }}
          aria-label={scratchpadLabel}
          title={scratchpadLabel}
          className={cn(
            ACTION_BTN,
            isInScratchpad ? "text-brand" : "text-content-muted hover:text-content",
          )}
        >
          {isInScratchpad ? <Check className="size-5" /> : <NotebookPen className="size-5" />}
        </button>
        {canDislike && (
          <button
            type="button"
            onClick={() => void dislike()}
            disabled={isDisliking}
            aria-label={t("contextMenu.recommendLess")}
            title={t("contextMenu.recommendLess")}
            className={cn(
              ACTION_BTN,
              "text-content-muted hover:text-destructive active:scale-95 disabled:opacity-40",
            )}
          >
            <Ban className="size-5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void commands.toggleLike()}
          aria-label={likeLabel}
          title={likeLabel}
          className={cn(
            ACTION_BTN,
            isLiked ? "text-brand" : "text-content-muted hover:text-content",
          )}
        >
          {isLiked ? <PiHeartFill className="size-6" /> : <PiHeartBold className="size-6" />}
        </button>
      </div>
    </section>
  );
}
