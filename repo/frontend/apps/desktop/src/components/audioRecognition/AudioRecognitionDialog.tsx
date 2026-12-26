import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@scopify/ui/shadcn/components/dialog";
import {
  AlertCircle,
  AudioLines,
  FileAudio,
  ListPlus,
  Loader2,
  Mic,
  MonitorSpeaker,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";

import { ScrollArea } from "@/components/ui/scroll-area";
import { useAudioRecognition } from "@/hooks/audioRecognition/useAudioRecognition";
import { cn, formatDuration } from "@/lib/utils";
import { usePlayerStore } from "@/store/module/player";
import type { AudioRecognitionDialogProps } from "@/types/audioRecognition/components";
import type { AudioRecognitionInputMode } from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

const INPUT_MODES: readonly {
  id: AudioRecognitionInputMode;
  icon: typeof MonitorSpeaker;
  labelKey:
    | "search.audioMatch.mode.system"
    | "search.audioMatch.mode.microphone"
    | "search.audioMatch.mode.file";
}[] = [
  { id: "system", icon: MonitorSpeaker, labelKey: "search.audioMatch.mode.system" },
  { id: "microphone", icon: Mic, labelKey: "search.audioMatch.mode.microphone" },
  { id: "file", icon: FileAudio, labelKey: "search.audioMatch.mode.file" },
];

function formatArtists(track: PlayerTrack): string {
  return track.artists.map((artist) => artist.name).join(" / ");
}

/**
 * 听歌识曲弹窗：支持系统声音内录、麦克风收音、本地音频文件导入，以及最近识曲记录展示。
 */
export function AudioRecognitionDialog({ open, onOpenChange }: AudioRecognitionDialogProps) {
  const { t } = useTranslation();
  const recognition = useAudioRecognition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const isBusy = recognition.phase === "listening" || recognition.phase === "matching";
  const topResult = recognition.results[0] ?? null;
  const otherResults = recognition.results.slice(1);
  const pulseScale = 1 + recognition.audioLevel * 0.45;
  const ringOpacity = 0.2 + recognition.audioLevel * 0.55;

  const stopRef = useRef(recognition.stop);
  stopRef.current = recognition.stop;

  useEffect(() => {
    if (!open) {
      stopRef.current(false);
    }
  }, [open]);

  const handlePlayTrack = (track: PlayerTrack) => {
    void usePlayerStore.getState().playTrack(track);
    onOpenChange(false);
  };

  const handleAddToQueue = (track: PlayerTrack) => {
    usePlayerStore.getState().appendQueueItems([track]);
  };

  const handleFilePick = (file: File | null | undefined) => {
    if (!file) return;
    void recognition.recognizeFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files[0];
    handleFilePick(file);
  };

  const renderPrimaryStage = () => {
    if (recognition.phase === "matched" && topResult) {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-xl border border-border bg-surface-raised/80 p-4">
            <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-surface-sunken">
              {topResult.track.album?.coverUrl ? (
                <img
                  src={topResult.track.album.coverUrl}
                  alt={topResult.track.title}
                  className="size-full object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center text-content-subtle">
                  <AudioLines className="size-8" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="truncate text-base font-semibold text-content">
                {topResult.track.title}
              </div>
              <div className="truncate text-sm text-content-muted">
                {formatArtists(topResult.track)}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {topResult.track.album?.title ? (
                  <span className="truncate text-xs text-content-subtle">
                    {topResult.track.album.title}
                  </span>
                ) : null}
                {topResult.startTimeMs !== null ? (
                  <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-medium text-brand tabular-nums">
                    {t("search.audioMatch.matchOffset", {
                      time: formatDuration(topResult.startTimeMs),
                    })}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handlePlayTrack(topResult.track)}
              className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand-hover"
            >
              <Play className="size-4 fill-current" />
              {t("search.audioMatch.action.playNow")}
            </button>
            <button
              type="button"
              onClick={() => handleAddToQueue(topResult.track)}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-surface-raised px-4 text-sm font-medium text-content transition-colors hover:bg-accent"
            >
              <ListPlus className="size-4" />
              {t("search.audioMatch.action.addToQueue")}
            </button>
            <button
              type="button"
              onClick={() => recognition.reset()}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-surface-raised px-4 text-sm font-medium text-content-muted transition-colors hover:bg-accent hover:text-content"
            >
              <RotateCcw className="size-4" />
              {t("search.audioMatch.action.retry")}
            </button>
          </div>

          {otherResults.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-content-subtle">
                {t("search.audioMatch.otherResults")}
              </div>
              <div className="space-y-1">
                {otherResults.slice(0, 4).map((item) => (
                  <div
                    key={item.track.ref.id}
                    className="flex items-center gap-3 rounded-lg border border-border/70 bg-surface-sunken/50 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-content">
                        {item.track.title}
                      </div>
                      <div className="truncate text-xs text-content-muted">
                        {formatArtists(item.track)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={t("search.audioMatch.action.playNow")}
                      onClick={() => handlePlayTrack(item.track)}
                      className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-content-muted transition-colors hover:bg-accent hover:text-content"
                    >
                      <Play className="size-3.5 fill-current" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      );
    }

    if (recognition.phase === "no-match" || recognition.phase === "error") {
      const message =
        recognition.phase === "no-match"
          ? t("search.audioMatch.status.noMatch")
          : t(`search.audioMatch.error.${recognition.errorCode ?? "network-failed"}`);
      const canSwitchToMic =
        recognition.phase === "error" &&
        (recognition.errorCode === "loopback-unavailable" ||
          recognition.errorCode === "permission-denied") &&
        recognition.inputMode === "system";

      return (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-surface-sunken/40 px-6 py-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-destructive/12 text-destructive">
            <AlertCircle className="size-6" />
          </div>
          <p className="max-w-sm text-sm text-content-muted">{message}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {canSwitchToMic ? (
              <button
                type="button"
                onClick={() => void recognition.start("microphone")}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-medium text-brand-foreground transition-colors hover:bg-brand-hover"
              >
                <Mic className="size-4" />
                {t("search.audioMatch.action.switchMic")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() =>
                recognition.inputMode === "file" ? recognition.reset() : void recognition.start()
              }
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface-raised px-4 text-sm font-medium text-content transition-colors hover:bg-accent"
            >
              <RotateCcw className="size-4" />
              {t("search.audioMatch.action.retry")}
            </button>
          </div>
        </div>
      );
    }

    if (recognition.inputMode === "file") {
      return (
        <div className="space-y-3">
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
          <button
            type="button"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className={cn(
              "flex w-full cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              isDragOver
                ? "border-brand bg-brand/10"
                : "border-border bg-surface-sunken/40 hover:border-brand/60 hover:bg-surface-sunken/70",
            )}
          >
            {isBusy ? (
              <Loader2 className="size-9 animate-spin text-brand" />
            ) : (
              <Upload className="size-9 text-content-muted" />
            )}
            <span className="text-sm font-medium text-content">
              {isBusy
                ? t("search.audioMatch.status.matching", {
                    attempt: 1,
                    max: 1,
                  })
                : t("search.audioMatch.action.pickFile")}
            </span>
            <span className="max-w-sm text-xs text-content-subtle">
              {t("search.audioMatch.fileHint")}
            </span>
          </button>
        </div>
      );
    }

    const ActiveIcon = recognition.inputMode === "microphone" ? Mic : AudioLines;
    const statusText =
      recognition.phase === "matching"
        ? t("search.audioMatch.status.matching", {
            attempt: recognition.attempt,
            max: recognition.maxAttempts,
          })
        : recognition.phase === "listening"
          ? t("search.audioMatch.status.listening", {
              attempt: Math.max(1, recognition.attempt + 1),
              max: recognition.maxAttempts,
            })
          : recognition.inputMode === "microphone"
            ? t("search.audioMatch.status.idleMicrophone")
            : t("search.audioMatch.status.idleSystem");

    return (
      <div className="flex flex-col items-center gap-5 rounded-xl border border-border bg-surface-sunken/35 px-6 py-8">
        <div className="relative flex size-28 items-center justify-center">
          {isBusy ? (
            <>
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-full bg-brand/25 transition-transform duration-100"
                style={{
                  opacity: ringOpacity,
                  transform: `scale(${pulseScale.toFixed(3)})`,
                }}
              />
              <span
                aria-hidden
                className="pointer-events-none absolute inset-2 animate-ping rounded-full bg-brand/20"
              />
            </>
          ) : null}
          <button
            type="button"
            aria-label={t(
              isBusy ? "search.audioMatch.action.stop" : "search.audioMatch.action.start",
            )}
            onClick={() => (isBusy ? recognition.stop(false) : void recognition.start())}
            className={cn(
              "relative z-10 flex size-20 cursor-pointer items-center justify-center rounded-full shadow-lg transition-all hover:scale-105",
              isBusy
                ? "bg-brand text-brand-foreground"
                : "bg-surface-raised text-content ring-1 ring-border hover:bg-brand hover:text-brand-foreground",
            )}
          >
            {recognition.phase === "matching" ? (
              <Loader2 className="size-8 animate-spin" />
            ) : (
              <ActiveIcon className="size-8" />
            )}
          </button>
        </div>

        <div className="space-y-1.5 text-center">
          <div className="text-sm font-medium text-content">{statusText}</div>
          {recognition.silenceWarning && isBusy ? (
            <div className="text-xs text-amber-500">
              {t("search.audioMatch.status.silenceWarning")}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => (isBusy ? recognition.stop(false) : void recognition.start())}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-5 text-sm font-medium transition-colors",
            isBusy
              ? "border border-border bg-surface-raised text-content hover:bg-accent"
              : "bg-brand text-brand-foreground hover:bg-brand-hover",
          )}
        >
          {isBusy ? (
            <>
              <Square className="size-3.5 fill-current" />
              {t("search.audioMatch.action.stop")}
            </>
          ) : (
            <>
              <AudioLines className="size-4" />
              {t("search.audioMatch.action.start")}
            </>
          )}
        </button>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-surface-overlay text-content sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <AudioLines className="size-4 text-brand" />
            {t("search.audioMatch.title")}
          </DialogTitle>
          <DialogDescription className="text-xs text-content-muted">
            {t("search.audioMatch.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 rounded-lg bg-content/8 p-1">
          {INPUT_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = recognition.inputMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => recognition.changeInputMode(mode.id)}
                className={cn(
                  "flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors",
                  active
                    ? "bg-surface-raised text-content shadow-sm"
                    : "text-content-muted hover:text-content",
                )}
              >
                <Icon className="size-3.5" />
                {t(mode.labelKey)}
              </button>
            );
          })}
        </div>

        {renderPrimaryStage()}

        {!isBusy && recognition.history.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-content-subtle">
                {t("search.audioMatch.recentHistory")}
              </span>
              <button
                type="button"
                onClick={() => recognition.clearHistory()}
                className="inline-flex cursor-pointer items-center gap-1 text-xs text-content-subtle transition-colors hover:text-content-muted"
              >
                <Trash2 className="size-3" />
                {t("search.audioMatch.action.clearHistory")}
              </button>
            </div>
            <ScrollArea className="max-h-40 pr-2">
              <div className="space-y-1">
                {recognition.history.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent"
                  >
                    <div className="size-8 shrink-0 overflow-hidden rounded bg-surface-sunken">
                      {entry.track.album?.coverUrl ? (
                        <img
                          src={entry.track.album.coverUrl}
                          alt={entry.track.title}
                          className="size-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-content">
                        {entry.track.title}
                      </div>
                      <div className="truncate text-[11px] text-content-muted">
                        {formatArtists(entry.track)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={t("search.audioMatch.action.playNow")}
                      onClick={() => handlePlayTrack(entry.track)}
                      className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-content-muted transition-colors hover:bg-surface-raised hover:text-content"
                    >
                      <Play className="size-3.5 fill-current" />
                    </button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
