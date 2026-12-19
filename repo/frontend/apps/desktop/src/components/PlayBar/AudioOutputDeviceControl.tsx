import { MonitorSpeaker } from "lucide-react";
import { AudioOutputDevicePanel } from "@/components/player/AudioOutputDevicePanel";
import { ShortcutHint } from "@/components/shortcuts/ShortcutHint";
import {
  AcrylicPopover,
  AcrylicPopoverArrow,
  AcrylicPopoverContent,
  AcrylicPopoverTrigger,
} from "@/components/shared/AcrylicPopover";
import { PLAYBAR_POPOVER_PLACEMENT } from "@/constants/playerBar";
import { useAudioOutputStore } from "@/store/module/audioOutput";
import { useTranslation } from "react-i18next";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";

export function AudioOutputDeviceControl() {
  const { t } = useTranslation();
  const isPopoverOpen = useAudioOutputStore((state) => state.isPopoverOpen);
  const setPopoverOpen = useAudioOutputStore((state) => state.setPopoverOpen);

  return (
    <AcrylicPopover open={isPopoverOpen} onOpenChange={setPopoverOpen}>
      <TooltipProvider>
        <Tooltip>
          <AcrylicPopoverTrigger asChild>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={t("audioSettings.outputTitle")}
                className={`flex items-center justify-center transition-colors hover:text-content ${
                  isPopoverOpen ? "text-brand" : ""
                }`}
              >
                <MonitorSpeaker className="size-4 lg:size-5" />
              </button>
            </TooltipTrigger>
          </AcrylicPopoverTrigger>
          <TooltipContent side="top" sideOffset={8}>
            <ShortcutHint
              commandId="toggle-audio-output-device"
              label={t("audioSettings.outputTitle")}
            />
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <AcrylicPopoverContent
        {...PLAYBAR_POPOVER_PLACEMENT}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="z-2000 flex w-80 flex-col gap-3 p-4"
      >
        <h3 className="text-sm font-semibold">{t("audioSettings.outputTitle")}</h3>
        <AudioOutputDevicePanel />
        <AcrylicPopoverArrow />
      </AcrylicPopoverContent>
    </AcrylicPopover>
  );
}
