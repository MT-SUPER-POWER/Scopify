import { PLAYBACK_VOLUME_MAX } from "@shared/contract";
import type { NativeAudioEvent, NativeAudioSnapshot } from "@shared/contract/nativeAudio";

import type { RuntimeNativeAudio } from "@/lib/runtime/types";
import type {
  AdoptTransitionMetadata,
  PlaybackEngineAdapter,
  PlaybackMediaEvent,
  PlaybackMediaEventType,
} from "@/types/playback/adapters";
import type {
  PlaybackAuthorityMediaEvent,
  PlaybackMediaPort,
  PlaybackMediaSample,
} from "@/types/playback/mediaPort";

const WAIT_FOR_SOURCE_TIMEOUT_MS = 15_000;

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function clampVolume(volume: number): number {
  return Math.max(0, Math.min(PLAYBACK_VOLUME_MAX, volume));
}

function isAbsoluteFilePath(value: string): boolean {
  return value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value);
}

function toLoadSource(sourceUrl: string) {
  if (isAbsoluteFilePath(sourceUrl)) {
    return { kind: "file" as const, path: sourceUrl };
  }
  return { kind: "remote" as const, url: sourceUrl };
}

/**
 * Renderer-side adapter wrapping Electron Main's Rust `audio-engine` host behind the
 * sole `PlaybackEngineAdapter` / `PlaybackMediaPort` contract.
 *
 * Audio decoding, timing, DSP and output live entirely inside Rust. This adapter mirrors
 * the latest snapshot synchronously so `PlaybackAuthority` keeps a zero-DOM port.
 */
class DefaultNativeAudioEngineAdapter implements PlaybackEngineAdapter {
  private currentSourceUrl: string | null = null;
  private disposed = false;
  private activeLoadId: string | null = null;
  private revision = 0;
  private sourceLoading = false;
  private lastEmittedPaused = true;
  private pendingSeekMs: number | null = null;
  private pendingSeekInFlight = false;
  private sample: PlaybackMediaSample = {
    durationMs: 0,
    ended: false,
    errorMessage: null,
    paused: true,
    playbackRate: 1,
    positionMs: 0,
    volume: PLAYBACK_VOLUME_MAX,
  };
  private readonly mediaListeners = new Set<(event: PlaybackMediaEvent) => void>();
  private readonly unsubscribeNative: () => void;

  constructor(private readonly nativeAudio: RuntimeNativeAudio) {
    this.unsubscribeNative = nativeAudio.onEvent((event) => {
      this.handleNativeEvent(event);
    });
    void nativeAudio.getSnapshot().then((snapshot) => {
      if (this.disposed || this.activeLoadId !== null) return;
      this.sample = {
        ...this.sample,
        playbackRate: finiteNonNegative(snapshot.playbackRate) || 1,
        volume: clampVolume(snapshot.volume),
      };
    });
  }

  adoptTransitionSource(
    sourceUrl: string,
    revision: number,
    metadata?: AdoptTransitionMetadata,
  ): void {
    if (this.disposed) return;
    this.revision = revision;
    this.currentSourceUrl = sourceUrl;
    if (metadata?.loadId !== undefined) {
      this.activeLoadId = metadata.loadId;
    }
    this.sourceLoading = false;
    this.lastEmittedPaused = false;
    this.pendingSeekMs = null;
    this.pendingSeekInFlight = false;
    const durationMs =
      metadata?.durationMs !== undefined
        ? finiteNonNegative(metadata.durationMs)
        : this.sample.durationMs;
    const positionMs =
      metadata?.positionMs !== undefined ? finiteNonNegative(metadata.positionMs) : 0;
    this.sample = {
      ...this.sample,
      durationMs,
      ended: false,
      errorMessage: null,
      paused: false,
      positionMs,
    };
    if (durationMs > 0) this.emitMedia("duration-change");
    this.emitMedia("can-play");
    this.emitMedia("playing");
    this.emitMedia("time-update");
  }

  clearSource(revision = this.revision + 1): void {
    if (this.disposed) return;
    this.revision = revision;
    this.currentSourceUrl = null;
    this.activeLoadId = null;
    this.sourceLoading = false;
    this.lastEmittedPaused = true;
    this.pendingSeekMs = null;
    this.pendingSeekInFlight = false;
    this.sample = {
      ...this.sample,
      durationMs: 0,
      ended: false,
      errorMessage: null,
      paused: true,
      positionMs: 0,
    };
    void this.nativeAudio.stop();
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribeNative();
    this.mediaListeners.clear();
    await this.nativeAudio.stop();
  }

