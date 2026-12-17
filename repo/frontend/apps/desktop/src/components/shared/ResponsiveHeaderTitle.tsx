import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";

import { useResponsiveHeaderTitle } from "@/hooks/ui/useResponsiveHeaderTitle";
import type { ResponsiveHeaderTitleProps } from "@/types/shared/mediaHeader";

const titleWords = new Intl.Segmenter(undefined, { granularity: "word" });

// 中文默认可以逐字折行。让浏览器在词间平衡两行，保留原有标点与数字间距。
function renderTitle(title: string) {
  if (!/\p{Script=Han}/u.test(title)) return title;

  return Array.from(titleWords.segment(title), ({ segment, index }) => {
    if (/\p{Script=Han}{2}/u.test(segment)) {
      return (
        <span key={index} className="whitespace-nowrap">
          {segment}
        </span>
      );
    }
    // 系统拉丁字体的粗体笔画较重，混排时与中文的字重对齐。
    if (/[\p{Script=Latin}\d]/u.test(segment)) {
      return (
        <span key={index} className="font-semibold tracking-normal">
          {segment}
        </span>
      );
    }
    return segment;
  });
}

export function ResponsiveHeaderTitle({ title }: ResponsiveHeaderTitleProps) {
  const { elementRef, isOverflowing } = useResponsiveHeaderTitle(title);

  const titleElement = (
    <h1
      ref={elementRef}
      tabIndex={isOverflowing ? 0 : undefined}
      className="-my-[0.035em] -ms-[0.035em] line-clamp-2 w-full font-[family-name:system-ui,var(--scopify-font-ui)] text-[length:clamp(clamp(1.375rem,10cqw,1.75rem),var(--title-size,10cqw),min(5.5rem,13cqw))] leading-[1.22] font-bold tracking-[-0.02em] text-balance wrap-anywhere text-content [text-autospace:normal] focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:outline-none data-long-title:leading-[1.15]"
    >
      {renderTitle(title)}
    </h1>
  );

  if (!isOverflowing) return titleElement;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{titleElement}</TooltipTrigger>
        <TooltipContent side="top" sideOffset={8} className="max-w-lg wrap-anywhere">
          {title}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
