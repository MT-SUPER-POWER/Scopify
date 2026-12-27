import { Dialog } from "radix-ui";
import { useTranslation } from "react-i18next";
import { PiXBold } from "react-icons/pi";

import { AudioRippleCanvas } from "@/components/audioRecognition/AudioRippleCanvas";
import { cn } from "@/lib/utils";
import { headerStyles } from "@/styles";
import type { AudioRecognitionDialogProps } from "@/types/audioRecognition/components";

/** 水面预览独立挂载，打开弹窗不触发音频采集。 */
export function AudioRecognitionDialog({ open, onOpenChange }: AudioRecognitionDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-[#1c8be0]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="fixed inset-0 z-201 outline-none"
        >
          <Dialog.Title className="sr-only">{t("search.audioMatch.title")}</Dialog.Title>
          <AudioRippleCanvas />

          <Dialog.Close
            aria-label={t("common.action.close")}
            className={cn(
              headerStyles.noDrag,
              "pointer-events-auto fixed top-14 left-6 z-202 grid size-10 cursor-pointer place-items-center rounded-full bg-[#083f86]/75 text-white ring-1 ring-white/50 backdrop-blur-md transition-colors hover:bg-[#083f86]/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white",
            )}
          >
            <PiXBold className="size-5" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
