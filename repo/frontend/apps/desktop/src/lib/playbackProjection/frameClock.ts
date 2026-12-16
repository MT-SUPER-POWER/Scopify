import type { PlaybackFrameObserver } from "@/types/playback/projection";
import type { PlaybackProjectionExternalStore } from "@/types/playback/transport";

const clocks = new WeakMap<PlaybackProjectionExternalStore, PlaybackFrameClock>();
const VSYNC_SLACK_MS = 2;
const FRAME_LEAD_MS = 10;

/** All position consumers of one renderer projection share a single frame and a single read. */
export function subscribePlaybackFrames(
  store: PlaybackProjectionExternalStore,
  observer: PlaybackFrameObserver,
) {
  let clock = clocks.get(store);
  if (!clock) {
    clock = new PlaybackFrameClock(store);
    clocks.set(store, clock);
  }
  return clock.subscribe(observer);
}

export function disposePlaybackFrames(store: PlaybackProjectionExternalStore) {
  clocks.get(store)?.dispose();
  clocks.delete(store);
}

class PlaybackFrameClock {
  private readonly observers = new Map<PlaybackFrameObserver, number>();
  private unsubscribe: (() => void) | null = null;
  private frame: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly store: PlaybackProjectionExternalStore) {}

  subscribe(observer: PlaybackFrameObserver) {
    this.unsubscribe ??= this.store.subscribe(this.refresh);
    // A later mount (for example the lyrics panel) joins the existing progress cadence.
    let deadline: number | undefined;
    if ("intervalMs" in observer) {
      for (const [other, due] of this.observers) {
        if ("intervalMs" in other && other.intervalMs === observer.intervalMs) {
          deadline = due;
          break;
        }
      }
    }
    const position = this.store.samplePositionMs();
    this.observers.set(observer, deadline ?? -Infinity);
    if (deadline === undefined) {
      this.publish(observer, -Infinity, performance.now(), position);
    } else {
      observer.onPosition(position);
    }
    this.schedule();
    return () => {
      if (!this.observers.delete(observer)) return;
      if (this.observers.size === 0) this.dispose();
      else this.schedule();
    };
  }

  dispose() {
    this.observers.clear();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.cancelWake();
  }

  private readonly refresh = () => {
    // A seek, a new anchor or a connection change invalidates every pending deadline.
    this.dispatch(true);
  };

  private readonly tick = () => {
    this.frame = null;
    this.dispatch(false);
  };

  private dispatch(force: boolean) {
    const now = performance.now();
    let position: number | undefined;
    for (const [observer, due] of this.observers) {
      if (!force && due > now + VSYNC_SLACK_MS) continue;
      position ??= this.store.samplePositionMs();
      this.publish(observer, force ? -Infinity : due, now, position);
    }
    this.schedule();
  }

  private publish(observer: PlaybackFrameObserver, due: number, now: number, position: number) {
    observer.onPosition(position);
    // A listener can synchronously unsubscribe while publishing a new lyric line.
    if (!this.observers.has(observer)) return;
    if ("intervalMs" in observer) {
      const { intervalMs } = observer;
      // Stay on the original cadence on non-divisible displays. Skip missed frames after stalls.
      const next = due + intervalMs;
      this.observers.set(observer, next > now ? next : now + intervalMs);
    } else {
      const { playbackRate, durationMs } = this.store.getSnapshot();
      const remaining = observer.nextPositionMs() - position;
      const atEnd = durationMs > 0 && position >= durationMs;
      const delay = playbackRate ? Math.max(0, remaining) / playbackRate : 0;
      this.observers.set(observer, atEnd ? Infinity : now + delay);
    }
  }

  private readonly requestFrame = () => {
    this.timer = null;
    this.frame = requestAnimationFrame(this.tick);
  };

  private cancelWake() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    if (this.timer !== null) clearTimeout(this.timer);
    this.frame = null;
    this.timer = null;
  }

  private schedule() {
    this.cancelWake();
    if (!this.observers.size) return;
    const { connection, isPlaying, playbackRate } = this.store.getSnapshot();
    if (!isPlaying || connection !== "connected" || playbackRate === 0) return;

    let deadline = Infinity;
    for (const due of this.observers.values()) deadline = Math.min(deadline, due);
    if (!Number.isFinite(deadline)) return;
    const wait = deadline - performance.now();
    if (wait > 2 * FRAME_LEAD_MS) {
      // Wake shortly before the next visible change. Always draw on a real display frame.
      this.timer = setTimeout(this.requestFrame, wait - FRAME_LEAD_MS);
    } else {
      this.requestFrame();
    }
  }
}
