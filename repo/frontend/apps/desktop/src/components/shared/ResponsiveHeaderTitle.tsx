import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";

import { useResponsiveHeaderTitle } from "@/hooks/ui/useResponsiveHeaderTitle";
import type { ResponsiveHeaderTitleProps } from "@/types/shared/mediaHeader";

const titleWords = new Intl.Segmenter(undefined, { granularity: "word" });

function renderTitle(title: string) {
  if (!/\p{Script=Han}/u.test(title)) return title;

  return Array.from(titleWords.segment(title), ({ segment, index }) => {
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
      className="-ms-[0.035em] w-full truncate font-[family-name:system-ui,var(--scopify-font-ui)] text-[length:clamp(1.875rem,11cqw,5.5rem)] leading-[1.31] font-bold tracking-[-0.02em] text-content [text-autospace:normal] focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:outline-none"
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
