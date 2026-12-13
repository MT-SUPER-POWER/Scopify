import Link from "@/components/shared/AppLink";
import { useSocialPlaylists } from "@/hooks/social/useSocialQueries";
import { profileHref, uniqueById } from "@/lib/social/normalize";
import { useTranslation } from "react-i18next";

import { SocialState } from "@/components/social/SocialPrimitives";
import type { ProfilePlaylistShelvesProps } from "@/types/social/components";
import { ProfilePlaylistTile } from "./ProfilePlaylistTile";
import {
  profileSectionClass,
  profileSectionTitleClass,
  profileShelfClass,
  socialTextButtonClass,
} from "@/components/social/socialClasses";

const SHELF_SIZE = 6;

export function ProfilePlaylistShelves({ uid }: ProfilePlaylistShelvesProps) {
  const { t } = useTranslation();
  const query = useSocialPlaylists(uid);
  const items = uniqueById(query.data?.pages.flatMap((page) => page.items) ?? []);
  const shelves = [
    { key: "created", title: t("social.created"), items: items.filter((i) => i.creator === uid) },
    { key: "saved", title: t("social.saved"), items: items.filter((i) => i.creator !== uid) },
  ].filter((shelf) => shelf.items.length);
  return (
    <SocialState
      loading={query.isPending}
      error={query.isError && !items.length}
      empty={!items.length ? t("social.emptyPlaylists") : undefined}
      onRetry={() => void query.refetch()}
    >
      {shelves.map((shelf) => (
        <section key={shelf.key} className={profileSectionClass}>
          <div className={profileSectionTitleClass}>
            <h2>{shelf.title}</h2>
            <Link
              href={profileHref(uid) + "&tab=playlists"}
              scroll={false}
              className={socialTextButtonClass}
            >
              {t("social.all")}
            </Link>
          </div>
          <div className={profileShelfClass}>
            {shelf.items.slice(0, SHELF_SIZE).map((item) => (
              <ProfilePlaylistTile key={item.id} item={item} caption={shelf.title} />
            ))}
          </div>
        </section>
      ))}
    </SocialState>
  );
}
