import { useEffect, useRef, useState } from "react";

import type { AudioDeckRefs, AudioVisualizerRuntime } from "@/hooks/player/useAudioVisualizer";
import {
  createAutomixSession,
  AUTOMIX_ARM_LEAD_SEC,
  type AutomixDeckId,
  type AutomixSession,
} from "@/lib/player/automix/automixSession";
import { diagMark } from "@/lib/player/automix/diag";
import {
  ensureTrackProfile,
  getTrackProfile,
  setAnalysisScope,
} from "@/lib/player/automix/profileService";
import {
  canSeparateStems,
  ensureStems,
  getStemsByKey,
  releaseStems,
  setWantedStems,
  stemWindowKey,
} from "@/lib/player/automix/stems";
import type { TrackSource } from "@/lib/player/automix/trackBytes";
import { AUTOMIX_MAX_OVERLAP_SEC } from "@/lib/player/automix/transitionPlanner";
import type { TransitionSettings } from "@/lib/player/automix/transitionStrategy";
import { adaptNeteaseLyric } from "@/lib/lyrics/neteaseLyricAdapter";
import { playerTrackKey } from "@/lib/player/trackIdentity";
import { isAiModelReady, useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { peekNextPlayerTrack, resolveNextTrackSource, usePlayerStore } from "@/store/module/player";
import { useStemMixerStore } from "@/store/module/stemMixer";
import type { AutomixLyricLine } from "@/types/audio/automix";
import type { LyricSource } from "@/types/lyrics/model";
import type { HtmlAudioEngineAdapter } from "@/types/playback/adapters";
import type { PlayerTrack } from "@/types/player/model";

// The React shell around the automix state machine: two equal decks behind one logical player.
// Every decision lives in automixSession; this file feeds it (time, plan inputs, analysis) and
// implements its ports. The adapter always follows the active deck, so Authority, MediaSession
// and scrobbling never see a swap. See src/lib/player/automix/SOURCE.md.

/** The hop the onset detector works at; a timer, not rAF, because a hidden window must keep mixing. */
const ANALYSER_INTERVAL_MS = 25;
/** How long a settled transition is given to be making sound before it is treated as stalled. */
const STALL_GRACE_MS = 2_500;
const STALL_RETRY_MS = 1_000;
const STALL_ATTEMPTS = 10;
/** Start buffering the next track on the idle deck this long before the end. */
const WARM_LEAD_SEC = AUTOMIX_MAX_OVERLAP_SEC + AUTOMIX_ARM_LEAD_SEC + 20;

const otherDeck = (deck: AutomixDeckId): AutomixDeckId => (deck === "A" ? "B" : "A");

/** Lines in the planner's shape (seconds). */
export function toAutomixLines(source: LyricSource | null): AutomixLyricLine[] | null {
  if (!source) return null;
  const lines = adaptNeteaseLyric(source).lines;
  if (lines.length === 0) return null;
  return lines.map((line) => ({
    fullText: line.text,
    startTime: line.startTimeMs / 1000,
    endTime: line.endTimeMs / 1000,
    words: line.words.map((word) => ({
      text: word.text,
      startTime: word.startTimeMs / 1000,
      endTime: word.endTimeMs / 1000,
    })),
  }));
}

/** Whether the feature may run at all: switched on, models it needs present, not the stem mixer's turn. */
export function isAutomixRunnable(input: {
  enabled: boolean;
  experimentEnabled: boolean;
  mode: TransitionSettings["mode"];
  modelsReady: { beatThis: boolean; htdemucs: boolean };
  stemMixerEnabled: boolean;
}): boolean {
  if (!input.experimentEnabled || !input.enabled || input.stemMixerEnabled) return false;
  if (input.mode === "crossfade") return true;
  return input.modelsReady.beatThis && input.modelsReady.htdemucs;
}

function trackSource(track: PlayerTrack, url: string | null): TrackSource {
  return { key: playerTrackKey(track), durationSec: track.durationMs / 1000, url };
}

interface UseAutomixDecksOptions {
  audioEngine: HtmlAudioEngineAdapter | null;
  decks: AudioDeckRefs;
  /** Updates the logical active audio element owned by the media runtime provider. */
  onActiveDeckElementChange?: (element: HTMLAudioElement) => void;
  /** A deck finished a whole track in a blend (the blended equivalent of `ended`). */
  onDeckPlayedOut?: (track: PlayerTrack, source: string | null) => void;
  runtime: AudioVisualizerRuntime;
}

export function useAutomixDecks({
  audioEngine,
  decks,
  onActiveDeckElementChange,
  onDeckPlayedOut,
  runtime,
}: UseAutomixDecksOptions): { autoplayHold: boolean } {
  const [autoplayHold, setAutoplayHold] = useState(false);

  const experimentEnabled = useAutomixStore((state) => state.experimentEnabled);
  const enabled = useAutomixStore((state) => state.enabled);
  const mode = useAutomixStore((state) => state.mode);
  const crossfadeMaxSec = useAutomixStore((state) => state.crossfadeMaxSec);
  const performanceMode = useAutomixStore((state) => state.performance);
  const stemMixerEnabled = useStemMixerStore((state) => state.enabled && state.experimentEnabled);
  const snapshot = useAiModelsStore((state) => state.snapshot);
  const beatThisReady = isAiModelReady(snapshot, "beat_this");
  const htdemucsReady = isAiModelReady(snapshot, "htdemucs");

  const runnable = isAutomixRunnable({
    enabled,
    experimentEnabled,
    mode,
    modelsReady: { beatThis: beatThisReady, htdemucs: htdemucsReady },
    stemMixerEnabled,
  });
  const settingsRef = useRef<TransitionSettings>({
    mode,
    crossfadeMaxSec,
    performance: performanceMode,
  });
  settingsRef.current = { mode, crossfadeMaxSec, performance: performanceMode };
  const runnableRef = useRef(runnable);
  runnableRef.current = runnable;
  const activeDeckElementChangeRef = useRef(onActiveDeckElementChange);
  activeDeckElementChangeRef.current = onActiveDeckElementChange;
  const playedOutRef = useRef(onDeckPlayedOut);
  playedOutRef.current = onDeckPlayedOut;

  /** The next track and the URL its deck was warmed with, so playTrack later loads the same string. */
  const warmRef = useRef<{ key: string; url: string; track: PlayerTrack } | null>(null);
  const warmingKeyRef = useRef<string | null>(null);
  const deckTrackRef = useRef<Record<AutomixDeckId, PlayerTrack | null>>({ A: null, B: null });
  const tailTrackRef = useRef<PlayerTrack | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const engineRef = useRef(audioEngine);
  engineRef.current = audioEngine;

  const sessionRef = useRef<AutomixSession | null>(null);
  if (!sessionRef.current) {
    const elementOf = (deck: AutomixDeckId) => decks[deck].current;
    sessionRef.current = createAutomixSession({
      getContext: () => runtime.contextRef.current,
      getElement: elementOf,
      getChain: (deck) => runtime.chainsRef.current[deck] ?? null,
      onActiveDeckChange: (deck) => {
        const element = elementOf(deck);
        if (!element) return;
        activeDeckElementChangeRef.current?.(element);
        engineRef.current?.setActiveAudio(element);
        deckTrackRef.current[deck] = usePlayerStore.getState().currentTrack;
      },
      onTailSrcChange: (src, opts) => {
        if (src !== null) {
          const active = sessionRef.current!.getActiveDeck();
          tailTrackRef.current = deckTrackRef.current[otherDeck(active)];
          return;
        }
        const active = sessionRef.current!.getActiveDeck();
        const idle = elementOf(otherDeck(active));
        const tail = tailTrackRef.current;
        tailTrackRef.current = null;
        if (opts?.harvest !== false && tail) {
          playedOutRef.current?.(tail, idle?.currentSrc || null);
        }
        // The deck that finished is empty again; free its buffered track unless it was already
        // handed the next one.
        if (idle && idle !== decks.active.current) {
          const warm = warmRef.current;
          const holdsWarm = warm && engineRef.current && idle.getAttribute("src") === warm.url;
          if (!holdsWarm) {
            idle.pause();
            idle.removeAttribute("src");
            idle.load();
          }
        }
        warmRef.current = null;
        warmingKeyRef.current = null;
        engineRef.current?.holdWarmSource(null);
        scheduleStallCheck();
      },
      onAutoplayHoldChange: setAutoplayHold,
      advanceTrack: () => {
        void usePlayerStore.getState().playNext("ended");
      },
      getStems: (key, role) => getStemsByKey(key, role),
    });
  }
  const session = sessionRef.current;

  function scheduleStallCheck() {
    if (stallTimerRef.current !== null) window.clearTimeout(stallTimerRef.current);
    let attempts = 0;
    const check = () => {
      attempts += 1;
      if (!usePlayerStore.getState().isPlaying) return;
      if (session.getPhase() !== "idle") return;
      const element = decks.active.current;
      if (element?.getAttribute("src")) {
        if (element.paused && element.readyState >= 2) void element.play().catch(() => {});
        return;
      }
      if (attempts < STALL_ATTEMPTS)
        stallTimerRef.current = window.setTimeout(check, STALL_RETRY_MS);
    };
    stallTimerRef.current = window.setTimeout(check, STALL_GRACE_MS);
  }

  // Runtime off (switch, deleted model, stem mixer took over): stop cleanly and give resources back.
  useEffect(() => {
    if (runnable) return;
    session.abort();
    setAutoplayHold(false);
    warmRef.current = null;
    warmingKeyRef.current = null;
    engineRef.current?.holdWarmSource(null);
    setAnalysisScope([]);
    setWantedStems([]);
    releaseStems();
  }, [runnable, session]);

  // The adapter's own events: position drives planning, `playing` releases an armed blend.
  useEffect(() => {
    if (!audioEngine || !runnable) return;
    const warm = (track: PlayerTrack) => {
      const key = playerTrackKey(track);
      if (warmingKeyRef.current === key) return;
      warmingKeyRef.current = key;
      void resolveNextTrackSource().then((next) => {
        if (!next || playerTrackKey(next.track) !== key || !runnableRef.current) {
          if (warmingKeyRef.current === key) warmingKeyRef.current = null;
          return;
        }
        if (session.getPhase() !== "idle") return;
        warmRef.current = { key, url: next.url, track: next.track };
        const idleDeck = otherDeck(session.getActiveDeck());
        const element = decks[idleDeck].current;
        if (!element) return;
        deckTrackRef.current[idleDeck] = next.track;
        audioEngine.holdWarmSource(next.url);
        if (element.getAttribute("src") !== next.url) {
          element.src = next.url;
          element.load();
        }
      });
    };

    const onTime = (positionMs: number, durationMs: number) => {
      const state = usePlayerStore.getState();
      const current = state.currentTrack;
      if (!current || !state.currentSongUrl) return;
      const duration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs / 1000 : 0;
      const time = positionMs / 1000;
      if (duration <= 0) return;
      const remaining = duration - time;
      if (remaining > WARM_LEAD_SEC) return;
      if (session.getPhase() !== "idle") return;
      const next = peekNextPlayerTrack(state);
      if (!next) return;
      if (remaining > AUTOMIX_MAX_OVERLAP_SEC + AUTOMIX_ARM_LEAD_SEC) {
        warm(next);
        return;
      }
      const nextKey = playerTrackKey(next);
      if (warmRef.current?.key !== nextKey) warm(next);
      const plan = session.requestTransition({
        time,
        audioSrc: state.currentSongUrl,
        from: {
          duration,
          lines: toAutomixLines(state.lyric),
          profile: getTrackProfile(playerTrackKey(current)),
        },
        to: {
          duration: next.durationMs / 1000,
          lines: null,
          profile: getTrackProfile(nextKey),
        },
        settings: settingsRef.current,
        nextKey,
        fromKey: playerTrackKey(current),
      });
      if (plan && session.getPhase() === "armed") {
        diagMark(`[Automix] armed "${current.title}" -> "${next.title}"`);
      }
    };

    return audioEngine.subscribeMedia((event) => {
      if (event.type === "time-update") {
        onTime(event.sample.positionMs, event.sample.durationMs);
      } else if (event.type === "playing") {
        const track = usePlayerStore.getState().currentTrack;
        session.handleActiveDeckPlaying(track ? playerTrackKey(track) : null);
      }
    });
  }, [audioEngine, decks, runnable, session]);

  // A deck that is not the logical player ended: that is the tail of a blend running out.
  useEffect(() => {
    const listeners = (["A", "B"] as const).map((id) => {
      const element = decks[id].current;
      const listener = () => {
        if (element && element !== decks.active.current) session.handleTailEnded();
      };
      element?.addEventListener("ended", listener);
      return () => element?.removeEventListener("ended", listener);
    });
    return () => listeners.forEach((remove) => remove());
  }, [decks, session]);

  // Queue moved without the blend asking for it, or the listener paused.
  useEffect(() => {
    return usePlayerStore.subscribe((state, previous) => {
      const key = state.currentTrack ? playerTrackKey(state.currentTrack) : null;
      const previousKey = previous.currentTrack ? playerTrackKey(previous.currentTrack) : null;
      if (key !== previousKey) session.handleSongChanged(key);
      // playTrack drops isPlaying while it loads and bumps the load revision in the same write;
      // only a pause that leaves the revision alone is the listener's.
      if (
        previous.isPlaying &&
        !state.isPlaying &&
        state.playbackLoadRevision === previous.playbackLoadRevision
      ) {
        session.abort();
      }
    });
  }, [session]);

  // Both decks are measured while there is sound to read.
  useEffect(() => {
    if (!runnable) return;
    const timer = window.setInterval(() => {
      const context = runtime.contextRef.current;
      if (!context) return;
      const sounding = usePlayerStore.getState().isPlaying || session.getPhase() !== "idle";
      if (!sounding) return;
      const now = context.currentTime;
      for (const deck of ["A", "B"] as const) runtime.chainsRef.current[deck]?.analyser.tick(now);
      session.sampleDecks(now);
    }, ANALYSER_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [runnable, runtime, session]);

  // Analysis for the current and the next track, as soon as the current one starts.
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const currentSongUrl = usePlayerStore((state) => state.currentSongUrl);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const queueIndex = usePlayerStore((state) => state.queueIndex);
  useEffect(() => {
    if (!runnable || mode !== "automix" || !currentTrack || !currentSongUrl || !isPlaying) return;
    const current = trackSource(currentTrack, currentSongUrl);
    const next = peekNextPlayerTrack();
    // The scope first: a skip rewrites it, and work for the abandoned pair stops before the model.
    setAnalysisScope([current.key, ...(next ? [playerTrackKey(next)] : [])]);
    setWantedStems([
      stemWindowKey(current.key, "tail"),
      ...(next ? [stemWindowKey(playerTrackKey(next), "head")] : []),
    ]);
    let cancelled = false;
    const stillCurrent = () =>
      !cancelled && usePlayerStore.getState().currentTrack === currentTrack;
    void ensureTrackProfile({ track: current, name: currentTrack.title });
    const separate = canSeparateStems() && htdemucsReady;
    if (separate) {
      void ensureStems({
        track: current,
        role: "tail",
        name: currentTrack.title,
        stillWanted: stillCurrent,
      });
    }
    if (next) {
      void resolveNextTrackSource().then((resolved) => {
        if (cancelled || !resolved || playerTrackKey(resolved.track) !== playerTrackKey(next))
          return;
        const source = trackSource(resolved.track, resolved.url);
        void ensureTrackProfile({ track: source, name: resolved.track.title });
        if (separate) {
          void ensureStems({
            track: source,
            role: "head",
            name: resolved.track.title,
            stillWanted: stillCurrent,
          });
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [
    currentSongUrl,
    currentTrack,
    htdemucsReady,
    isPlaying,
    mode,
    queueIndex,
    repeatMode,
    runnable,
  ]);

  useEffect(
    () => () => {
      if (stallTimerRef.current !== null) window.clearTimeout(stallTimerRef.current);
      session.dispose();
    },
    [session],
  );

  return { autoplayHold };
}
