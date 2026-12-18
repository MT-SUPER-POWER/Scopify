import { useEffect, useState, type MutableRefObject } from "react";

import { createHtmlAudioEngineAdapter } from "@/lib/player/adapters/htmlAudioEngineAdapter";
import type { HtmlAudioEngineAdapter } from "@/types/playback/adapters";

/**
 * Creates the renderer's sole logical audio adapter after React mounts the audio
 * elements. It starts on whichever deck `audioRef` names and follows later swaps
 * through `setActiveAudio` (Automix), so consumers never see a second adapter. All ordinary source and media-event behaviour is routed
 * through this adapter; feature-specific consumers may still receive the ref.
 */
export function useHtmlAudioEngineAdapter(
  audioRef: MutableRefObject<HTMLAudioElement | null>,
): HtmlAudioEngineAdapter | null {
  const [adapter, setAdapter] = useState<HtmlAudioEngineAdapter | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const nextAdapter = createHtmlAudioEngineAdapter(audio);
    setAdapter(nextAdapter);
    return () => {
      setAdapter((current) => (current === nextAdapter ? null : current));
      void nextAdapter.dispose();
    };
  }, [audioRef]);

  return adapter;
}
