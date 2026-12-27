import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  PiArrowCounterClockwiseBold,
  PiCheckBold,
  PiClockCounterClockwiseBold,
  PiFileAudioBold,
  PiFingerprintBold,
  PiMicrophoneFill,
  PiMusicNotesBold,
  PiPlayFill,
  PiTrashBold,
  PiUploadSimpleBold,
  PiWarningCircleBold,
  PiXBold,
} from "react-icons/pi";
import { toast } from "sonner";

import { AudioRippleCanvas } from "@/components/audioRecognition/AudioRippleCanvas";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSmartRouter } from "@/hooks/core/useSmartRouter";
import { useAudioRecognition } from "@/hooks/audioRecognition/useAudioRecognition";
import { buildSearchUrl } from "@/lib/search/searchCategory";
import { cn } from "@/lib/utils";
import { usePlayerStore } from "@/store/module/player";
import { useSearchStore } from "@/store/module/search";
import { headerStyles } from "@/styles";
import type {
  AudioRecognitionDialogProps,
  AudioRippleCanvasHandle,
} from "@/types/audioRecognition/components";
import type { PlayerTrack } from "@/types/player/model";

const RING_RADIUS = 50;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatArtists(track: PlayerTrack): string {
  return track.artists.map((artist) => artist.name).join(" / ");
}

function buildTrackKeyword(track: PlayerTrack): string {
  const artist = track.artists[0]?.name?.trim();
  return artist ? `${track.title} ${artist}` : track.title;
}

