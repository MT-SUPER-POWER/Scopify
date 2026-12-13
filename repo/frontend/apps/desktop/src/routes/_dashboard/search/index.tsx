import { createFileRoute } from "@tanstack/react-router";

import { useSearchParams } from "@/lib/router/navigation";
import { useCallback } from "react";
import { NetworkRetryState } from "@/components/shared/NetworkRetryState";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { usePlayActions } from "@/hooks/search/usePlayActions";
import { useSearchData } from "@/hooks/search/useSearchData";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { buildSearchCategoryUrl, resolveSearchCategory } from "@/lib/search/searchCategory";
import { useTranslation } from "react-i18next";

import type { Category } from "@/types/search/model";
import { AllView } from "./-components/AllView";
import { GridCategoryView } from "./-components/GridCategoryView";
import { CategorySkeleton } from "./-components/LoadingSkeleton";
import { LyricsView } from "./-components/LyricsView";
import { MvsView } from "./-components/MvsView";
import { PodcastsView } from "./-components/PodcastsView";
import { SheetsView } from "./-components/SheetsView";
import { SongsView } from "./-components/SongsView";
import { VoicesView } from "./-components/VoicesView";

function SearchPage() {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const keywords = searchParams.get("keywords") || "";
  const router = useSmartRouter();
  const { capabilities } = useActiveProvider();
  // A tab the platform cannot search (a link or recent search from another platform) shows All.
  const activeCategory = resolveSearchCategory(searchParams.get("tab"), capabilities);
  const handleCategoryChange = useCallback(
    (category: Category) => {
      router.replace(buildSearchCategoryUrl(searchParams.toString(), category));
    },
    [router, searchParams],
  );
  const search = useSearchData(keywords, activeCategory);
  const { loadingPlayId, handlePlayPlaylist, handlePlayAlbum } = usePlayActions();

  const gridPagination = {
    Albums: {
      hasNextPage: search.hasNextAlbumPage,
      isFetchingNextPage: search.isFetchingNextAlbumPage,
      fetchNextPage: search.fetchNextAlbumPage,
    },
    Playlists: {
      hasNextPage: search.hasNextPlaylistPage,
      isFetchingNextPage: search.isFetchingNextPlaylistPage,
      fetchNextPage: search.fetchNextPlaylistPage,
    },
    Artists: {
      hasNextPage: search.hasNextArtistPage,
      isFetchingNextPage: search.isFetchingNextArtistPage,
      fetchNextPage: search.fetchNextArtistPage,
    },
  } as const;
  const gridCategory =
    activeCategory === "Albums" || activeCategory === "Playlists" || activeCategory === "Artists"
      ? activeCategory
      : null;
  const grid = gridCategory ? gridPagination[gridCategory] : null;

  return (
    <>
      {search.hasError && (
        <div className="mb-6">
          <NetworkRetryState
            compact
            title={t("network.offline.title")}
            subtitle={t("network.offline.subtitle")}
            actionLabel={t("network.action.refresh")}
            isRetrying={search.loading}
            onRetry={() => void search.refetch()}
          />
        </div>
      )}
      {search.loading && <CategorySkeleton category={activeCategory} />}
      {!search.loading && activeCategory === "All" && (
        <AllView
          songs={search.songs}
          albums={search.albums}
          playlists={search.playlists}
          artists={search.artists}
          bestMatch={search.bestMatch}
          hasBestMatch={search.hasBestMatch}
          podcasts={search.podcasts}
          loadingPlayId={loadingPlayId}
          mvs={search.mvs}
          onPlayAlbum={handlePlayAlbum}
          onPlayPlaylist={handlePlayPlaylist}
          onSeeAll={handleCategoryChange}
          onNavigate={router.push}
          voices={search.voices}
        />
      )}
      {activeCategory === "Sheets" && <SheetsView keyword={keywords} />}
      {!search.loading && activeCategory === "Songs" && (
        <SongsView
          songs={search.songs}
          hasNextPage={search.hasNextSongPage}
          isFetchingNextPage={search.isFetchingNextSongPage}
          onLoadMore={() => void search.fetchNextSongPage()}
        />
      )}
      {!search.loading && activeCategory === "Lyrics" && (
        <LyricsView
          items={search.lyrics}
          keyword={keywords}
          hasNextPage={search.hasNextLyricPage}
          isFetchingNextPage={search.isFetchingNextLyricPage}
          onLoadMore={() => void search.fetchNextLyricPage()}
        />
      )}
      {!search.loading && activeCategory === "MVs" && (
        <MvsView
          mvs={search.mvs}
          hasNextPage={search.hasNextMvPage}
          isFetchingNextPage={search.isFetchingNextMvPage}
          onLoadMore={() => void search.fetchNextMvPage()}
        />
      )}
      {!search.loading && activeCategory === "Podcasts" && (
        <PodcastsView
          podcasts={search.podcasts}
          hasNextPage={search.hasNextPodcastPage}
          isFetchingNextPage={search.isFetchingNextPodcastPage}
          onLoadMore={() => void search.fetchNextPodcastPage()}
        />
      )}
      {!search.loading && activeCategory === "Voices" && (
        <VoicesView
          voices={search.voices}
          hasNextPage={search.hasNextVoicePage}
          isFetchingNextPage={search.isFetchingNextVoicePage}
          onLoadMore={() => void search.fetchNextVoicePage()}
        />
      )}
      {!search.loading && gridCategory && grid && (
        <GridCategoryView
          activeCategory={gridCategory}
          albums={search.albums}
          playlists={search.playlists}
          artists={search.artists}
          loadingPlayId={loadingPlayId}
          onPlayAlbum={handlePlayAlbum}
          onPlayPlaylist={handlePlayPlaylist}
          onNavigate={router.push}
          hasNextPage={grid.hasNextPage}
          isFetchingNextPage={grid.isFetchingNextPage}
          onLoadMore={() => void grid.fetchNextPage()}
        />
      )}
    </>
  );
}

export const Route = createFileRoute("/_dashboard/search/")({
  component: SearchPage,
});
