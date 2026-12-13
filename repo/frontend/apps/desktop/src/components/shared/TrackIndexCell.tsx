import { Pause, Play } from "lucide-react";

import { PlayingAnimation } from "@/components/shared/PlayingAnimation";
import type { TrackIndexCellProps } from "@/types/shared/trackIndexCell";

export function TrackIndexCell({
  index,
  isActive,
  isPlaying,
  onPlay,
  setIsPlaying,
}: TrackIndexCellProps) {
  return (
    <div className="group/cell relative flex size-4 items-center justify-center">
      {!isActive && (
        <span className="font-normal text-content-muted group-hover:invisible">{index + 1}</span>
      )}

      {isActive && isPlaying && <PlayingAnimation className="h-3 group-hover:invisible" />}

      {isActive && !isPlaying && (
        <Play className="size-4 fill-current text-brand group-hover:invisible" />
      )}

      <div className="invisible absolute inset-0 flex items-center justify-center group-hover:visible">
        {isActive && isPlaying ? (
          <Pause
            className="size-4 cursor-pointer fill-current text-brand"
            onClick={() => setIsPlaying(false)}
          />
        ) : (
          <Play className="size-4 cursor-pointer fill-current text-content" onClick={onPlay} />
        )}
      </div>
    </div>
  );
}
