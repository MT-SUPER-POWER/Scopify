import type { AudioFeatureFrameV1 } from "@shared/contract";

import type { RuntimeAudioFeature, RuntimeUnsubscribe } from "@/lib/runtime";

export interface AudioFeatureSubscriberTimer {
  clearTimeout(handle: ReturnType<typeof setTimeout>): void;
  setTimeout(callback: () => void, delayMs: number): ReturnType<typeof setTimeout>;
}

export interface AudioFeatureSubscriberConnectionOptions {
  connectionId: string;
  onFrame: (frame: AudioFeatureFrameV1) => void;
  port: Pick<RuntimeAudioFeature, "connect">;
  reconnectDelayMs?: number;
  timer?: AudioFeatureSubscriberTimer;
}

export interface SubscriberAttempt {
  closed: boolean;
  generation: number;
  unsubscribe: RuntimeUnsubscribe | null;
}
