import type { AudioEngineAdapter, SourceResolution } from "@/lib/playback-core";

import type { ImmerseType, MusicQualityLevel, SongUrlOptions } from "@/types/song/api";
import type { PlaybackAuthorityMediaEvent, PlaybackMediaSample } from "@/types/playback/mediaPort";
import type { MusicQuality } from "@/types/player/model";

export type HtmlAudioMediaEventType = PlaybackAuthorityMediaEvent | "progress" | "time-update";

export interface HtmlAudioMediaEvent {
  bufferedPositionMs: number;
  errorCode: number | null;
  errorMessage: string | null;
  networkState: number;
  readyState: number;
  revision: number;
  sample: PlaybackMediaSample;
  type: HtmlAudioMediaEventType;
}

/** Web compatibility port while Zustand still owns the playback session. */
export interface HtmlAudioEngineAdapter extends AudioEngineAdapter {
  clearSource(revision?: number): void;
  getActiveAudio(): HTMLAudioElement;
  getMediaSample(): PlaybackMediaSample;
  /** Retargets the logical player at another element (Automix deck swap). */
  setActiveAudio(audio: HTMLAudioElement): void;
  /** Source an idle deck has buffered; clearSource keeps it instead of reloading. */
  holdWarmSource(sourceUrl: string | null): void;
  getSourceHost(): string | null;
  hasSource(): boolean;
  isCurrentSource(sourceUrl: string): boolean;
  isSourceLoading(): boolean;
  setRemoteSource(sourceUrl: string, revision: number): void;
  subscribeMedia(listener: (event: HtmlAudioMediaEvent) => void): () => void;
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
