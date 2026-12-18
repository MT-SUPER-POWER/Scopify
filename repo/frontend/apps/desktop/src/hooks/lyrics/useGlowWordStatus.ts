import type { MotionValue } from "framer-motion";
import { useCallback, useSyncExternalStore } from "react";

// Read the current phase on mount as well as on clock changes. A paused track may
// never emit a new frame when the user opens the stage or switches lyric styles.
export function useGlowWordStatus(currentTime: MotionValue<number>, start: number, end: number) {
  const subscribe = useCallback(
    (notify: () => void) => currentTime.on("change", notify),
    [currentTime],
  );
  const getStatus = () => {
    const time = currentTime.get();
    if (time > end) return "passed";
    return time >= start ? "active" : "waiting";
  };
  return useSyncExternalStore(subscribe, getStatus, getStatus);
}
