import { useTranslation } from "react-i18next";

import Image from "@/components/shared/AppImage";
import { ArtistInlineLinks } from "@/components/shared/ArtistInlineLinks";
import { MediaHeader } from "@/components/shared/MediaHeader";
import type { AlbumHeaderProps } from "@/types/album/components";
import { AlbumDescriptionDialog } from "./AlbumDescriptionDialog";

export function AlbumHeader({ info, themeColor }: AlbumHeaderProps) {
  const { t } = useTranslation();

  return (
    <MediaHeader
      title={info.title}
      label={info.type || t("album.meta.type")}
      tags={info.subType ? [info.subType] : undefined}
      cover={info.cover}
      themeColor={themeColor}
      description={info.description}
      renderDialog={(open, onOpenChange) => (
        <AlbumDescriptionDialog info={info} open={open} onOpenChange={onOpenChange} />
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5 text-content">
        {info.artistAvatar ? (
          <Image
            width={24}
            height={24}
            src={info.artistAvatar}
            alt=""
            className="size-6 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-content/20 text-xs font-bold"
          >
            {info.artists[0]?.name.charAt(0) || "A"}
          </div>
        )}
        <ArtistInlineLinks
          artists={info.artists}
          className="scrollbar-none min-w-0 overflow-x-auto font-bold whitespace-nowrap"
        />
      </div>
      <span>{info.releaseYear}</span>
      <span>{t("album.totalSongs", { count: info.totalSongs })}</span>
    </MediaHeader>
  );
}
