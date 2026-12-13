import { createFileRoute } from "@tanstack/react-router";

import { useMemo } from "react";
import { PlaylistContent } from "@/components/Playlist/PlaylistContent";
import { CollectionToggleButton } from "@/components/shared/CollectionToggleButton";
import { useRadioData } from "@/hooks/radio/useRadioData";
import { useRadioFavorite } from "@/hooks/radio/useRadioFavorite";
import { toNeteaseTrackList } from "@/lib/providers/netease/adapters/track";
import { useTranslation } from "react-i18next";

import { RadioTracklistTable } from "./-components/RadioTracklistTable";

function RadioPage() {
  const { t } = useTranslation();
  const radio = useRadioData();
  const { isFavorited, isFavoriting, toggleFavorite } = useRadioFavorite(radio.isSubscribed);
  const radioId = radio.radioId;
  const tracks = useMemo(() => toNeteaseTrackList(radio.tracks), [radio.tracks]);

  if (!radioId) return <div className="p-8 text-content">{t("playlist.page.invalidUrl")}</div>;

  return (
    <PlaylistContent
      actionSlot={
        <CollectionToggleButton
          isCollected={isFavorited}
          isLoading={radio.isSubscriptionLoading || isFavoriting}
          onToggle={() => void toggleFavorite(radioId)}
          subscribeLabel={t("library.podcasts.action.favorite")}
          unsubscribeLabel={t("library.podcasts.action.unfavorite")}
        />
      }
      contentSlot={({ searchQuery }) => (
        <RadioTracklistTable
          programs={radio.programs}
          radioId={radioId}
          searchQuery={searchQuery}
          tracks={radio.tracks}
        />
      )}
      commentResourceId={radioId}
      commentResourceKind="voice-list"
      dailyDate={null}
      isDailyRecommend={false}
      isLoading={radio.isLoading}
      playlistId={null}
      playlistInfo={radio.playlistInfo}
      playSourceId={`radio:${radioId}`}
      readonly
      refetchTracks={radio.refetchTracks}
      themeColor={radio.themeColor}
      tracks={tracks}
    />
  );
}

export const Route = createFileRoute("/_dashboard/radio/")({
  component: RadioPage,
});
