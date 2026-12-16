import { Heart, Link2, ListPlus, MonitorPlay, Play } from "lucide-react";
import { toast } from "sonner";
import { useSongLikeMutation } from "@/hooks/playlist/useSongLikeMutation";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { cn } from "@/lib/utils";
import { usePlayerStore } from "@/store/module/player";
import { useTranslation } from "react-i18next";

import type { TrackPreviewActionsProps } from "@/types/player/trackPreviewComponents";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";
import { musicResourceKey } from "@scopify/music-domain/identity";
import { useTrackLikes } from "@/hooks/library/useLikedTracks";
import { getMusicShareUrl } from "@/lib/music/shareUrl";
import { trackMvRef } from "@/lib/player/trackMv";

const ACTION_BTN =
  "flex size-11 items-center justify-center rounded-full text-content/85 transition-all hover:scale-110 hover:bg-content/10 hover:text-content";

/** 预览弹窗右侧的竖排操作：播放这首、加入队列、喜欢、复制链接、打开 MV 页。 */
export function TrackPreviewActions({
  song,
  songs,
  playlistId,
  onClose,
}: TrackPreviewActionsProps) {
  const { t } = useTranslation();
  const smartRouter = useSmartRouter();
  const likeMutation = useSongLikeMutation();
  const { isLiked: isTrackLiked } = useTrackLikes();
  const isLiked = isTrackLiked(song.ref);
  const mvRef = trackMvRef(song);

  const trackActions = [
    {
      key: "play",
      icon: <Play className="size-5 fill-current" />,
      label: t("trackPreview.playSong"),
      onClick: () => {
        void usePlayerStore
          .getState()
          .playFromSong(song, songs, playlistId === null ? null : String(playlistId));
        onClose();
      },
    },
    {
      key: "queue",
      icon: <ListPlus className="size-5" />,
      label: t("contextMenu.addToQueue"),
      onClick: () => {
        const player = usePlayerStore.getState();
        if (
          player.queue.some((item) => musicResourceKey(item.ref) === musicResourceKey(song.ref))
        ) {
          toast.info(t("trackPreview.queueExists"));
          return;
        }
        player.appendQueueItems([song]);
        toast.success(t("trackPreview.queueAdded"));
      },
    },
    {
      key: "like",
      icon: <Heart className={cn("size-5", isLiked && "fill-current text-brand")} />,
      label: t(isLiked ? "common.action.unlike" : "common.action.like"),
      onClick: () => likeMutation.mutate({ like: !isLiked, track: song.ref }),
    },
  ];

  const mvActions = mvRef
    ? [
        {
          key: "link",
          icon: <Link2 className="size-5" />,
          label: t("mv.action.copyLink"),
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(getMusicShareUrl(mvRef));
              toast.success(t("mv.toast.linkCopied"));
            } catch {
              toast.error(t("common.message.requestFailed", { message: "" }));
            }
          },
        },
        {
          key: "mv",
          icon: <MonitorPlay className="size-5" />,
          label: t("trackPreview.openMv"),
          onClick: () => {
            onClose();
            void smartRouter.push(`/mv?id=${encodeURIComponent(mvRef.id)}`);
          },
        },
      ]
    : [];

  return (
    <TooltipProvider>
      <div className="flex flex-col items-center gap-2">
        {[...trackActions, ...mvActions].map((action) => (
          <Tooltip key={action.key}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={action.label}
                onClick={() => void action.onClick()}
                className={ACTION_BTN}
              >
                {action.icon}
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" sideOffset={8}>
              {action.label}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}
