import { useEffect, useState } from "react";

import { useNativeAudioRuntime } from "@/hooks/player/useNativeAudioRuntime";
import { usePlaybackMediaEvents } from "@/hooks/player/usePlaybackMediaEvents";
import { usePlaybackMediaSource } from "@/hooks/player/usePlaybackMediaSource";
import { createNativeAudioEngineAdapter } from "@/lib/player/adapters/nativeAudioEngineAdapter";
import { runtime } from "@/lib/runtime";
import { initAiModelsStore } from "@/store/module/aiModels";
import { useAudioOutputStore } from "@/store/module/audioOutput";
import type { PlaybackEngineAdapter } from "@/types/playback/adapters";
import type { PlaybackMediaRuntimeProviderProps } from "@/types/playback/media";

import { PlaybackAuthorityProvider } from "./PlaybackAuthorityProvider";

/**
 * The only component allowed to create the playback engine and Authority in the main renderer.
 *
 * Decoding, master clock, EQ, device output and on-demand FFT run exclusively inside Main/Rust
 * with zero HTML `<audio>` elements, zero Web Audio `AudioContext`, and zero rAF sampling.
 */
export function PlaybackMediaRuntimeProvider({ children }: PlaybackMediaRuntimeProviderProps) {
  const hasNativeCapability = runtime.capabilities.has("native-audio");
  const availability = useAudioOutputStore((state) => state.availability);
  const setAvailability = useAudioOutputStore((state) => state.setAvailability);

  useEffect(() => {
    if (!hasNativeCapability) {
      setAvailability({
        available: false,
        diagnostic: "Native audio is not supported on this platform.",
        reason: "platform-unsupported",
      });
      return;
    }
    let cancelled = false;
    void runtime.nativeAudio.getAvailability().then(
      (result) => {
        if (!cancelled) setAvailability(result);
      },
      (error: unknown) => {
        if (!cancelled) {
          setAvailability({
            available: false,
            diagnostic:
              error instanceof Error ? error.message : "Failed to probe native audio engine.",
            reason: "probe-failed",
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hasNativeCapability, setAvailability]);

  const isAvailable = availability?.available === true;
  const [audioEngine, setAudioEngine] = useState<PlaybackEngineAdapter | null>(null);
  useEffect(() => {
    if (!isAvailable) {
      setAudioEngine(null);
      return;
    }
    const adapter = createNativeAudioEngineAdapter(runtime.nativeAudio);
    setAudioEngine(adapter);
    return () => {
      setAudioEngine((current) => (current === adapter ? null : current));
      void adapter.dispose();
    };
  }, [isAvailable]);

  useNativeAudioRuntime(isAvailable);
  const source = usePlaybackMediaSource(audioEngine);
  usePlaybackMediaEvents(source, audioEngine);

  useEffect(() => initAiModelsStore(), []);

  return (
    <PlaybackAuthorityProvider
      audioEngine={audioEngine}
      isMediaSourceLoadingRef={source.isMediaSourceLoadingRef}
      mediaSourceLoadRevisionRef={source.mediaSourceLoadRevisionRef}
    >
      {children}
    </PlaybackAuthorityProvider>
  );
}
