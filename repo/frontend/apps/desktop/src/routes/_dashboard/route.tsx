import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import dynamic from "@/lib/dynamic";
import { AnimatePresence } from "framer-motion";
import { usePathname } from "@/lib/router/navigation";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { useDefaultLayout, usePanelRef } from "react-resizable-panels";
import { DashboardAmbientBackdrop } from "./-components/DashboardAmbientBackdrop";
import Header from "@/components/Header";
import { PlayerBar } from "@/components/PlayBar";
import { Sidebar } from "@/components/Sidebar";
import { CommandWorkspaceModal } from "@/components/commandWorkspace/CommandWorkspaceModal";
import { AudioRecognitionDialog } from "@/components/audioRecognition/AudioRecognitionDialog";
import { CenterLyricsView } from "@/components/lyrics/surfaces/CenterLyricsView";
import { FoliaSettingsMount } from "@/components/lyrics/visualSettings/FoliaSettingsMount";
import { FoliaVisualizerPrewarm } from "@/components/lyrics/stage/FoliaVisualizerPrewarm";
import { LyricStageMount, preloadLyricStage } from "@/components/lyrics/stage/LyricStageMount";
import { NowPlayingCollapsedRail } from "@/components/nowPlaying/NowPlayingCollapsedRail";
import { BackendUnavailableTakeover } from "@/components/network/BackendUnavailableTakeover";
import { ConnectionBanner } from "@/components/network/ConnectionBanner";
import { NowPlayingPanel } from "@/components/nowPlaying/NowPlayingPanel";
import { NotificationRuntime } from "@/components/notifications/NotificationRuntime";
import { PlaybackMediaRuntimeProvider } from "@/components/player/PlaybackMediaRuntimeProvider";
import { RouteCapabilityGate } from "@/components/provider/RouteCapabilityGate";
import { PlayerCommandHandler } from "@/components/player/PlayerCommandHandler";
import { KeyboardShortcutHelp } from "@/components/shortcuts/KeyboardShortcutHelp";
import { NavigationScrollProvider } from "@/components/shared/NavigationScrollProvider";
import { RouteScrollSurface } from "@/components/shared/RouteScrollSurface";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { ScratchpadSaveToPlaylistDialog } from "@/components/scratchpad/ScratchpadSaveToPlaylistDialog";
import { WhatsNewModal } from "@/components/updates/WhatsNewModal";
import {
  DASHBOARD_LAYOUT_GROUP_ID,
  DASHBOARD_PANEL_IDS,
  NOW_PLAYING_PANEL_DEFAULT_SIZE_PERCENT,
  NOW_PLAYING_PANEL_MAX_WIDTH,
  NOW_PLAYING_PANEL_MIN_WIDTH,
  NOW_PLAYING_PANEL_RAIL_WIDTH,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_DEFAULT_SIZE_PERCENT,
  SIDEBAR_MIN_SIZE_PERCENT,
} from "@/constants/layout";
import { useBackendTakeover, useQueryRecoveryRuntime } from "@/hooks/core/useQueryRecovery";
import { useDesktopPlaybackWallpaperPresentation } from "@/hooks/desktopWallpaper/useDesktopPlaybackWallpaperPresentation";
import { useAnimatedPanelCollapse } from "@/hooks/ui/useAnimatedPanelCollapse";
import { useDashboardEffects } from "@/hooks/ui/useDashboardEffects";
import { useNowPlayingPanelVisibility } from "@/hooks/ui/useNowPlayingPanelVisibility";
import { cn } from "@/lib/utils";
import { selectIsAcrylicActive, useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useQueueRadioWall } from "@/store/module/lattice";
import { useScratchpadStore } from "@/store/module/scratchpad";
import { useUiStore } from "@/store/module/ui";

const PlaybackQueueWall = dynamic(() => import("@/components/Playlist/lattice/PlaybackQueueWall"));
const ScratchpadWorkspace = dynamic(() => import("@/components/scratchpad/ScratchpadWorkspace"));

const RESIZE_HANDLE_CLASS = cn(
  "relative flex w-2 items-center justify-center bg-transparent transition-colors",
  "focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-none",
  "after:absolute after:inset-y-2 after:w-px after:rounded-full after:bg-transparent after:transition-colors",
  "hover:after:bg-content/15 data-[resize-handle-state=drag]:after:bg-content/30",
);

