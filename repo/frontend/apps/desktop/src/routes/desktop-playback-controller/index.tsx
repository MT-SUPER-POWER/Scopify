import { createFileRoute } from "@tanstack/react-router";

import { DesktopPlaybackController } from "@/components/desktopWallpaper/DesktopPlaybackController";

function DesktopPlaybackControllerPage() {
  return (
    <div className="size-full bg-transparent">
      <DesktopPlaybackController />
    </div>
  );
}

export const Route = createFileRoute("/desktop-playback-controller/")({
  component: DesktopPlaybackControllerPage,
});
