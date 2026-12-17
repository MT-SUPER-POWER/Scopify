import { useQuery } from "@tanstack/react-query";
import { MotionCoverVideo } from "@/components/shared/MotionCoverVideo";
import { runtime } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import type { NowPlayingDynamicCoverProps } from "@/types/player/nowPlayingComponents";

function invalidateCover(url: string) {
  void runtime.motionCover.invalidate(url).catch((error) => {
    console.warn("清理损坏的动态封面失败", error);
  });
}

/** 主进程按用户设置解析动封，解析或播放失败时保留底图。 */
export function NowPlayingDynamicCover({
  track,
  isPlaying,
  isVisible,
  className,
}: NowPlayingDynamicCoverProps) {
  const query = {
    ...track,
    title: track.title.trim(),
    artists: track.artists.map((artist) => artist.trim()).filter(Boolean),
  };
  const { data } = useQuery({
    queryKey: ["motion-cover", query],
    queryFn: () => runtime.motionCover.resolve(query),
    enabled: query.title.length > 0 && query.artists.length > 0,
    // 本地文件可离线解析，缓存有效期和失效由主进程管理。
    networkMode: "always",
    gcTime: 0,
    retry: false,
  });

  return (
    <MotionCoverVideo
      src={data?.url}
      isPlaying={isPlaying}
      isVisible={isVisible}
      className={cn("absolute inset-0 size-full object-cover", className)}
      onInvalidated={invalidateCover}
    />
  );
}
