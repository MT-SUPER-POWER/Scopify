import PlaylistHeader from "@/components/Playlist/Header";
import PlaylistHeaderSkeleton from "@/components/Playlist/HeaderSkeleton";
import type { PlaylistHeroProps } from "@/types/playlist/components";

export function PlaylistHero({
  isLoading,
  themeColor,
  playlistInfo,
  isDailyRecommend,
}: PlaylistHeroProps) {
  return (
    <div data-track-drag-chrome>
      {playlistInfo ? (
        <PlaylistHeader
          info={playlistInfo}
          isDaily={isDailyRecommend}
          themeColor={isLoading ? null : themeColor}
        />
      ) : (
        <PlaylistHeaderSkeleton isDaily={isDailyRecommend} showActions={isLoading} />
      )}
    </div>
  );
}
