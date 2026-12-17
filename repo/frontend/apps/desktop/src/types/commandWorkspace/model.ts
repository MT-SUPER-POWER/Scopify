import type { FoliaCommandEntry, FoliaCommandGroup } from "@/types/lyrics/folia/commands";
import type { FoliaCommandWorkspaceLaunch } from "@/types/player/foliaControls";
import type { PlayerTrack } from "@/types/player/model";
import type { MusicPlaylist } from "@scopify/music-domain/playlist";
import type { MusicAlbumResult, MusicArtistResult } from "@scopify/music-domain/search";
import type { Category, Podcast, Voice } from "@/types/search/model";
import type { DragEvent, KeyboardEvent, RefObject } from "react";
import type { LucideIcon } from "lucide-react";
import type { ShortcutBinding, ShortcutCommandId } from "@/types/shortcuts/model";
import type { SearchRecentEntry } from "@/types/search/model";
import type { CommandSearchRange } from "@/types/commandWorkspace/search";
import type { TranslationKey } from "@/lib/i18n";

export type CommandWorkspacePage =
  | "root"
  | "search"
  | "queue"
  | "now-playing"
  | "settings"
  | "dynamic-island"
  | "theme"
  | "folia-subtitles"
  | "folia-add-to-playlist"
  | "track-list"
  | FoliaCommandGroup;
export type CommandWorkspaceRootPage = Exclude<
  CommandWorkspacePage,
  "root" | "track-list" | "folia-subtitles" | "folia-add-to-playlist"
>;

export interface FoliaCommandCatalogOptions {
  personalFmModes: boolean;
  nebbiaControls?: boolean;
}

export interface CommandWorkspaceSettingsProps {
  onClose(): void;
  onOpenFolia(group: FoliaCommandGroup): void;
  onOpenDynamicIsland(): void;
}

export interface CommandWorkspaceThemeProps {
  onBack(): void;
  onClose(): void;
}

export interface CommandWorkspaceThemeItem {
  id: string;
  category: "mode" | "preset";
  label: string;
  summary: string;
  keywords: string;
  active: boolean;
  colors?: { top: string; bottom: string };
  icon?: LucideIcon;
  action(): void;
}

export interface CommandWorkspaceSettingsItem {
  action(): void;
  icon: LucideIcon;
  id: string;
  label: string;
  shortcutId?: ShortcutCommandId;
  summary: string;
  keywords?: string;
  active?: boolean;
}

export interface UseCommandWorkspaceNavigationOptions {
  onBack(): void;
  onRoot(): void;
  onToggleHelp(): void;
}

export interface CommandWorkspaceRootProps {
  onClose(): void;
  onLeaveCommand(): void;
  onOpenPage(page: CommandWorkspaceRootPage): void;
}

export interface CommandWorkspaceRootItem {
  action?(): void;
  active?: boolean;
  binding?: ShortcutBinding | null;
  href?: string;
  icon?: LucideIcon;
  id: string;
  keywords?: string;
  label: string;
  /** label 中命中查询的片段，用于高亮。 */
  labelRanges?: readonly CommandSearchRange[];
  page?: CommandWorkspaceRootPage;
  path?: string;
  summary: string;
  type: "shortcut" | "workspace" | "folia" | "action" | "navigation";
  foliaEntry?: FoliaCommandEntry;
}

export interface CommandWorkspaceNavigationTarget {
  id: `go:${string}`;
  href: string;
  icon: LucideIcon;
  keywords: string;
  label?: string;
  labelKey?: TranslationKey;
  path?: string;
  summary: string;
}

export interface CommandWorkspaceHighlightProps {
  ranges?: readonly CommandSearchRange[];
  text: string;
}

export interface CommandWorkspaceRootListProps {
  items: CommandWorkspaceRootItem[];
  onSelect(item: CommandWorkspaceRootItem, index: number): void;
  selectedIndex: number;
}

export interface CommandWorkspaceCommandProps {
  onClose(): void;
  onLeaveCommand(): void;
  page: CommandWorkspacePage;
  setPage(page: CommandWorkspacePage): void;
}

export interface CommandWorkspaceDirectSearchProps {
  initialQuery: string;
  onClose(): void;
  onEnterCommand(): void;
}

export interface CommandWorkspaceDirectSearchResultsProps {
  isLoading: boolean;
  onClearRecent(): void;
  onRemoveRecent(item: SearchRecentEntry): void;
  onSubmit(candidate: SearchRecentEntry | string): void;
  query: string;
  recent: SearchRecentEntry[];
  selectedIndex: number;
  suggestions: CommandWorkspaceSearchSuggestion[];
}

