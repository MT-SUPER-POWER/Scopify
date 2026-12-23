import type { PlaybackClockAnchor } from "@shared/contract";

import type { PlaybackGateway } from "@/types/service/playback/gateway";
import type { NativeModuleLoader } from "@/types/service/nativeModules/loader";

export interface SystemMediaControlsNativeMetadata {
  album: string;
  artist: string;
  coverData?: Buffer;
  coverUrl?: string;
  durationMs?: number;
  title: string;
}

export interface SystemMediaControlsNativeClient {
  mediaCtrlClear(): void;
  mediaCtrlInit(onCommand?: (err: Error | null, command: string) => void): boolean;
  mediaCtrlSetMetadata(meta: SystemMediaControlsNativeMetadata): void;
  mediaCtrlSetPlaybackState(isPlaying: boolean, playbackRate?: number): void;
  mediaCtrlSetTimeline(positionMs: number, durationMs: number): void;
  mediaCtrlShutdown(): void;
}

export interface SystemMediaControlsLogger {
  info(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
}

export interface SystemMediaControlsServiceOptions {
  fetchCover?: (url: string) => Promise<Buffer | null>;
  getPlaybackAnchor: () => PlaybackClockAnchor | null;
  loader?: NativeModuleLoader;
  log?: SystemMediaControlsLogger;
  nativeClient?: SystemMediaControlsNativeClient;
  now?: () => number;
  platform?: NodeJS.Platform;
  playback: PlaybackGateway;
  resolveLocalCoverPath?: (url: string) => Promise<string | null> | string | null;
}

export interface SystemMediaControlsService {
  dispose(): void;
}
