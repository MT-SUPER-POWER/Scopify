import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import { MvPageProvider } from "./-components/MvPageProvider";
import MvPlayerSlot from "./-player/Slot";
import MvSimilarSlot from "./-similar/Slot";
import { cn } from "@/lib/utils";

/**
 * MV 页（参考 YouTube 观看页）：播放器与信息评论在左，相似 MV 在右（窄窗口时排到下方）。
 * 剧场模式由 MvPageProvider 写在祖先的 data-theater 上，栅格切换全部用样式完成，播放器不会重建。
 */
function MvLayout() {
  return (
    <Suspense>
      <MvPageProvider>
        <div
          className={cn(
            "mx-auto grid w-full gap-x-6 pb-10 text-content xl:grid-rows-[min-content_1fr]",
            "group-data-[theater=true]/mv:max-w-none group-data-[theater=true]/mv:bg-surface xl:group-data-[theater=true]/mv:grid-cols-[minmax(0,1fr)_520px] dark:group-data-[theater=true]/mv:bg-[#0f0f0f]",
            "group-data-[theater=false]/mv:max-w-400 group-data-[theater=false]/mv:px-6 group-data-[theater=false]/mv:pt-6 xl:group-data-[theater=false]/mv:grid-cols-[minmax(0,1fr)_402px]",
          )}
        >
          <div className="min-w-0 group-data-[theater=true]/mv:col-span-full xl:col-start-1 xl:row-start-1">
            <Suspense fallback={null}>
              <MvPlayerSlot />
            </Suspense>
          </div>
          <div className="min-w-0 group-data-[theater=true]/mv:px-6 xl:col-start-1 xl:row-start-2">
            <Outlet />
          </div>
          <aside
            className={cn(
              "min-w-0 xl:col-start-2",
              "group-data-[theater=true]/mv:p-6 xl:group-data-[theater=true]/mv:row-start-2",
              "group-data-[theater=false]/mv:mt-6 xl:group-data-[theater=false]/mv:row-span-2 xl:group-data-[theater=false]/mv:row-start-1 xl:group-data-[theater=false]/mv:mt-0",
            )}
          >
            <Suspense fallback={null}>
              <MvSimilarSlot />
            </Suspense>
          </aside>
        </div>
      </MvPageProvider>
    </Suspense>
  );
}

export const Route = createFileRoute("/_dashboard/mv")({
  component: MvLayout,
});
