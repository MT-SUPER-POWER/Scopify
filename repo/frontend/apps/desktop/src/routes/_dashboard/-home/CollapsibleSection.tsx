import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Collapsible, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { HOME_SHORTCUT_COLLAPSED_HEIGHT } from "@/constants/homeLayout";
import { useSectionCollapse } from "@/hooks/home/useSectionCollapse";
import type { CollapsibleSectionProps } from "@/types/home/components";

export function CollapsibleSection({
  title,
  children,
  action,
  defaultOpen = false,
  open,
  onOpenChange,
  collapsedRows,
  showTrigger,
}: CollapsibleSectionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;
  const handleOpenChange = (nextOpen: boolean) => {
    if (!isControlled) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };
  const { contentRef, hasCollapsedOverflow } = useSectionCollapse(collapsedRows, isOpen);
  const { t } = useTranslation();
  const isTriggerVisible = showTrigger || isOpen || hasCollapsedOverflow;

  return (
    <Collapsible open={isOpen} onOpenChange={handleOpenChange} className="space-y-4">
      <div className="group/section flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="min-w-0">{title}</div>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {action}
          {isTriggerVisible ? (
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex cursor-pointer items-center gap-1 text-xs font-medium text-content-muted transition-colors outline-none hover:text-content hover:underline"
              >
                {isOpen ? t("common.action.showLess") : t("common.action.showAll")}
                <ChevronRight
                  className={cn(
                    "size-4 transition-transform duration-200",
                    isOpen ? "-rotate-90" : "rotate-90",
                  )}
                />
              </button>
            </CollapsibleTrigger>
          ) : null}
        </div>
      </div>
      <div
        ref={contentRef}
        className={cn(
          collapsedRows === 1 &&
            !isOpen &&
            "[&_[data-section-grid]]:auto-rows-[0px] [&_[data-section-grid]]:grid-rows-[auto] [&_[data-section-grid]]:gap-y-0 [&_[data-section-grid]]:overflow-clip",
          collapsedRows === 2 && !isOpen && "overflow-clip",
        )}
        style={
          collapsedRows === 2 && !isOpen ? { maxHeight: HOME_SHORTCUT_COLLAPSED_HEIGHT } : undefined
        }
      >
        {children}
      </div>
    </Collapsible>
  );
}
