import { Play } from "lucide-react";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useTranslation } from "react-i18next";

import type { HomeDailyRecommendationProps } from "@/types/home/components";

export function HomeDailyRecommendation({ dateInfo }: HomeDailyRecommendationProps) {
  const { t } = useTranslation();
  const smartRouter = useSmartRouter();
  return (
    <div
      data-section-item
      onClick={() => smartRouter.push("/playlist/?isDailyRecommend=true")}
      className="group acrylic-shortcut-card acrylic-shortcut-card-interactive relative flex cursor-pointer items-center overflow-hidden rounded-md border border-border/80 bg-surface-elevated/75 pr-4 transition-colors hover:border-border hover:bg-surface-sunken dark:border-transparent dark:bg-content/10 dark:hover:bg-content/20 [[data-acrylic-shell=true]_&]:rounded-lg [[data-acrylic-shell=true]_&]:border-transparent [[data-acrylic-shell=true]_&]:transition-all [[data-acrylic-shell=true]_&]:duration-200"
    >
      <div className="z-10 flex aspect-square h-full shrink-0 flex-col overflow-hidden rounded-l-md border-r border-black/[0.06] bg-calendar-surface select-none dark:border-r-0 dark:shadow-calendar [[data-acrylic-shell=true]_&]:rounded-l-lg [[data-acrylic-shell=true]_&]:border-r-0 [[data-acrylic-shell=true]_&]:shadow-none">
        <div className="flex h-6 items-center justify-center border-b border-calendar-divider bg-linear-to-b from-calendar-accent to-calendar-accent-hover">
          <span className="text-[10px] font-medium tracking-[0.15em] text-calendar-surface">
            {dateInfo.dayOfWeek}
          </span>
        </div>
        <div className="relative flex flex-1 items-center justify-center bg-linear-to-b from-calendar-surface from-50% to-calendar-surface-muted to-50%">
          <div className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-calendar-divider" />
          <span className="z-10 mt-1 text-3xl leading-none font-black tracking-tighter text-calendar-ink">
            {dateInfo.dateNum}
          </span>
        </div>
      </div>
      <span className="ml-4 truncate text-sm font-medium text-content">
        {t("home.dailyRecommendations")}
      </span>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          smartRouter.push("/playlist/?isDailyRecommend=true");
        }}
        className="absolute right-4 z-20 flex size-11 translate-y-2 items-center justify-center rounded-full bg-brand text-brand-foreground opacity-0 shadow-brand transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105 hover:bg-brand-hover"
      >
        <Play className="ml-1 size-5 fill-current" />
      </button>
    </div>
  );
}
