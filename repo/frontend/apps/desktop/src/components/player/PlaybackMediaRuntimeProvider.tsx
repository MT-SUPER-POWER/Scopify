import { useCallback, useEffect, useMemo, useRef } from "react";

import { useAutomixDecks } from "@/hooks/player/useAutomixDecks";
import { useAudioVisualizer } from "@/hooks/player/useAudioVisualizer";
import { useHtmlAudioEngineAdapter } from "@/hooks/player/useHtmlAudioEngineAdapter";
import { usePlaybackMediaEvents } from "@/hooks/player/usePlaybackMediaEvents";
import { usePlaybackMediaSource } from "@/hooks/player/usePlaybackMediaSource";
import type { PlaybackMediaRuntimeProviderProps } from "@/types/playback/media";
import { setAudioElementOutputDevice } from "@/lib/player/audioOutput";
import { useAudioOutputStore } from "@/store/module/audioOutput";
import { initAiModelsStore } from "@/store/module/aiModels";

import { PlaybackAuthorityProvider } from "./PlaybackAuthorityProvider";

/**
 * The only component allowed to create a media element, Web Audio graph and
 * Authority in the main renderer.
 */
export function PlaybackMediaRuntimeProvider({ children }: PlaybackMediaRuntimeProviderProps) {
  // Two equal decks behind one logical player. `audioRef` always names the deck the player
  // currently follows; Automix swaps it, everything else keeps reading `audioRef.current`.
  const deckARef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const decks = useMemo(() => ({ A: deckARef, B: deckBRef, active: audioRef }), []);
  const bindDeckA = useCallback((element: HTMLAudioElement | null) => {
    deckARef.current = element;
    if (element && !audioRef.current) audioRef.current = element;
  }, []);
  const handleActiveDeckElementChange = useCallback((element: HTMLAudioElement) => {
    audioRef.current = element;
  }, []);
  const selectedOutputDeviceId = useAudioOutputStore((state) => state.selectedDeviceId);
  const audioEngine = useHtmlAudioEngineAdapter(audioRef);
  const source = usePlaybackMediaSource(audioEngine);
  usePlaybackMediaEvents(source, audioEngine);
  const visualizer = useAudioVisualizer(decks);
  const { autoplayHold } = useAutomixDecks({
    audioEngine,
    decks,
    onActiveDeckElementChange: handleActiveDeckElementChange,
    runtime: visualizer,
  });

  useEffect(() => initAiModelsStore(), []);

  useEffect(() => {
    if (!selectedOutputDeviceId) return;
    for (const audio of [deckARef.current, deckBRef.current]) {
      if (!audio) continue;
      void setAudioElementOutputDevice(audio, selectedOutputDeviceId).catch(() => {
        // A stored device can disappear between sessions. The browser keeps using its default output.
      });
    }
  }, [selectedOutputDeviceId]);

  return (
    <PlaybackAuthorityProvider
      audioRef={audioRef}
      audioEngine={audioEngine}
      autoplayHold={autoplayHold}
      isMediaSourceLoadingRef={source.isMediaSourceLoadingRef}
      mediaSourceLoadRevisionRef={source.mediaSourceLoadRevisionRef}
    >
      <audio
        className="hidden"
        crossOrigin="anonymous"
        data-playback-authority
        data-playback-deck="A"
        preload="auto"
        ref={bindDeckA}
      />
      <audio
        className="hidden"
        crossOrigin="anonymous"
        data-playback-deck="B"
        preload="auto"
        ref={deckBRef}
      />
      {children}
    </PlaybackAuthorityProvider>
  );
}
