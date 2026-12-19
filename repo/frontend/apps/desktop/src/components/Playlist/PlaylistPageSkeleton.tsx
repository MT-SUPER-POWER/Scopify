import PlaylistHeaderSkeleton from "@/components/Playlist/HeaderSkeleton";
import PlaylistLoading from "@/components/Playlist/PlaylistLoading";

export function PlaylistPageSkeleton() {
  return (
    <div className="relative flex min-h-full w-full flex-col bg-surface-raised font-sans [[data-acrylic-shell=true]_&]:bg-transparent">
      <PlaylistHeaderSkeleton />
      <div className="min-w-0 flex-1 overflow-hidden pb-10">
        <PlaylistLoading />
      </div>
    </div>
  );
}
