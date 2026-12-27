import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  PiClockCounterClockwiseBold,
  PiMicrophoneFill,
  PiMusicNotesFill,
  PiSpinnerGapBold,
  PiStopFill,
  PiTrashBold,
  PiUploadSimpleBold,
  PiXBold,
} from "react-icons/pi";

import { AudioRecognitionFeedback } from "@/components/audioRecognition/AudioRecognitionFeedback";
import { AudioRecognitionSuccess } from "@/components/audioRecognition/AudioRecognitionSuccess";
import { AudioRippleCanvas } from "@/components/audioRecognition/AudioRippleCanvas";
import { useAudioRecognition } from "@/hooks/audioRecognition/useAudioRecognition";
import { useAudioRecognitionRedirect } from "@/hooks/audioRecognition/useAudioRecognitionRedirect";
import { cn } from "@/lib/utils";
import { headerStyles } from "@/styles";
import type {
  AudioRecognitionDialogProps,
  AudioRippleCanvasHandle,
} from "@/types/audioRecognition/components";
import type { AudioPulse } from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

const GLASS_CONTROL_CLASS =
  "bg-[#083f86]/75 text-white ring-1 ring-white/45 backdrop-blur-md transition-colors hover:bg-[#083f86]/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

const LISTENING_BAR_DELAYS = ["0ms", "140ms", "280ms", "90ms", "220ms"] as const;
const LISTENING_BAR_HEIGHTS = [16, 28, 38, 26, 18] as const;

const CENTER_MOTION_CSS = `
@keyframes scopify-audio-bar {
  0%, 100% { transform: scaleY(0.38); opacity: 0.78; }
  50% { transform: scaleY(1); opacity: 1; }
}
@keyframes scopify-audio-ring {
  0% { transform: scale(1); opacity: 0.55; }
  100% { transform: scale(1.9); opacity: 0; }
}
`;

function getArtistLine(track: Pick<PlayerTrack, "artists">): string {
  return track.artists
    .map((artist) => artist.name.trim())
    .filter((name) => name.length > 0)
    .join(" / ");
}

function hasFilePayload(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes("Files");
}

