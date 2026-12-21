import { musicResourceKey } from "@scopify/music-domain/identity";
import { useEffect, useRef } from "react";

import type { AutoMixMode, LyricTimingSpan } from "@shared/contract/automix";
import type {
  NativeAudioEvent,
  NativeAudioTransitionPreference,
} from "@shared/contract/nativeAudio";
import { adaptNeteaseLyric } from "@/lib/lyrics/neteaseLyricAdapter";
import { playerTrackKey } from "@/lib/player/trackIdentity";
import { runtime } from "@/lib/runtime";
import { peekNextPlayerTrack, resolveNextTrackSource, usePlayerStore } from "@/store/module/player";
import type { LyricSource } from "@/types/lyrics/model";
import type { PlaybackEngineAdapter } from "@/types/playback/adapters";
import type { PlayerTrack } from "@/types/player/model";

const DEFAULT_LOOKAHEAD_MS = 35_000;
const SEEK_JUMP_THRESHOLD_MS = 2_500;
const NORMAL_SPEED_EPSILON = 0.0001;

export type AutoMixTransitionMode = AutoMixMode;

export interface UseAutoMixTransitionOptions {
  audioEngine: PlaybackEngineAdapter | null;
  crossfadePreference?: NativeAudioTransitionPreference;
  enabled?: boolean;
  lookaheadMs?: number;
  mode?: AutoMixTransitionMode;
  pitchSemitones?: number;
  resolveCachedSource?: (
    track: PlayerTrack,
    url: string,
    signal: AbortSignal,
  ) => Promise<string | null>;
}

interface PendingTransition {
  abortController: AbortController;
  adopted: boolean;
  armed: boolean;
  delegated: boolean;
  lastPositionMs: number;
  nextTrack: PlayerTrack;
  nextTrackKey: string;
  preparedId: string;
  sessionRevision: number;
  sourceUrl: string;
}

function toLyricTimingSpans(lyric: LyricSource | null): LyricTimingSpan[] {
  if (!lyric) return [];
  const parsed = adaptNeteaseLyric(lyric);
  if (parsed.isPureMusic || parsed.lines.length === 0) return [];
  return parsed.lines
    .filter(
      (line) =>
        Number.isFinite(line.startTimeMs) &&
        Number.isFinite(line.endTimeMs) &&
        line.endTimeMs > line.startTimeMs,
    )
    .map((line) => ({
      startSec: Math.max(0, line.startTimeMs / 1_000),
      endSec: Math.max(0, line.endTimeMs / 1_000),
      text: line.text,
    }));
}

function getAlbumKey(track: PlayerTrack | null): string | undefined {
  return track?.album ? musicResourceKey(track.album.ref) : undefined;
}

function isLocalOrCacheSource(url: string): boolean {
  return (
    url.startsWith("scopify-cache://") ||
    url.startsWith("file://") ||
    url.startsWith("/") ||
    /^[A-Za-z]:[\\/]/.test(url)
  );
}

function toNativeSource(url: string) {
  if (url.startsWith("/") || /^[A-Za-z]:[\\/]/.test(url)) {
    return { kind: "file" as const, path: url };
  }
  return { kind: "remote" as const, url };
}

export function shouldTriggerLookaheadTransition(input: {
  durationMs: number;
  enabled: boolean;
  lookaheadMs: number;
  mode: AutoMixTransitionMode;
  paused: boolean;
  pitchSemitones: number;
  playbackRate: number;
  positionMs: number;
  repeatMode: string;
}): boolean {
  if (!input.enabled || input.mode === "off") return false;
  if (input.paused || input.repeatMode === "one") return false;
  if (Math.abs(input.playbackRate - 1) >= NORMAL_SPEED_EPSILON) return false;
  if (input.pitchSemitones !== 0) return false;
  if (!Number.isFinite(input.durationMs) || input.durationMs <= 0) return false;
  const remainingMs = input.durationMs - input.positionMs;
  return remainingMs > 0 && remainingMs <= input.lookaheadMs;
}

