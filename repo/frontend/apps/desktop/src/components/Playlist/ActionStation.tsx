import { AnimatePresence, motion } from "framer-motion";
import { Badge } from "@scopify/ui/shadcn/components/badge";
import {
  ArrowDownCircle,
  CalendarDays,
  MessageCircle,
  Pause,
  Play,
  Search,
  Shuffle,
  X,
} from "lucide-react";
import { usePathname, useSearchParams } from "@/lib/router/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { enUS, zhCN, zhTW } from "react-day-picker/locale";
import { toast } from "sonner";
import type { PlaylistActionsProps } from "@/types/playlist/components";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";
import { PlaylistViewButton } from "@/components/Playlist/lattice/PlaylistViewButton";
import { PlaylistMoreMenu } from "@/components/Playlist/PlaylistMoreMenu";
import { ProviderPlaylistSaveButton } from "@/components/Playlist/ProviderPlaylistSaveButton";
import { CollectionToggleButton } from "@/components/shared/CollectionToggleButton";
import { ShortcutHint } from "@/components/shortcuts/ShortcutHint";
import { TrackPreviewButton } from "@/components/trackPreview/TrackPreviewButton";
import { useCommentCountQuery } from "@/hooks/comment/useCommentCountQuery";
import { useCommentKindSupported } from "@/hooks/comment/useCommentTarget";
import { useHistoricalDailyRecommendations } from "@/hooks/playlist/useHistoricalDailyRecommendations";
import { usePlaylistSearchShortcut } from "@/hooks/playlist/usePlaylistSearchShortcut";
import { subscribePlaylist } from "@/lib/providers/netease/api/playlist";
import { useRequireLoginAction } from "@/hooks/auth/useRequireLoginAction";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { getCommentHref } from "@/lib/comment/commentResource";
import {
  filterPlaylistTracks,
  resolvePlaylistPlaySourceId,
} from "@/lib/playlist/filterPlaylistTracks";
import { cn, formatCompactCount } from "@/lib/utils";
import { usePlayerStore } from "@/store/module/player";
import { useUserStore } from "@/store/module/user";
import { useTranslation } from "react-i18next";
import { useI18nStore } from "@/store/module/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { musicQueryKeys } from "@/lib/query/queryKeys";

function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(date: string) {
  return new Date(`${date}T00:00:00`);
}

function getHistoryRequestErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export default function PlaylistActions(props: PlaylistActionsProps) {
  const { t } = useTranslation(),
    locale = useI18nStore((state) => state.locale);
  const queryClient = useQueryClient();
  const requireLogin = useRequireLoginAction();
  const {
    actionSlot,
    trailingActionSlot,
    commentResourceId,
    commentResourceKind,
    playlistId,
    playlistInfo,
    playSourceId,
    isDaily,
    isSticky = false,
    onPlayToggle,
    onOpenLattice,
    dailyDate,
    searchOpen,
    searchQuery,
    showShuffle = true,
    onSearchChange,
    onSearchOpen,
    onSearchClose,
    inputRef,
    tracks,
  } = props;

  const currentUserId = useUserStore((s) => s.user?.userId);
  const isOwnPlaylist = Boolean(
    currentUserId &&
    playlistInfo?.creatorID &&
    String(currentUserId) === String(playlistInfo.creatorID),
  );
  // The quick collect button is NetEase's; the more menu adapts to the platform.
  const isNeteasePlaylist = playlistInfo?.ref?.provider === "netease";
  const canSubscribe =
    isNeteasePlaylist &&
    !isDaily &&
    !playlistInfo?.isSpecial &&
    !isOwnPlaylist &&
    Boolean(playlistId);
  const [isSubscribed, setIsSubscribed] = useState(Boolean(playlistInfo?.subscribed));
  const [isTogglingSubscribe, setIsTogglingSubscribe] = useState(false);

  useEffect(() => {
    setIsSubscribed(Boolean(playlistInfo?.subscribed));
  }, [playlistInfo?.subscribed]);

  const handleToggleSubscribe = () => {
    if (!playlistId) return;
    requireLogin(async () => {
      try {
        setIsTogglingSubscribe(true);
        const nextSubscribed = !isSubscribed;
        await subscribePlaylist(nextSubscribed ? 1 : 2, playlistId);
        setIsSubscribed(nextSubscribed);
        toast.success(
          nextSubscribed
            ? t("playlist.actions.subscribeSuccess")
            : t("playlist.actions.unsubscribeSuccess"),
        );
        void Promise.all([
          queryClient.invalidateQueries({
            queryKey: musicQueryKeys.library.playlistsAll("netease"),
          }),
          queryClient.invalidateQueries({ queryKey: ["playlist", playlistId] }),
        ]);
      } catch {
        toast.error(t("playlist.table.operationFailed"));
      } finally {
        setIsTogglingSubscribe(false);
      }
    });
  };

  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const smartRouter = useSmartRouter();
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  usePlaylistSearchShortcut({ inputRef, onSearchOpen, onSearchClose, searchOpen });
  const history = useHistoricalDailyRecommendations(isCalendarOpen);
  const reportedHistoryDataAt = useRef(0);
  const reportedHistoryErrorAt = useRef(0);
  const availableHistoryDateSet = useMemo(
    () => new Set(history.data?.dates ?? []),
    [history.data?.dates],
  );
  const today = useMemo(() => new Date(), []);
  const todayKey = formatDateKey(today);
  const selectedCalendarDate = dailyDate ? parseDateKey(dailyDate) : today;
  const calendarLocale = locale === "zh-CN" ? zhCN : locale === "zh-TW" ? zhTW : enUS;
  const isShuffle = usePlayerStore((s) => s.isShuffle);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const { data: commentCount } = useCommentCountQuery(
    commentResourceKind,
    commentResourceId ?? null,
  );
  const commentsSupported = useCommentKindSupported(commentResourceKind);
  const storePlaylistId = usePlayerStore((s) => s.playlistId);
  const playableTracks = useMemo(
    () => filterPlaylistTracks(tracks, searchQuery),
    [tracks, searchQuery],
  );
  const basePageId =
    playSourceId ?? playlistId ?? (isDaily ? (dailyDate ? `daily:${dailyDate}` : "daily") : null);
  const currentPageId = resolvePlaylistPlaySourceId(basePageId, searchQuery);
  const isCurrentQueue = Boolean(storePlaylistId) && storePlaylistId === currentPageId;
  const showPause = isCurrentQueue && isPlaying; // 只有“是当前歌单”且“正在播放”时，才显示暂停键

  useEffect(() => {
    if (
      !isCalendarOpen ||
      !history.error ||
      history.errorUpdatedAt === reportedHistoryErrorAt.current
    )
      return;

    reportedHistoryErrorAt.current = history.errorUpdatedAt;
    toast.error(
      getHistoryRequestErrorMessage(history.error, t("playlist.actions.historyLoadFailed")),
    );
  }, [history.error, history.errorUpdatedAt, isCalendarOpen, t]);

  useEffect(() => {
    const message = history.data?.noHistoryMessage;
    if (!isCalendarOpen || !message || history.dataUpdatedAt === reportedHistoryDataAt.current)
      return;

    reportedHistoryDataAt.current = history.dataUpdatedAt;
    toast.info(message || t("playlist.actions.historyRequiresVip"));
  }, [history.data?.noHistoryMessage, history.dataUpdatedAt, isCalendarOpen, t]);

  const handlePlayToggle = () => {
    const state = usePlayerStore.getState();
    if (!playableTracks.length) return;

    if (isCurrentQueue) {
      state.setIsPlaying(!state.isPlaying); // 如果已经是当前歌单，直接切换 播放/暂停 状态
    } else {
      // 否则，用当前页面的歌单（或其搜索过滤结果）替换播放队列，并从头播放
      state.setQueue(playableTracks, 0, currentPageId);
      state.playQueueIndex(0);
    }
  };

  const handleCalendarSelect = (date: Date | undefined) => {
    if (!date) return;
    const selectedDateKey = formatDateKey(date);
    const nextParams = new URLSearchParams(searchParams.toString());
    if (selectedDateKey === todayKey) {
      nextParams.delete("dailyDate");
    } else {
      nextParams.set("dailyDate", selectedDateKey);
    }
    smartRouter.replace(`${pathname}?${nextParams.toString()}`);
    setIsCalendarOpen(false);
  };

  const playbackActionLabel = t(showPause ? "ui.pause" : "ui.play");
  const shuffleActionLabel = t(isShuffle ? "ui.shuffleOn" : "ui.shuffleOff");
  const commentActionLabel =
    commentCount === undefined
      ? t("playlist.actions.comments")
      : t("playlist.actions.commentsWithCount", {
          count: commentCount,
          replace: { count: formatCompactCount(commentCount) },
        });

  return (
    <TooltipProvider>
      <div
        className={cn(
          "flex min-h-26 flex-wrap items-center justify-between gap-4 p-6 transition-[gap,padding] duration-200 md:px-8 lg:px-10 xl:px-12",
          isSticky && "h-16 min-h-0 flex-nowrap gap-3 overflow-x-auto py-2",
        )}
      >
        <div
          className={cn(
            "flex flex-wrap items-center gap-4 md:gap-6",
            isSticky && "shrink-0 flex-nowrap gap-3 md:gap-4",
          )}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={playbackActionLabel}
                onClick={onPlayToggle ?? handlePlayToggle}
                disabled={!onPlayToggle && !isCurrentQueue && !playableTracks.length}
                className={cn(
                  "flex size-14 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-brand transition-all hover:scale-105 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50",
                  isSticky && "size-12",
                )}
              >
                {showPause ? (
                  <Pause className={cn("ml-0.5 size-6 fill-current", isSticky && "size-5")} />
                ) : (
                  <Play className={cn("ml-1.5 size-6 fill-current", isSticky && "size-5")} />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={8}>
              {playbackActionLabel}
            </TooltipContent>
          </Tooltip>

          {!isSticky && (
            <TrackPreviewButton
              tracks={playableTracks}
              title={playlistInfo?.title ?? ""}
              tags={playlistInfo?.tags}
              playlistId={currentPageId}
            />
          )}

          {actionSlot}

          {canSubscribe && (
            <CollectionToggleButton
              isCollected={isSubscribed}
              isLoading={isTogglingSubscribe}
              onToggle={handleToggleSubscribe}
              subscribeLabel={t("playlist.actions.subscribe")}
              unsubscribeLabel={t("playlist.actions.unsubscribe")}
            />
          )}

          {!isNeteasePlaylist &&
            !isDaily &&
            playlistId &&
            playlistInfo &&
            !playlistInfo.isSpecial && <ProviderPlaylistSaveButton playlistId={playlistId} />}

          {showShuffle && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={shuffleActionLabel}
                  onClick={toggleShuffle}
                  className="relative inline-flex cursor-pointer items-center justify-center"
                >
                  <Shuffle
                    className={cn(
                      isSticky ? "size-7" : "size-8",
                      "transition-colors",
                      isShuffle ? "text-brand" : "text-content-muted hover:text-content",
                    )}
                  />
                  {isShuffle && (
                    <span className="absolute -bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-brand" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={8}>
                {shuffleActionLabel}
              </TooltipContent>
            </Tooltip>
          )}

          {commentsSupported && commentResourceKind && commentResourceId && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={commentActionLabel}
                  onClick={() =>
                    smartRouter.push(getCommentHref(commentResourceKind, commentResourceId))
                  }
                  className="relative inline-flex cursor-pointer items-center justify-center text-content-muted transition-colors hover:text-content"
                >
                  <MessageCircle className={cn(isSticky ? "size-7" : "size-8")} />
                  {commentCount !== undefined && (
                    <Badge
                      variant="outline"
                      className="pointer-events-none absolute top-0 right-0 h-4 min-w-4 translate-x-1/2 -translate-y-1/3 border-border bg-surface-overlay px-1 text-[9px] leading-none text-content-muted tabular-nums shadow-panel backdrop-blur-sm"
                    >
                      {formatCompactCount(commentCount)}
                    </Badge>
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={8}>
                {commentActionLabel}
              </TooltipContent>
            </Tooltip>
          )}

          <ArrowDownCircle
            className={cn(
              isSticky ? "size-7" : "size-8",
              "cursor-pointer text-content-muted transition-colors hover:text-content",
            )}
          />
          {commentResourceKind === "playlist" &&
            !isDaily &&
            playlistId &&
            playlistInfo &&
            !playlistInfo.isSpecial && (
              <PlaylistMoreMenu
                key={playlistId}
                playlistId={playlistId}
                playlistInfo={playlistInfo}
                isSticky={isSticky}
              />
            )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {trailingActionSlot}
          {isDaily && (
            <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
              <TooltipProvider>
                <Tooltip>
                  <PopoverTrigger asChild>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("playlist.actions.historyDate")}
                        className="inline-flex size-9 items-center justify-center rounded-full text-content-muted transition-colors hover:bg-content/10 hover:text-content focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        <CalendarDays className="size-5" />
                      </button>
                    </TooltipTrigger>
                  </PopoverTrigger>
                  <TooltipContent sideOffset={6}>
                    {t("playlist.actions.historyDate")}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <PopoverContent
                side="bottom"
                align="end"
                sideOffset={8}
                className="w-auto border-border bg-surface-overlay p-0 text-content"
              >
                <Calendar
                  key={dailyDate ?? todayKey}
                  mode="single"
                  selected={selectedCalendarDate}
                  defaultMonth={selectedCalendarDate}
                  onSelect={handleCalendarSelect}
                  locale={calendarLocale}
                  disabled={(date) => {
                    const dateKey = formatDateKey(date);
                    return dateKey !== todayKey && !availableHistoryDateSet.has(dateKey);
                  }}
                />
              </PopoverContent>
            </Popover>
          )}
          <AnimatePresence mode="wait">
            {searchOpen ? (
              <motion.div
                key="search-input"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 160, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: "easeInOut" }}
                className="flex items-center gap-1 overflow-hidden rounded-full bg-content/10 px-2 py-1"
              >
                <Search className="size-4 shrink-0 text-content-muted" />
                <input
                  ref={inputRef}
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={t("playlist.actions.searchPlaceholder")}
                  className="w-full bg-transparent text-xs text-content outline-none"
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("common.action.close")}
                      onClick={onSearchClose}
                    >
                      <X className="size-3 shrink-0 text-content-muted hover:text-content" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" sideOffset={8}>
                    {t("common.action.close")}
                  </TooltipContent>
                </Tooltip>
              </motion.div>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <motion.button
                    key="search-icon"
                    type="button"
                    aria-label={t("playlist.actions.searchPlaceholder")}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    transition={{ duration: 0.05, ease: "linear" }}
                    onClick={onSearchOpen}
                    className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-content-muted transition-colors hover:bg-content/10 hover:text-content"
                  >
                    <Search className="size-5" />
                  </motion.button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8}>
                  <ShortcutHint
                    commandId="focus-playlist-search"
                    label={t("playlist.actions.searchPlaceholder")}
                  />
                </TooltipContent>
              </Tooltip>
            )}
          </AnimatePresence>

          {onOpenLattice && <PlaylistViewButton onOpen={onOpenLattice} disabled={!tracks.length} />}
        </div>
      </div>
    </TooltipProvider>
  );
}
