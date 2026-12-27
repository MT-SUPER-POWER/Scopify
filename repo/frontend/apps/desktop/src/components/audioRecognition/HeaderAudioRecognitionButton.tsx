import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PiMicrophoneBold, PiMicrophoneFill } from "react-icons/pi";

import { AudioRecognitionDialog } from "@/components/audioRecognition/AudioRecognitionDialog";
import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { cn } from "@/lib/utils";

/**
 * 顶栏搜索框右侧的听歌识曲麦克风入口按钮，仅在当前音乐源声明 `search.audioMatch` 能力时渲染。
 * @param props.dividerClassName 可选的分隔斜杠显示控制类，避免窄屏下左侧徽标隐藏时留下孤立斜杠。
 */
export function HeaderAudioRecognitionButton({
  dividerClassName,
}: { dividerClassName?: string } = {}) {
  const { t } = useTranslation();
  const provider = useActiveProvider();
  const [open, setOpen] = useState(false);

  if (!provider.capabilities.has("search.audioMatch")) {
    return null;
  }

  const label = t("search.audioMatch.triggerTooltip");

  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "mx-0.5 h-3 w-px shrink-0 rotate-[20deg] rounded-full bg-content-subtle/35",
          dividerClassName,
        )}
      />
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
          "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors",
          open
            ? "bg-accent text-content"
            : "text-content-subtle hover:bg-accent hover:text-content",
        )}
      >
        {open ? (
          <PiMicrophoneFill className="size-3.5" />
        ) : (
          <PiMicrophoneBold className="size-3.5" />
        )}
      </button>
      <AudioRecognitionDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
