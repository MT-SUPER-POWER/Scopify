import type { BrowserWindow } from "electron";
import type { NativeAudioHost } from "@/types/nativeAudio";
import type { AudioFeatureBrokerDiagnostics } from "@/types/service/audio/featureBroker";

export interface AudioFeaturePlaybackIdentity {
  authorityId: string;
  isPlaying: boolean;
  sessionId: string;
}

export interface AudioFeatureBrokerIpcOptions {
  getPlaybackIdentity?(): AudioFeaturePlaybackIdentity | null;
  getPublisherWindow(): BrowserWindow | null;
  getSubscriberWindows(): Array<BrowserWindow | null>;
  nativeAudioHost?: Pick<NativeAudioHost, "setFftDemand" | "subscribeFft">;
  /** Called once for each authorized publisher transport that registers successfully. */
  onPublisherConnected?(senderId: number): void;
  onRejected?(message: string): void;
}

export interface AudioFeatureBrokerIpcHost {
  dispose(): void;
  getDiagnostics(): AudioFeatureBrokerDiagnostics;
}
