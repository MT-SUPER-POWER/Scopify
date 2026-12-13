import Image from "@/components/shared/AppImage";
import { useState } from "react";

import { AlbumDescriptionDialog } from "./AlbumDescriptionDialog";
import { ArtistInlineLinks } from "@/components/shared/ArtistInlineLinks";
import { ResponsiveHeaderTitle } from "@/components/shared/ResponsiveHeaderTitle";

import { useTranslation } from "react-i18next";

import type { AlbumHeaderProps } from "@/types/album/components";

export function AlbumHeader({ info }: AlbumHeaderProps) {
  const { t } = useTranslation();
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false);

  return (
    <div className="relative z-10 flex flex-col items-start gap-7 px-6 pt-8 pb-7 md:flex-row md:items-end md:gap-8 md:px-8 lg:px-10 xl:px-12">
      <div className="hover:scale-1.02 size-48 shrink-0 overflow-hidden rounded-md bg-surface-elevated shadow-floating transition-transform duration-300 lg:size-56">
        <Image
          width={400}
          height={400}
          src={info.cover || ""}
          alt={info.title}
          className="size-full object-cover"
        />
      </div>

      <div className="[container-type:inline-size] grid h-48 w-full min-w-0 grid-rows-[1.5rem_4rem_3.5rem_1.75rem] content-end gap-y-1.5 overflow-hidden text-content md:flex-1 lg:h-56 lg:grid-rows-[1.5rem_5rem_3.5rem_1.75rem]">
        {/* Top: Album Type Badges */}
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <span className="max-w-[45%] truncate rounded-sm bg-content/10 px-3 py-1 text-xs font-semibold tracking-wider uppercase">
            {info.type || t("album.meta.type")}
          </span>
          {info.subType && (
            <span className="max-w-[45%] truncate rounded-full bg-content/10 px-3 py-1 text-[12px] font-medium">
              {info.subType}
            </span>
          )}
        </div>

        {/* Album Title */}
        <div className="flex min-w-0 items-center overflow-hidden">
          <ResponsiveHeaderTitle title={info.title} />
        </div>

        {/* Description */}
        {info.description && (
          <button
            type="button"
            aria-expanded={isDescriptionOpen}
            aria-haspopup="dialog"
            onClick={() => setIsDescriptionOpen(true)}
            className="group -ml-2 flex h-full max-w-2xl min-w-0 cursor-pointer flex-col justify-center overflow-hidden rounded-lg px-2 text-left transition-colors hover:bg-content/5 focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:outline-none"
          >
            <span className="line-clamp-2 text-xs leading-[18px] font-normal text-content/70 transition-colors group-hover:text-content/85 lg:text-sm">
              {info.description}
            </span>
          </button>
        )}
        {!info.description && <div aria-hidden />}

        {/* Bottom: Artist & Metadata line */}
        <div className="flex min-w-0 flex-nowrap items-center gap-2.5 overflow-hidden text-xs whitespace-nowrap text-content/80 lg:text-sm">
          <div className="mr-1 flex max-w-[65%] min-w-0 items-center gap-2 text-content">
            {info.artistAvatar ? (
              <Image
                width={28}
                height={28}
                src={info.artistAvatar}
                alt=""
                className="size-7 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-content/20 text-xs font-bold"
              >
                {info.artists[0]?.name.charAt(0) || "A"}
              </div>
            )}
            <ArtistInlineLinks
              artists={info.artists}
              className="scrollbar-none min-w-0 overflow-x-auto text-[15px] font-bold"
            />
          </div>
          <span className="hidden shrink-0 opacity-60 sm:inline">•</span>
          <span className="shrink-0">{info.releaseYear}</span>
          <span className="shrink-0 opacity-60">•</span>
          <span className="shrink-0 font-medium text-content">
            {t("album.totalSongs", { count: info.totalSongs })}
          </span>
        </div>
      </div>

      {info.description && (
        <AlbumDescriptionDialog
          info={info}
          open={isDescriptionOpen}
          onOpenChange={setIsDescriptionOpen}
        />
      )}
    </div>
  );
}