export interface CommandWorkspaceFilterPickerProps {
  filters: CommandWorkspaceSearchFilter[];
  onChoose(filter: CommandWorkspaceSearchFilter): void;
  selectedIndex: number;
}

export interface CommandWorkspaceHelpProps {
  page: CommandWorkspacePage;
}

export type CommandWorkspaceIconProps = Pick<CommandWorkspaceRootItem, "id" | "icon">;

export interface CommandWorkspaceQueryInputProps {
  autoFocus?: boolean;
  filter: CommandWorkspaceSearchFilter | null;
  inputRef?: RefObject<HTMLInputElement | null>;
  onFilterChange(filter: CommandWorkspaceSearchFilter | null): void;
  onKeyDown?(event: KeyboardEvent<HTMLInputElement>): void;
  onQueryChange(query: string): void;
  placeholder: string;
  query: string;
}

export interface CommandWorkspaceRecentSearchRowProps {
  item: SearchRecentEntry;
  onRemove(item: SearchRecentEntry): void;
  onSubmit(item: SearchRecentEntry): void;
  selected: boolean;
}

export interface CommandWorkspaceRootInputProps {
  inputRef: RefObject<HTMLInputElement | null>;
  onChange(query: string): void;
  onKeyDown(event: KeyboardEvent<HTMLInputElement>): void;
  query: string;
}

export interface CommandWorkspaceModalProps {
  isOpen: boolean;
  onClose(): void;
}

export interface CommandWorkspaceSessionProps {
  initialQuery: string;
  launch: FoliaCommandWorkspaceLaunch | null;
  onClose(): void;
}

export interface CommandWorkspaceQueueProps {
  onClose?(): void;
}

export interface CommandWorkspaceQueueDropTarget {
  index: number;
  placement: "after" | "before";
}

export interface CommandWorkspaceQueueItemProps {
  index: number;
  isCurrent: boolean;
  isCurrentPlaying: boolean;
  isDragging: boolean;
  isTargetAfter: boolean;
  isTargetBefore: boolean;
  onDragEnd(): void;
  onDragOver(event: DragEvent<HTMLDivElement>, index: number): void;
  onDragStart(event: DragEvent<HTMLDivElement>, index: number): void;
  onDrop(event: DragEvent<HTMLDivElement>, index: number): void;
  onNavigateAlbum(albumId: string): void;
  onNavigateArtist(artistId: string): void;
  onPlay(index: number): void;
  onRemove(index: number): void;
  track: PlayerTrack;
}

export interface CommandWorkspaceQueueItemMenuProps {
  index: number;
  onNavigateAlbum(albumId: string): void;
  onNavigateArtist(artistId: string): void;
  onRemove(index: number): void;
  track: PlayerTrack;
}

export interface CommandWorkspaceQueueItemMetadataProps {
  index: number;
  isCurrent: boolean;
  onNavigateAlbum(albumId: string): void;
  onNavigateArtist(artistId: string): void;
  onPlay(index: number): void;
  track: PlayerTrack;
}

export interface CommandWorkspaceSearchProps {
  onClose(): void;
  onOpenTrackList(item: CommandWorkspaceSearchItem): void;
}

export interface CommandWorkspaceSearchResultListProps {
  items: CommandWorkspaceSearchItem[];
  onAppend(item: CommandWorkspaceSearchItem): void;
  onInsertNext(item: CommandWorkspaceSearchItem): void;
  onSelect(item: CommandWorkspaceSearchItem): void;
  selectedIndex: number;
}

export interface CommandWorkspaceTrackListProps {
  onAppend(track: PlayerTrack): void;
  onInsertNext(track: PlayerTrack): void;
  onPlay(index: number): void;
  trackList: CommandWorkspaceTrackList;
}

export interface CommandWorkspaceNowPlayingProps {
  onClose?(): void;
}

export type CommandWorkspaceFilterId =
  "song" | "artist" | "album" | "playlist" | "podcast" | "episode" | "lyric" | "sheet" | "mv";

export interface CommandWorkspaceSearchFilter {
  category: Exclude<Category, "All">;
  id: CommandWorkspaceFilterId;
  label: string;
  token: `@${CommandWorkspaceFilterId}`;
}

export type CommandWorkspaceSearchItem =
  | { entity: MusicAlbumResult; kind: "album" }
  | { entity: MusicArtistResult; kind: "artist" }
  | { entity: MusicPlaylist; kind: "playlist" }
  | { entity: Podcast; kind: "podcast" }
  | { entity: PlayerTrack; kind: "song" }
  | { entity: Voice; kind: "voice" };

export interface CommandWorkspaceTrackList {
  description?: string;
  title: string;
  tracks: PlayerTrack[];
}

export interface CommandWorkspaceSearchSuggestion {
  keyword: string;
}
