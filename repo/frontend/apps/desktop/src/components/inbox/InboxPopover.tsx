import { X } from "lucide-react";
import {
  AcrylicPopover,
  AcrylicPopoverArrow,
  AcrylicPopoverContent,
  AcrylicPopoverTrigger,
} from "@/components/shared/AcrylicPopover";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@scopify/ui/shadcn/components/sheet";
import { useIsMobile } from "@scopify/ui/shadcn/hooks/use-mobile";
import { useTranslation } from "react-i18next";

import type { InboxPopoverProps } from "@/types/messages/inboxComponents";

export function InboxPopover({
  children,
  trigger,
  title,
  description,
  open,
  onOpenChange,
  alignOffset = -80,
}: InboxPopoverProps) {
  const mobile = useIsMobile();
  const { t } = useTranslation();
  if (mobile)
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="gap-0 rounded-t-2xl border-acrylic-border bg-acrylic p-0 pb-[env(safe-area-inset-bottom)] text-acrylic-foreground backdrop-blur-[40px] backdrop-saturate-[1.3]"
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          <SheetDescription className="sr-only">{description ?? title}</SheetDescription>
          <div className="flex justify-end px-4 pt-2">
            <SheetClose asChild>
              <button
                type="button"
                aria-label={t("common.action.close")}
                className="rounded-full p-2 text-content-muted"
              >
                <X className="size-4" />
              </button>
            </SheetClose>
          </div>
          {children}
        </SheetContent>
      </Sheet>
    );
  return (
    <AcrylicPopover open={open} onOpenChange={onOpenChange}>
      <AcrylicPopoverTrigger asChild>{trigger}</AcrylicPopoverTrigger>
      <AcrylicPopoverContent
        side="bottom"
        align="end"
        alignOffset={alignOffset}
        sideOffset={10}
        arrowPadding={22}
        collisionPadding={12}
        aria-label={title}
        className="w-[min(440px,calc(100vw-24px))] p-0"
      >
        <div className="overflow-hidden rounded-[inherit]">{children}</div>
        <AcrylicPopoverArrow />
      </AcrylicPopoverContent>
    </AcrylicPopover>
  );
}
