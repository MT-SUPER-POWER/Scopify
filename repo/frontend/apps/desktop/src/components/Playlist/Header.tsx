import Image from "@/components/shared/AppImage";
import React, { useState } from "react";

import { MediaHeader } from "@/components/shared/MediaHeader";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import type { DailyCalendarCoverProps, PlaylistHeaderProps } from "@/types/playlist/components";

const DailyCalendarCover = ({ dailyDate }: DailyCalendarCoverProps) => {
  const [fallbackDate] = useState(() => new Date());
  const requestedDate = dailyDate ? new Date(`${dailyDate}T00:00:00`) : fallbackDate;
  const displayDate = Number.isNaN(requestedDate.getTime()) ? fallbackDate : requestedDate;
  const days = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const dayOfWeek = days[displayDate.getDay()];
  const dateNum = displayDate.getDate();

  return (
    <div className="z-10 flex size-full shrink-0 flex-col overflow-hidden rounded-md bg-calendar-surface shadow-calendar select-none">
      <div className="flex h-[22%] items-center justify-center border-b border-calendar-divider bg-linear-to-b from-calendar-accent to-calendar-accent-hover">
        <span className="text-lg font-medium tracking-widest text-calendar-surface md:text-xl">
          {dayOfWeek}
        </span>
      </div>
      <div className="relative flex flex-1 items-center justify-center bg-linear-to-b from-calendar-surface from-45% to-calendar-surface-muted to-45%">
        <div className="absolute top-[45%] left-0 h-0.5 w-full -translate-y-1/2 bg-calendar-divider" />
        <span className="z-10 -mt-3 font-sans text-7xl font-black tracking-tighter text-calendar-ink md:text-8xl">
          {dateNum}
        </span>
      </div>
    </div>
  );
};

const PlaylistHeader = ({ info, isDaily, themeColor }: PlaylistHeaderProps) => {
  const smartRouter = useSmartRouter();

  const handleCreatorClick = () => {
    if (info.creatorHref) {
      smartRouter.push(info.creatorHref);
      return;
    }
    if (info.creatorID !== null) {
      smartRouter.push(`/profile?userId=${info.creatorID}`);
    }
  };

  return (
    <MediaHeader
      title={info.title}
      label={info.privacy || "歌单"}
      tags={info.tags}
      cover={info.cover}
      themeColor={themeColor}
      customCover={
        isDaily || (info.isSpecial && !info.cover) ? (
          <DailyCalendarCover dailyDate={info.dailyDate} />
        ) : undefined
      }
      description={info.description}
    >
      {!info.isSpecial && (
        <>
          <button
            type="button"
            onClick={handleCreatorClick}
            className="flex min-w-0 cursor-pointer items-center gap-1.5 font-bold text-content hover:underline"
          >
            {info.creatorAvatar ? (
              <Image
                src={info.creatorAvatar}
                alt=""
                width={24}
                height={24}
                className="size-6 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-content/20 text-xs">
                {info.creator?.charAt(0) || "M"}
              </span>
            )}
            <span className="truncate">{info.creator}</span>
          </button>
          <span className="hidden sm:inline">
            {info.createTimeLabel ?? `${info.createTime} 创建`}
          </span>
          {info.likesLabel !== "" && (
            <span>{info.likesLabel ?? `${info.likes.toLocaleString()} 次收藏`}</span>
          )}
        </>
      )}
      <span>{info.totalSongsLabel ?? `共 ${info.totalSongs} 首歌`}</span>
    </MediaHeader>
  );
};

export default React.memo(PlaylistHeader);
