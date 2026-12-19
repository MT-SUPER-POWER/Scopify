import { Music2 } from "lucide-react";
import { useState } from "react";

import Image from "@/components/shared/AppImage";
import { HeaderDescription } from "@/components/shared/HeaderDescription";
import { ResponsiveHeaderTitle } from "@/components/shared/ResponsiveHeaderTitle";
import {
  MEDIA_HEADER_BANNER_DETAILS,
  MEDIA_HEADER_COVER,
  MEDIA_HEADER_DETAILS,
  MEDIA_HEADER_FRAME,
} from "@/constants/mediaHeader";
import { getOriginalCoverUrl } from "@/lib/music/imageUrl";
import { cn } from "@/lib/utils";
import { useAppearanceStore } from "@/store/module/appearance";
import type { MediaHeaderProps } from "@/types/shared/mediaHeader";

export function MediaHeader({
  children,
  cover,
  customCover,
  description,
  label,
  renderDialog,
  tags,
  themeColor,
  title,
}: MediaHeaderProps) {
  const layout = useAppearanceStore((state) => state.mediaHeaderLayout);
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const artwork = cover && cover !== failedCover ? cover : null;
  const original = layout === "immersive" && !customCover ? getOriginalCoverUrl(artwork) : null;
  const banner = original && original === failedCover ? artwork : original;
  // 只限制底色亮度，避免浅色主题里的深色封面或深色主题里的浅色封面淹没文字。
  const tint = themeColor
    ? `light-dark(oklch(from ${themeColor} max(l, 0.42) c h), oklch(from ${themeColor} min(l, 0.68) c h))`
    : undefined;

  return (
    <div className={MEDIA_HEADER_FRAME}>
      {/* 取色层延伸到曲目表头，让封面和操作栏共享一段渐变。 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -bottom-(--scopify-hero-transition-depth) -z-10 mask-[linear-gradient(to_bottom,black,#000d_24%,#0008_49%,#0003_72%,#0001_86%,transparent)] opacity-60 motion-safe:transition-colors motion-safe:duration-500"
        style={{ backgroundColor: tint }}
      />
      {banner ? (
        <div
          key={banner}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -bottom-16 -z-10 overflow-hidden mask-[linear-gradient(to_bottom,black_38%,#000e_51%,#0008_69%,#0002_86%,transparent)] select-none @max-md/hero:h-52 @max-md/hero:mask-[linear-gradient(to_bottom,black_28%,#000c_48%,#0003_74%,transparent)]"
        >
          <Image
            fill
            priority
            src={banner}
            alt=""
            className="scale-125 object-cover opacity-40 blur-3xl"
          />
          <Image
            priority
            src={banner}
            alt=""
            className="absolute top-0 right-0 h-full w-full object-cover object-[center_16%] @md/hero:w-[min(50%,32rem)] @md/hero:mask-[linear-gradient(to_right,transparent,black_45%)] @md/hero:object-[center_35%]"
            onError={() => setFailedCover(banner)}
          />
          <div className="absolute inset-0 hidden bg-linear-to-r from-surface-raised/50 via-surface-raised/40 via-55% to-transparent to-75% @md/hero:block [[data-acrylic-shell=true]_&]:from-white/30 [[data-acrylic-shell=true]_&]:via-white/15 dark:[[data-acrylic-shell=true]_&]:from-black/28 dark:[[data-acrylic-shell=true]_&]:via-black/14" />
        </div>
      ) : (
        <div
          className={cn(
            MEDIA_HEADER_COVER,
            "flex items-center justify-center overflow-hidden bg-surface-elevated shadow-floating transition-transform duration-300 hover:scale-[1.02]",
          )}
        >
          {customCover ??
            (artwork ? (
              <Image
                width={400}
                height={400}
                src={artwork}
                alt={title}
                className="size-full object-cover"
                onError={() => setFailedCover(artwork)}
              />
            ) : (
              <Music2 aria-hidden className="size-16 text-content/30" />
            ))}
        </div>
      )}

      <div
        className={cn(MEDIA_HEADER_DETAILS, "text-content", banner && MEDIA_HEADER_BANNER_DETAILS)}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs leading-4 @max-xs:gap-1 @max-xs:*:px-2 @xl:gap-2.5">
          <span className="max-w-full truncate rounded-sm bg-content/10 px-3 py-1 font-semibold tracking-wider">
            {label}
          </span>
          {tags?.map((tag) => (
            <span
              key={tag}
              className="max-w-full truncate rounded-full bg-content/10 px-3 py-1 font-medium"
            >
              {tag}
            </span>
          ))}
        </div>
        <ResponsiveHeaderTitle title={title} />
        <HeaderDescription
          cover={artwork}
          description={description}
          renderDialog={renderDialog}
          title={title}
        />
        {/* 分隔点放进列间距，换行到行首时自然裁去。 */}
        {children ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 overflow-x-clip text-xs text-content/80 lg:text-sm [&>span]:relative [&>span]:before:absolute [&>span]:before:-left-2 [&>span]:before:-translate-x-1/2 [&>span]:before:content-['•']">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}
