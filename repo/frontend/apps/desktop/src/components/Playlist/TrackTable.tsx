// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ PACKAGE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type Table as TanstackTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ChevronUp, Clock, ListMusic, RefreshCw, Search } from "lucide-react";
import { usePathname, useSearchParams } from "@/lib/router/navigation";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { PlaylistTrackDeleteRequest, TracklistTableProps } from "@/types/playlist/components";

import {
  useNavigationScrollRestorationAdapter,
  usePrimaryScrollSurface,
} from "@/components/shared/NavigationScrollProvider";
import { DASHBOARD_MAIN_STICKY_TOP } from "@/constants/layout";
import { PLAYLIST_VIRTUALIZATION_THRESHOLD } from "@/constants/playlistTable";
import { PlaylistTableSongRow } from "@/components/Playlist/PlaylistTableSongRow";
import { QuietState } from "@/components/shared/QuietState";
import { TracklistResizeHandle } from "@/components/shared/TracklistResizeHandle";
import { Button } from "@scopify/ui/shadcn/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePlaylistTrackRemoval } from "@/hooks/playlist/usePlaylistTrackRemoval";
import { useTracklistColumnLayout } from "@/hooks/playlist/useTracklistColumnLayout";
import { useTrackSelection } from "@/hooks/playlist/useTrackSelection";
import { useProviderCapability } from "@/hooks/provider/useActiveProvider";
import { useMediaQuery } from "@/hooks/ui/useMediaQuery";
import { cn } from "@/lib/utils";
import { usePlayerStore } from "@/store/module/player";
import { useTrackLikes } from "@/hooks/library/useLikedTracks";
import { useTranslation } from "react-i18next";

import { musicResourceKey } from "@scopify/music-domain/identity";
import type { PlayerTrack } from "@/types/player/model";
import type { NavigationScrollRestorationAdapter } from "@/types/core/navigationScroll";

import { ConfirmDialogShandCN } from "./TableConfirmDialog";
import {
  filterPlaylistTracks,
  normalizePlaylistSearchQuery,
  resolvePlaylistPlaySourceId,
} from "@/lib/playlist/filterPlaylistTracks";
import { toNeteaseSongDetails } from "@/lib/providers/netease/adapters/track";

