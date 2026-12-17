// 加载占位与实际内容共用尺寸，切换侧栏或头图布局时保持封面、操作栏的位置。
// 内容宽度从 960px 到 1200px 时，头图外的下间距从 0 增至 12px，保留封面与署名的底线。
export const MEDIA_HEADER_FRAME =
  "@container/hero relative z-10 mb-[clamp(0px,5%_-_3rem,0.75rem)] flex min-h-67 flex-wrap items-end gap-y-6 px-6 pt-12 pb-7 md:min-h-76 md:px-8 md:pt-16 md:pb-8 lg:min-h-90 lg:px-10 lg:pt-22 xl:px-12";
export const MEDIA_HEADER_COVER =
  "me-5 size-[clamp(9rem,34cqw,15rem)] shrink-0 rounded-md @max-2xl/hero:self-center @xl/hero:me-6 @3xl/hero:me-8";
export const MEDIA_HEADER_DETAILS =
  "@container relative flex min-w-0 max-w-208 grow basis-56 flex-col gap-2 @xl/hero:gap-3";
export const MEDIA_HEADER_BANNER_DETAILS = "@max-md/hero:pt-16 @md/hero:max-w-[min(62%,52rem)]";
