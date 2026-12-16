import { type MutableRefObject, useEffect, useRef } from "react";

import { useStemMixer } from "@/hooks/player/useStemMixer";
import { connectAudioEqualizerGraph } from "@/lib/player/audioEqualizerGraph";
import { DEFAULT_AUDIO_EFFECT_SETTINGS } from "@/constants/audioEqualizer";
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

/**
 * Folia media analyser bridge. It retains Scopify's audio element and
 * broadcasts the upstream frequency bands for the playback stage.
 */
export function useAudioVisualizer(audioRef: MutableRefObject<HTMLAudioElement | null>) {
  const equalizerGraphRef = useRef<AudioEqualizerGraph | null>(null);
  const postEffectsRef = useRef<AudioPostEffectsGraph | null>(null);
  const replayGainNodeRef = useRef<GainNode | null>(null);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const stemMixerGraphRef = useRef<StemMixerAudioGraph | null>(null);
  useStemMixer(audioRef, contextRef, stemMixerGraphRef);
  const equalizerSettings = useAudioEqualizerStore((state) => state.settings);
  const replayGainMode = usePlayerStore((state) => state.replayGainMode);
  const currentReplayGain = usePlayerStore((state) => state.currentReplayGain);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || typeof window === "undefined") return;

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
        const source = mediaSourceRef.current ?? context.createMediaElementSource(audio);
        mediaSourceRef.current = source;
        const replayGainNode = context.createGain();
        replayGainNode.gain.value = resolveReplayGainRatio(
          usePlayerStore.getState().currentReplayGain,
          usePlayerStore.getState().replayGainMode,
        );
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.6;
        const settings = useAudioEqualizerStore.getState().settings;
        const post = connectAudioPostEffectsGraph(
          context,
          analyser,
          settings.enabled ? settings.effects : DEFAULT_AUDIO_EFFECT_SETTINGS,
        );
        const eq = connectAudioEqualizerGraph(context, replayGainNode, post.input, settings);
        source.connect(replayGainNode);
        analyser.connect(context.destination);
        replayGainNodeRef.current = replayGainNode;
        equalizerGraphRef.current = eq;
        postEffectsRef.current = post;
        stemMixerGraphRef.current = { source, replayGain: replayGainNode };
        disposeGraph = () => {
          source.disconnect();
          eq.dispose();
          post.dispose();
          analyser.disconnect();
          stemMixerGraphRef.current = null;
          equalizerGraphRef.current = null;
          postEffectsRef.current = null;
          replayGainNodeRef.current = null;
        };
        audioFeatureSource = createAnalyserAudioFeatureSource({
          analyser,
          isPaused: () => audio.paused,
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

    audio.addEventListener("play", onPlay);
    if (!audio.paused) onPlay();
    return () => {
      audio.removeEventListener("play", onPlay);
      unsubscribeDemand();
      stopLocalSampling();
      unregisterAudioFeatureSource?.();
      disposeGraph?.();
    };
  }, [audioRef]);

  useEffect(() => {
    equalizerGraphRef.current?.apply(equalizerSettings);
    postEffectsRef.current?.apply(
      equalizerSettings.enabled ? equalizerSettings.effects : DEFAULT_AUDIO_EFFECT_SETTINGS,
    );
  }, [equalizerSettings]);

  useEffect(() => {
    const context = contextRef.current;
    const gainNode = replayGainNodeRef.current;
    if (!context || !gainNode) return;
    const ratio = resolveReplayGainRatio(currentReplayGain, replayGainMode);
    gainNode.gain.cancelScheduledValues(context.currentTime);
    gainNode.gain.setTargetAtTime(ratio, context.currentTime, 0.02);
  }, [currentReplayGain, replayGainMode]);
}
