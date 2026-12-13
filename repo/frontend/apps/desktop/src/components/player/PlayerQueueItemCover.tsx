import { Play } from "lucide-react";
import Image from "@/components/shared/AppImage";

import { cn } from "@/lib/utils";
import SPOTIFYANIME from "@/resources/eq-playing.svg";
import { useTranslation } from "react-i18next";

import type { PlayerQueueItemCoverProps } from "@/types/player/components";
import { getSizedImageUrl } from "@/lib/music/imageUrl";

export function PlayerQueueItemCover({
  index,
  isActive,
  isPlaying,
  song,
}: PlayerQueueItemCoverProps) {
  const { t } = useTranslation();

  return (
    <div className="flex shrink-0 items-center gap-2">
      <span
        className={cn(
          "relative flex h-6 w-4 shrink-0 items-center justify-center text-[10px] tabular-nums",
          isActive ? "text-brand" : "text-content-muted",
        )}
      >
        {(index + 1).toString().padStart(2, "0")}
      </span>
      <div className="group/cover relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded">
        {song.album?.coverUrl && (
          <Image
            draggable={false}
            src={getSizedImageUrl(song.album.coverUrl, 120)}
            alt={song.title}
            className={cn(
              "size-full object-cover transition-opacity",
              isActive ? "opacity-40" : "group-hover/cover:opacity-40",
            )}
            fill
          />
        )}
        <div className="absolute inset-0 flex items-center justify-center">
          {isActive ? (
            isPlaying ? (
              <Image
                src={SPOTIFYANIME}
                alt={t("common.status.playing")}
                width={14}
                height={14}
                unoptimized
              />
            ) : (
              <Play className="size-4 fill-current text-brand" />
            )
          ) : (
            <Play className="size-4 fill-current text-content opacity-0 transition-opacity group-hover/cover:opacity-100" />
          )}
        </div>
      </div>
    </div>
  );
}
