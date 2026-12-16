import { expect, test } from "bun:test";
import { DEFAULT_AUDIO_EQUALIZER_SETTINGS } from "@/constants/audioEqualizer";
import { connectAudioEqualizerGraph } from "@/lib/player/audioEqualizerGraph";
import { createAudioBranch } from "@/lib/player/audioBranch";

function createTestContext() {
  const timers: { onended: (() => void) | null; stopAt?: number }[] = [];
  const context = {
    currentTime: 10,
    sampleRate: 48000,
    createConstantSource() {
      const timer = {
        onended: null,
        start() {},
        stop(at?: number) {
          Object.assign(timer, { stopAt: at });
        },
      };
      timers.push(timer);
      return timer;
    },
    createGain: node,
    createBiquadFilter() {
      const filter = { ...node(), frequency: { value: 0 }, Q: { value: 0 } };
      filters.push(filter);
      return filter;
    },
  };
  function node() {
    return {
      gain: {
        value: 1,
        setValueAtTime(value: number) {
          this.value = value;
        },
        setTargetAtTime(value: number) {
          this.value = value;
        },
      },
      connect(destination: AudioNode) {
        return destination;
      },
      disconnected: false,
      disconnect() {
        this.disconnected = true;
      },
    };
  }
  const filters: ReturnType<typeof node>[] = [];
  return { context: context as unknown as AudioContext, filters, timers };
}

test("flat and disabled EQ bypass the bank, including after a rapid off/on cycle", () => {
  const { context, filters, timers } = createTestContext();
  const off = DEFAULT_AUDIO_EQUALIZER_SETTINGS;
  const flat = { ...off, enabled: true };
  const boost = { ...flat, gains: [4, ...flat.gains.slice(1)] };
  const eq = connectAudioEqualizerGraph(context, context.createGain(), context.createGain(), off);
  eq.apply(flat);
  expect(filters).toHaveLength(0);
  eq.apply(boost);
  expect(filters).toHaveLength(10);
  expect(filters[0].gain.value).toBe(4);
  eq.apply(off);
  const stale = timers[0].onended;
  eq.apply(boost);
  stale?.();
  expect(filters).toHaveLength(10);
  expect(filters.every((node) => !node.disconnected)).toBe(true);
  eq.apply(off);
  timers[1].onended?.();
  expect(filters.every((node) => node.disconnected)).toBe(true);
  eq.apply(boost);
  expect(filters).toHaveLength(20);
  eq.dispose();
  expect(filters.every((node) => node.disconnected)).toBe(true);
});

test("release uses the audio clock, preserves the reverb tail and cannot fire after teardown", () => {
  const { context, timers } = createTestContext();
  let attached = 0;
  let detached = 0;
  const branch = createAudioBranch(
    context,
    () => {
      attached++;
      return () => {
        detached++;
      };
    },
    2.2,
  );
  branch.setActive(false);
  expect(timers).toHaveLength(0);
  branch.setActive(true);
  branch.setActive(true);
  branch.setActive(false);
  branch.setActive(false);
  expect(attached).toBe(1);
  expect(detached).toBe(0);
  expect(timers).toHaveLength(1);
  expect(timers[0].stopAt).toBeCloseTo(12.2);
  branch.dispose();
  expect(timers[0].onended).toBeNull();
  branch.dispose();
  expect(detached).toBe(1);
});
