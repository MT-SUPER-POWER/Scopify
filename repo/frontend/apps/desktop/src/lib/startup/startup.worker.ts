import type { StartupCommand, StartupFrame } from "@/types/core/startup";
import { createDotField } from "./dotField";

const REVEAL_MS = 850;
let revealing = false;

self.onmessage = ({ data }: MessageEvent<StartupCommand>) => {
  if (data.type === "reveal") {
    revealing = true;
    return;
  }

  const draw = createDotField(data.canvas, data.wordmark);
  const startedAt = performance.now();
  let revealAt: number | undefined;
  let previous = -Infinity;
  function tick(now: number) {
    if (revealing) revealAt ??= now;
    const elapsed = revealAt === undefined ? 0 : now - revealAt;
    if (elapsed >= REVEAL_MS) {
      self.postMessage("finished" satisfies StartupFrame);
      return;
    }

    // Leave CPU time for startup. Only the short dissolve needs every display frame.
    if (revealing || now - previous >= 32) {
      draw((now - startedAt) / 1000, elapsed / REVEAL_MS);
      if (previous === -Infinity) self.postMessage("painted" satisfies StartupFrame);
      previous = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
};