/** 主界面外壳：顶栏、侧栏、内容区、正在播放栏、播放栏。 */
function DashboardLayout() {
  return (
    <NavigationScrollProvider>
      {/* 播放运行时挂在壁纸与常规界面共同的父级，切换音乐桌面时不会卸载并重新起播 */}
      <PlaybackMediaRuntimeProvider>
        <DashboardShell>
          <DashboardRouteContent />
        </DashboardShell>
      </PlaybackMediaRuntimeProvider>
    </NavigationScrollProvider>
  );
}

function DashboardShell({ children }: { children: ReactNode }) {
  useDashboardEffects();
  useQueryRecoveryRuntime();

  const sidebarPanelRef = usePanelRef();
  const sidebarPanelElementRef = useRef<HTMLDivElement>(null);
  const nowPlayingPanelRef = usePanelRef();
  const nowPlayingPanelElementRef = useRef<HTMLDivElement>(null);
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const isCollapsed = useUiStore((s) => s.isCollapsed);
  const acrylicEnabled = useAcrylicUiStore(selectIsAcrylicActive);
  const panelOpacity = useAcrylicUiStore((s) => s.panelOpacity);
  const glassBlur = useAcrylicUiStore((s) => s.glassBlur);
  const setIsCollapsed = useUiStore((s) => s.setIsCollapsed);
  const isPlayerBarHidden = useUiStore((s) => s.isPlayerBarHidden);
  const isSearchOpen = useUiStore((s) => s.isSearchOpen);
  const isAudioRecognitionOpen = useUiStore((s) => s.isAudioRecognitionOpen);
  const isQueueWallOpen = useQueueRadioWall((state) => state.open);
  const isScratchpadWorkspaceOpen = useScratchpadStore((state) => state.workspaceOpen);
  const setIsSearchOpen = useUiStore((s) => s.setIsSearchOpen);
  const setIsAudioRecognitionOpen = useUiStore((s) => s.setIsAudioRecognitionOpen);
  const setIsNowPlayingPanelOpen = useUiStore((s) => s.setIsNowPlayingPanelOpen);

  const nowPlayingPanel = useNowPlayingPanelVisibility();
  const panelIds = nowPlayingPanel.canShow
    ? [DASHBOARD_PANEL_IDS.sidebar, DASHBOARD_PANEL_IDS.main, DASHBOARD_PANEL_IDS.nowPlaying]
    : [DASHBOARD_PANEL_IDS.sidebar, DASHBOARD_PANEL_IDS.main];
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: DASHBOARD_LAYOUT_GROUP_ID,
    panelIds,
    storage: window.localStorage,
  });

  // 侧栏与右栏折叠成窄条而非卸载，开关时一起滑动
  useAnimatedPanelCollapse({
    panelRef: sidebarPanelRef,
    elementRef: sidebarPanelElementRef,
    collapsed: isCollapsed,
    enabled: isMounted,
    minExpandedPercent: SIDEBAR_MIN_SIZE_PERCENT,
    defaultExpandedSize: `${SIDEBAR_DEFAULT_SIZE_PERCENT}%`,
  });
  useAnimatedPanelCollapse({
    panelRef: nowPlayingPanelRef,
    elementRef: nowPlayingPanelElementRef,
    collapsed: !nowPlayingPanel.isOpen,
    enabled: isMounted && nowPlayingPanel.canShow,
    minExpandedWidth: NOW_PLAYING_PANEL_MIN_WIDTH,
    defaultExpandedSize: `${NOW_PLAYING_PANEL_DEFAULT_SIZE_PERCENT}%`,
  });

  const wallpaper = useDesktopPlaybackWallpaperPresentation();
  const wallpaperPreferred = wallpaper.model?.preferences.enabled ?? false;
  useEffect(() => {
    if (wallpaperPreferred) void preloadLyricStage();
  }, [wallpaperPreferred]);
  // 壁纸形态下常规界面只隐藏不卸载，退出壁纸时整棵树原样恢复，歌词舞台也沿用同一份画布
  const wallpaperModel = wallpaper.active && wallpaper.model ? wallpaper.model : null;
  const isWallpaper = wallpaperModel !== null;
  useEffect(() => {
    if (!isWallpaper) return;
    document.documentElement.dataset.desktopPlaybackWallpaper = "";
    return () => {
      delete document.documentElement.dataset.desktopPlaybackWallpaper;
    };
  }, [isWallpaper]);

  const main = (
    <>
      <PlayerCommandHandler />
      <NotificationRuntime />
      {/* Outside every request boundary: an unsupported page is a product state, not a failure. */}
      <RouteCapabilityGate>{children}</RouteCapabilityGate>
    </>
  );

  return (
    <div
      data-startup-ready=""
      data-acrylic-shell={acrylicEnabled ? "true" : undefined}
      style={
        acrylicEnabled
          ? ({
              "--scopify-shell-panel-alpha": `${panelOpacity / 100}`,
              "--scopify-shell-panel-blur": `${glassBlur}px`,
            } as CSSProperties)
          : undefined
      }
      className={cn(
        "flex h-screen flex-1 flex-col gap-2 overflow-hidden p-2 font-sans text-content",
        isWallpaper
          ? "bg-transparent"
          : acrylicEnabled
            ? "relative isolate bg-transparent"
            : "bg-surface-elevated dark:bg-surface",
      )}
    >
      {acrylicEnabled && !isWallpaper ? <DashboardAmbientBackdrop /> : null}
      <CommandWorkspaceModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <AudioRecognitionDialog
        open={isAudioRecognitionOpen}
        onOpenChange={setIsAudioRecognitionOpen}
      />
      <KeyboardShortcutHelp />
      <WhatsNewModal />
      <FoliaVisualizerPrewarm />
      {isQueueWallOpen && <PlaybackQueueWall />}
      <AnimatePresence>
        {isScratchpadWorkspaceOpen && <ScratchpadWorkspace key="scratchpad" />}
      </AnimatePresence>
      <ScratchpadSaveToPlaylistDialog />

      {/* 顶栏行连同外边距一起作为桌面端窗口拖拽区（系统标题栏已隐藏） */}
      <div
        data-track-drag-chrome
        data-under-lyric-stage
        className="relative z-30 -mx-2 -mt-2 px-2 pt-2 [-webkit-app-region:drag]"
      >
        <Header />
      </div>

      <div data-wallpaper-hidden="" className="contents">
        <ConnectionBanner />
      </div>

      <main data-under-lyric-stage className="relative z-10 min-h-0 w-full flex-1">
        <ResizablePanelGroup
          orientation="horizontal"
          defaultLayout={defaultLayout}
          onLayoutChanged={onLayoutChanged}
          className="size-full"
        >
          <ResizablePanel
            id={DASHBOARD_PANEL_IDS.sidebar}
            panelRef={sidebarPanelRef}
            elementRef={sidebarPanelElementRef}
            defaultSize={`${SIDEBAR_DEFAULT_SIZE_PERCENT}%`}
            minSize={`${SIDEBAR_MIN_SIZE_PERCENT}%`}
            maxSize="40%"
            collapsible
            collapsedSize={SIDEBAR_COLLAPSED_WIDTH}
            onResize={() => setIsCollapsed(sidebarPanelRef.current?.isCollapsed() ?? false)}
            className={acrylicEnabled ? "overflow-hidden rounded-xl" : "overflow-hidden rounded-lg"}
          >
            <Sidebar />
          </ResizablePanel>

          <ResizableHandle className={RESIZE_HANDLE_CLASS} />

          <ResizablePanel id={DASHBOARD_PANEL_IDS.main}>
            <DashboardMain className="size-full">{main}</DashboardMain>
          </ResizablePanel>

          {nowPlayingPanel.canShow && (
            <>
              <ResizableHandle className={RESIZE_HANDLE_CLASS} />
              <ResizablePanel
                id={DASHBOARD_PANEL_IDS.nowPlaying}
                panelRef={nowPlayingPanelRef}
                elementRef={nowPlayingPanelElementRef}
                defaultSize={`${NOW_PLAYING_PANEL_DEFAULT_SIZE_PERCENT}%`}
                minSize={NOW_PLAYING_PANEL_MIN_WIDTH}
                maxSize={NOW_PLAYING_PANEL_MAX_WIDTH}
                collapsible
                collapsedSize={NOW_PLAYING_PANEL_RAIL_WIDTH}
                onResize={() =>
                  setIsNowPlayingPanelOpen(!(nowPlayingPanelRef.current?.isCollapsed() ?? false))
                }
                className="overflow-hidden"
              >
                <div className="relative size-full overflow-hidden">
                  <div
                    aria-hidden={!nowPlayingPanel.isOpen}
                    className={cn(
                      "size-full",
                      !nowPlayingPanel.isOpen && "pointer-events-none invisible absolute inset-0",
                    )}
                  >
                    <NowPlayingPanel isVisible={nowPlayingPanel.isOpen} />
                  </div>
                  {!nowPlayingPanel.isOpen && <NowPlayingCollapsedRail />}
                </div>
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </main>

      <footer
        data-track-drag-chrome
        data-under-lyric-stage
        hidden={isPlayerBarHidden}
        className="relative z-10"
      >
        <PlayerBar bgClass={acrylicEnabled ? "bg-transparent" : undefined} />
      </footer>

      {/* Electron 按 DOM 顺序合并窗口拖拽区。歌词舞台要排在顶栏之后，
            否则被遮住的搜索框和导航按钮仍会从舞台顶部扣掉可拖拽区域。 */}
      <LyricStageMount wallpaperModel={wallpaperModel} />
      <FoliaSettingsMount />
    </div>
  );
}

/** 内容区：打开中心歌词时路由内容只隐藏不卸载，歌词盖在上面。 */
function DashboardMain({ className, children }: { className: string; children: ReactNode }) {
  const isCenterLyricsOpen = useUiStore((s) => s.isCenterLyricsOpen);
  const setIsCenterLyricsOpen = useUiStore((s) => s.setIsCenterLyricsOpen);
  const setIsNowPlayingPanelOpen = useUiStore((s) => s.setIsNowPlayingPanelOpen);
  const acrylicEnabled = useAcrylicUiStore(selectIsAcrylicActive);
  const isBackendTakeover = useBackendTakeover();

  const inner = (
    <>
      {/* 路由内容只隐藏不卸载：等待中的区域保持登记，后端恢复后原地填回。 */}
      <div
        className={cn(
          "size-full overflow-hidden",
          (isCenterLyricsOpen || isBackendTakeover) && "hidden",
        )}
      >
        {children}
      </div>
      {isBackendTakeover && !isCenterLyricsOpen && <BackendUnavailableTakeover />}
      {isCenterLyricsOpen && (
        <CenterLyricsView
          onClose={() => {
            setIsCenterLyricsOpen(false);
            setIsNowPlayingPanelOpen(true);
          }}
        />
      )}
    </>
  );

  if (acrylicEnabled) {
    return (
      <Acrylic
        data-dashboard-main
        elevation="none"
        radius="lg"
        className={cn(
          "group/main relative overflow-hidden bg-[color-mix(in_srgb,var(--card)_calc(var(--scopify-shell-panel-alpha,0.25)*72%),transparent)] backdrop-blur-[var(--scopify-shell-panel-blur,22px)] backdrop-saturate-[1.2] dark:bg-[color-mix(in_srgb,var(--card)_calc(var(--scopify-shell-panel-alpha,0.25)*100%),transparent)]",
          className,
        )}
      >
        {inner}
      </Acrylic>
    );
  }

  return (
    <div
      data-dashboard-main
      className={cn(
        "group/main relative overflow-hidden rounded-lg border border-border bg-surface-raised shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:border-transparent dark:shadow-none",
        className,
      )}
    >
      {inner}
    </div>
  );
}

/** 每次换页重建滚动容器，历史记录里的滚动位置才不会在两个页面之间共用同一个视口。 */
function DashboardRouteContent() {
  const pathname = usePathname();
  return (
    <RouteScrollSurface key={pathname}>
      <Outlet />
    </RouteScrollSurface>
  );
}

export const Route = createFileRoute("/_dashboard")({
  component: DashboardLayout,
});
