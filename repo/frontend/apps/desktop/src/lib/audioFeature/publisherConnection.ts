import type {
  AudioFeaturePublisherConnection,
  AudioFeaturePublisherConnectionOptions,
} from "@/types/audio/featurePublisher";

const NOOP = () => {};
const DEFAULT_TIMER = {
  clearTimeout(handle: unknown) {
    globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>);
  },
  setTimeout(callback: () => void, delayMs: number) {
    return globalThis.setTimeout(callback, delayMs);
  },
};

/**
 * Keep the port available to receive demand, even when no window needs FFT data.
 * Each new connection waits for the broker's own initial subscriber state.
 */
export function createAudioFeaturePublisherConnection(
  options: AudioFeaturePublisherConnectionOptions,
): AudioFeaturePublisherConnection {
  let disposed = false;
  let started = false;
  let reconnectTimer: unknown | null = null;
  let transportGeneration = 0;
  let unsubscribeTransport: () => void = NOOP;
  const timer = options.timer ?? DEFAULT_TIMER;

  const clearReconnectTimer = () => {
    if (reconnectTimer === null) return;
    timer.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const connectTransport = () => {
    const connectionGeneration = ++transportGeneration;
    unsubscribeTransport();
    unsubscribeTransport = options.transport.connect(
      "publisher",
      options.connectionId,
      (active) => {
        if (disposed || connectionGeneration !== transportGeneration) return;
        if (active) options.sampler.start();
        else options.sampler.stop();
      },
      () => {
        if (disposed || connectionGeneration !== transportGeneration) return;
        transportGeneration++;
        options.sampler.stop();
        if (reconnectTimer !== null) return;
        reconnectTimer = timer.setTimeout(() => {
          reconnectTimer = null;
          if (!disposed) connectTransport();
        }, options.reconnectDelayMs);
      },
    );
  };

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      clearReconnectTimer();
      unsubscribeTransport();
      unsubscribeTransport = NOOP;
      options.sampler.stop();
    },
    start() {
      if (disposed || started) return;
      started = true;
      connectTransport();
    },
  };
}
