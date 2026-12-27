import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PiMicrophoneBold, PiMicrophoneFill } from "react-icons/pi";

import { AudioRecognitionDialog } from "@/components/audioRecognition/AudioRecognitionDialog";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { cn } from "@/lib/utils";

/**
 * 顶栏搜索框右侧的听歌识曲麦克风入口按钮，仅在当前音乐源声明 `search.audioMatch` 能力时渲染。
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
      <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-border/60" />
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={open}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        className={cn(
          "flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors",
          open
            ? "bg-content/[0.08] text-content"
            : "text-content-subtle hover:bg-content/[0.07] hover:text-content",
        )}
      >
        {open ? <PiMicrophoneFill className="size-4" /> : <PiMicrophoneBold className="size-4" />}
      </button>
      <AudioRecognitionDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
