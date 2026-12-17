import { memo, useLayoutEffect, useRef } from "react";
import { Disc3, HeartOff, Pause, Play } from "lucide-react";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { formatDuration } from "@/lib/utils";
import { GRID_METRICS } from "@/constants/playlistGrid";
import { useCardFlip } from "@/hooks/playlist/useFlipReveal";
import { useTranslation } from "react-i18next";
import { PlayerTrackContextMenu } from "@/components/shared/PlayerTrackContextMenu";
import { PlayingAnimation } from "@/components/shared/PlayingAnimation";

import type { GridCardProps } from "@/types/playlist/gridComponents";
import { GridCardFace } from "../lattice/PlaylistViewSkeleton";

export const GridCard = memo(function GridCard({
  track,
  cell,
  current,
  playing,
  register,
  onSelect,
  onPlay,
  playlistId,
  onRemoveFromQueue,
  onDislikeTrack,
  flipPlan,
}: GridCardProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const { flipping, frontRef, backRef } = useCardFlip(flipPlan, cell.key);
  useLayoutEffect(() => {
    register(cell, ref.current);
    return () => register(cell, null);
  }, [cell, register]);
  const artist = track.artists.map((item) => item.name).join(" / ");
  const cover = track.album?.coverUrl;
  return (
    <PlayerTrackContextMenu
      track={track}
      isActive={current}
      isPlaying={playing}
      onPlay={() => onPlay(cell.index)}
      playlistId={playlistId}
      onRemoveFromQueue={onRemoveFromQueue ? () => onRemoveFromQueue(cell.index) : undefined}
      onDislikeTrack={onDislikeTrack}
    >
      <div
        ref={ref}
        role="button"
        tabIndex={-1}
        data-grid-card=""
        data-centered="false"
        data-current={current}
        data-playing={playing}
        data-flipping={flipping}
        aria-label={t("playlist.grid.select", { name: track.title })}
        className="group/card absolute cursor-pointer rounded-xl text-card-foreground shadow-sm transition-shadow duration-300 [contain:layout_paint] hover:shadow-md focus-visible:outline-none data-[current=true]:shadow-md data-[flipping=true]:shadow-none data-[flipping=true]:[contain:layout] dark:shadow-black/30"
        style={{
          left: -GRID_METRICS.cardWidth / 2,
          top: -GRID_METRICS.cardHeight / 2,
          width: GRID_METRICS.cardWidth,
          height: GRID_METRICS.cardHeight,
          display: "none",
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("button")) return;
          onSelect(cell, event.currentTarget.dataset.centered === "true");
        }}
      >
        <div
          ref={backRef}
          style={flipping ? { transform: "rotateY(180deg)" } : undefined}
          className="flex size-full flex-col rounded-xl border border-border bg-card p-2.5 backface-hidden group-data-[current=true]/card:border-primary group-data-[current=true]/card:bg-linear-to-b group-data-[current=true]/card:from-primary/10 group-data-[current=true]/card:to-primary/3 group-data-[lights-off=true]/grid:not-group-data-[current=true]/card:brightness-50"
        >
          <div className="relative aspect-square shrink-0 overflow-hidden rounded-lg bg-secondary">
            <Disc3
              className="absolute top-[24%] left-[24%] size-[52%] opacity-12"
              aria-hidden="true"
            />
            {cover && (
              <img
                src={getSizedImageUrl(cover, 400)}
                alt=""
                className="absolute inset-0 size-full object-cover"
                draggable={false}
                decoding="async"
                onError={(event) => {
                  event.currentTarget.style.visibility = "hidden";
                }}
              />
            )}
            <button
              type="button"
              aria-label={`${t(playing ? "ui.pause" : "ui.play")} ${track.title}`}
              onClick={() => onPlay(cell.index)}
              className="pointer-events-none absolute inset-0 m-auto grid size-14 place-items-center rounded-full bg-card/90 text-card-foreground opacity-0 shadow-sm backdrop-blur-sm transition-[opacity,transform] duration-200 group-data-[centered=true]/card:pointer-events-auto group-data-[centered=true]/card:opacity-100 group-data-[current=true]/card:pointer-events-auto group-data-[current=true]/card:not-group-data-[playing=true]/card:opacity-100 group-data-[current=true]/card:group-hover/card:opacity-100 hover:scale-105 hover:bg-card focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-current dark:bg-background/55 dark:hover:bg-background/70 [&_svg]:size-6"
            >
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            {onDislikeTrack && track.ref.provider === "netease" && (
              <button
                type="button"
                aria-label={t("contextMenu.recommendLess")}
                title={t("contextMenu.recommendLess")}
                onClick={() => onDislikeTrack(track)}
                className="pointer-events-none absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-card/90 text-card-foreground opacity-0 shadow-sm transition-opacity group-hover/card:pointer-events-auto group-hover/card:opacity-100 group-data-[centered=true]/card:pointer-events-auto group-data-[centered=true]/card:opacity-100 hover:bg-card focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-current dark:bg-background/65 dark:hover:bg-background/85"
              >
                <HeartOff className="size-4" />
              </button>
            )}
            {playing && (
              <span className="pointer-events-none absolute bottom-2 left-2 grid place-items-center rounded-full bg-card/90 p-1.5 shadow-sm backdrop-blur-sm transition-opacity duration-200 group-hover/card:opacity-0 group-data-[centered=true]/card:opacity-0 dark:bg-background/55">
                <PlayingAnimation size={12} className="text-card-foreground" />
              </span>
            )}
          </div>
          <div className="mt-2.5 flex min-h-0 min-w-0 flex-1 flex-col text-left">
            <strong
              className="line-clamp-2 text-[14px] leading-snug font-bold tracking-tight wrap-anywhere"
              title={track.title}
            >
              {track.title}
            </strong>
            <small
              className="mt-0.5 line-clamp-1 text-[12px] font-medium text-muted-foreground"
              title={artist || (track.album?.title ?? "")}
            >
              {artist || (track.album?.title ?? "")}
            </small>
            <span className="mt-auto flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
              <span>{String(cell.index + 1).padStart(2, "0")}</span>
              {formatDuration(track.durationMs)}
            </span>
          </div>
        </div>
        {flipping && (
          <div ref={frontRef} aria-hidden className="absolute inset-0 backface-hidden">
            <GridCardFace />
          </div>
        )}
      </div>
    </PlayerTrackContextMenu>
  );
});
