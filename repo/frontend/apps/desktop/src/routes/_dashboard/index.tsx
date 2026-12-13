import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { HomePageSkeleton } from "@/components/home/HomePageSkeleton";
import { CapabilityGate } from "@/components/provider/CapabilityGate";
import { AppBackground } from "@/components/shared/AppBackground";
import { useRouteRestorationPlaceholder } from "@/components/shared/NavigationScrollProvider";
import { HomeProvider } from "./-home/HomeProvider";
import HomeArtistsSlot from "./-home/artists/Slot";
import HomeBannersSlot from "./-home/banners/Slot";
import HomeFeedLoading from "./-home/feed/Loading";
import HomeFeedSlot from "./-home/feed/Slot";
import HomeGreetingLoading from "./-home/greeting/Loading";
import HomeGreetingSlot from "./-home/greeting/Slot";
import HomePlaylistsSlot from "./-home/playlists/Slot";
import HomeReleasesSlot from "./-home/releases/Slot";
import HomeToplistsLoading from "./-home/toplists/Loading";
import HomeToplistsSlot from "./-home/toplists/Slot";
import HomeVoicesLoading from "./-home/voices/Loading";
import HomeVoicesSlot from "./-home/voices/Slot";

/**
 * 首页：外壳与间距在这里，各栏目是独立的 slot，按顺序摆放，各自失败、各自重试。
 * 平台自带的首页推荐（recommend.feed）接在问候与个性化歌单之后，是该平台独有的栏目。
 * 平台没有的栏目由 CapabilityGate 挡住：不渲染，也不发请求。playlists 与 releases 内含多个栏目，
 * 在各自 slot 里按能力再分。
 */
function HomePage() {
  useRouteRestorationPlaceholder(HomePageSkeleton);
  return (
    <HomeProvider>
      <div className="relative min-h-screen bg-surface-raised pb-24 font-sans">
        <AppBackground />
        <div className="relative z-10 mx-auto w-full max-w-400 space-y-7 px-4 py-6 sm:px-6">
          <CapabilityGate requires="recommend.playlists">
            <Suspense fallback={<HomeGreetingLoading />}>
              <HomeGreetingSlot />
            </Suspense>
          </CapabilityGate>
          <Suspense fallback={null}>
            <HomePlaylistsSlot />
          </Suspense>
          <CapabilityGate requires="recommend.feed">
            <Suspense fallback={<HomeFeedLoading />}>
              <HomeFeedSlot />
            </Suspense>
          </CapabilityGate>
          <CapabilityGate requires="recommend.artists">
            <Suspense fallback={null}>
              <HomeArtistsSlot />
            </Suspense>
          </CapabilityGate>
          <Suspense fallback={null}>
            <HomeReleasesSlot />
          </Suspense>
          <CapabilityGate requires="podcast">
            <Suspense fallback={<HomeVoicesLoading />}>
              <HomeVoicesSlot />
            </Suspense>
          </CapabilityGate>
          <CapabilityGate requires="home.banners">
            <Suspense fallback={null}>
              <HomeBannersSlot />
            </Suspense>
          </CapabilityGate>
          <CapabilityGate requires="recommend.toplists">
            <Suspense fallback={<HomeToplistsLoading />}>
              <HomeToplistsSlot />
            </Suspense>
          </CapabilityGate>
        </div>
      </div>
    </HomeProvider>
  );
}

export const Route = createFileRoute("/_dashboard/")({
  component: HomePage,
});
