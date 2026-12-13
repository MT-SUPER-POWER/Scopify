import { createFileRoute } from "@tanstack/react-router";
import { DesktopLyricView } from "@/components/lyrics/surfaces/subtitle/DesktopLyricView";

function DesktopLyricsPage() {
  return (
    <main className="size-full">
      <DesktopLyricView />
    </main>
  );
}

export const Route = createFileRoute("/desktop-lyrics/")({
  component: DesktopLyricsPage,
});
