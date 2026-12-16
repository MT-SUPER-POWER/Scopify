import { AUDIO_EQUALIZER_BANDS } from "@/constants/audioEqualizer";
import { createAudioBranch } from "@/lib/player/audioBranch";
import type { AudioEqualizerGraph, AudioEqualizerSettings } from "@/types/audio/equalizer";

const resolveFilterFrequency = (context: AudioContext, frequency: number) =>
  Math.min(frequency, context.sampleRate * 0.475);

const resolveHeadroomRatio = (settings: AudioEqualizerSettings) => {
  if (!settings.enabled) return 1;
  const maximumBoostDb = Math.max(0, ...settings.gains);
  return 10 ** (-maximumBoostDb / 20);
};

export function connectAudioEqualizerGraph(
  context: AudioContext,
  input: AudioNode,
  output: AudioNode,
  settings: AudioEqualizerSettings,
): AudioEqualizerGraph {
  const preamp = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  let filters: BiquadFilterNode[] = [];
  let active = false;
  preamp.connect(dry).connect(output);
  wet.connect(output);

  const bank = createAudioBranch(context, () => {
    filters = AUDIO_EQUALIZER_BANDS.map((band, index) => {
      const filter = context.createBiquadFilter();
      filter.type =
        index === 0
          ? "lowshelf"
          : index === AUDIO_EQUALIZER_BANDS.length - 1
            ? "highshelf"
            : "peaking";
      filter.frequency.value = resolveFilterFrequency(context, band.frequency);
      filter.Q.value = 1.4;
      filter.gain.value = 0;
      return filter;
    });
    filters.reduce<AudioNode>((node, filter) => node.connect(filter), preamp).connect(wet);
    return () => {
      preamp.disconnect(filters[0]);
      for (const filter of filters) filter.disconnect();
      filters = [];
    };
  });

  function apply(next: AudioEqualizerSettings, initial = false) {
    const enabled = next.enabled && next.gains.some((gain) => gain !== 0);
    bank.setActive(enabled);
    const now = context.currentTime;
    const set = (param: AudioParam, value: number, timeConstant: number) => {
      if (initial) param.setValueAtTime(value, now);
      else param.setTargetAtTime(value, now, timeConstant);
    };
    set(preamp.gain, resolveHeadroomRatio(next), 0.03);
    if (initial || active !== enabled) {
      // Equal-time complementary ramps keep the mixed level constant at unity gain.
      set(dry.gain, enabled ? 0 : 1, 0.015);
      set(wet.gain, enabled ? 1 : 0, 0.015);
      active = enabled;
    }
    filters.forEach((filter, index) => {
      set(filter.gain, enabled ? (next.gains[index] ?? 0) : 0, 0.015);
    });
  }

  apply(settings, true);
  input.connect(preamp);
  return {
    apply,
    dispose() {
      bank.dispose();
      input.disconnect(preamp);
      dry.disconnect();
      wet.disconnect();
    },
  };
}
