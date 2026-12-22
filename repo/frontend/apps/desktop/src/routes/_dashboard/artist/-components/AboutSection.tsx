import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ArtistAboutModal } from "@/components/artist/ArtistAboutModal";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { formatNumber } from "@/lib/utils";
import type { ArtistInfo } from "@/types/artist/model";

interface Props {
  artist: ArtistInfo;
}

export function AboutSection({ artist }: Props) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div className="w-full">
        <h2 className="mb-4 text-2xl font-bold">{t("artist.about.title")}</h2>
        <div
          onClick={() => setIsOpen(true)}
          className="group relative cursor-pointer overflow-hidden rounded-xl bg-content/5 transition-colors hover:bg-content/10"
        >
          <div
            className="h-64 w-full bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
            style={{ backgroundImage: `url(${getSizedImageUrl(artist.avatar, 800)})` }}
          />
          <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-overlay via-overlay/50 to-transparent p-5">
            {artist.listeners !== null && (
              <p className="mb-2 font-bold text-overlay-foreground">
                {t("artist.about.monthlyListeners", {
                  count: artist.listeners,
                  replace: { count: formatNumber(artist.listeners) },
                })}
              </p>
            )}
            <p className="line-clamp-3 text-sm leading-relaxed text-overlay-foreground/80">
              {artist.bio}
            </p>
          </div>
        </div>
      </div>

      <ArtistAboutModal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        name={artist.name}
        avatarUrl={artist.avatar}
        headerImageUrl={artist.headerImageUrl}
        bio={artist.bio}
        isVerified={artist.isVerified}
        listeners={artist.listeners}
      />
    </>
  );
}
