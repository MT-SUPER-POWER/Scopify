import { useEffect, useState } from "react";
import { runtime } from "@/lib/runtime";
import type { DisplayRefreshRateReading } from "@/types/core/performance";

/** Samples only while settings are mounted and visible; never keeps a permanent frame loop. */
export function useDisplayRefreshRate() {
  const [reading, setReading] = useState<DisplayRefreshRateReading | null>(null);

  useEffect(() => {
    let disposed = false;
    let revision = 0;
    let nativeFailureReported = false;

    const refresh = async () => {
      const currentRevision = ++revision;
      if (document.visibilityState !== "visible") return;

      try {
        const hz = await runtime.window.getDisplayRefreshRate();
        if (!disposed && currentRevision === revision) {
          setReading(
            hz !== null && Number.isFinite(hz) && hz > 0
              ? { hz: Math.round(hz), estimated: false }
              : null,
          );
        }
      } catch (error) {
        if (!disposed && currentRevision === revision) {
          setReading(null);
          if (!nativeFailureReported) {
            nativeFailureReported = true;
            console.warn(
              "Unable to read the display refresh rate. Restart the desktop host if its preload bridge has not been updated.",
              error,
            );
          }
        }
      }
    };

    const update = () => {
      void refresh();
    };
    update();
    const interval = setInterval(update, 5000);
    window.addEventListener("focus", update);
    window.addEventListener("resize", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      disposed = true;
      revision += 1;
      clearInterval(interval);
      window.removeEventListener("focus", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return reading;
}
