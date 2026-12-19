import { useEffect, type RefObject } from "react";

import { hasStemMixerPlatform } from "@/lib/player/stemMixer/availability";
import { isAiModelReady, useAiModelsStore } from "@/store/module/aiModels";
import { useAutomixStore } from "@/store/module/automix";
import { useStemMixerStore } from "@/store/module/stemMixer";
import type { StemMixerAudioGraph } from "@/types/audio/stemMixer";

export function useStemMixer(
  audioRef: RefObject<HTMLAudioElement | null>,
  contextRef: RefObject<AudioContext | null>,
  graphRef: RefObject<StemMixerAudioGraph | null>,
) {
  const switchedOn = useStemMixerStore((state) => state.experimentEnabled && state.enabled);
  const block = useStemMixerStore((state) => state.block);
  const automixRunning = useAutomixStore((state) => state.experimentEnabled && state.enabled);
  const modelReady = useAiModelsStore((state) => isAiModelReady(state.snapshot, "htdemucs"));
  // Runs only with its experiment on, its model on disk, and Automix not using the decks.
  const enabled = switchedOn && !automixRunning && modelReady;

  useEffect(() => {
    const { block: current, setBlock } = useStemMixerStore.getState();
    const gate = !switchedOn
      ? null
      : automixRunning
        ? "automix"
        : modelReady
          ? null
          : "modelMissing";
    if (gate) setBlock(gate);
    else if (current === "automix" || current === "modelMissing") setBlock(null);
  }, [automixRunning, modelReady, switchedOn]);

  useEffect(() => {
    const { setPhase } = useStemMixerStore.getState();
    if (!enabled) {
      setPhase("off");
      return;
    }
    if ((block && block !== "automix" && block !== "modelMissing") || !hasStemMixerPlatform())
      return;
    setPhase("waiting");
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      const audio = audioRef.current;
      const context = contextRef.current;
      const graph = graphRef.current;
      if (!audio || !context || !graph) {
        timer = setTimeout(connect, 500);
        return;
      }
      void import("@/lib/player/stemMixer/playback")
        .then(({ startStemMixer }) => {
          if (!lifetime.signal.aborted)
            return startStemMixer(audio, context, graph, lifetime.signal);
        })
        .catch((error: unknown) => {
          if (lifetime.signal.aborted) return;
          setPhase("failed");
          console.warn("[StemMixer] Could not start the playback mixer", error);
        });
    };
    connect();

    return () => {
      lifetime.abort();
      clearTimeout(timer);
    };
  }, [audioRef, block, contextRef, enabled, graphRef]);
}
