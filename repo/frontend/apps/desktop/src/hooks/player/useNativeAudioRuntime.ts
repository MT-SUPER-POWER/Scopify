import { useEffect, useRef } from "react";

import { fftDataToAudioFeatureBands } from "@shared/contract/audioFeature";
import type { AutoMixConfig } from "@shared/contract/automix";
import {
  publishLocalAudioFeatures,
  subscribeLocalAudioFeatureDemand,
} from "@/lib/audioFeature/localBus";
import { runtime } from "@/lib/runtime";
import { useAudioEqualizerStore } from "@/store/module/audioEqualizer";
import { useAudioOutputStore } from "@/store/module/audioOutput";
import {
  setAutoMixRuntimeSync,
  subscribeAutoMixTransitionEvents,
  useAutoMixStore,
} from "@/store/module/automix";
import { usePlayerStore } from "@/store/module/player";

/**
 * Synchronizes renderer settings (EQ, ReplayGain/normalization, output device, WASAPI
 * exclusive mode) to the Main-owned Rust audio engine and bridges on-demand native FFT
 * frames directly into the local Folia feature bus with zero renderer rAF polling.
 */
export function useNativeAudioRuntime(active: boolean): void {
  const equalizerSettings = useAudioEqualizerStore((state) => state.settings);
  const replayGainMode = usePlayerStore((state) => state.replayGainMode);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const selectedDeviceId = useAudioOutputStore((state) => state.selectedDeviceId);
  const exclusiveMode = useAudioOutputStore((state) => state.exclusiveMode);
  const hasDemandRef = useRef(false);
  const lastAppliedDeviceIdRef = useRef("");
  const lastAppliedExclusiveRef = useRef(false);
  const isWindows = typeof navigator !== "undefined" && /win/i.test(navigator.userAgent);

  useEffect(() => {
    if (!active) return;
    void runtime.nativeAudio.setEqualizerEnabled(equalizerSettings.enabled);
    void runtime.nativeAudio.setEqualizerBands(equalizerSettings.gains.slice(0, 10));
  }, [active, equalizerSettings.enabled, equalizerSettings.gains]);

  useEffect(() => {
    if (!active) return;
    void runtime.nativeAudio.setNormalizationEnabled(replayGainMode !== "off");
  }, [active, replayGainMode]);

  useEffect(() => {
    if (!active || selectedDeviceId === lastAppliedDeviceIdRef.current) return;
    lastAppliedDeviceIdRef.current = selectedDeviceId;
    const normalized = selectedDeviceId && selectedDeviceId !== "default" ? selectedDeviceId : null;
    void runtime.nativeAudio.setOutputDevice(normalized);
  }, [active, selectedDeviceId]);

  useEffect(() => {
    if (!active || !isWindows || exclusiveMode === lastAppliedExclusiveRef.current) return;
    lastAppliedExclusiveRef.current = exclusiveMode;
    void runtime.nativeAudio.setExclusiveMode(exclusiveMode);
  }, [active, exclusiveMode, isWindows]);

  useEffect(() => {
    if (!active) return;

    const pushConfig = (config: AutoMixConfig) => {
      void runtime.automix.updateConfig(config).catch(() => {});
    };

    const { mode, crossfadePreference, allowZeroModelFallback } = useAutoMixStore.getState();
    pushConfig({ mode, crossfadePreference, allowZeroModelFallback });
    setAutoMixRuntimeSync(pushConfig);
    const unsubscribeAutoMix = subscribeAutoMixTransitionEvents();

    return () => {
      unsubscribeAutoMix();
      setAutoMixRuntimeSync(null);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let disposed = false;

    const refreshDevices = async () => {
      const devices = await runtime.nativeAudio.getOutputDevices();
      if (!disposed) useAudioOutputStore.getState().setDevices(devices);
    };
    const refreshStreamInfo = async () => {
      const info = await runtime.nativeAudio.getStreamInfo();
      if (!disposed) useAudioOutputStore.getState().setStreamInfo(info);
    };

    void refreshDevices();
    void refreshStreamInfo();

    const unsubscribe = runtime.nativeAudio.onEvent((event) => {
      if (event.type === "device-change") {
        void refreshDevices();
        void refreshStreamInfo();
      } else if (event.type === "output-fallback") {
        useAudioOutputStore.getState().setLastFallbackReason(event.reason);
        void refreshStreamInfo();
      } else if (event.type === "loaded") {
        void refreshStreamInfo();
      }
    });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;

    const syncFftEnabled = () => {
      const shouldEnable = hasDemandRef.current && usePlayerStore.getState().isPlaying;
      void runtime.nativeAudio.setFftEnabled(shouldEnable);
    };

    const unsubscribeFft = runtime.nativeAudio.onFftData((data) => {
      publishLocalAudioFeatures(fftDataToAudioFeatureBands(data));
    });
    const unsubscribeDemand = subscribeLocalAudioFeatureDemand((demand) => {
      hasDemandRef.current = demand;
      syncFftEnabled();
    });
    syncFftEnabled();

    return () => {
      hasDemandRef.current = false;
      unsubscribeDemand();
      unsubscribeFft();
      void runtime.nativeAudio.setFftEnabled(false);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    void runtime.nativeAudio.setFftEnabled(hasDemandRef.current && isPlaying);
  }, [active, isPlaying]);
}
