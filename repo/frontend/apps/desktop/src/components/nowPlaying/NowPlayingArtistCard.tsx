import Image from "@/components/shared/AppImage";
import Link from "@/components/shared/AppLink";
import { NowPlayingFollowButton } from "./NowPlayingFollowButton";
import { useProviderCapability } from "@/hooks/provider/useActiveProvider";
import { useArtistFollow } from "@/hooks/artist/useArtistFollow";
import { useArtistDetailQuery } from "@/hooks/artist/useArtistQueries";
import { getSizedImageUrl } from "@/lib/music/imageUrl";
import { useTranslation } from "react-i18next";

import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";

/** 「关于艺人」：以主艺人大图开头、标题叠在图上，下方是粉丝数、关注按钮与简介摘要。 */
export function NowPlayingArtistCard({
  artist: credited,
}: {
  artist: { id: string; name: string };
}) {
  const { t } = useTranslation();
  const artistId = credited.id;
  const canFollow = useProviderCapability("artist.follow");
  const detailQuery = useArtistDetailQuery(artistId || null);
  const follow = useArtistFollow(artistId);

  // 声音、本地或云盘歌曲可能没有有效的艺人 id
  if (!artistId) return null;

  const artist = detailQuery.data;
  const imageUrl = artist?.coverUrl || artist?.avatarUrl;
  const href = `/artist?id=${artistId}`;

  return (
    <section className="overflow-hidden rounded-lg border border-border/60 bg-surface-elevated/65 pb-4 dark:border-transparent dark:bg-surface-raised [[data-acrylic-shell=true]_&]:rounded-xl [[data-acrylic-shell=true]_&]:border-transparent [[data-acrylic-shell=true]_&]:bg-content/[0.035]">
      <Link
        href={href}
        className="group relative block aspect-[4/3] overflow-hidden bg-surface-elevated [[data-acrylic-shell=true]_&]:bg-content/6"
      >
        {imageUrl ? (
          <Image
            fill
            sizes="480px"
            src={getSizedImageUrl(imageUrl, 640)}
            alt={artist?.name ?? ""}
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          detailQuery.isLoading && <Skeleton className="size-full bg-skeleton" />
        )}
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-16 bg-linear-to-b from-black/55 to-transparent"
        />
        <h3 className="absolute top-4 left-4 text-sm font-bold text-white">
          {t("nowPlaying.aboutArtist")}
        </h3>
      </Link>

      <div className="mt-4 flex items-start justify-between gap-3 px-4">
        <div className="min-w-0">
          <Link
            href={href}
            className="block truncate text-base font-bold text-content hover:underline"
          >
            {artist?.name ?? credited.name}
          </Link>
          {follow.fansCount !== undefined && (
            <p className="mt-0.5 text-sm text-content-muted">
              {t("nowPlaying.fans", {
                count: follow.fansCount,
                replace: { count: follow.fansCount.toLocaleString() },
              })}
            </p>
          )}
        </div>
        {canFollow && <NowPlayingFollowButton follow={follow} />}
      </div>

      {artist?.description && (
        <p className="mt-3 line-clamp-3 px-4 text-sm leading-6 text-content-muted">
          {artist.description}
        </p>
      )}
    </section>
  );
}