  getMediaSample(): PlaybackMediaSample {
    return { ...this.sample };
  }

  getSourceHost(): string | null {
    if (!this.currentSourceUrl) return null;
    try {
      return new URL(this.currentSourceUrl).host || null;
    } catch {
      return null;
    }
  }

  hasSource(): boolean {
    return Boolean(this.currentSourceUrl);
  }

  isCurrentSource(sourceUrl: string): boolean {
    return this.currentSourceUrl === sourceUrl;
  }

  isSourceLoading(): boolean {
    return this.sourceLoading;
  }

  async stop(): Promise<void> {
    if (this.disposed) return;
    this.clearSource();
  }

  async pause(): Promise<void> {
    if (this.disposed) return;
    this.sample = { ...this.sample, paused: true };
    if (this.sourceLoading || !this.currentSourceUrl) return;
    const expectedRevision = this.revision;
    const expectedLoadId = this.activeLoadId;
    const result = await this.nativeAudio.pause();
    if (
      this.disposed ||
      this.revision !== expectedRevision ||
      this.activeLoadId !== expectedLoadId
    ) {
      return;
    }
    if (result.status === "accepted") {
      this.syncFromSnapshot(result.snapshot);
      this.emitPlayPauseTransition(this.sample.paused);
    }
  }

  async play(): Promise<void> {
    if (this.disposed || !this.currentSourceUrl) return;
    const expectedRevision = this.revision;
    const expectedLoadId = this.activeLoadId;
    const result = await this.nativeAudio.play();
    if (
      this.disposed ||
      this.revision !== expectedRevision ||
      this.activeLoadId !== expectedLoadId
    ) {
      return;
    }
    if (result.status === "accepted") {
      this.syncFromSnapshot(result.snapshot);
      this.emitPlayPauseTransition(this.sample.paused);
      return;
    }
    throw new Error(result.diagnostic || "Failed to start native audio playback.");
  }

  async seek(positionMs: number): Promise<void> {
    if (this.disposed || !Number.isFinite(positionMs) || positionMs < 0) return;
    if (!this.currentSourceUrl) {
      this.pendingSeekMs = null;
      this.sample = { ...this.sample, ended: false, positionMs };
      return;
    }
    if (this.sourceLoading) {
      if (positionMs > 0) {
        this.pendingSeekMs = positionMs;
        this.sample = { ...this.sample, ended: false, positionMs };
      } else {
        this.pendingSeekMs = null;
        this.sample = { ...this.sample, ended: false, positionMs: 0 };
      }
      return;
    }
    const clamped =
      this.sample.durationMs > 0 ? Math.min(positionMs, this.sample.durationMs) : positionMs;
    this.sample = { ...this.sample, ended: false, positionMs: clamped };
    const expectedRevision = this.revision;
    const expectedLoadId = this.activeLoadId;
    const result = await this.nativeAudio.seek(clamped);
    if (
      this.disposed ||
      this.revision !== expectedRevision ||
      this.activeLoadId !== expectedLoadId
    ) {
      return;
    }
    if (result.status === "accepted") {
      this.syncFromSnapshot(result.snapshot);
      this.emitMedia("seeked");
      this.emitMedia("time-update");
    }
  }

  setRemoteSource(sourceUrl: string, revision: number): void {
    if (this.disposed) return;
    this.revision = revision;
    this.currentSourceUrl = sourceUrl;
    const loadId = `native-rev-${revision}`;
    this.activeLoadId = loadId;
    this.sourceLoading = true;
    this.lastEmittedPaused = true;
    this.pendingSeekMs = null;
    this.pendingSeekInFlight = false;
    this.sample = {
      ...this.sample,
      durationMs: 0,
      ended: false,
      errorMessage: null,
      paused: true,
      positionMs: 0,
    };
    this.emitMedia("load-start");
    void this.nativeAudio
      .load({
        autoPlay: false,
        loadId,
        source: toLoadSource(sourceUrl),
      })
      .then((result) => {
        if (this.disposed || this.activeLoadId !== loadId) return;
        if (result.status === "accepted") {
          const previousDurationMs = this.sample.durationMs;
          this.syncFromSnapshot(result.snapshot);
          this.completeLoad(
            loadId,
            this.sample.durationMs > 0 && this.sample.durationMs !== previousDurationMs,
          );
          return;
        }
        this.sourceLoading = false;
        this.pendingSeekMs = null;
        this.pendingSeekInFlight = false;
        this.sample = { ...this.sample, errorMessage: result.diagnostic };
        this.emitMedia("error");
      })
      .catch((error: unknown) => {
        if (this.disposed || this.activeLoadId !== loadId) return;
        this.sourceLoading = false;
        this.pendingSeekMs = null;
        this.pendingSeekInFlight = false;
        this.sample = {
          ...this.sample,
          errorMessage: error instanceof Error ? error.message : "Native audio load failed.",
        };
        this.emitMedia("error");
      });
  }

