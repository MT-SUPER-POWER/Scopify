import { createFileRoute } from "@tanstack/react-router";

import { Cloud } from "lucide-react";
import { useMemo, useState } from "react";
import { LibraryErrorPage } from "@/components/library/LibraryErrorPage";
import { LibraryStatePage } from "@/components/library/LibraryStatePage";
import { PlaylistContent } from "@/components/Playlist/PlaylistContent";
import { QuietState } from "@/components/shared/QuietState";
import { SidebarPlaylistConfirmDialog } from "@/components/Sidebar/SidebarPlaylistConfirmDialog";
import { CLOUD_SONG_FALLBACK_COVER } from "@/constants/cloud";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { useCloudDrive } from "@/hooks/library/useCloudDrive";
import { toNeteaseTrackList } from "@/lib/providers/netease/adapters/track";
import { useTranslation } from "react-i18next";

import type { SongDetail } from "@/types/song/api";
import type { CloudTrackActions } from "@/types/library/components";
import type { PlaylistInfo } from "@/types/playlist/model";
import { CloudDriveActions } from "./-components/CloudDriveActions";
import { CloudMatchDialog } from "./-components/CloudMatchDialog";
import { CloudStorageRing } from "./-components/CloudStorageRing";
import { ProviderCloudPage } from "./-components/ProviderCloudPage";

const EMPTY_TRACKS: SongDetail[] = [];

function NeteaseCloudDrivePage() {
  const { t } = useTranslation();
  const { downloadTrack, isLoggedIn, matchTrack, query, removeTrack, uploadFiles, uploadProgress } =
    useCloudDrive();
  const [pendingRemoval, setPendingRemoval] = useState<SongDetail | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [matchTarget, setMatchTarget] = useState<SongDetail | null>(null);
  const [isMatching, setIsMatching] = useState(false);
  const tracks = query.data?.tracks ?? EMPTY_TRACKS;
  // Cloud actions on a row receive the cloud song the row was made from.
  const tableTracks = useMemo(() => toNeteaseTrackList(tracks), [tracks]);
  const maxSize = query.data?.maxSize ?? 0;
  const usedSize = query.data?.usedSize ?? 0;
  const playlistInfo = useMemo<PlaylistInfo | null>(() => {
    if (query.isLoading) return null;

    return {
      cover: CLOUD_SONG_FALLBACK_COVER,
      createTime: "",
      creator: "",
      creatorAvatar: "",
      creatorID: null,
      isSpecial: true,
      likes: "",
      privacy: t("library.cloud.meta"),
      tags: [],
      title: t("library.title.cloud"),
      totalSongs: tracks.length,
    };
  }, [query.isLoading, t, tracks.length]);

  const cloudActions = useMemo<CloudTrackActions>(
    () => ({
      onDownload: (track) => void downloadTrack(track),
      onMatch: setMatchTarget,
      onRemove: setPendingRemoval,
      onUnmatch: (track) => void matchTrack(track, 0),
    }),
    [downloadTrack, matchTrack],
  );

  if (!isLoggedIn) {
    return (
      <LibraryStatePage>
        <QuietState icon={Cloud} title={t("library.loggedOut.cloud")} />
      </LibraryStatePage>
    );
  }

  if (query.isError) {
    return (
      <LibraryErrorPage isRetrying={query.isRefetching} onRetry={() => void query.refetch()} />
    );
  }

  const confirmMatch = async (adjustSongId: number) => {
    if (!matchTarget) return;
    setIsMatching(true);
    const matched = await matchTrack(matchTarget, adjustSongId);
    setIsMatching(false);
    if (matched) setMatchTarget(null);
  };

  const confirmRemoval = async () => {
    if (!pendingRemoval) return;
    setIsRemoving(true);
    await removeTrack(pendingRemoval);
    setIsRemoving(false);
    setPendingRemoval(null);
  };

  return (
    <>
      <PlaylistContent
        actionSlot={
          <CloudDriveActions
            onUpload={(files) => void uploadFiles(files)}
            uploadProgress={uploadProgress}
          />
        }
        contentSlot={
          tracks.length === 0
            ? () => (
                <QuietState
                  icon={Cloud}
                  title={t("library.empty.cloud.title")}
                  description={t("library.empty.cloud.description")}
                />
              )
            : undefined
        }
        dailyDate={null}
        dateColumnLabel={t("library.cloud.columnUploaded")}
        isDailyRecommend={false}
        isLoading={query.isLoading}
        cloudActions={cloudActions}
        playlistId={null}
        playlistInfo={playlistInfo}
        playSourceId="library:cloud"
        refetchTracks={query.refetch}
        themeColor="var(--scopify-page-accent-cloud)"
        trailingActionSlot={
          <CloudStorageRing maxSize={maxSize} songCount={tracks.length} usedSize={usedSize} />
        }
        tracks={tableTracks}
      />
      <CloudMatchDialog
        busy={isMatching}
        song={matchTarget}
        onClose={() => setMatchTarget(null)}
        onConfirm={(adjustSongId) => void confirmMatch(adjustSongId)}
      />
      <SidebarPlaylistConfirmDialog
        open={pendingRemoval !== null}
        busy={isRemoving}
        title={t("library.cloud.removeConfirm.title")}
        content={t("library.cloud.removeConfirm.content", { name: pendingRemoval?.name ?? "" })}
        confirmText={t("library.cloud.remove")}
        cancelText={t("common.action.cancel")}
        onConfirm={confirmRemoval}
        onCancel={() => setPendingRemoval(null)}
      />
    </>
  );
}

/** A platform that only lists its cloud drive has the plain page; NetEase manages its own. */
function CloudDrivePage() {
  const provider = useActiveProvider();
  return provider.getCloudEntries ? <ProviderCloudPage /> : <NeteaseCloudDrivePage />;
}

export const Route = createFileRoute("/_dashboard/cloud/")({
  component: CloudDrivePage,
});
