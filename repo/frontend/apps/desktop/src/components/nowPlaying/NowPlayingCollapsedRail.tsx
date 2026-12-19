import { ChevronLeft } from "lucide-react";
import { acrylicVariants } from "@scopify/ui/scopify/components/acrylic";
import { useEffect } from "react";
import { ShortcutHint } from "@/components/shortcuts/ShortcutHint";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import { selectIsAcrylicActive, useAcrylicUiStore } from "@/store/module/acrylicUi";
import { useUiStore } from "@/store/module/ui";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";

/** 正在播放面板折叠后的窄条内容，整条可点击展开；打开队列时也会自动展开以停靠队列。 */
export function NowPlayingCollapsedRail() {
  const { t } = useTranslation();
  const setIsOpen = useUiStore((s) => s.setIsNowPlayingPanelOpen);
  const isQueueOpen = useUiStore((s) => s.isQueueOpen);
  const acrylicEnabled = useAcrylicUiStore(selectIsAcrylicActive);
  const label = t("nowPlaying.show");

  useEffect(() => {
    if (isQueueOpen) setIsOpen(true);
  }, [isQueueOpen, setIsOpen]);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label={label}
            className={
              acrylicEnabled
                ? cn(
                    acrylicVariants({ elevation: "none", radius: "lg" }),
                    "group flex size-full items-center justify-center bg-[color-mix(in_srgb,var(--card)_calc(var(--scopify-shell-panel-alpha,0.25)*72%),transparent)] text-content-muted backdrop-blur-[var(--scopify-shell-panel-blur,22px)] backdrop-saturate-[1.2] transition-colors hover:bg-[color-mix(in_srgb,var(--card)_78%,transparent)] hover:text-content dark:bg-[color-mix(in_srgb,var(--card)_calc(var(--scopify-shell-panel-alpha,0.25)*100%),transparent)]",
                  )
                : "group flex size-full items-center justify-center rounded-lg border border-border bg-sidebar text-content-muted shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors hover:bg-surface-elevated hover:text-content dark:border-transparent dark:bg-surface-sunken dark:shadow-none dark:hover:bg-surface-elevated"
            }
          >
            <ChevronLeft className="size-5 transition-transform group-hover:-translate-x-0.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="left" sideOffset={8}>
          <ShortcutHint commandId="toggle-now-playing-panel" label={label} />
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