function AudioRecognitionStage({
  onOpenChange,
}: Pick<AudioRecognitionDialogProps, "onOpenChange">) {
  const { t } = useTranslation();
  const orbId = useId();
  const fileInputId = useId();
  const rippleRef = useRef<AudioRippleCanvasHandle | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const mainActionRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyPanelRef = useRef<HTMLDivElement>(null);
  const historyButtonRef = useRef<HTMLButtonElement>(null);
  const dragDepthRef = useRef(0);
  const { redirectTrack, redirectToTrack, stage } = useAudioRecognitionRedirect(
    rippleRef,
    onOpenChange,
  );

  const [historyOpen, setHistoryOpen] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const exiting = stage === "fade";

  const handleAudioPulse = useCallback((pulse: AudioPulse) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const x = 0.5 + (Math.random() * 2 - 1) * 0.075;
    const y = 0.5 + (Math.random() * 2 - 1) * 0.05;
    rippleRef.current?.injectDrop(x, y, pulse.radius, pulse.strength);

    const orb = mainActionRef.current;
    if (!orb || typeof orb.animate !== "function") return;
    const scale = Math.min(1.1, 1.02 + pulse.strength * 0.065);
    orb.animate(
      [
        { transform: "scale(1)" },
        { transform: `scale(${scale.toFixed(3)})` },
        { transform: "scale(1)" },
      ],
      { duration: 240, easing: "ease-out" },
    );
  }, []);

  const recognition = useAudioRecognition({ onAudioPulse: handleAudioPulse });

  useEffect(() => {
    if (!historyOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (historyPanelRef.current?.contains(target)) return;
      if (historyButtonRef.current?.contains(target)) return;
      setHistoryOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [historyOpen]);

  useLayoutEffect(() => {
    if (recognition.phase !== "matched") return;
    const top = recognition.results[0];
    if (!top) return;
    redirectToTrack(top.track, "match");
  }, [recognition.phase, recognition.results, redirectToTrack]);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || redirectTrack) return;
    setHistoryOpen(false);
    rippleRef.current?.injectDrop(0.5, 0.5, 0.048, 0.95);
    void recognition.recognizeFile(file);
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDraggingFile(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDraggingFile(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (!file || redirectTrack) return;
    setHistoryOpen(false);
    rippleRef.current?.injectDrop(0.5, 0.5, 0.048, 0.95);
    void recognition.recognizeFile(file);
  };

  const activeTrack = redirectTrack ?? recognition.results[0]?.track ?? null;
  const elapsedSeconds = (Math.floor(recognition.elapsedMs / 100) / 10).toFixed(1);
  const showMatched = Boolean(redirectTrack) || recognition.phase === "matched";
  const showFeedback =
    !showMatched && (recognition.phase === "error" || recognition.phase === "no-match");
  const isListening = recognition.phase === "listening" && !showMatched;
  const isPreparing = recognition.phase === "preparing" && !showMatched;
  const isMatching = recognition.phase === "matching" && !showMatched;
  const isCheckingClip = isListening && recognition.rollingStatus === "matching";
  const hasMinDuration = recognition.elapsedMs >= recognition.minDurationMs;
  const orbDisabled = showMatched || isPreparing || isMatching;

  // 准备麦克风和等待结果时，禁用按钮会使浏览器丢失键盘焦点。
  useEffect(() => {
    if (!isListening && !showFeedback) return;
    if (document.activeElement === document.body || document.activeElement === dialogRef.current) {
      mainActionRef.current?.focus({ preventScroll: true });
    }
  }, [isListening, showFeedback]);

  const handleOrbClick = () => {
    if (orbDisabled) return;
    setHistoryOpen(false);
    if (isListening) {
      recognition.stopCapture();
      return;
    }
    rippleRef.current?.injectDrop(0.5, 0.5, 0.05, 1.05);
    void recognition.startCapture();
  };

  const orbAriaLabel = (() => {
    if (isListening) {
      return hasMinDuration
        ? t("search.audioMatch.action.finish")
        : t("search.audioMatch.action.stop");
    }
    if (isPreparing) return t("search.audioMatch.badge.preparing");
    if (isMatching) return t("search.audioMatch.badge.matching");
    if (showMatched) return t("search.audioMatch.status.matchedRedirect");
    return t("search.audioMatch.action.start");
  })();

  const primaryLabel = (() => {
    if (showMatched && activeTrack) return activeTrack.title;
    if (isListening) {
      if (isCheckingClip) return t("search.audioMatch.status.checkingClip");
      if (recognition.silenceWarning) return t("search.audioMatch.status.silenceHint");
      if (recognition.rollingStatus === "no-match") {
        return t("search.audioMatch.status.listeningMore");
      }
      if (recognition.rollingStatus === "failed") return t("search.audioMatch.status.retrying");
      return t("search.audioMatch.badge.listening");
    }
    if (isPreparing) return t("search.audioMatch.badge.preparing");
    if (isMatching) {
      return recognition.inputMode === "file"
        ? t("search.audioMatch.status.matchingClip")
        : t("search.audioMatch.badge.matching");
    }
    return (
      <label htmlFor={orbId} className="pointer-events-auto cursor-pointer">
        {t("search.audioMatch.action.start")}
      </label>
    );
  })();

  const secondaryLabel = (() => {
    if (showMatched && activeTrack) {
      const artist = getArtistLine(activeTrack);
      return (
        <>
          {artist && <span className="truncate">{artist}</span>}
          <span className="shrink-0">
            {artist && "· "}
            {t("search.audioMatch.status.matchedRedirect")}
          </span>
        </>
      );
    }
    if (isMatching && recognition.inputMode === "microphone") {
      return t("search.audioMatch.status.captureFinished", { seconds: elapsedSeconds });
    }
    if (isListening) {
      if (!hasMinDuration) {
        return t("search.audioMatch.status.minDuration", {
          seconds: recognition.minDurationMs / 1000,
        });
      }
      return (
        <label
          htmlFor={orbId}
          className={cn(
            headerStyles.noDrag,
            GLASS_CONTROL_CLASS,
            "pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full px-4 py-2",
          )}
        >
          <PiStopFill aria-hidden="true" className="size-3.5" />
          {t("search.audioMatch.action.finish")}
        </label>
      );
    }
    if (recognition.phase !== "idle") return null;
    return (
      <label
        htmlFor={fileInputId}
        className="pointer-events-auto cursor-pointer underline-offset-4 hover:text-white hover:underline"
      >
        {t("search.audioMatch.status.idleHint")}
      </label>
    );
  })();

  return (
    <>
      <style>{CENTER_MOTION_CSS}</style>
      <Dialog.Overlay
        className={cn(
          "fixed inset-0 z-200 bg-[#1c8be0] transition-opacity duration-350 ease-out",
          stage === "reveal" && "bg-transparent",
          exiting ? "opacity-0" : "opacity-100",
        )}
      />
      <Dialog.Content
        ref={dialogRef}
        data-recognition-exit={stage}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "fixed inset-0 z-201 transition-all duration-350 ease-out outline-none",
          exiting
            ? "pointer-events-none opacity-0 motion-safe:scale-[1.015]"
            : "scale-100 opacity-100",
        )}
      >
        <Dialog.Title className="sr-only">{t("search.audioMatch.title")}</Dialog.Title>
        <AudioRippleCanvas ref={rippleRef} className={showMatched ? "pointer-events-none" : ""} />

        <input
          id={fileInputId}
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* 左上角关闭按钮 */}
        <Dialog.Close
          data-match-ui=""
          aria-label={t("common.action.close")}
          title={t("common.action.close")}
          className={cn(
            headerStyles.noDrag,
            GLASS_CONTROL_CLASS,
            "pointer-events-auto fixed top-14 left-6 z-202 grid size-10 cursor-pointer place-items-center rounded-full",
          )}
        >
          <PiXBold className="size-5" />
        </Dialog.Close>

        {/* 右上角轻量操作按钮 */}
        <div
          data-match-ui=""
          inert={showMatched}
          className={cn(
            headerStyles.noDrag,
            "pointer-events-auto fixed top-14 right-6 z-202 flex items-center gap-2.5",
          )}
        >
          <button
            type="button"
            aria-label={t("search.audioMatch.action.uploadFile")}
            title={t("search.audioMatch.action.uploadFile")}
            onClick={handleUploadClick}
            className={cn(
              GLASS_CONTROL_CLASS,
              "grid size-10 cursor-pointer place-items-center rounded-full",
            )}
          >
            <PiUploadSimpleBold className="size-4.5" />
          </button>

          <button
            ref={historyButtonRef}
            type="button"
            aria-label={t("search.audioMatch.action.history")}
            title={t("search.audioMatch.action.history")}
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((prev) => !prev)}
            className={cn(
              GLASS_CONTROL_CLASS,
              "grid size-10 cursor-pointer place-items-center rounded-full",
              historyOpen && "bg-[#083f86]/95 ring-white/75",
            )}
          >
            <PiClockCounterClockwiseBold className="size-4.5" />
          </button>
        </div>

        {/* 右上角历史记录紧凑浮层 */}
        {historyOpen && !showMatched && (
          <div
            ref={historyPanelRef}
            className={cn(
              headerStyles.noDrag,
              "pointer-events-auto fixed top-28 right-6 z-202 w-72 overflow-hidden rounded-2xl bg-[#083f86]/82 text-white shadow-2xl ring-1 ring-white/35 backdrop-blur-xl",
            )}
          >
            <div className="flex items-center justify-between border-b border-white/15 px-4 py-2.5">
              <span className="text-xs font-semibold tracking-wide text-white/90">
                {t("search.audioMatch.recentHistory")}
              </span>
              {recognition.history.length > 0 && (
                <button
                  type="button"
                  onClick={recognition.clearHistory}
                  className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <PiTrashBold className="size-3" />
                  <span>{t("search.audioMatch.action.clearHistory")}</span>
                </button>
              )}
            </div>

            {recognition.history.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-white/65">
                {t("search.audioMatch.historyEmpty")}
              </div>
            ) : (
              <ul className="max-h-72 overflow-y-auto py-1.5">
                {recognition.history.map((entry) => {
                  const artistLine = getArtistLine(entry.track);
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => redirectToTrack(entry.track, "history")}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left transition-colors hover:bg-white/12"
                      >
                        <PiMusicNotesFill className="size-3.5 shrink-0 text-white/75" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-white">
                            {entry.track.title}
                          </div>
                          {artistLine && (
                            <div className="truncate text-[11px] text-white/65">{artistLine}</div>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* 只压暗中心区域，保留外围浪花的像素边缘和划水交互。 */}
        <div
          aria-hidden="true"
          data-match-ui=""
          className="pointer-events-none absolute inset-0 bg-radial-[ellipse_28rem_19rem_at_50%_calc(50%+3rem)] from-[#033872]/95 via-[#033e80]/80 via-45% to-transparent"
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white">
          {showFeedback ? (
            <AudioRecognitionFeedback
              ref={mainActionRef}
              errorCode={recognition.errorCode}
              inputMode={recognition.inputMode}
              minDurationMs={recognition.minDurationMs}
              onRetry={handleOrbClick}
              onUpload={handleUploadClick}
            />
          ) : (
            <>
              <div
                data-match-orb=""
                className="relative grid size-28 shrink-0 place-items-center sm:size-32"
              >
                {isListening && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/60 motion-reduce:hidden"
                      style={{
                        animation: "scopify-audio-ring 2s ease-out infinite",
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full border border-white/45 motion-reduce:hidden"
                      style={{
                        animation: "scopify-audio-ring 2s ease-out 1s infinite",
                      }}
                    />
                  </>
                )}

                {isPreparing && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-3 rounded-full border-2 border-white/25 border-t-white motion-safe:animate-spin"
                  />
                )}

                <button
                  id={orbId}
                  ref={mainActionRef}
                  type="button"
                  disabled={orbDisabled}
                  aria-label={orbAriaLabel}
                  title={showMatched ? undefined : orbAriaLabel}
                  onClick={handleOrbClick}
                  className={cn(
                    headerStyles.noDrag,
                    "pointer-events-auto relative grid size-full place-items-center rounded-full border-2 border-white/80 bg-linear-to-b from-white to-[#e2f6ff] text-[#075fb7] shadow-[0_8px_28px_#00245540,0_0_0_22px_#bdeaff1f] ring-10 ring-white/25 transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-10 focus-visible:outline-white",
                    orbDisabled
                      ? "cursor-default"
                      : "cursor-pointer hover:ring-white/40 motion-safe:hover:scale-105 motion-safe:active:scale-95",
                  )}
                >
                  {isListening ? (
                    <span aria-hidden="true" className="flex flex-col items-center gap-2">
                      <span className="flex h-10 items-center gap-1.5">
                        {isCheckingClip ? (
                          <PiSpinnerGapBold className="size-10 motion-safe:animate-spin" />
                        ) : (
                          LISTENING_BAR_HEIGHTS.map((height, index) => (
                            <span
                              key={index}
                              className="w-1.5 rounded-full bg-current motion-safe:animate-[scopify-audio-bar_0.9s_ease-in-out_infinite]"
                              style={{ height, animationDelay: LISTENING_BAR_DELAYS[index] }}
                            />
                          ))
                        )}
                      </span>
                      <span className="text-sm font-semibold tabular-nums">
                        {t("search.audioMatch.status.elapsed", {
                          elapsed: elapsedSeconds,
                          max: recognition.maxDurationMs / 1000,
                        })}
                      </span>
                    </span>
                  ) : isMatching ? (
                    <PiSpinnerGapBold className="size-12 motion-safe:animate-spin" />
                  ) : showMatched ? (
                    <AudioRecognitionSuccess />
                  ) : (
                    <PiMicrophoneFill className="size-11 sm:size-12" />
                  )}
                </button>
              </div>

              {/* 只播报识别状态，不让持续更新的录音计时打断读屏。 */}
              <div
                data-match-ui=""
                className="relative mt-8 flex h-15 w-full max-w-sm shrink-0 flex-col items-center gap-2 text-shadow-[0_1px_4px_#03255d55]"
              >
                <div
                  role="status"
                  aria-atomic="true"
                  className={cn(
                    "w-full shrink-0 text-xl font-semibold tracking-wide text-balance sm:text-2xl",
                    showMatched && "truncate",
                  )}
                >
                  {primaryLabel}
                </div>

                {secondaryLabel && (
                  <div className="flex max-w-full shrink-0 gap-1.5 text-sm font-medium tracking-wide text-sky-50">
                    {secondaryLabel}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* 整页拖放音频文件提示 */}
        {draggingFile && !showMatched && (
          <div className="pointer-events-none fixed inset-5 z-203 grid place-items-center rounded-3xl border-2 border-dashed border-white/80 bg-[#083f86]/35 backdrop-blur-xs">
            <div className="flex items-center gap-2.5 rounded-full bg-[#083f86]/88 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/50">
              <PiUploadSimpleBold className="size-4.5" />
              <span>{t("search.audioMatch.status.dropFile")}</span>
            </div>
          </div>
        )}
      </Dialog.Content>
    </>
  );
}

/** 打开时挂载全屏《风之杖》海面与听歌识曲舞台，关闭时不占用麦克风。 */
export function AudioRecognitionDialog({ open, onOpenChange }: AudioRecognitionDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {open ? <AudioRecognitionStage onOpenChange={onOpenChange} /> : null}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
