import { ChevronLeft, ChevronRight } from "lucide-react";
import { ShortcutHint } from "@/components/shortcuts/ShortcutHint";
import { useHistoryNavigationState } from "@/hooks/ui/useHistoryNavigationState";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { headerStyles } from "@/styles";
import type { ShortcutCommandId } from "@/types/shortcuts/model";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";

const NAV_BTN = cn(
  headerStyles.noDrag,
  "acrylic-header-btn flex size-8 items-center justify-center rounded-full transition-all",
  "bg-background text-content-muted shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.07] hover:bg-background hover:text-content hover:ring-black/[0.13]",
  "dark:bg-surface-sunken/80 dark:shadow-none dark:ring-0 dark:hover:bg-surface-elevated dark:hover:ring-0",
  "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-content-subtle/50 disabled:shadow-none disabled:ring-0 disabled:hover:bg-transparent disabled:hover:text-content-subtle/50 disabled:hover:ring-0",
  "dark:disabled:bg-surface-sunken/40 dark:disabled:hover:bg-surface-sunken/40",
);

/**
 * 顶栏前进/后退，无可跳转的历史时置灰禁用。快捷键默认 Alt+Shift+H / Alt+Shift+L。
 */
export function HeaderHistoryNav() {
  const { t } = useTranslation();
  const smartRouter = useSmartRouter();
  const { canGoBack, canGoForward } = useHistoryNavigationState();

  const items: {
    commandId: ShortcutCommandId;
    disabled: boolean;
    icon: typeof ChevronLeft;
    label: string;
    onClick: () => void;
    className?: string;
  }[] = [
    {
      commandId: "navigate-back",
      disabled: !canGoBack,
      icon: ChevronLeft,
      label: t("shortcuts.command.navigateBack"),
      onClick: () => smartRouter.back(),
    },
    {
      commandId: "navigate-forward",
      disabled: !canGoForward,
      icon: ChevronRight,
      label: t("shortcuts.command.navigateForward"),
      onClick: () => smartRouter.forward(),
      className: headerStyles.forward,
    },
  ];

  return (
    <TooltipProvider>
      {items.map(({ commandId, disabled, icon: Icon, label, onClick, className }) => (
        <Tooltip key={commandId}>
          <TooltipTrigger asChild>
            {/* 禁用的按钮不触发指针事件，外包一层以保留提示 */}
            <span className={cn(headerStyles.noDrag, "inline-flex", className)}>
              <button
                type="button"
                onClick={onClick}
                disabled={disabled}
                aria-label={label}
                className={NAV_BTN}
              >
                <Icon className="size-5" />
              </button>
            </span>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={8}>
            <ShortcutHint commandId={commandId} label={label} />
          </TooltipContent>
        </Tooltip>
      ))}
    </TooltipProvider>
  );
}