function WaveSamplerScene({ onOpenChange }: Pick<AudioRecognitionDialogProps, "onOpenChange">) {
  const { t } = useTranslation();
  const smartRouter = useSmartRouter();
  const recognition = useAudioRecognition();
  const {
    phase,
    elapsedMs,
    maxDurationMs,
    minDurationMs,
    history,
    results,
    canConfirm,
    errorCode,
    silenceWarning,
  } = recognition;

  const [isDragOver, setIsDragOver] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const rippleRef = useRef<AudioRippleCanvasHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const redirectedIdRef = useRef<string | null>(null);

  const navigateToSearch = (track: PlayerTrack, withToast: boolean) => {
    const keyword = buildTrackKeyword(track);
    useSearchStore.getState().setQuery(keyword);
    useSearchStore.getState().addRecent({ category: "All", keyword });
    if (withToast) {
      toast.success(t("search.audioMatch.toast.matchedRedirect", { title: track.title }));
    }
    onOpenChange(false);
    smartRouter.push(buildSearchUrl(keyword, "All"));
  };

  useEffect(() => {
    if (phase !== "matched") {
      redirectedIdRef.current = null;
      return;
    }
    const top = results[0]?.track;
    if (!top) return;
    const key = `${top.ref.provider}:${top.ref.id}`;
    if (redirectedIdRef.current === key) return;
    redirectedIdRef.current = key;
    navigateToSearch(top, true);
  });

  const handlePlayTrack = (track: PlayerTrack) => {
    void usePlayerStore.getState().playTrack(track);
    onOpenChange(false);
  };

  const handleFilePick = (file?: File) => {
    if (!file) return;
    setShowHistory(false);
    void recognition.recognizeFile(file);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!event.dataTransfer.types.includes("Files")) return;
    event.dataTransfer.dropEffect = "copy";
    setIsDragOver(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    const target = event.relatedTarget;
    if (target instanceof Node && event.currentTarget.contains(target)) return;
    setIsDragOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    handleFilePick(event.dataTransfer.files[0]);
  };

  const failed = phase === "no-match" || phase === "error";
  const progress = Math.min(1, elapsedMs / maxDurationMs);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
  const minAngle = (minDurationMs / maxDurationMs) * Math.PI * 2 - Math.PI / 2;
  const tickX1 = 56 + Math.cos(minAngle) * (RING_RADIUS - 4);
  const tickY1 = 56 + Math.sin(minAngle) * (RING_RADIUS - 4);
  const tickX2 = 56 + Math.cos(minAngle) * (RING_RADIUS + 4);
  const tickY2 = 56 + Math.sin(minAngle) * (RING_RADIUS + 4);
  const remainingSec = Math.max(1, Math.ceil((minDurationMs - elapsedMs) / 1000));

  const statusLabel = {
    idle: t("search.audioMatch.badge.preparing"),
    listening: t("search.audioMatch.badge.listening"),
    captured: t("search.audioMatch.badge.captured"),
    matching: t("search.audioMatch.badge.matching"),
    matched: t("search.audioMatch.badge.matched"),
    "no-match": t("search.audioMatch.badge.noMatch"),
    error: t("search.audioMatch.badge.error"),
  }[phase];

  const hintText = (() => {
    switch (phase) {
      case "error":
        return t(`search.audioMatch.error.${errorCode ?? "network-failed"}`);
      case "no-match":
        return t("search.audioMatch.status.noMatch");
      case "matching":
        return t("search.audioMatch.status.matchingClip");
      case "captured":
        return t("search.audioMatch.status.capturedReady", {
          seconds: Math.round(elapsedMs / 100) / 10,
        });
      case "listening":
        if (silenceWarning) return t("search.audioMatch.status.silenceHint");
        if (canConfirm) {
          return t("search.audioMatch.status.readyToConfirm", { seconds: maxDurationMs / 1000 });
        }
        return t("search.audioMatch.status.listeningHint", { seconds: minDurationMs / 1000 });
      default:
        return t("search.audioMatch.status.listeningHint", { seconds: minDurationMs / 1000 });
    }
  })();

  const CoreIcon =
    phase === "matching"
      ? PiFingerprintBold
      : phase === "captured"
        ? PiCheckBold
        : PiMicrophoneFill;

  return (
    <div
      className="relative size-full overflow-hidden text-[#eefbf7]"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 铺满整个视口的 3D+2D 音频驱动波浪场景 */}
      <AudioRippleCanvas
        ref={rippleRef}
        history={recognition.soundHistory}
        phase={phase}
        className="absolute inset-0"
      />

      {/* 右上角状态指示与可选历史记录入口 */}
      <div
        className={cn(headerStyles.noDrag, "fixed top-14 right-6 z-202 flex items-center gap-2")}
      >
        <span className="inline-flex h-10 items-center gap-2 rounded-full bg-black/30 px-4 text-xs font-medium tracking-wide text-white/85 ring-1 ring-white/12 backdrop-blur-md">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 rounded-full",
              phase === "listening" && "animate-pulse bg-[#5ef2d6] shadow-[0_0_10px_#5ef2d6]",
              phase === "captured" && "bg-[#5ef2d6]",
              phase === "matching" && "animate-pulse bg-amber-300 shadow-[0_0_10px_#fcd34d]",
              failed && "bg-red-400",
              phase === "idle" && "bg-white/45",
            )}
          />
          {statusLabel}
        </span>

        {history.length > 0 ? (
          <button
            type="button"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((visible) => !visible)}
            className={cn(
              "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-medium ring-1 backdrop-blur-md transition-colors",
              showHistory
                ? "bg-white/20 text-white ring-white/25"
                : "bg-black/30 text-white/80 ring-white/12 hover:bg-white/14 hover:text-white",
            )}
          >
            <PiClockCounterClockwiseBold className="size-4" />
            <span>{t("search.audioMatch.action.history")}</span>
          </button>
        ) : null}
      </div>

      {/* 中央极简交互核心：点击可向全屏波浪注入水花 */}
      <div className="pointer-events-none fixed inset-0 z-201 flex flex-col items-center justify-center px-6 text-center">
        {failed ? (
          <div className="pointer-events-auto flex max-w-md flex-col items-center gap-5 rounded-3xl bg-black/38 px-8 py-8 ring-1 ring-white/12 backdrop-blur-xl">
            <div className="grid size-14 place-items-center rounded-full bg-red-500/18 text-red-300 ring-1 ring-red-400/30">
              <PiWarningCircleBold className="size-7" />
            </div>
            <p className="text-sm leading-relaxed text-white/85">{hintText}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={recognition.startCapture}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#1ed760] px-5 text-sm font-semibold text-black transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <PiArrowCounterClockwiseBold className="size-4" />
                {t("search.audioMatch.action.rerecord")}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-4 text-sm font-medium text-white ring-1 ring-white/16 transition-colors hover:bg-white/20"
              >
                <PiUploadSimpleBold className="size-4" />
                {t("search.audioMatch.action.uploadFile")}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5">
            <div className="relative flex size-[112px] items-center justify-center">
              <svg
                viewBox="0 0 112 112"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 size-full -rotate-90"
              >
                <circle
                  cx="56"
                  cy="56"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <line
                  x1={tickX1}
                  y1={tickY1}
                  x2={tickX2}
                  y2={tickY2}
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#5ef2d6"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-100 ease-linear"
                />
              </svg>

              <button
                type="button"
                aria-label={t("search.audioMatch.action.pulseWave")}
                onClick={() => rippleRef.current?.pulseCenter()}
                className="pointer-events-auto grid size-[82px] cursor-pointer place-items-center rounded-full bg-[#061c21]/55 text-[#eefbf7] shadow-[0_0_40px_-8px_rgba(94,242,214,0.45)] ring-1 ring-white/22 backdrop-blur-xl transition-transform hover:scale-105 active:scale-95"
              >
                <CoreIcon
                  className={cn(
                    "size-8",
                    phase === "matching" && "animate-pulse text-[#5ef2d6]",
                    phase === "captured" && "text-[#5ef2d6]",
                  )}
                />
              </button>
            </div>

            {phase !== "matching" ? (
              <div className="font-mono text-3xl font-light tracking-wider text-white tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]">
                {(elapsedMs / 1000).toFixed(1).padStart(4, "0")}
                <span className="ml-1.5 text-sm font-normal text-white/55">
                  / {(maxDurationMs / 1000).toFixed(0)}s
                </span>
              </div>
            ) : null}

            <p className="max-w-md text-sm text-white/78 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
              {hintText}
            </p>
          </div>
        )}
      </div>

      {/* 底部极简操作坞 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(event) => {
          handleFilePick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {!failed ? (
        <div
          className={cn(
            headerStyles.noDrag,
            "fixed bottom-10 left-1/2 z-202 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/36 p-1.5 ring-1 ring-white/14 backdrop-blur-xl",
          )}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
          >
            <PiUploadSimpleBold className="size-4" />
            <span>{t("search.audioMatch.action.uploadFile")}</span>
          </button>

          <button
            type="button"
            onClick={recognition.startCapture}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
          >
            <PiArrowCounterClockwiseBold className="size-4" />
            <span>{t("search.audioMatch.action.rerecord")}</span>
          </button>

          <button
            type="button"
            disabled={!canConfirm || phase === "matching"}
            onClick={recognition.confirmCapture}
            className={cn(
              "inline-flex h-10 min-w-[116px] items-center justify-center gap-1.5 rounded-full px-5 text-xs font-semibold transition-all",
              canConfirm && phase !== "matching"
                ? "cursor-pointer bg-[#5ef2d6] text-[#04181a] shadow-[0_0_24px_-4px_rgba(94,242,214,0.65)] hover:bg-[#7ff6df] active:scale-[0.97]"
                : "cursor-not-allowed bg-white/10 text-white/45",
            )}
          >
            {phase === "matching" ? (
              <>
                <PiFingerprintBold className="size-4 animate-pulse" />
                <span>{t("search.audioMatch.badge.matching")}</span>
              </>
            ) : canConfirm ? (
              <>
                <PiCheckBold className="size-4" />
                <span>{t("search.audioMatch.action.confirm")}</span>
              </>
            ) : (
              <span>{t("search.audioMatch.action.waitSeconds", { seconds: remainingSec })}</span>
            )}
          </button>
        </div>
      ) : null}

      {/* 右上角可选历史记录浮层：点击条目直接跳转搜索页 */}
      {showHistory && history.length > 0 ? (
        <aside
          className={cn(
            headerStyles.noDrag,
            "fixed top-27 right-6 z-203 flex max-h-[min(420px,calc(100dvh-160px))] w-[min(340px,calc(100vw-48px))] flex-col overflow-hidden rounded-2xl bg-[#061318]/88 ring-1 ring-white/14 backdrop-blur-2xl",
          )}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="text-xs font-semibold tracking-wide text-white/90">
              {t("search.audioMatch.recentHistory")}
            </span>
            <button
              type="button"
              onClick={recognition.clearHistory}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[11px] text-white/55 transition-colors hover:bg-white/10 hover:text-white"
            >
              <PiTrashBold className="size-3.5" />
              {t("search.audioMatch.action.clearHistory")}
            </button>
          </div>
          <ScrollArea className="flex-1 p-2">
            <div className="space-y-1">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => navigateToSearch(entry.track, false)}
                  className="flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-white/10"
                >
                  <div className="size-9 shrink-0 overflow-hidden rounded-lg bg-white/10">
                    {entry.track.album?.coverUrl ? (
                      <img
                        src={entry.track.album.coverUrl}
                        alt={entry.track.title}
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-white/45">
                        <PiMusicNotesBold className="size-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-white/92">
                      {entry.track.title}
                    </div>
                    <div className="truncate text-[11px] text-white/55">
                      {formatArtists(entry.track)}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={t("search.audioMatch.action.playNow")}
                    onClick={(event) => {
                      event.stopPropagation();
                      handlePlayTrack(entry.track);
                    }}
                    className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full bg-white/8 text-white/80 transition-colors hover:bg-[#5ef2d6] hover:text-[#04181a]"
                  >
                    <PiPlayFill className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </ScrollArea>
        </aside>
      ) : null}

      {/* 拖拽上传音频提示 */}
      {isDragOver ? (
        <div className="pointer-events-none fixed inset-6 z-204 grid place-content-center justify-items-center gap-3 rounded-3xl border-2 border-dashed border-[#5ef2d6]/80 bg-[#041217]/82 text-center backdrop-blur-xl">
          <PiFileAudioBold className="size-11 text-[#5ef2d6]" />
          <span className="text-base font-medium text-white">
            {t("search.audioMatch.status.dropFile")}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * 全视口听歌识曲波浪模态页：打开即开启麦克风实时采录，以 3D+2D 声波着色器铺满屏幕，
 * 识别命中后自动关闭并跳转到搜索结果页。
 */
export function AudioRecognitionDialog({ open, onOpenChange }: AudioRecognitionDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-[#02070a]/85 backdrop-blur-md" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="fixed inset-0 z-201 outline-none"
        >
          <Dialog.Title className="sr-only">{t("search.audioMatch.title")}</Dialog.Title>

          <Dialog.Close
            aria-label={t("common.action.close")}
            className={cn(
              headerStyles.noDrag,
              "pointer-events-auto fixed top-14 left-6 z-202 grid size-10 cursor-pointer place-items-center rounded-full bg-white/10 text-[#f7f0e2] ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/18 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#73977d]",
            )}
          >
            <PiXBold className="size-5" />
          </Dialog.Close>

          <WaveSamplerScene onOpenChange={onOpenChange} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
