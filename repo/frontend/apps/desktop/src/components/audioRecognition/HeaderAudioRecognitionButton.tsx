import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@scopify/ui/shadcn/components/tooltip";
import { AudioLines } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AudioRecognitionDialog } from "@/components/audioRecognition/AudioRecognitionDialog";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";

/**
 * 顶栏搜索框右侧的听歌识曲入口按钮，仅在当前音乐源声明 `search.audioMatch` 能力时渲染。
 */
export function HeaderAudioRecognitionButton() {
  const { t } = useTranslation();
  const provider = useActiveProvider();
  const [open, setOpen] = useState(false);

  if (!provider.capabilities.has("search.audioMatch")) {
    return null;
  }

  const label = t("search.audioMatch.triggerTooltip");

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={label}
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                setOpen(true);
              }}
              className="shrink-0 cursor-pointer rounded-full p-1.5 text-content-subtle transition-colors hover:bg-accent hover:text-content"
            >
              <AudioLines className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={8}>
            {label}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <AudioRecognitionDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
