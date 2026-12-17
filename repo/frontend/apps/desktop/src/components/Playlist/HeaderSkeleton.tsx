import { Skeleton } from "@scopify/ui/shadcn/components/skeleton";
import {
  MEDIA_HEADER_BANNER_DETAILS,
  MEDIA_HEADER_COVER,
  MEDIA_HEADER_DETAILS,
  MEDIA_HEADER_FRAME,
} from "@/constants/mediaHeader";
import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/module/appearance";
import type { PlaylistHeaderSkeletonProps } from "@/types/playlist/components";

export default function PlaylistHeaderSkeleton({
  isDaily = false,
  showActions = true,
}: PlaylistHeaderSkeletonProps) {
  const layout = useAppearanceStore((state) => state.mediaHeaderLayout);
  const immersive = layout === "immersive" && !isDaily;

  return (
    <div className="flex w-full flex-col">
      {/* 1. 头部信息区域 */}
      <div className={MEDIA_HEADER_FRAME}>
        {!immersive && <Skeleton className={cn(MEDIA_HEADER_COVER, "bg-skeleton shadow-panel")} />}

        <div className={cn(MEDIA_HEADER_DETAILS, immersive && MEDIA_HEADER_BANNER_DETAILS)}>
          <Skeleton className="h-6 w-24 rounded-sm bg-skeleton" />
          <Skeleton className="h-14 w-3/5 rounded-md bg-skeleton lg:h-20" />

          <div className="flex items-center gap-3">
            <Skeleton className="size-6 shrink-0 rounded-full bg-skeleton" />
            <Skeleton className="h-4 w-28 rounded-sm bg-skeleton" />
            <Skeleton className="size-1.5 rounded-full bg-skeleton" />
            <Skeleton className="h-4 w-40 rounded-sm bg-skeleton" />
          </div>
        </div>
      </div>

      {showActions && (
        /* 2. 控制栏区域 */
        <div className="flex min-h-26 flex-wrap items-center justify-between gap-4 p-6 md:px-8 lg:px-10 xl:px-12">
          {/* 左侧操作按钮组：播放、评论、随机、下载、更多 */}
          <div className="flex flex-wrap items-center gap-4 md:gap-6">
            {/* 播放按钮 */}
            <Skeleton className="size-14 rounded-full bg-skeleton" />
            {/* 辅助操作图标 */}
            <Skeleton className="size-8 rounded-full bg-skeleton" />
            <Skeleton className="size-8 rounded-full bg-skeleton" />
            <Skeleton className="size-8 rounded-full bg-skeleton" />
            <Skeleton className="size-8 rounded-full bg-skeleton" />
          </div>

          {/* 右侧视图控制组：搜索等 */}
          <div className="flex shrink-0 items-center gap-3">
            <Skeleton className="size-8 rounded-full bg-skeleton" />
          </div>
        </div>
      )}
    </div>
  );
}
