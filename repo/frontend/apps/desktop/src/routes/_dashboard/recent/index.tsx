import { createFileRoute } from "@tanstack/react-router";

import { BarChart3, History } from "lucide-react";
import Link from "@/components/shared/AppLink";
import { useMemo } from "react";
import { LibraryErrorPage } from "@/components/library/LibraryErrorPage";
import { LibraryStatePage } from "@/components/library/LibraryStatePage";
import { PlaylistContent } from "@/components/Playlist/PlaylistContent";
import { QuietState } from "@/components/shared/QuietState";
import { Tooltip, TooltipContent, TooltipTrigger } from "@scopify/ui/shadcn/components/tooltip";
import { useRecentSongsQuery } from "@/hooks/library/useLibraryQueries";
import { useLoginStatus } from "@/hooks/auth/useLoginStatus";
import { toNeteaseTrackList } from "@/lib/providers/netease/adapters/track";
import { useTranslation } from "react-i18next";

import type { PlaylistInfo } from "@/types/playlist/model";

function RecentSongsPage() {
  const { t } = useTranslation();
  const isLoggedIn = useLoginStatus();
  const recentSongsQuery = useRecentSongsQuery();
  const tracks = useMemo(() => recentSongsQuery.data ?? [], [recentSongsQuery.data]);
  const tableTracks = useMemo(() => toNeteaseTrackList(tracks), [tracks]);
  const playlistInfo = useMemo<PlaylistInfo | null>(() => {
    if (recentSongsQuery.isLoading) return null;

    return {
      cover: tracks[0]?.al.picUrl ?? null,
      createTime: "",
      creator: "",
      creatorAvatar: "",
      creatorID: null,
      isSpecial: true,
      likes: "",
      privacy: t("library.meta.playbackHistory"),
      tags: [],
      title: t("library.title.recent"),
      totalSongs: tracks.length,
    };
  }, [recentSongsQuery.isLoading, t, tracks]);

  if (!isLoggedIn) {
    return (
      <LibraryStatePage>
        <QuietState icon={History} title={t("library.loggedOut.recent")} />
      </LibraryStatePage>
    );
  }

  if (recentSongsQuery.isError) {
    return (
      <LibraryErrorPage
        isRetrying={recentSongsQuery.isRefetching}
        onRetry={() => void recentSongsQuery.refetch()}
      />
    );
  }

  return (
    <PlaylistContent
      dailyDate={null}
      actionSlot={
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href="/recent/report"
              aria-label={t("library.listeningReport.entry")}
              className="relative inline-flex cursor-pointer items-center justify-center text-content-muted transition-colors hover:text-content"
            >
              <BarChart3 className="size-7 md:size-8" />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={8}>
            {t("library.listeningReport.entry")}
          </TooltipContent>
        </Tooltip>
      }
      isDailyRecommend={false}
      isLoading={recentSongsQuery.isLoading}
      playlistId={null}
      playlistInfo={playlistInfo}
      playSourceId="library:recent"
      refetchTracks={recentSongsQuery.refetch}
      themeColor="var(--scopify-page-accent-recent)"
      tracks={tableTracks}
    />
  );
}

export const Route = createFileRoute("/_dashboard/recent/")({
  component: RecentSongsPage,
});
