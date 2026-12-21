import type { SourceResolution } from "@/lib/playback-core";

import type { ImmerseType, MusicQualityLevel, SongUrlOptions } from "@/types/song/api";
import type { PlaybackAuthorityMediaEvent, PlaybackMediaSample } from "@/types/playback/mediaPort";
import type { MusicQuality } from "@/types/player/model";

export type PlaybackMediaEventType =
  PlaybackAuthorityMediaEvent | "progress" | "seeked" | "time-update";

export interface PlaybackMediaEvent {
  bufferedPositionMs: number;
  errorCode: number | null;
  errorMessage: string | null;
  networkState: number;
  readyState: number;
  revision: number;
  sample: PlaybackMediaSample;
  type: PlaybackMediaEventType;
}

export interface AdoptTransitionMetadata {
  durationMs?: number;
  loadId?: string | null;
  positionMs?: number;
}

/** Sole renderer-side playback engine contract backed by the Main/Rust `audio-engine`. */
export interface PlaybackEngineAdapter {
  adoptTransitionSource(
    sourceUrl: string,
    revision: number,
    metadata?: AdoptTransitionMetadata,
  ): void;
  clearSource(revision?: number): void;
  dispose(): Promise<void>;
  getMediaSample(): PlaybackMediaSample;
  getSourceHost(): string | null;
  hasSource(): boolean;
  isCurrentSource(sourceUrl: string): boolean;
  isSourceLoading(): boolean;
  pause(): Promise<void>;
  play(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  setPlaybackRate(rate: number): Promise<void>;
  setRemoteSource(sourceUrl: string, revision: number): void;
  setVolume(volume: number): Promise<void>;
  stop(): Promise<void>;
  subscribeMedia(listener: (event: PlaybackMediaEvent) => void): () => void;
  waitForSource(sourceUrl: string, isCurrent: () => boolean): Promise<boolean>;
}

export interface NeteasePlayableSourceAdapterDependencies {
  clearCachedPlayUrl(
    songId: number,
    quality: MusicQuality,
    immerseType?: ImmerseType,
  ): Promise<void>;
  getCachedPlayUrl(
    songId: number,
    quality: MusicQuality,
    immerseType?: ImmerseType,
  ): Promise<string | null>;
  getSongUrlWithQuality(
    songId: number,
    level: MusicQualityLevel,
    options?: SongUrlOptions,
  ): Promise<{
    data: string | null | undefined;
    replayGainTrackGain?: number;
  }>;
  setCachedPlayUrl(
    songId: number,
    quality: MusicQuality,
    url: string,
    immerseType?: ImmerseType,
  ): Promise<void>;
  setCachedReplayGain(songId: number, gainDb: number): Promise<void>;
}

export interface WebNeteasePlayableSourceResolver {
  /** Clears both core's in-memory source and the renderer's persistent URL. */
  invalidate(songId: number, quality: MusicQuality, immerseType?: ImmerseType): Promise<void>;
  resolve(
    songId: number,
    quality: MusicQuality,
    signal?: AbortSignal,
    immerseType?: ImmerseType,
  ): Promise<SourceResolution>;
}