/**
 * Schedules native `gapless` / `crossfade` lookahead transitions directly or delegates
 * `"automix"` mode to Main's `runtime.automix.syncLookahead` service, adopting the
 * resulting `transition-changed` event via `adoptTransitionTrack` without triggering
 * a second `nativeAudio.load()`.
 */
export function useAutoMixTransition({
  audioEngine,
  crossfadePreference = "balanced",
  enabled = false,
  lookaheadMs = DEFAULT_LOOKAHEAD_MS,
  mode = "off",
  pitchSemitones = 0,
  resolveCachedSource,
}: UseAutoMixTransitionOptions): void {
  const pendingRef = useRef<PendingTransition | null>(null);
  const failedAttemptKeyRef = useRef<string | null>(null);
  const adoptedSessionRef = useRef<number | null>(null);
  const sequenceRef = useRef(0);
  const lastPositionRef = useRef<number | null>(null);
  const resolveCachedSourceRef = useRef(resolveCachedSource);
  resolveCachedSourceRef.current = resolveCachedSource;

  const currentTrackKey = usePlayerStore((state) =>
    state.currentTrack ? playerTrackKey(state.currentTrack) : null,
  );
  const playbackSessionRevision = usePlayerStore((state) => state.playbackSessionRevision);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const queue = usePlayerStore((state) => state.queue);
  const queueIndex = usePlayerStore((state) => state.queueIndex);
  const isShuffle = usePlayerStore((state) => state.isShuffle);
  const isPlaying = usePlayerStore((state) => state.isPlaying);

  const cancelPending = useRef<(reason?: string) => void>(() => {});
  cancelPending.current = (reason?: string) => {
    const active = pendingRef.current;
    if (!active) return;
    pendingRef.current = null;
    active.abortController.abort();
    if (active.delegated) {
      void runtime.automix.cancel(reason).catch(() => {});
    } else {
      void runtime.nativeAudio.cancelPrepared(active.preparedId).catch(() => {});
    }
  };

  // Cancel on manual track skip, queue mutation, repeat-one, pitch change, pause or disable.
  useEffect(() => {
    failedAttemptKeyRef.current = null;
    const active = pendingRef.current;
    if (!active) return;

    const isSelfAdoption = active.adopted && adoptedSessionRef.current === playbackSessionRevision;
    if (isSelfAdoption) return;

    if (!enabled || mode === "off") {
      cancelPending.current("disabled");
      return;
    }
    if (!isPlaying) {
      cancelPending.current("not-playing");
      return;
    }
    if (repeatMode === "one") {
      cancelPending.current("repeat-one");
      return;
    }
    if (pitchSemitones !== 0) {
      cancelPending.current("pitch-modified");
      return;
    }

    if (active.sessionRevision !== playbackSessionRevision) {
      cancelPending.current("session-changed");
      return;
    }

    const nextTrack = peekNextPlayerTrack();
    const nextKey = nextTrack ? playerTrackKey(nextTrack) : null;
    if (nextKey !== active.nextTrackKey) {
      cancelPending.current("queue-changed");
    }
  }, [
    currentTrackKey,
    enabled,
    isPlaying,
    isShuffle,
    mode,
    pitchSemitones,
    playbackSessionRevision,
    queue,
    queueIndex,
    repeatMode,
  ]);

  useEffect(() => {
    failedAttemptKeyRef.current = null;
    if (!audioEngine || !enabled || mode === "off") {
      cancelPending.current("disabled");
      return;
    }

    const unsubscribeNative = runtime.nativeAudio.onEvent((event: NativeAudioEvent) => {
      if (event.type === "device-change") {
        cancelPending.current("device-change");
        return;
      }
      if (event.type !== "transition-changed") return;

      const active = pendingRef.current;
      if (!active || (event.preparedId && event.preparedId !== active.preparedId)) return;

      if (event.active) {
        if (active.adopted) return;
        active.adopted = true;
        const player = usePlayerStore.getState();
        adoptedSessionRef.current = player.playbackSessionRevision + 1;
        player.adoptTransitionTrack(active.nextTrack, active.sourceUrl);
      } else {
        if (pendingRef.current === active) {
          pendingRef.current = null;
        }
        adoptedSessionRef.current = null;
      }
    });

    const startLookahead = (positionMs: number, durationMs: number) => {
      const player = usePlayerStore.getState();
      const nextTrack = peekNextPlayerTrack(player);
      if (!nextTrack) return;
      const nextTrackKey = playerTrackKey(nextTrack);
      const attemptKey = `${player.playbackSessionRevision}:${nextTrackKey}`;
      if (failedAttemptKeyRef.current === attemptKey) return;

      const current = pendingRef.current;
      if (
        current &&
        current.sessionRevision === player.playbackSessionRevision &&
        current.nextTrackKey === nextTrackKey
      ) {
        return;
      }
      cancelPending.current("preempted");

      const preparedId = `automix-${++sequenceRef.current}`;
      const abortController = new AbortController();
      const delegated = mode === "automix";
      const pending: PendingTransition = {
        abortController,
        adopted: false,
        armed: false,
        delegated,
        lastPositionMs: positionMs,
        nextTrack,
        nextTrackKey,
        preparedId,
        sessionRevision: player.playbackSessionRevision,
        sourceUrl: "",
      };
      pendingRef.current = pending;

      const isStillValid = () => !abortController.signal.aborted && pendingRef.current === pending;

      void (async () => {
        try {
          const resolved = await resolveNextTrackSource(abortController.signal);
          if (!resolved || !isStillValid()) {
            if (pendingRef.current === pending) cancelPending.current("source-unavailable");
            return;
          }
          if (playerTrackKey(resolved.track) !== nextTrackKey) {
            cancelPending.current("queue-changed");
            return;
          }

          const shouldDelegate =
            delegated || (!isLocalOrCacheSource(resolved.url) && !resolveCachedSourceRef.current);
          if (shouldDelegate) {
            pending.delegated = true;
            const latestPlayer = usePlayerStore.getState();
            const currentTrack = latestPlayer.currentTrack;
            if (!currentTrack || !isStillValid()) {
              cancelPending.current("no-current-track");
              return;
            }
            const latestSample = audioEngine.getMediaSample();
            pending.sourceUrl = resolved.url;
            const currentAlbumKey = getAlbumKey(currentTrack);
            const nextAlbumKey = getAlbumKey(resolved.track);
            const syncResult = await runtime.automix.syncLookahead({
              sessionId: String(pending.sessionRevision),
              preparedId,
              current: {
                trackKey: playerTrackKey(currentTrack),
                ...(latestPlayer.currentSongUrl ? { sourceUrl: latestPlayer.currentSongUrl } : {}),
                durationMs: currentTrack.durationMs,
                ...(currentAlbumKey ? { albumKey: currentAlbumKey } : {}),
              },
              next: {
                trackKey: nextTrackKey,
                sourceUrl: resolved.url,
                durationMs: resolved.track.durationMs,
                ...(nextAlbumKey ? { albumKey: nextAlbumKey } : {}),
              },
              positionMs: latestSample.positionMs,
              durationMs: latestSample.durationMs || durationMs,
              playbackRate: latestSample.playbackRate,
              pitchSemitones,
              repeatMode: latestPlayer.repeatMode,
              isPlaying: !latestSample.paused,
              currentLyrics: delegated ? toLyricTimingSpans(latestPlayer.lyric) : [],
              // Next-track lyrics are not prefetched in usePlayerStore yet.
              nextLyrics: [],
            });
            if (!isStillValid()) return;
            if (syncResult.status === "armed" || syncResult.status === "fallback") {
              pending.armed = true;
            } else {
              failedAttemptKeyRef.current = attemptKey;
              if (pendingRef.current === pending) pendingRef.current = null;
            }
            return;
          }

          let nativeSourceUrl = resolved.url;
          if (!isLocalOrCacheSource(nativeSourceUrl)) {
            const cached = await resolveCachedSourceRef.current?.(
              resolved.track,
              resolved.url,
              abortController.signal,
            );
            if (!cached || !isLocalOrCacheSource(cached) || !isStillValid()) {
              cancelPending.current("cache-unavailable");
              return;
            }
            nativeSourceUrl = cached;
          }

          pending.sourceUrl = nativeSourceUrl;
          const nativeSource = toNativeSource(nativeSourceUrl);
          const prepareResult = await runtime.nativeAudio.prepareNext({
            preparedId,
            source: nativeSource,
          });
          if (!isStillValid() || prepareResult.status !== "accepted" || !prepareResult.prepared) {
            cancelPending.current("prepare-rejected");
            return;
          }

          const latestSample = audioEngine.getMediaSample();
          const remainingMs = Math.max(
            0,
            (latestSample.durationMs || durationMs) - latestSample.positionMs,
          );
          pending.armed = true;
          const transitionResult = await runtime.nativeAudio.transitionToPrepared({
            gapless: mode === "gapless",
            preference: crossfadePreference,
            preparedId,
            remainingMs,
            source: nativeSource,
          });
          if (pendingRef.current !== pending) return;
          if (transitionResult.status !== "accepted" || !transitionResult.completed) {
            pendingRef.current = null;
          } else if (activeWasNotAdopted(pending)) {
            pending.adopted = true;
            const currentPlayer = usePlayerStore.getState();
            adoptedSessionRef.current = currentPlayer.playbackSessionRevision + 1;
            currentPlayer.adoptTransitionTrack(pending.nextTrack, pending.sourceUrl);
            pendingRef.current = null;
            adoptedSessionRef.current = null;
          }
        } catch {
          failedAttemptKeyRef.current = attemptKey;
          if (pendingRef.current === pending) cancelPending.current("error");
        }
      })();
    };

    const unsubscribeMedia = audioEngine.subscribeMedia((event) => {
      if (event.type === "rate-change") {
        if (Math.abs(event.sample.playbackRate - 1) >= NORMAL_SPEED_EPSILON) {
          cancelPending.current("speed-modified");
        }
        return;
      }
      if (event.type === "pause" || event.type === "ended" || event.type === "error") {
        cancelPending.current(event.type);
        lastPositionRef.current = null;
        return;
      }
      if (event.type !== "time-update") return;

      const { durationMs, paused, playbackRate, positionMs } = event.sample;
      const previousPositionMs = lastPositionRef.current;
      lastPositionRef.current = positionMs;

      if (
        previousPositionMs !== null &&
        !pendingRef.current?.adopted &&
        (positionMs < previousPositionMs ||
          positionMs - previousPositionMs > SEEK_JUMP_THRESHOLD_MS)
      ) {
        failedAttemptKeyRef.current = null;
        cancelPending.current("seek");
        return;
      }

      const player = usePlayerStore.getState();
      if (
        !shouldTriggerLookaheadTransition({
          durationMs,
          enabled,
          lookaheadMs,
          mode,
          paused,
          pitchSemitones,
          playbackRate,
          positionMs,
          repeatMode: player.repeatMode,
        })
      ) {
        return;
      }
      startLookahead(positionMs, durationMs);
    });

    return () => {
      unsubscribeMedia();
      unsubscribeNative();
      lastPositionRef.current = null;
      failedAttemptKeyRef.current = null;
      cancelPending.current("unmount");
    };
  }, [audioEngine, crossfadePreference, enabled, lookaheadMs, mode, pitchSemitones]);
}

function activeWasNotAdopted(pending: PendingTransition): boolean {
  return !pending.adopted && Boolean(pending.sourceUrl);
}
