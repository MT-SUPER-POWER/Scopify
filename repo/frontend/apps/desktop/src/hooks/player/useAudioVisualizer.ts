import { type MutableRefObject, useEffect, useMemo, useRef } from "react";

import { useStemMixer } from "@/hooks/player/useStemMixer";
import { connectAudioEqualizerGraph } from "@/lib/player/audioEqualizerGraph";
import { DEFAULT_AUDIO_EFFECT_SETTINGS } from "@/constants/audioEqualizer";
import { connectAutomixDeck, type AutomixDeckChain } from "@/lib/player/automix/crossfadeGraph";
import type { AutomixDeckId } from "@/lib/player/automix/automixSession";
import { connectAudioPostEffectsGraph } from "@/lib/player/audioPostEffectsGraph";
import {
  createAnalyserAudioFeatureSource,
  registerAudioFeatureSource,
} from "@/lib/audioFeature/source";
import {
  publishLocalAudioFeatures,
  subscribeLocalAudioFeatureDemand,
} from "@/lib/audioFeature/localBus";
import { useAudioEqualizerStore } from "@/store/module/audioEqualizer";
import { usePlayerStore } from "@/store/module/player";
import type { AudioFeatureSource } from "@/types/audio/featurePublisher";
import type { StemMixerAudioGraph } from "@/types/audio/stemMixer";
import type { MusicReplayGain } from "@scopify/music-domain/playback";
import type { ReplayGainMode } from "@/types/player/model";
import type {
  AudioContextWindow,
  AudioEqualizerGraph,
  AudioPostEffectsGraph,
} from "@/types/audio/equalizer";

function resolveReplayGainRatio(gain: MusicReplayGain | null, mode: ReplayGainMode) {
  if (!gain || mode === "off") return 1;
  const gainDb = mode === "album" ? gain.albumGainDb : gain.trackGainDb;
  const peak = mode === "album" ? gain.albumPeak : gain.trackPeak;
  if (gainDb == null || !Number.isFinite(gainDb)) return 1;
  const ratio = 10 ** (Math.max(-24, Math.min(24, gainDb)) / 20);
  return peak && peak > 0 ? Math.min(ratio, 1 / peak) : ratio;
}

export interface AudioDeckRefs {
  A: MutableRefObject<HTMLAudioElement | null>;
  B: MutableRefObject<HTMLAudioElement | null>;
  /** Names the deck the logical player currently follows. */
  active: MutableRefObject<HTMLAudioElement | null>;
}

export interface AudioVisualizerRuntime {
  chainsRef: MutableRefObject<Partial<Record<AutomixDeckId, AutomixDeckChain>>>;
  contextRef: MutableRefObject<AudioContext | null>;
  /** The shared mix point both decks feed, ahead of EQ, post effects and the analyser. */
  mixNodeRef: MutableRefObject<GainNode | null>;
}

const DECK_IDS: readonly AutomixDeckId[] = ["A", "B"];

/**
 * Folia media analyser bridge. Both decks share one graph: deck chain -> mixNode -> EQ ->
 * post effects -> analyser -> destination. With a single deck playing this is the old graph plus
 * transparent unity-gain nodes. Each element gets exactly one MediaElementAudioSourceNode (made by
 * connectAutomixDeck, cached in chainsRef).
 */
