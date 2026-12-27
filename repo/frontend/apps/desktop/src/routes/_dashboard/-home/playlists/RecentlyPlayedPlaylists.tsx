import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

import { useHome } from "../HomeProvider";
import { CollapsibleSection } from "../CollapsibleSection";
import { HomeSectionPending } from "../HomeSectionPending";
import { SectionPagination } from "../SectionPagination";
import { GridCard } from "@/components/home/GridCard";
import { HOME_CARD_GRID_CLASS_NAME, HOME_GRID_PAGE_FADE } from "@/constants/homeLayout";
import { useRecentPlaylistsQuery } from "@/hooks/home/useHomeQueries";
import { useActiveAccount } from "@/hooks/auth/useProviderAccounts";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useTranslation } from "react-i18next";

import { pruneRecommendPlaylist, type RawRecommendPlaylist } from "@/types/playlist/api";

const PAGE_SIZE = 10;

export function RecentlyPlayedPlaylists() {
  const { t } = useTranslation();
  const { actions } = useHome();
  const smartRouter = useSmartRouter();
  const isLogin = useActiveAccount().isLoggedIn;
  const query = useRecentPlaylistsQuery(isLogin);
  const playlists = (query.data?.data?.list ?? [])
    .map((entry) => entry.data)
    .filter((item): item is RawRecommendPlaylist => Boolean(item?.id && item.name))
    .map(pruneRecommendPlaylist);
  const [isOpen, setIsOpen] = useState(false);
  const [page, setPage] = useState(0);

  const pageCount = Math.max(1, Math.ceil(playlists.length / PAGE_SIZE));

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount - 1));
  }, [pageCount]);

  if (!isLogin) return null;
  if (query.isPending)
    return (
      <HomeSectionPending
        isPaused={query.fetchStatus === "paused"}
        kind="grid"
        titleKey="home.recentlyPlayedPlaylists"
      />
    );
  if (playlists.length === 0) return null;

  const visiblePlaylists = isOpen
    ? playlists.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    : playlists.slice(0, PAGE_SIZE);

  return (
    <section>
      <CollapsibleSection
        open={isOpen}
        onOpenChange={setIsOpen}
        title={
          <h2 className="text-xl font-bold tracking-tight text-content sm:text-2xl">
            {t("home.recentlyPlayedPlaylists")}
          </h2>
        }
        action={
          isOpen && pageCount > 1 ? (
            <SectionPagination currentPage={page} pageCount={pageCount} onPageChange={setPage} />
          ) : null
        }
        collapsedRows={1}
        showTrigger={pageCount > 1}
      >
        <div className="relative overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={isOpen ? page : 0}
              data-section-grid
              {...HOME_GRID_PAGE_FADE}
              className={HOME_CARD_GRID_CLASS_NAME}
            >
              {visiblePlaylists.map((playlist) => {
                const subtitle =
                  playlist.trackCount > 0
                    ? t("home.playlistSummary", { count: playlist.trackCount })
                    : playlist.lastSong?.name
                      ? playlist.lastSong.artists
                        ? `${playlist.lastSong.name} · ${playlist.lastSong.artists}`
                        : playlist.lastSong.name
                      : playlist.creatorName || undefined;

                return (
                  <GridCard
                    key={playlist.id}
                    appearance="home"
                    id={playlist.id}
                    name={playlist.name}
                    coverUrl={playlist.picUrl ? `${playlist.picUrl}?param=300y300` : ""}
                    subtitle={subtitle}
                    playCount={playlist.playCount}
                    isLoading={actions.loadingPlayId === `playlist-${playlist.id}`}
                    onPlay={(event) => actions.handlePlayPlaylist(playlist.id, event)}
                    onClick={() =>
                      smartRouter.push(`/playlist/?id=${playlist.id}&isRecommend=true`)
                    }
                  />
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </CollapsibleSection>
    </section>
  );
}
