import React from "react";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

import type { PlayingAnimationProps } from "@/types/shared/playingAnimation";

export const PlayingAnimation = React.memo(function PlayingAnimation({
  className,
  size = 14,
}: PlayingAnimationProps) {
  const { t } = useTranslation();
  const unit = size / 14;

  return (
    <div className={cn("flex shrink-0 items-end text-brand", className)}>
      <span
        role="img"
        aria-label={t("common.status.playing")}
        className="flex shrink-0 items-end justify-center"
        style={{ width: size, height: size, gap: unit }}
      >
        {/* The bars travel about 7 px at 14 px. Avoid updating SVG geometry at display rate. */}
        {["0s", "0.2s", "0.4s"].map((delay) => (
          <span
            key={delay}
            className="origin-bottom bg-current motion-safe:animate-equalizer"
            style={{
              width: 3 * unit,
              height: 12 * unit,
              borderRadius: unit,
              animationDelay: delay,
              animationTimingFunction: "steps(8)",
            }}
          />
        ))}
      </span>
    </div>
  );
});
