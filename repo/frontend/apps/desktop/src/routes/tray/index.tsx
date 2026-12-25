import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import { Minimize, MonitorCog, Power, Settings, Wallpaper } from "lucide-react";
import { Acrylic } from "@scopify/ui/scopify/components/acrylic";
import { Button } from "@scopify/ui/shadcn/components/button";
import { SongTitle } from "@/components/shared/Marquee";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { VolumeControl } from "@/components/PlayBar/VolumeControl";
import { useTrayPanel } from "@/hooks/desktop/useTrayPanel";
import { runtime } from "@/lib/runtime";
import { useTranslation } from "react-i18next";

import type { TrayMenuButtonProps } from "@/types/desktop/trayComponents";
import { TrayLyricSurfaces } from "./-components/TrayLyricSurfaces";
import { TrayPlaybackControls } from "./-components/TrayPlaybackControls";
import { TraySwitchRow } from "./-components/TraySwitchRow";

/** 托盘面板里“图标 + 文案”的菜单行，覆盖 Button 的默认样式让它更像菜单项。 */
function TrayMenuButton({ icon: Icon, label, onClick }: TrayMenuButtonProps) {
  return (
    <Button
      variant="ghost"
      className="h-9 w-full justify-start gap-0 rounded-lg px-3 font-normal text-acrylic-muted-foreground transition-colors hover:bg-content/10 hover:text-acrylic-foreground"
      onClick={onClick}
    >
      <Icon className="mr-2 size-4" />
      <span>{label}</span>
    </Button>
  );
}

function TrayPage() {
  const { t } = useTranslation();
  const {
    mounted,
    wallpaper,
    playback,
    controllerOpen,
    playNext,
    playPrev,
    togglePlay,
    toggleLike,
    handleVolumeChange,
    toggleDesktopPlaybackController,
    setDesktopPlaybackWallpaperEnabled,
  } = useTrayPanel();

  useEffect(() => {
    document.documentElement.classList.add("tray-window-html");
    document.body.classList.add("tray-window-body");
    return () => {
      document.documentElement.classList.remove("tray-window-html");
      document.body.classList.remove("tray-window-body");
    };
  }, []);

  if (!mounted) {
    return <div className="size-full" />;
  }

  return (
    <main data-tray-content className="size-full bg-transparent p-2.5 select-none">
      <Acrylic
        elevation="none"
        radius="panel"
        className="relative flex size-full flex-col overflow-hidden border border-acrylic-border bg-[color-mix(in_srgb,var(--scopify-acrylic-surface)_86%,var(--background))] p-2 font-sans text-[13px] font-medium text-acrylic-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.75),0_6px_16px_rgb(0_0_0/0.2)] dark:bg-[color-mix(in_srgb,var(--scopify-acrylic-surface)_82%,rgb(16_16_20))] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_8px_18px_rgb(0_0_0/0.52)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-[radial-gradient(ellipse_85%_75%_at_50%_0%,rgb(255_255_255/0.55),transparent_78%)] dark:bg-[radial-gradient(ellipse_85%_75%_at_50%_0%,rgb(255_255_255/0.07),transparent_78%)]"
        />
        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-1">
          {/* 头部：当前歌曲 - 固定 */}
          <SongTitle
            title={`${playback.track?.title || t("common.meta.unknownSong")} - ${playback.track?.artistNames.join(" / ") || t("common.meta.unknownArtist")}`}
          />

          <Separator className="my-1.5 bg-acrylic-border" />

          {/* 可滚动区域 */}
          <ScrollArea className="flex-1 overflow-x-hidden overflow-y-auto pr-1">
            {/* 播放控制区 - 固定 */}
            <TrayPlaybackControls
              isPlaying={playback.isPlaying}
              liked={playback.liked}
              onPrevious={playPrev}
              onTogglePlay={togglePlay}
              onNext={playNext}
              onToggleLike={toggleLike}
            />

            <Separator className="my-1.5 bg-acrylic-border" />

            {/* 音量条区 */}
            <VolumeControl
              initialVolume={playback.volume}
              onChange={handleVolumeChange}
              orientation="horizontal"
              variant="inline"
              className="h-9 px-3"
            />

            <Separator className="my-1.5 bg-acrylic-border" />

            {/* 桌面歌词、灵动岛与任务栏歌词 */}
            <TrayLyricSurfaces />

            <Separator className="my-1.5 bg-acrylic-border" />

            {/* 桌面动态壁纸 */}
            <TraySwitchRow
              icon={Wallpaper}
              label={t("tray.desktopWallpaper")}
              checked={wallpaper.model?.preferences.enabled ?? false}
              disabled={!wallpaper.model || wallpaper.isPending}
              onToggle={() =>
                void setDesktopPlaybackWallpaperEnabled(!wallpaper.model?.preferences.enabled)
              }
            />

            {/* 桌面音乐控制器 */}
            <TraySwitchRow
              icon={MonitorCog}
              label={t("tray.openDesktopController")}
              checked={controllerOpen}
              onToggle={() => void toggleDesktopPlaybackController()}
            />

            <Separator className="my-1.5 bg-acrylic-border" />

            {/* 主窗口跳转设置页面 */}
            <TrayMenuButton
              icon={Settings}
              label={t("tray.settings")}
              onClick={() => runtime.navigation.navigateMainWindow("/setting")}
            />

            <Separator className="my-1.5 bg-acrylic-border" />

            {/* 最小化和退出 */}
            <TrayMenuButton
              icon={Minimize}
              label={t("tray.minimize")}
              onClick={() => runtime.window.minimize()}
            />

            <TrayMenuButton
              icon={Power}
              label={t("tray.exit")}
              onClick={() => runtime.app.exit()}
            />
          </ScrollArea>
        </div>
      </Acrylic>
    </main>
  );
}

export const Route = createFileRoute("/tray/")({
  component: TrayPage,
});
