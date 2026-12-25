import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Play } from "lucide-react";
import Image from "@/components/shared/AppImage";
import { useEffect, useState } from "react";

import { HomeDailyRecommendation } from "./HomeDailyRecommendation";
import { useHome } from "../HomeProvider";
import { CollapsibleSection } from "../CollapsibleSection";
import { SectionPagination } from "../SectionPagination";
import {
  HOME_SHORTCUT_COLLAPSED_HEIGHT,
  HOME_SHORTCUT_GAP,
  HOME_SHORTCUT_GRID_CLASS_NAME,
  HOME_SHORTCUT_MIN_COLUMN_WIDTH,
} from "@/constants/homeLayout";
import { useFluidGridColumns } from "@/hooks/home/useFluidGridColumns";
import { useSuspenseFeaturedPlaylistsQuery } from "@/hooks/home/useHomeQueries";
import { useActiveAccount } from "@/hooks/auth/useProviderAccounts";
import { useProviderCapability } from "@/hooks/provider/useActiveProvider";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useTranslation } from "react-i18next";

const PAGE_SIZE = 9;

export function HomeGreeting() {
  const { t } = useTranslation();
  const { actions, dateInfo, greeting } = useHome();
  const smartRouter = useSmartRouter();
  const query = useSuspenseFeaturedPlaylistsQuery();
  const playlists = query.data;
  const canShowDaily = useProviderCapability("recommend.daily");
  const isLoggedIn = useActiveAccount().isLoggedIn;
  // The daily recommendation is the account's own list, so it needs a signed-in account.
  const showDaily = canShowDaily && isLoggedIn;
  const [isOpen, setIsOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  // 用回调 ref 绑定：AnimatePresence mode="wait" 换页后新容器挂载时会立刻重新测量
  const [gridNode, setGridNode] = useState<HTMLDivElement | null>(null);
  const columns = useFluidGridColumns(gridNode, {
    minColumnWidth: HOME_SHORTCUT_MIN_COLUMN_WIDTH,
    gap: HOME_SHORTCUT_GAP,
  });

  // The first page reserves one slot for daily recommendations.
  const page0PlaylistCount = Math.max(1, PAGE_SIZE - 1);
  const remainingPlaylists = Math.max(0, playlists.length - page0PlaylistCount);
  const subsequentPageCount = Math.ceil(remainingPlaylists / PAGE_SIZE);
  const pageCount = Math.max(1, 1 + subsequentPageCount);

  useEffect(() => {
    setPage((currentPage) => Math.min(currentPage, pageCount - 1));
  }, [pageCount]);

  const handleSelectPage = (targetPage: number) => {
    if (targetPage === page) return;
    setDirection(targetPage > page ? 1 : -1);
    setPage(targetPage);
  };

  const currentPlaylists =
    page === 0
      ? playlists.slice(0, page0PlaylistCount)
      : playlists.slice(
          page0PlaylistCount + (page - 1) * PAGE_SIZE,
          page0PlaylistCount + page * PAGE_SIZE,
        );

  const displayPlaylists = isOpen
    ? currentPlaylists
    : playlists.slice(0, Math.max(page0PlaylistCount, PAGE_SIZE));

  return (
    <section>
      <CollapsibleSection
        open={isOpen}
        onOpenChange={setIsOpen}
        title={
          <div className="flex items-center gap-4">
            <h1 className="text-2xl leading-tight font-bold tracking-tight text-content">
              {greeting}
            </h1>
          </div>
        }
        action={
          isOpen && pageCount > 1 ? (
            <SectionPagination
              currentPage={page}
              pageCount={pageCount}
              onPageChange={handleSelectPage}
            />
          ) : null
        }
        collapsedRows={2}
        collapsedHeight={HOME_SHORTCUT_COLLAPSED_HEIGHT}
        showTrigger={isOpen || pageCount > 1 ? true : undefined}
      >
        <div className="relative overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              ref={setGridNode}
              key={isOpen ? page : "collapsed"}
              initial={{ opacity: 0, x: direction * 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -direction * 16 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className={HOME_SHORTCUT_GRID_CLASS_NAME}
              style={
                columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined
              }
            >
              {showDaily && (page === 0 || !isOpen) && (
                <HomeDailyRecommendation dateInfo={dateInfo} />
              )}

              {displayPlaylists.map((item) => (
                <div
                  key={item.ref.id}
                  data-section-item
                  onClick={() =>
                    smartRouter.push(
                      `/playlist/?id=${encodeURIComponent(item.ref.id)}&isRecommend=true`,
                    )
                  }
                  className="group acrylic-shortcut-card acrylic-shortcut-card-interactive relative flex cursor-pointer items-center overflow-hidden rounded-md bg-surface-elevated pr-4 transition-colors hover:bg-surface-sunken dark:bg-content/10 dark:hover:bg-content/20 [[data-acrylic-shell=true]_&]:rounded-lg [[data-acrylic-shell=true]_&]:transition-[background-color,box-shadow] [[data-acrylic-shell=true]_&]:duration-200"
                >
                  {item.coverUrl ? (
                    <Image
                      width={80}
                      height={80}
                      src={item.coverUrl}
                      alt={t("playlist.form.coverAlt")}
                      className="z-10 aspect-square h-full w-auto shrink-0 border-r border-black/[0.06] object-cover dark:border-r-0 dark:shadow-calendar [[data-acrylic-shell=true]_&]:border-r-0 [[data-acrylic-shell=true]_&]:shadow-none"
                    />
                  ) : (
                    <div className="z-10 aspect-square h-full shrink-0 bg-surface-sunken" />
                  )}
                  <span className="ml-4 truncate text-sm font-medium text-content">
                    {item.title}
                  </span>
                  <button
                    type="button"
                    onClick={(event) => actions.handlePlayPlaylist(item.ref.id, event)}
                    disabled={actions.loadingPlayId === `playlist-${item.ref.id}`}
                    className="absolute right-4 z-20 flex size-11 translate-y-2 items-center justify-center rounded-full bg-brand text-brand-foreground opacity-0 shadow-brand transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105 hover:bg-brand-hover"
                  >
                    {actions.loadingPlayId === `playlist-${item.ref.id}` ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Play className="ml-1 size-5 fill-current" />
                    )}
                  </button>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </CollapsibleSection>
    </section>
  );
}
