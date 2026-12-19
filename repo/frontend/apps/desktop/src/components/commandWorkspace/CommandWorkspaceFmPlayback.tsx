import { ListMusic, SkipBack, SkipForward } from "lucide-react";
import { usePlaybackCommands } from "@/hooks/player/usePlaybackCommands";
import { usePlaybackProjection } from "@/hooks/player/usePlaybackProjection";
import type { CommandWorkspaceFmPlaybackProps } from "@/types/commandWorkspace/personalFm";

export function CommandWorkspaceFmPlayback({
  isLoading,
  onOpenQueue,
}: CommandWorkspaceFmPlaybackProps) {
  const commands = usePlaybackCommands();
  const playback = usePlaybackProjection();
  const footerButton =
    "flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full border border-brand/70 px-2 py-2 text-xs text-content transition-colors hover:bg-brand/10 disabled:opacity-35 disabled:cursor-not-allowed";
  return (
    <footer className="flex gap-2 border-t border-acrylic-border bg-acrylic-muted px-4 py-3">
      <button
        type="button"
        disabled={!playback.canControl || isLoading}
        onClick={() => void commands.previous()}
        className={footerButton}
      >
        <SkipBack className="size-4 shrink-0 text-content" />
        上一首
      </button>
      <button
        type="button"
        disabled={!playback.canControl || isLoading}
        onClick={() => void commands.next()}
        className={footerButton}
      >
        <SkipForward className="size-4 shrink-0 text-content" />
        下一首
      </button>
      <button type="button" onClick={onOpenQueue} className={footerButton}>
        <ListMusic className="size-4 shrink-0 text-content" />
        面板：队列
      </button>
    </footer>
  );
}
