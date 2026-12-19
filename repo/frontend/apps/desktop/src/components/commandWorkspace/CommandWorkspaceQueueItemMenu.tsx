import { Disc, MoreHorizontal, Trash2, User } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getLinkableAlbumId, toArtistLinks } from "@/lib/player/trackDisplay";
import type { CommandWorkspaceQueueItemMenuProps } from "@/types/commandWorkspace/model";

export function CommandWorkspaceQueueItemMenu({
  index,
  onNavigateAlbum,
  onNavigateArtist,
  onRemove,
  track,
}: CommandWorkspaceQueueItemMenuProps) {
  const albumId = getLinkableAlbumId(track);
  const artistId = toArtistLinks(track)[0]?.id;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className="flex size-7 items-center justify-center rounded-md text-content-muted opacity-0 transition-all group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-content/10 hover:text-content data-[state=open]:bg-content/10 data-[state=open]:text-content data-[state=open]:opacity-100"
          title="更多选项"
          aria-label={`更多选项: ${track.title}`}
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-36 rounded-xl border-acrylic-border bg-acrylic text-acrylic-foreground shadow-acrylic-subtle backdrop-blur-[40px] backdrop-saturate-[1.3]"
      >
        <DropdownMenuItem onClick={() => onRemove(index)} variant="destructive">
          <Trash2 className="size-4" />
          <span>从队列移除</span>
        </DropdownMenuItem>
        {albumId ? (
          <DropdownMenuItem onClick={() => onNavigateAlbum(albumId)}>
            <Disc className="size-4" />
            <span>查看专辑</span>
          </DropdownMenuItem>
        ) : null}
        {artistId ? (
          <DropdownMenuItem onClick={() => onNavigateArtist(String(artistId))}>
            <User className="size-4" />
            <span>查看歌手</span>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