const NO_TRACKS: PlayerTrack[] = [];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ COL RESIZE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function waitForAnimationFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function getRequiredTracklistColumn(table: TanstackTable<PlayerTrack>, columnId: string) {
  const column = table.getColumn(columnId);
  if (!column) throw new Error(`Missing required Tracklist column: ${columnId}`);
  return column;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ UI ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export default function TracklistTable({
  albumPublishedAt,
  canRemoveFromPlaylist = false,
  dateColumnLabel,
  disableVirtualization = false,
  emptyActionLabel,
  hideAlbumColumn = false,
  hideDateColumn = false,
  hideLikeColumn = false,
  onDislikeDailyRecommend,
  onDislikePersonalFm,
  cloudActions,
  onEmptyAction,
  onPlayTrack,
  onTracksChange,
  dailyRecommendationMode,
  playSourceId,
  readonly = false,
  searchQuery,
  selection: selectionProp,
  stickyHeaderClassName,
  stickyHeaderTop = DASHBOARD_MAIN_STICKY_TOP,
  tracks = NO_TRACKS,
}: TracklistTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const showAlbum = useMediaQuery("(min-width: 640px)") && !hideAlbumColumn;
  const showExtendedColumns = useMediaQuery("(min-width: 1024px)");
  const hasReleaseDates =
    albumPublishedAt !== undefined ||
    tracks.some((track) => track.netease?.publishTime !== undefined);
  const getPublishTime = useCallback(
    (track: PlayerTrack) => track.netease?.publishTime || albumPublishedAt || 0,
    [albumPublishedAt],
  );
  const canLike = useProviderCapability("track.like");
  const columnLayout = useTracklistColumnLayout({
    showAlbumColumn: showAlbum,
    showDateColumn: showExtendedColumns && !hideDateColumn && hasReleaseDates,
    showLikeColumn: showExtendedColumns && !hideLikeColumn && canLike,
  });
  const showAlbumColumn = columnLayout.visibleColumns.includes("album");
  const showDateColumn = columnLayout.visibleColumns.includes("date");
  const showLikeColumn = columnLayout.visibleColumns.includes("like");

  const { t } = useTranslation();
  const { mutateAsync: removePlaylistTrack } = usePlaylistTrackRemoval();
  const searchParams = useSearchParams();
  const playlistID = searchParams.get("id");
  const isDailyRecommendationPage = searchParams.get("isDailyRecommend") === "true";
  const historicalDailyDate = searchParams.get("dailyDate");
  const resolvedDailyRecommendationMode =
    dailyRecommendationMode ??
    (isDailyRecommendationPage ? (historicalDailyDate ? "history" : "current") : undefined);
  const isHistoricalDailyRecommendation = resolvedDailyRecommendationMode === "history";
  const dailyQueueId = historicalDailyDate ? `daily:${historicalDailyDate}` : "daily";
  const pathname = usePathname();
  const storePlaylistId = usePlayerStore((s) => s.playlistId);

  const basePageId = useMemo(() => {
    const isPlaylistOrAlbum = pathname.includes("/playlist") || pathname.includes("/album");
    if (!isPlaylistOrAlbum && playSourceId === undefined) return null;
    return playSourceId ?? playlistID ?? (isDailyRecommendationPage ? dailyQueueId : null);
  }, [pathname, playSourceId, playlistID, isDailyRecommendationPage, dailyQueueId]);

  const currentPageId = useMemo(
    () => resolvePlaylistPlaySourceId(basePageId, searchQuery),
    [basePageId, searchQuery],
  );

  const isCurrentQueue = useMemo(() => {
    if (currentPageId === null) return true;
    return storePlaylistId === currentPageId;
  }, [currentPageId, storePlaylistId]);
  const [pendingDelete, setPendingDelete] = useState<PlaylistTrackDeleteRequest | null>(null);

  const { isLiked, likedIds } = useTrackLikes();

  const setIsPlaying = usePlayerStore((s) => s.setIsPlaying);
  const playFromSong = usePlayerStore((s) => s.playFromSong);
  const currentTrackKey = usePlayerStore((s) =>
    s.currentTrack ? musicResourceKey(s.currentTrack.ref) : null,
  );
  const onPlayTrackRef = useRef(onPlayTrack);
  onPlayTrackRef.current = onPlayTrack;
  const isPlaying = usePlayerStore((s) => s.isPlaying);

  const filteredTracks = useMemo(
    () => filterPlaylistTracks(tracks, searchQuery),
    [tracks, searchQuery],
  );
  const hasSearchQuery = Boolean(normalizePlaylistSearchQuery(searchQuery));

  // 表格按 data 引用缓存每行的排序值。仅在按喜欢排序时，让收藏变化刷新这份缓存。
  const likeSortIds = sorting.some(({ id }) => id === "like") ? likedIds : null;
  const tableTracks = useMemo(
    () => (likeSortIds ? [...filteredTracks] : filteredTracks),
    [filteredTracks, likeSortIds],
  );

  const columns = useMemo<ColumnDef<PlayerTrack>[]>(
    () => [
      {
        id: "index",
        enableSorting: false,
      },
      { accessorFn: (track) => track.title, id: "title" },
      { accessorFn: (track) => track.album?.title ?? "", id: "album" },
      { accessorFn: getPublishTime, id: "date" },
      {
        accessorFn: (track) => Number(isLiked(track.ref)),
        id: "like",
      },
      {
        id: "duration",
        enableSorting: false,
      },
    ],
    [getPublishTime, isLiked],
  );
  const table = useReactTable({
    columns,
    data: tableTracks,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    state: {
      columnVisibility: {
        album: showAlbumColumn,
        date: showDateColumn,
        like: showLikeColumn,
      },
      sorting,
    },
  });
  const sortedRows = table.getRowModel().rows;
  const sortedTracks = useMemo(() => sortedRows.map((row) => row.original), [sortedRows]);
  const virtualizationDisabled =
    disableVirtualization || sortedTracks.length <= PLAYLIST_VIRTUALIZATION_THRESHOLD;
  const internalSelection = useTrackSelection(sortedTracks);
  const selection = selectionProp ?? internalSelection;
  const selectedSongs = useMemo(
    () => toNeteaseSongDetails(selection.selectedTracks),
    [selection.selectedTracks],
  );
  const titleColumn = getRequiredTracklistColumn(table, "title");
  const albumColumn = getRequiredTracklistColumn(table, "album");
  const dateColumn = getRequiredTracklistColumn(table, "date");
  const likeColumn = getRequiredTracklistColumn(table, "like");
  const visibleColumnCount = columnLayout.visibleColumns.length;

  const primaryScrollSurface = usePrimaryScrollSurface();
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const [tracklistScrollMargin, setTracklistScrollMargin] = useState(0);
  const virtualRowElementsRef = useRef(new Map<number, HTMLTableRowElement>());
  const registerVirtualRow = useCallback((index: number, element: HTMLTableRowElement | null) => {
    if (element) virtualRowElementsRef.current.set(index, element);
    else virtualRowElementsRef.current.delete(index);
  }, []);
  const getTrackKey = useCallback(
    (index: number) => sortedTracks[index]?.ref.id ?? index,
    [sortedTracks],
  );

  useLayoutEffect(() => {
    const tableBody = tableBodyRef.current;
    if (virtualizationDisabled || !primaryScrollSurface || !tableBody) {
      setTracklistScrollMargin(0);
      return;
    }

    const measureScrollMargin = () => {
      const surfaceTop = primaryScrollSurface.getBoundingClientRect().top;
      const nextScrollMargin =
        tableBody.getBoundingClientRect().top - surfaceTop + primaryScrollSurface.scrollTop;

      setTracklistScrollMargin((current) =>
        Math.abs(current - nextScrollMargin) < 0.5 ? current : nextScrollMargin,
      );
    };

    measureScrollMargin();
    const resizeObserver = new ResizeObserver(measureScrollMargin);
    resizeObserver.observe(primaryScrollSurface);
    resizeObserver.observe(tableBody);
    window.addEventListener("resize", measureScrollMargin);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", measureScrollMargin);
    };
  }, [
    virtualizationDisabled,
    primaryScrollSurface,
    showAlbumColumn,
    showDateColumn,
    showLikeColumn,
  ]);

  const virtualizer = useVirtualizer({
    count: sortedTracks.length,
    enabled: !virtualizationDisabled,
    // Keep the scroll handler free of forced synchronous React commits.
    useFlushSync: false,
    estimateSize: () => 62,
    getItemKey: getTrackKey,
    getScrollElement: () => primaryScrollSurface,
    isScrollingResetDelay: 160,
    overscan: 7,
    scrollMargin: tracklistScrollMargin,
  });
  const primaryScrollSurfaceRef = useRef(primaryScrollSurface);
  const sortedTracksRef = useRef(sortedTracks);
  const virtualizerRef = useRef(virtualizer);
  primaryScrollSurfaceRef.current = primaryScrollSurface;
  sortedTracksRef.current = sortedTracks;
  virtualizerRef.current = virtualizer;

  const restorationAdapter = useMemo<NavigationScrollRestorationAdapter | null>(() => {
    if (virtualizationDisabled) return null;

    return {
      capture(surface) {
        const tracks = sortedTracksRef.current;
        const virtualizer = virtualizerRef.current;
        const viewport = surface.getBoundingClientRect();
        const anchor = virtualizer.getVirtualItems().find((virtualItem) => {
          const row = virtualRowElementsRef.current.get(virtualItem.index);
          if (!row) return false;
          const rowRect = row.getBoundingClientRect();
          return rowRect.bottom > viewport.top && rowRect.top < viewport.bottom;
        });
        const track = anchor ? tracks[anchor.index] : undefined;
        const row = anchor ? virtualRowElementsRef.current.get(anchor.index) : undefined;
        if (!anchor || !track || !row) return null;

        return {
          anchorKey: track.ref.id,
          anchorOffset: row.getBoundingClientRect().top - viewport.top,
          fallbackTop: surface.scrollTop,
          kind: "virtual-collection",
        };
      },
      getRestoreReadiness({ signal, snapshot, surface }) {
        if (signal.aborted) return "unavailable";
        if (primaryScrollSurfaceRef.current !== surface) return "waiting";

        const tracks = sortedTracksRef.current;
        const targetIndex = tracks.findIndex((track) => track.ref.id === snapshot.anchorKey);
        if (targetIndex < 0) return "unavailable";

        const virtualizer = virtualizerRef.current;
        if (virtualizer.scrollElement !== surface || virtualizer.getVirtualItems().length === 0) {
          return "waiting";
        }

        return "ready";
      },
      async restore({ signal, snapshot, surface }) {
        const tracks = sortedTracksRef.current;
        const targetIndex = tracks.findIndex((track) => track.ref.id === snapshot.anchorKey);
        if (targetIndex < 0 || signal.aborted) return;

        const virtualizer = virtualizerRef.current;
        virtualizer.scrollToIndex(targetIndex, { align: "start", behavior: "auto" });
        await waitForAnimationFrame();
        if (signal.aborted) return;

        const row = virtualRowElementsRef.current.get(targetIndex);
        if (!row) return;

        const viewport = surface.getBoundingClientRect();
        const currentAnchorOffset = row.getBoundingClientRect().top - viewport.top;
        surface.scrollTo({
          behavior: "auto",
          top: surface.scrollTop + currentAnchorOffset - snapshot.anchorOffset,
        });
      },
    };
  }, [virtualizationDisabled]);
  useNavigationScrollRestorationAdapter(restorationAdapter);

  const virtualItems = virtualizer.getVirtualItems();
  const virtualPaddingTop =
    virtualItems.length > 0 ? Math.max(0, virtualItems[0].start - tracklistScrollMargin) : 0;
  const lastVirtualItem = virtualItems[virtualItems.length - 1];
  const virtualPaddingBottom = lastVirtualItem
    ? Math.max(0, virtualizer.getTotalSize() - (lastVirtualItem.end - tracklistScrollMargin))
    : 0;

  const handlePlay = useCallback(
    (track: PlayerTrack) => {
      if (onPlayTrackRef.current) {
        onPlayTrackRef.current(track);
        return;
      }

      const isCurrent = currentTrackKey === musicResourceKey(track.ref) && isCurrentQueue;
      if (isCurrent) setIsPlaying(!isPlaying);
      else {
        const baseSourceId =
          playSourceId ?? (isDailyRecommendationPage ? dailyQueueId : (playlistID ?? null));
        const sourceId = resolvePlaylistPlaySourceId(baseSourceId, searchQuery);
        void playFromSong(track, hasSearchQuery ? sortedTracks : tracks, sourceId);
      }
    },
    [
      tracks,
      sortedTracks,
      hasSearchQuery,
      searchQuery,
      currentTrackKey,
      isPlaying,
      setIsPlaying,
      playFromSong,
      playSourceId,
      playlistID,
      isDailyRecommendationPage,
      dailyQueueId,
      isCurrentQueue,
    ],
  );

  const handleRequestDelete = useCallback(
    (playlistId: number | string | undefined, track: PlayerTrack) => {
      setPendingDelete({ playlistId, track });
    },
    [],
  );

  const updateVisibleTracks = useCallback(
    (nextTracks: PlayerTrack[]) => onTracksChange?.(nextTracks),
    [onTracksChange],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (pendingDelete?.playlistId === undefined) return;
    const { track } = pendingDelete;
    try {
      await removePlaylistTrack({
        playlist: {
          provider: track.ref.provider,
          kind: "playlist",
          id: String(pendingDelete.playlistId),
        },
        track: track.ref,
      });

      // 1. 乐观更新：立刻从视图移出
      updateVisibleTracks(tracks.filter((item) => item.ref.id !== track.ref.id));
      toast.success(t("playlist.table.removeSuccess"));
    } catch {
      toast.error(t("playlist.table.removeFailed"));
    } finally {
      setPendingDelete(null);
    }
  }, [pendingDelete, removePlaylistTrack, t, tracks, updateVisibleTracks]);

  const handleCancelDelete = useCallback(() => {
    setPendingDelete(null);
  }, []);

  return (
    <>
      <ConfirmDialogShandCN
        open={!!pendingDelete}
        title={t("playlist.table.confirmDeleteTitle")}
        content={t("playlist.table.confirmDeleteContent")}
        confirmText={t("common.action.confirm")}
        cancelText={t("common.action.cancel")}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />

      <div className="w-full px-6 md:px-8 lg:px-10 xl:px-12">
        <div ref={columnLayout.containerRef} className="-mx-4">
          <Table
            containerClassName="overflow-visible"
            className="w-full table-fixed text-content-muted"
            style={{ minWidth: columnLayout.minimumTableWidth }}
          >
            <colgroup>
              {columnLayout.visibleColumns.map((column) => (
                <col key={column} style={columnLayout.getColumnStyle(column)} />
              ))}
            </colgroup>
            <TableHeader
              style={{ top: stickyHeaderTop }}
              className={cn(
                "[container-type:scroll-state] sticky z-10 not-supports-[container-type:scroll-state]:bg-surface-raised [[data-acrylic-shell=true]_&]:not-supports-[container-type:scroll-state]:bg-[color-mix(in_srgb,var(--card)_72%,transparent)] [[data-acrylic-shell=true]_&]:not-supports-[container-type:scroll-state]:backdrop-blur-md",
                "**:data-[slot=table-head]:h-9",
                stickyHeaderClassName,
              )}
            >
              {/* 让背景跟随实际吸顶位置，侧栏缩放或恢复滚动位置时也能同步。 */}
              <TableRow className="border-none hover:bg-transparent [@container_scroll-state(stuck:top)]:shadow-panel [@container_scroll-state(stuck:top)]:*:bg-surface-raised [[data-acrylic-shell=true]_&]:[@container_scroll-state(stuck:top)]:*:bg-[color-mix(in_srgb,var(--card)_72%,transparent)] [[data-acrylic-shell=true]_&]:[@container_scroll-state(stuck:top)]:*:backdrop-blur-md">
                <TableHead className="pl-4 text-left text-content-muted">
                  <span className="flex size-4 items-center justify-center">#</span>
                </TableHead>
                <TableHead
                  className="group/head relative cursor-pointer text-content-muted transition-[color] select-none hover:text-content"
                  onClick={titleColumn.getToggleSortingHandler()}
                >
                  <div className="flex items-center gap-1">
                    {t("playlist.table.columnTitle")}
                    {titleColumn.getIsSorted() &&
                      (titleColumn.getIsSorted() === "asc" ? (
                        <ChevronUp className="size-4" />
                      ) : (
                        <ChevronDown className="size-4" />
                      ))}
                  </div>
                  <TracklistResizeHandle
                    active={columnLayout.activeDivider === "title"}
                    onDoubleClick={(event) => columnLayout.resetResizePair("title", event)}
                    onPointerDown={(event) => columnLayout.startResize("title", event)}
                  />
                </TableHead>
                {showAlbumColumn && (
                  <TableHead
                    className="group/head relative cursor-pointer text-content-muted transition-[color] select-none hover:text-content"
                    onClick={albumColumn.getToggleSortingHandler()}
                  >
                    <div className="flex items-center gap-1">
                      {t("playlist.table.columnAlbum")}
                      {albumColumn.getIsSorted() &&
                        (albumColumn.getIsSorted() === "asc" ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        ))}
                    </div>
                    <TracklistResizeHandle
                      active={columnLayout.activeDivider === "album"}
                      onDoubleClick={(event) => columnLayout.resetResizePair("album", event)}
                      onPointerDown={(event) => columnLayout.startResize("album", event)}
                    />
                  </TableHead>
                )}
                {showDateColumn && (
                  <TableHead
                    className="group/head relative cursor-pointer px-3 text-xs font-normal text-content-muted transition-[color] select-none hover:text-content"
                    onClick={dateColumn.getToggleSortingHandler()}
                  >
                    <div className="flex items-center gap-1">
                      {dateColumnLabel ?? t("playlist.table.columnPublished")}
                      {dateColumn.getIsSorted() &&
                        (dateColumn.getIsSorted() === "asc" ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        ))}
                    </div>
                    <TracklistResizeHandle
                      active={columnLayout.activeDivider === "date"}
                      onDoubleClick={(event) => columnLayout.resetResizePair("date", event)}
                      onPointerDown={(event) => columnLayout.startResize("date", event)}
                    />
                  </TableHead>
                )}
                {showLikeColumn && (
                  <TableHead
                    className="group/head relative cursor-pointer text-content-muted transition-[color] select-none hover:text-content"
                    onClick={likeColumn.getToggleSortingHandler()}
                  >
                    <div className="flex items-center justify-center gap-1">
                      {t("playlist.table.columnLike")}
                      {likeColumn.getIsSorted() &&
                        (likeColumn.getIsSorted() === "asc" ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        ))}
                    </div>
                    <TracklistResizeHandle
                      active={columnLayout.activeDivider === "like"}
                      onDoubleClick={(event) => columnLayout.resetResizePair("like", event)}
                      onPointerDown={(event) => columnLayout.startResize("like", event)}
                    />
                  </TableHead>
                )}
                <TableHead className="pr-4 text-right text-content-muted">
                  <div className="flex size-full items-center justify-end">
                    <Clock className="size-4" />
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody ref={tableBodyRef}>
              {sortedTracks.length === 0 ? (
                <TableRow className="border-none hover:bg-transparent">
                  <TableCell colSpan={visibleColumnCount} className="p-0">
                    {hasSearchQuery ? (
                      <QuietState
                        compact
                        icon={Search}
                        title={t("playlist.table.searchNoResults", { query: searchQuery ?? "" })}
                      />
                    ) : onEmptyAction && emptyActionLabel ? (
                      <QuietState
                        compact
                        icon={ListMusic}
                        title={t("playlist.table.noFetchedData")}
                        action={
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={onEmptyAction}
                            className="rounded-full bg-content/5 text-content hover:bg-content/10"
                          >
                            <RefreshCw />
                            {emptyActionLabel}
                          </Button>
                        }
                      />
                    ) : (
                      <QuietState compact icon={ListMusic} title={t("playlist.table.noSongs")} />
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {!virtualizationDisabled && virtualPaddingTop > 0 && (
                    <tr style={{ height: virtualPaddingTop }}>
                      <td colSpan={visibleColumnCount} aria-hidden />
                    </tr>
                  )}
                  {(virtualizationDisabled
                    ? sortedTracks.map((track, index) => ({ key: track.ref.id, index }))
                    : virtualItems
                  ).map(({ key, index }) => {
                    const track = sortedTracks[index];
                    return (
                      <PlaylistTableSongRow
                        key={key}
                        data-index={index}
                        onRowElementChange={virtualizationDisabled ? undefined : registerVirtualRow}
                        track={track}
                        index={index}
                        allowReorder={!hasSearchQuery && sorting.length === 0}
                        isActive={currentTrackKey === musicResourceKey(track.ref) && isCurrentQueue}
                        isPlaying={isPlaying}
                        isLiked={isLiked(track.ref)}
                        isSelected={selection.isSelected(track.ref.id)}
                        selectedSongs={selectedSongs}
                        onSelectTrack={selection.handleRowClick}
                        onContextTrack={selection.handleRowContextMenu}
                        playlistID={playlistID}
                        onPlay={handlePlay}
                        onRequestDelete={handleRequestDelete}
                        setIsPlaying={setIsPlaying}
                        hideAlbumColumn={!showAlbumColumn}
                        publishTime={showDateColumn ? getPublishTime(track) : undefined}
                        hideLikeColumn={!showLikeColumn}
                        isDailyRecommend={Boolean(onDislikeDailyRecommend)}
                        readonly={
                          readonly || isHistoricalDailyRecommendation || !canRemoveFromPlaylist
                        }
                        canRemoveFromPlaylist={canRemoveFromPlaylist}
                        onDislikeDailyRecommend={onDislikeDailyRecommend}
                        onDislikePersonalFm={onDislikePersonalFm}
                        cloudActions={cloudActions}
                      />
                    );
                  })}
                  {!virtualizationDisabled && virtualPaddingBottom > 0 && (
                    <tr style={{ height: virtualPaddingBottom }}>
                      <td colSpan={visibleColumnCount} aria-hidden />
                    </tr>
                  )}
                </>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
