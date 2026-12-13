import { toast } from "sonner";
import { getPlaylistAllTracks, getUserLikeLists } from "@/lib/providers/netease/api/playlist";
import { useRequireLoginAction } from "@/hooks/auth/useRequireLoginAction";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { usePlayerStore } from "@/store/module/player";
import { useUserStore } from "@/store/module/user";
import { useTranslation } from "react-i18next";

import { pruneSongDetail } from "@/types/song/api";
import { adaptNeteaseTrack } from "@/lib/providers/netease/adapters/track";

export function useSidebarPlaylistPlayback(playlistID: number | string) {
  const { t } = useTranslation();
  const smartRouter = useSmartRouter();
  const requireLoginAction = useRequireLoginAction();
  return async () => {
    await requireLoginAction(async () => {
      try {
        const uid = useUserStore.getState().user?.userId;
        if (!uid) return;
        const [tracksRes, likeListsRes] = await Promise.all([
          getPlaylistAllTracks({ id: playlistID }),
          getUserLikeLists(uid),
        ]);

        const tracks = tracksRes.data.songs ?? [];

        if (tracks.length > 0) {
          const userStore = useUserStore.getState();
          const playerStore = usePlayerStore.getState();

          // 1. 同步全量歌曲和喜欢列表到 UserStore (保持和 PlaylistPage 一致的联动)
          userStore.setAlbumList(tracks);
          if (likeListsRes?.data?.ids) {
            userStore.setLikeListIDs(likeListsRes.data.ids);
          }

          // 2. 设置播放队列并播放第一首
          playerStore.setQueue(tracks.map(pruneSongDetail).map(adaptNeteaseTrack), 0);
          await playerStore.playQueueIndex(0);

          // 3. 跳转播放页面
          smartRouter.push(`/playlist/?id=${playlistID}`);
        } else {
          toast.error(t("sidebar.lib.noTracks"), { id: "play-playlist" });
        }
      } catch (error) {
        console.error("Failed to play playlist:", error);
        toast.error(t("sidebar.lib.fetchTracksFailed"), { id: "play-playlist" });
      }
    });
  };
}
