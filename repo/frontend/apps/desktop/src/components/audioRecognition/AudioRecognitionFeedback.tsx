import { Button } from "@scopify/ui/shadcn/components/button";
import { Dialog } from "radix-ui";
import { useTranslation } from "react-i18next";
import {
  PiArrowClockwiseBold,
  PiMagnifyingGlassMinusBold,
  PiMicrophoneBold,
  PiTimerBold,
  PiUploadSimpleBold,
  PiWarningCircleBold,
  PiWaveformSlashBold,
} from "react-icons/pi";

import { cn } from "@/lib/utils";
import { headerStyles } from "@/styles";
import type { AudioRecognitionFeedbackProps } from "@/types/audioRecognition/components";

/** 在原识曲弹窗里保留最终结果，选择文件时取消文件选择也能回到这里。 */
export function AudioRecognitionFeedback({
  ref,
  errorCode,
  inputMode,
  minDurationMs,
  onRetry,
  onUpload,
}: AudioRecognitionFeedbackProps) {
  const { t } = useTranslation();
  const isFile = inputMode === "file";
  const uploadFirst = isFile || errorCode === "permission-denied" || errorCode === "no-audio-input";
  const { Icon, title, detail } = (() => {
    switch (errorCode) {
      case null:
        return {
          Icon: PiMagnifyingGlassMinusBold,
          title: t("search.audioMatch.status.noMatch"),
          detail: isFile
            ? t("search.audioMatch.status.noFileMatchHint")
            : t("search.audioMatch.status.noMatchHint"),
        };
      case "recording-too-short":
        return {
          Icon: PiTimerBold,
          title: t("search.audioMatch.status.tooShort"),
          detail: t("search.audioMatch.error.recording-too-short", {
            seconds: minDurationMs / 1000,
          }),
        };
      case "audio-too-quiet":
        return {
          Icon: PiWaveformSlashBold,
          title: t("search.audioMatch.status.tooQuiet"),
          detail: t("search.audioMatch.error.audio-too-quiet"),
        };
      default: {
        const messages = {
          "unsupported-provider": t("search.audioMatch.error.unsupported-provider"),
          "permission-denied": t("search.audioMatch.error.permission-denied"),
          "loopback-unavailable": t("search.audioMatch.error.loopback-unavailable"),
          "no-audio-input": t("search.audioMatch.error.no-audio-input"),
          "decode-failed": t("search.audioMatch.error.decode-failed"),
          "fingerprint-failed": t("search.audioMatch.error.fingerprint-failed"),
          "network-failed": t("search.audioMatch.error.network-failed"),
        };
        return {
          Icon: PiWarningCircleBold,
          title: t("search.audioMatch.status.failed"),
          detail: messages[errorCode],
        };
      }
    }
  })();

  const microphone = {
    Icon: isFile ? PiMicrophoneBold : PiArrowClockwiseBold,
    label: isFile ? t("search.audioMatch.action.useMic") : t("search.audioMatch.action.retry"),
    onClick: onRetry,
  };
  const upload = {
    Icon: PiUploadSimpleBold,
    label: isFile
      ? t("search.audioMatch.action.changeFile")
      : t("search.audioMatch.action.uploadFile"),
    onClick: onUpload,
  };
  const actions = uploadFirst ? [upload, microphone] : [microphone, upload];

  return (
    <section
      className={cn(
        headerStyles.noDrag,
        "pointer-events-auto w-full max-w-sm rounded-3xl border border-white/25 bg-[#073a77]/90 px-6 py-7 shadow-2xl backdrop-blur-xl motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:fade-in",
      )}
    >
      <div role="alert" aria-atomic="true">
        <div className="mx-auto mb-5 grid size-16 place-items-center rounded-full bg-sky-50 text-[#075fb7] ring-6 ring-white/15">
          <Icon aria-hidden="true" className="size-8" />
        </div>
        <h2 className="text-xl font-semibold text-balance">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-balance text-sky-100">{detail}</p>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {errorCode === "unsupported-provider" ? (
          <Dialog.Close asChild>
            <Button
              ref={ref}
              className="cursor-pointer rounded-full bg-white text-[#07549c] hover:bg-sky-100"
            >
              {t("common.action.close")}
            </Button>
          </Dialog.Close>
        ) : (
          actions.map(({ Icon: ActionIcon, label, onClick }, index) => (
            <Button
              key={label}
              ref={index === 0 ? ref : undefined}
              type="button"
              size="lg"
              onClick={onClick}
              className={cn(
                "cursor-pointer rounded-full font-semibold focus-visible:ring-sky-200 has-[>svg]:px-5",
                index === 0
                  ? "bg-white text-[#07549c] hover:bg-sky-100"
                  : "bg-white/10 text-white ring-1 ring-white/35 hover:bg-white/20",
              )}
            >
              <ActionIcon aria-hidden="true" />
              {label}
            </Button>
          ))
        )}
      </div>
    </section>
  );
}
