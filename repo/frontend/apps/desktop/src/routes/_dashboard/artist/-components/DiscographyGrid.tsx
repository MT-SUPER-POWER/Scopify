import { Loader2, Play } from "lucide-react";
import Image from "@/components/shared/AppImage";
import { useTranslation } from "react-i18next";

import { musicResourceKey } from "@scopify/music-domain/identity";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import type { DiscographyAlbum } from "@/types/artist/model";

interface Props {
  albums: DiscographyAlbum[];
  loadingAlbumKey: string | null;
  onPlayAlbum: (album: DiscographyAlbum, e: React.MouseEvent) => void;
  onClickAlbum: (id: string) => void;
}

export function DiscographyGrid({ albums, loadingAlbumKey, onPlayAlbum, onClickAlbum }: Props) {
  const { t } = useTranslation();

  return (
    <div className="my-12 px-6 md:px-8">
      <h2 className="mb-4 text-2xl font-bold">{t("artist.discography.title")}</h2>
      {albums.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 md:gap-6 lg:grid-cols-5">
          {albums.map((album) => (
            <div
              key={musicResourceKey(album.ref)}
              className="group acrylic-hover-card cursor-pointer rounded-lg bg-surface-elevated p-4 transition-colors hover:bg-surface-overlay [[data-acrylic-shell=true]_&]:rounded-xl [[data-acrylic-shell=true]_&]:bg-transparent [[data-acrylic-shell=true]_&]:transition-all [[data-acrylic-shell=true]_&]:duration-200"
              onClick={() => onClickAlbum(album.ref.id)}
            >
              <div className="relative mb-4 pb-[100%]">
                {album.coverUrl ? (
                  <Image
                    src={getSizedImageUrl(album.coverUrl, 300)}
                    alt={album.title}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
                    className="rounded-md object-cover shadow-panel [[data-acrylic-shell=true]_&]:shadow-none"
                  />
                ) : (
                  <div className="absolute inset-0 rounded-md bg-surface-overlay shadow-panel [[data-acrylic-shell=true]_&]:bg-content/6 [[data-acrylic-shell=true]_&]:shadow-none" />
                )}
                <button
                  type="button"
                  onClick={(e) => onPlayAlbum(album, e)}
                  className="absolute right-2 bottom-2 flex size-12 translate-y-2 items-center justify-center rounded-full bg-brand text-brand-foreground opacity-0 shadow-brand transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105 hover:bg-brand-hover"
                >
                  {loadingAlbumKey === musicResourceKey(album.ref) ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <Play className="ml-1 size-5 fill-current" />
                  )}
                </button>
              </div>
              <h3 className="mb-1 truncate font-bold text-content" title={album.title}>
                {album.title}
              </h3>
              <p className="text-sm text-content-muted capitalize">
                {[album.releaseYear, album.type].filter((part) => part !== null).join(" • ")}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-sm text-content-subtle">{t("artist.discography.noAlbums")}</div>
      )}
    </div>
  );
}