  async setPlaybackRate(rate: number): Promise<void> {
    if (this.disposed || !Number.isFinite(rate) || rate <= 0) return;
    const clamped = Math.max(0.5, Math.min(2, rate));
    this.sample = { ...this.sample, playbackRate: clamped };
    await this.nativeAudio.setSpeed(clamped);
    this.emitMedia("rate-change");
  }

  async setVolume(volume: number): Promise<void> {
    if (this.disposed || !Number.isFinite(volume)) return;
    const clamped = clampVolume(volume);
    this.sample = { ...this.sample, volume: clamped };
    await this.nativeAudio.setVolume(clamped);
  }

  subscribeMedia(listener: (event: PlaybackMediaEvent) => void): () => void {
    this.mediaListeners.add(listener);
    return () => {
      this.mediaListeners.delete(listener);
    };
  }

  waitForSource(sourceUrl: string, isCurrent: () => boolean): Promise<boolean> {
    if (this.disposed || !isCurrent()) return Promise.resolve(false);
    if (this.isCurrentSource(sourceUrl) && !this.sourceLoading) {
      return Promise.resolve(!this.sample.errorMessage);
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        globalThis.clearTimeout(timer);
        unsubscribe();
        resolve(ok);
      };
      const timer = globalThis.setTimeout(() => finish(false), WAIT_FOR_SOURCE_TIMEOUT_MS);
      const unsubscribe = this.subscribeMedia((event) => {
        if (!isCurrent()) {
          finish(false);
          return;
        }
        if (!this.isCurrentSource(sourceUrl)) return;
        if (event.type === "can-play" || event.type === "playing") {
          finish(true);
        } else if (event.type === "error") {
          finish(false);
        }
      });
    });
  }

  private handleNativeEvent(event: NativeAudioEvent): void {
    if (this.disposed) return;
    if (event.type === "device-change") return;
    if (event.type === "transition-changed") {
      if (!event.active && event.completed === true && this.activeLoadId !== null) {
        this.syncFromSnapshot(event.snapshot);
      }
      return;
    }

    const { snapshot } = event;
    if (this.activeLoadId === null || snapshot.loadId !== this.activeLoadId) {
      return;
    }

    if (this.sourceLoading && (event.type === "position" || event.type === "ended")) {
      return;
    }

    const previousDurationMs = this.sample.durationMs;
    const wasLoading = this.sourceLoading;
    this.syncFromSnapshot(snapshot);

    switch (event.type) {
      case "loaded":
        this.completeLoad(
          this.activeLoadId,
          this.sample.durationMs > 0 && this.sample.durationMs !== previousDurationMs,
        );
        return;
      case "state-changed":
        if (snapshot.phase === "loading") {
          this.sourceLoading = true;
          return;
        }
        if (snapshot.phase === "playing") {
          if (!this.pendingSeekInFlight) {
            this.sourceLoading = false;
            if (wasLoading) this.emitMedia("can-play");
          }
          this.emitPlayPauseTransition(false);
          return;
        }
        if (snapshot.phase === "paused") {
          if (!this.pendingSeekInFlight) {
            this.sourceLoading = false;
            if (wasLoading) this.emitMedia("can-play");
          }
          this.emitPlayPauseTransition(true);
          return;
        }
        if (snapshot.phase === "stopped") {
          this.emitPlayPauseTransition(true);
        }
        return;
      case "position":
        if (this.sample.durationMs !== previousDurationMs && this.sample.durationMs > 0) {
          this.emitMedia("duration-change");
        }
        this.emitMedia("time-update");
        return;
      case "ended":
        this.sourceLoading = false;
        this.pendingSeekMs = null;
        this.pendingSeekInFlight = false;
        this.sample = { ...this.sample, ended: true, paused: true };
        this.lastEmittedPaused = true;
        this.emitMedia("ended");
        return;
      case "source-error":
      case "output-failed":
        this.sourceLoading = false;
        this.pendingSeekMs = null;
        this.pendingSeekInFlight = false;
        this.emitMedia("error");
        return;
      case "output-stalled":
        this.emitMedia("waiting");
        return;
      case "output-fallback":
        return;
    }
  }

  private completeLoad(loadId: string | null, durationChanged: boolean): void {
    if (this.disposed || this.activeLoadId !== loadId) return;
    if (this.pendingSeekInFlight) return;
    if (!this.sourceLoading) {
      if (durationChanged) this.emitMedia("duration-change");
      return;
    }
    const pendingSeek = this.pendingSeekMs;
    if (pendingSeek !== null) {
      this.pendingSeekMs = null;
      this.pendingSeekInFlight = true;
      const clamped =
        this.sample.durationMs > 0 ? Math.min(pendingSeek, this.sample.durationMs) : pendingSeek;
      void this.nativeAudio
        .seek(clamped)
        .then((seekResult) => {
          if (this.disposed || this.activeLoadId !== loadId) return;
          if (seekResult.status === "accepted") {
            this.syncFromSnapshot(seekResult.snapshot);
            this.emitMedia("time-update");
          }
        })
        .catch(() => {
          // Keep load completion moving; a later seek or event will report playback state.
        })
        .finally(() => {
          if (this.disposed || this.activeLoadId !== loadId) return;
          this.pendingSeekInFlight = false;
          const wasLoading = this.sourceLoading;
          this.sourceLoading = false;
          if (this.sample.durationMs > 0) this.emitMedia("duration-change");
          if (wasLoading) this.emitMedia("can-play");
        });
      return;
    }
    this.sourceLoading = false;
    if (durationChanged) this.emitMedia("duration-change");
    this.emitMedia("can-play");
  }

  private emitPlayPauseTransition(nextPaused: boolean): void {
    if (nextPaused === this.lastEmittedPaused) return;
    this.lastEmittedPaused = nextPaused;
    this.emitMedia(nextPaused ? "pause" : "playing");
  }

  private syncFromSnapshot(snapshot: NativeAudioSnapshot): void {
    this.sample = {
      durationMs: finiteNonNegative(snapshot.durationMs),
      ended: snapshot.phase === "ended",
      errorMessage: snapshot.error?.message ?? null,
      paused: snapshot.phase !== "playing",
      playbackRate: finiteNonNegative(snapshot.playbackRate) || this.sample.playbackRate,
      positionMs: finiteNonNegative(snapshot.positionMs),
      volume: clampVolume(snapshot.volume),
    };
  }

  private emitMedia(type: PlaybackMediaEventType): void {
    const mediaEvent: PlaybackMediaEvent = {
      bufferedPositionMs: this.sample.durationMs,
      errorCode: this.sample.errorMessage ? 1 : null,
      errorMessage: this.sample.errorMessage,
      networkState: this.sourceLoading ? 2 : 1,
      readyState: this.sourceLoading ? 1 : 4,
      revision: this.revision,
      sample: this.getMediaSample(),
      type,
    };
    for (const listener of this.mediaListeners) listener(mediaEvent);
  }
}

export function createNativeAudioEngineAdapter(
  nativeAudio: RuntimeNativeAudio,
): PlaybackEngineAdapter {
  return new DefaultNativeAudioEngineAdapter(nativeAudio);
}

/** Adapts the active `PlaybackEngineAdapter` to `PlaybackAuthority`'s zero-DOM media port. */
export function createPlaybackMediaPort(
  adapter: PlaybackEngineAdapter,
  acceptEvent?: (event: PlaybackAuthorityMediaEvent) => boolean,
): PlaybackMediaPort {
  return {
    getSample: () => adapter.getMediaSample(),
    pause: () => {
      void adapter.pause();
    },
    play: () => adapter.play(),
    seek: (positionMs) => {
      void adapter.seek(positionMs);
    },
    setVolume: (volume) => {
      void adapter.setVolume(volume);
    },
    subscribe: (listener) =>
      adapter.subscribeMedia((event) => {
        if (
          event.type === "progress" ||
          event.type === "seeked" ||
          event.type === "time-update" ||
          (acceptEvent && !acceptEvent(event.type))
        ) {
          return;
        }
        listener(event.type);
      }),
  };
}
