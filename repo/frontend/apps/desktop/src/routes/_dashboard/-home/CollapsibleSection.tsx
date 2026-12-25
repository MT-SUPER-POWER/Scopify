import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Collapsible, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { useSectionCollapse } from "@/hooks/home/useSectionCollapse";
import type { CollapsibleSectionProps } from "@/types/home/components";

export function CollapsibleSection({
  title,
  children,
  action,
  defaultOpen = false,
  open,
  onOpenChange,
  collapsedHeight = "180px",
  collapsedRows,
  disableHeightCollapse = false,
  showTrigger,
}: CollapsibleSectionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  // 只在展开/收起时播高度动画；缩放窗口导致的高度变化直接到位，不再拖出一段伸缩
  const [shouldAnimate, setShouldAnimate] = useState(false);
  const animateTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(animateTimerRef.current), []);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;
  const handleOpenChange = (nextOpen: boolean) => {
    setShouldAnimate(true);
    window.clearTimeout(animateTimerRef.current);
    animateTimerRef.current = window.setTimeout(() => setShouldAnimate(false), 450);
    if (!isControlled) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };
  const { contentRef, hasCollapsedOverflow, height } = useSectionCollapse(
    collapsedHeight,
    collapsedRows,
    isOpen,
    disableHeightCollapse,
  );
  const { t } = useTranslation();
  const isTriggerVisible = showTrigger ?? (isOpen || hasCollapsedOverflow);
  // 按行折叠的栏目收起时始终锁在测量出的行高上，不因为暂时能全部放进两行就切成 auto
  const targetHeight = isOpen || (!collapsedRows && !hasCollapsedOverflow) ? "auto" : height;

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
      {disableHeightCollapse ? (
        <div>{children}</div>
      ) : (
        <div className="relative overflow-hidden">
          <motion.div
            initial={false}
            animate={{ height: targetHeight }}
            transition={shouldAnimate ? { duration: 0.4, ease: [0.4, 0, 0.2, 1] } : { duration: 0 }}
            className="relative"
          >
            <div ref={contentRef}>{children}</div>
            <AnimatePresence>
              {!isOpen && hasCollapsedOverflow && !collapsedRows && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-12 bg-linear-to-t from-surface-raised via-surface-raised/80 to-transparent"
                />
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      )}
    </Collapsible>
  );
}
