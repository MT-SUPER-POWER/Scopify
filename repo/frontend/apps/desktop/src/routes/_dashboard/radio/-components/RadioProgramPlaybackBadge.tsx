import { MediaInfoBadge } from "@/components/shared/MediaInfoBadge";
import { usePlaybackPosition } from "@/hooks/player/usePlaybackProjection";
import { getRadioProgramPlaybackProgress } from "@/lib/radio/programPlaybackProgress";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import type { RadioProgramPlaybackProgressInput } from "@/types/radio/model";

/** Only the current program needs a live clock. Keep that subscription out of the table. */
export function CurrentProgramPlaybackBadge({
  duration,
}: Pick<RadioProgramPlaybackProgressInput, "duration">) {
  const listenLocation = usePlaybackPosition();
  return <RadioProgramPlaybackBadge duration={duration} listenLocation={listenLocation} />;
}

export function RadioProgramPlaybackBadge(input: RadioProgramPlaybackProgressInput) {
  const { t } = useTranslation();
  const progress = getRadioProgramPlaybackProgress(input);
  const label =
    progress.kind === "complete"
      ? t("library.podcasts.progress.complete")
      : progress.kind === "partial"
        ? t("library.podcasts.progress.partial", { percentage: progress.percentage })
        : undefined;
  const value =
    progress.kind === "complete"
      ? "100%"
      : progress.kind === "partial"
        ? `${progress.percentage}%`
        : "—";

  return (
    <MediaInfoBadge
      ariaLabel={label}
      className={cn(
        "h-auto min-w-12 justify-center rounded-sm px-2 py-0.5 text-[11px] leading-none font-medium tabular-nums",
        progress.kind === "none" && "border-zinc-700 bg-white/5 text-zinc-500",
      )}
      title={label}
      tone={progress.kind === "complete" ? "gold" : "red"}
    >
      {value}
    </MediaInfoBadge>
  );
}