export function useAudioVisualizer(decks: AudioDeckRefs): AudioVisualizerRuntime {
  const equalizerGraphRef = useRef<AudioEqualizerGraph | null>(null);
  const postEffectsRef = useRef<AudioPostEffectsGraph | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const mixNodeRef = useRef<GainNode | null>(null);
  const chainsRef = useRef<Partial<Record<AutomixDeckId, AutomixDeckChain>>>({});
  const activeDeckOf = (): AutomixDeckId => (decks.active.current === decks.B.current ? "B" : "A");
  // The stem mixer follows whichever deck is the logical player when it connects.
  const stemMixerGraphRef = useMemo<MutableRefObject<StemMixerAudioGraph | null>>(
    () => ({
      get current() {
        const chain = chainsRef.current[activeDeckOf()];
        return chain ? { source: chain.source, replayGain: chain.replayGain } : null;
      },
      set current(_value) {},
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useStemMixer(decks.active, contextRef, stemMixerGraphRef);
  const equalizerSettings = useAudioEqualizerStore((state) => state.settings);
  const replayGainMode = usePlayerStore((state) => state.replayGainMode);
  const currentReplayGain = usePlayerStore((state) => state.currentReplayGain);

  useEffect(() => {
    const elements = DECK_IDS.map((id) => [id, decks[id].current] as const);
    if (elements.some(([, element]) => !element) || typeof window === "undefined") return;

    let animationFrame = 0;
    let disposeGraph: (() => void) | undefined;
    let didFail = false;
    let audioFeatureSource: AudioFeatureSource | null = null;
    let unregisterAudioFeatureSource: (() => void) | undefined;

    let localSamplingActive = false;

    const prepare = () => {
      if (disposeGraph || didFail) return;
      try {
        const AudioContextClass =
          window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
        if (!AudioContextClass) throw new Error("Web Audio API is unavailable");
        const context = contextRef.current ?? new AudioContextClass();
        contextRef.current = context;
        // Kept across a teardown: the deck chains stay wired to it, only what follows is rebuilt.
        const mixNode = mixNodeRef.current ?? context.createGain();
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.6;
        const settings = useAudioEqualizerStore.getState().settings;
        const post = connectAudioPostEffectsGraph(
          context,
          analyser,
          settings.enabled ? settings.effects : DEFAULT_AUDIO_EFFECT_SETTINGS,
        );
        const eq = connectAudioEqualizerGraph(context, mixNode, post.input, settings);
        analyser.connect(context.destination);
        const ratio = resolveReplayGainRatio(
          usePlayerStore.getState().currentReplayGain,
          usePlayerStore.getState().replayGainMode,
        );
        const active = activeDeckOf();
        for (const [id, element] of elements) {
          // createMediaElementSource may only run once per element: the chain is the cache.
          const chain =
            chainsRef.current[id] ?? connectAutomixDeck(context, element!, mixNode);
          chain.replayGain.gain.value = id === active ? ratio : 1;
          chainsRef.current[id] = chain;
        }
        mixNodeRef.current = mixNode;
        equalizerGraphRef.current = eq;
        postEffectsRef.current = post;
        disposeGraph = () => {
          mixNode.disconnect();
          eq.dispose();
          post.dispose();
          analyser.disconnect();
          equalizerGraphRef.current = null;
          postEffectsRef.current = null;
        };
        audioFeatureSource = createAnalyserAudioFeatureSource({
          analyser,
          isPaused: () => elements.every(([, element]) => element!.paused),
        });
        unregisterAudioFeatureSource = registerAudioFeatureSource(audioFeatureSource);
      } catch (error) {
        didFail = true;
        console.warn("[lyrics] audio analyser is unavailable", error);
      }
    };

    const onPlay = () => {
      prepare();
      void contextRef.current?.resume();
    };

    const tick = () => {
      if (!localSamplingActive) return;
      const bands = audioFeatureSource?.readBands();
      if (!bands) {
        const breath = (Math.sin(Date.now() / 2_000) + 1) * 20;
        publishLocalAudioFeatures({
          bass: breath,
          lowMid: breath,
          mid: breath,
          power: breath,
          spectrum: [],
          treble: breath,
          vocal: breath,
        });
      } else {
        publishLocalAudioFeatures(bands);
      }
      animationFrame = window.requestAnimationFrame(tick);
    };

    const stopLocalSampling = () => {
      if (!localSamplingActive) return;
      localSamplingActive = false;
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    };

    const startLocalSampling = () => {
      if (localSamplingActive) return;
      localSamplingActive = true;
      animationFrame = window.requestAnimationFrame(tick);
    };

    const unsubscribeDemand = subscribeLocalAudioFeatureDemand((active) => {
      if (active) startLocalSampling();
      else stopLocalSampling();
    });

    for (const [, element] of elements) element!.addEventListener("play", onPlay);
    if (elements.some(([, element]) => !element!.paused)) onPlay();
    return () => {
      for (const [, element] of elements) element!.removeEventListener("play", onPlay);
      unsubscribeDemand();
      stopLocalSampling();
      unregisterAudioFeatureSource?.();
      disposeGraph?.();
    };
  }, [decks]);

  useEffect(() => {
    equalizerGraphRef.current?.apply(equalizerSettings);
    postEffectsRef.current?.apply(
      equalizerSettings.enabled ? equalizerSettings.effects : DEFAULT_AUDIO_EFFECT_SETTINGS,
    );
  }, [equalizerSettings]);

  useEffect(() => {
    const context = contextRef.current;
    const gainNode = chainsRef.current[activeDeckOf()]?.replayGain;
    if (!context || !gainNode) return;
    const ratio = resolveReplayGainRatio(currentReplayGain, replayGainMode);
    gainNode.gain.cancelScheduledValues(context.currentTime);
    gainNode.gain.setTargetAtTime(ratio, context.currentTime, 0.02);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentReplayGain, replayGainMode]);

  return { chainsRef, contextRef, mixNodeRef };
}
