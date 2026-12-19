// Resolves the currently active frosted glow preset across fixed, daily rotation, and time-of-day schedules.
import { useEffect, useState } from "react";
import {
  resolveAcrylicPresetVisual,
  resolveActiveAcrylicPresetId,
  shiftHexHue,
} from "@/lib/settings/acrylicGlow";
import { useAcrylicUiStore } from "@/store/module/acrylicUi";

export function useResolvedAcrylicGlow() {
  const preset = useAcrylicUiStore((s) => s.preset);
  const customPresets = useAcrylicUiStore((s) => s.customPresets);
  const scheduleMode = useAcrylicUiStore((s) => s.scheduleMode);
  const dailyPresetIds = useAcrylicUiStore((s) => s.dailyPresetIds);
  const timeSlots = useAcrylicUiStore((s) => s.timeSlots);

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const update = () => {
      const date = new Date();
      setNow((previous) =>
        Math.floor(previous.getTime() / 60_000) === Math.floor(date.getTime() / 60_000)
          ? previous
          : date,
      );
    };
    update();
    if (scheduleMode === "fixed") return;
    const timer = window.setInterval(update, 1000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [scheduleMode]);

  const activeId = resolveActiveAcrylicPresetId(
    { preset, scheduleMode, dailyPresetIds, timeSlots },
    now,
  );
  const visual = resolveAcrylicPresetVisual(activeId, customPresets);

  return {
    activeId: visual.id,
    isCover: visual.isCover,
    primary: visual.primary,
    secondary: visual.secondary,
    tertiary: shiftHexHue(visual.secondary, 44),
    previewGradient: visual.previewGradient,
    customName: visual.customName,
    scheduleMode,
  };
}
