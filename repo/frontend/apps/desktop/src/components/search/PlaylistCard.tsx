import type { MusicPlaylist } from "@scopify/music-domain/playlist";
import { Loader2, Pause, Play } from "lucide-react";
import type React from "react";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { getSizedImageUrl } from "@/lib/music/imageUrl";

/** 格式化播放量 (例如 123456 -> 123.5K) */
function formatCount(count: number): string {
  if (!count) return "0";
  if (count > 1000000000) return `${(count / 1000000000).toFixed(1)}B`;
  if (count > 1000000) return `${(count / 1000000).toFixed(1)}M`;
  if (count > 1000) return `${(count / 1000).toFixed(1)}K`;
  return count.toString();
}

export function PlaylistCard({
  playlist,
  isPlaying,
  isLoading,
  onTogglePlay,
  onClick,
}: {
  playlist: MusicPlaylist;
  isPlaying: boolean;
  isLoading?: boolean;
  onTogglePlay: (e: React.MouseEvent) => void;
  onClick?: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className="group acrylic-hover-card relative min-w-0 cursor-pointer rounded-xl bg-surface-elevated p-4 transition-colors hover:bg-surface-overlay active:bg-surface-sunken [[data-acrylic-shell=true]_&]:bg-transparent [[data-acrylic-shell=true]_&]:transition-all [[data-acrylic-shell=true]_&]:duration-200"
      onClick={onClick}
    >
      <div className="relative mb-4 aspect-square w-full overflow-hidden rounded-md bg-surface-sunken shadow-panel">
        <img
          src={getSizedImageUrl(playlist.coverUrl, 400)}
          alt={playlist.title}
          className="size-full object-cover"
        />
        {playlist.playCount !== null && playlist.playCount > 0 && (
          <div className="absolute top-1 right-2 rounded bg-overlay/75 px-2 py-0.5 text-[11px] font-bold text-overlay-foreground">
            ▷ {formatCount(playlist.playCount)}
          </div>
        )}
      </div>
      <h4 className="mb-1 truncate text-base font-bold">{playlist.title}</h4>
      <p className="mt-1 truncate text-sm text-content-muted">
        {t("search.playlist.byCreator", {
          name: playlist.creator?.name || t("search.playlist.unknownCreator"),
        })}
      </p>

      <button
        onClick={(e) => {
          e.stopPropagation();
          onTogglePlay(e);
        }}
        disabled={isLoading}
        className={cn(
          "absolute right-6 bottom-20 z-10 flex size-12 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-brand transition-all duration-300 hover:scale-105 hover:bg-brand-hover disabled:opacity-80 disabled:hover:scale-100",
          isPlaying || isLoading
            ? "translate-y-0 opacity-100"
            : "translate-y-3 opacity-0 group-hover:translate-y-0 group-hover:opacity-100",
        )}
      >
        {isLoading ? (
          <Loader2 className="size-5 animate-spin" />
        ) : isPlaying ? (
          <Pause className="size-6 fill-current" />
        ) : (
          <Play className="ml-1 size-6 fill-current" />
        )}
      </button>
    </div>
  );
}
