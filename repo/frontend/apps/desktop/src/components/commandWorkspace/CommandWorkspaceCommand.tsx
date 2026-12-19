import { CommandWorkspacePersonalFm } from "@/components/commandWorkspace/CommandWorkspacePersonalFm";
import { CommandWorkspaceFolia } from "@/components/commandWorkspace/CommandWorkspaceFolia";
import { CommandWorkspaceSubtitles } from "@/components/commandWorkspace/CommandWorkspaceSubtitles";
import { CommandWorkspaceAddToPlaylist } from "@/components/commandWorkspace/CommandWorkspaceAddToPlaylist";
import { CommandWorkspaceDynamicIsland } from "@/components/commandWorkspace/CommandWorkspaceDynamicIsland";
import { runtime } from "@/lib/runtime";
import { ChevronLeft } from "lucide-react";
import { useCallback, useState } from "react";
import { CommandWorkspaceHelp } from "@/components/commandWorkspace/CommandWorkspaceHelp";
import { CommandWorkspaceNowPlaying } from "@/components/commandWorkspace/CommandWorkspaceNowPlaying";
import { CommandWorkspaceQueue } from "@/components/commandWorkspace/CommandWorkspaceQueue";
import { CommandWorkspaceRoot } from "@/components/commandWorkspace/CommandWorkspaceRoot";
import { CommandWorkspaceSearch } from "@/components/commandWorkspace/CommandWorkspaceSearch";
import { CommandWorkspaceSettings } from "@/components/commandWorkspace/CommandWorkspaceSettings";
import { CommandWorkspaceTheme } from "@/components/commandWorkspace/CommandWorkspaceTheme";
import { CommandWorkspaceTrackList } from "@/components/commandWorkspace/CommandWorkspaceTrackList";
import { useCommandWorkspacePlayback } from "@/hooks/commandWorkspace/useCommandWorkspacePlayback";
import { useCommandWorkspaceNavigation } from "@/hooks/commandWorkspace/useCommandWorkspaceNavigation";
import { useCommandWorkspaceTrackList } from "@/hooks/commandWorkspace/useCommandWorkspaceTrackList";
import type {
  CommandWorkspaceCommandProps,
  CommandWorkspacePage,
  CommandWorkspaceSearchItem,
} from "@/types/commandWorkspace/model";

export function CommandWorkspaceCommand({
  onClose,
  onLeaveCommand,
  page,
  setPage,
}: CommandWorkspaceCommandProps) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const { appendTracks, insertTracksNext, playTracks } = useCommandWorkspacePlayback();
  const { isLoadingTrackList, openTrackList, setTrackList, trackList } =
    useCommandWorkspaceTrackList();

  const returnToRoot = useCallback(() => {
    setTrackList(null);
    setPage("root");
  }, [setPage, setTrackList]);

  const goBack = useCallback(() => {
    if (page === "root" || page === "folia-subtitles" || page === "folia-add-to-playlist") {
      onClose();
      return;
    }
    if (page === "track-list") {
      setTrackList(null);
      setPage("search");
      return;
    }
    returnToRoot();
  }, [onClose, page, returnToRoot, setPage, setTrackList]);

  useCommandWorkspaceNavigation({
    onBack: goBack,
    onRoot: returnToRoot,
    onToggleHelp: () => setIsHelpOpen((isOpen) => !isOpen),
  });

  const handleOpenTrackList = async (item: CommandWorkspaceSearchItem) => {
    const nextTrackList = await openTrackList(item);
    if (nextTrackList) setPage("track-list");
  };

  if (page === "personal-fm")
    return <CommandWorkspacePersonalFm onBack={returnToRoot} onClose={onClose} />;

  if (page === "folia-subtitles") return <CommandWorkspaceSubtitles onClose={onClose} />;
  if (page === "folia-add-to-playlist") return <CommandWorkspaceAddToPlaylist onClose={onClose} />;

  if (
    page === "folia-settings" ||
    page === "folia-visual-settings" ||
    page === "folia-visualizers" ||
    page === "folia-lyric-controls"
  ) {
    return (
      <CommandWorkspaceFolia
        key={page}
        group={page}
        onNavigate={setPage}
        onBack={returnToRoot}
        onClose={onClose}
      />
    );
  }

  return (
    <>
      {page !== "root" ? (
        <header className="flex items-center gap-3 border-b border-acrylic-border px-5 py-3">
          <button
            type="button"
            autoFocus={page === "dynamic-island"}
            onClick={goBack}
            className="rounded p-1 text-content-muted hover:bg-content/10 hover:text-content"
            aria-label="返回"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm font-semibold text-content">
            {getPageLabel(page, trackList?.title)}
          </span>
          {isLoadingTrackList ? (
            <span className="ml-auto text-xs text-content-muted">正在加载曲目…</span>
          ) : null}
        </header>
      ) : null}
      {page === "root" ? (
        <CommandWorkspaceRoot
          onClose={onClose}
          onLeaveCommand={onLeaveCommand}
          onOpenPage={setPage}
        />
      ) : null}
      {page === "search" ? (
        <CommandWorkspaceSearch onClose={onClose} onOpenTrackList={handleOpenTrackList} />
      ) : null}
      {page === "queue" ? <CommandWorkspaceQueue onClose={onClose} /> : null}
      {page === "now-playing" ? <CommandWorkspaceNowPlaying onClose={onClose} /> : null}
      {page === "dynamic-island" && runtime.capabilities.has("dynamic-island") && (
        <CommandWorkspaceDynamicIsland />
      )}
      {page === "settings" ? (
        <CommandWorkspaceSettings
          onClose={onClose}
          onOpenFolia={setPage}
          onOpenDynamicIsland={() => setPage("dynamic-island")}
        />
      ) : null}
      {page === "theme" ? <CommandWorkspaceTheme onBack={returnToRoot} onClose={onClose} /> : null}
      {page === "track-list" && trackList ? (
        <CommandWorkspaceTrackList
          trackList={trackList}
          onPlay={(index) => void playTracks(trackList.tracks, index)}
          onAppend={(track) => appendTracks([track])}
          onInsertNext={(track) => insertTracksNext([track])}
        />
      ) : null}
      {isHelpOpen ? <CommandWorkspaceHelp page={page} /> : null}
    </>
  );
}

function getPageLabel(page: CommandWorkspacePage, trackListTitle?: string) {
  if (page === "search") return "搜索";
  if (page === "queue") return "播放队列";
  if (page === "now-playing") return "正在播放";
  if (page === "settings") return "设置";
  if (page === "theme") return "外观与主题";
  if (page === "dynamic-island") return "灵动岛设置";
  if (page === "track-list") return trackListTitle ?? "曲目";
  return "命令";
}
