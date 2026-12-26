import { describe, expect, it } from "vitest";

import {
  AFP_CLIP_SAMPLE_COUNT,
  AFP_SAMPLE_RATE,
  computeRms,
  downsampleToTargetRate,
  extractFileRecognitionClip,
} from "@/lib/audioRecognition/pcmResampler";

describe("pcmResampler", () => {
  it("computes RMS accurately for silence and constant signals", () => {
    expect(computeRms(new Float32Array(0))).toBe(0);
    expect(computeRms(new Float32Array(128))).toBe(0);
    expect(computeRms(new Float32Array(128).fill(0.5))).toBeCloseTo(0.5, 5);
  });

  it("downsamples 48kHz and 44.1kHz signals to 8kHz while preserving DC level and sine energy", () => {
    const constant48k = new Float32Array(48_000).fill(0.25);
    const down48k = downsampleToTargetRate(constant48k, 48_000, AFP_SAMPLE_RATE);
    expect(down48k.length).toBe(8_000);
    expect(down48k[0]).toBeCloseTo(0.25, 5);
    expect(down48k[7_999]).toBeCloseTo(0.25, 5);

    const sine44k = new Float32Array(44_100);
    for (let i = 0; i < sine44k.length; i++) {
      sine44k[i] = Math.sin((2 * Math.PI * 440 * i) / 44_100);
    }
    const down44k = downsampleToTargetRate(sine44k, 44_100, AFP_SAMPLE_RATE);
    expect(down44k.length).toBe(8_000);
    expect(computeRms(down44k)).toBeCloseTo(Math.SQRT1_2, 1);
  });

  it("pads short clips to 3 seconds at 8kHz", () => {
    const shortClip = new Float32Array(4_000).fill(0.4);
    const clip = extractFileRecognitionClip([shortClip], 8_000);
    expect(clip.length).toBe(AFP_CLIP_SAMPLE_COUNT);
    expect(clip[0]).toBeCloseTo(0.4, 5);
    expect(clip[3_999]).toBeCloseTo(0.4, 5);
    expect(clip[4_000]).toBe(0);
    expect(clip[AFP_CLIP_SAMPLE_COUNT - 1]).toBe(0);
  });

  it("selects the highest-energy 3-second window over a silent intro", () => {
    const sampleRate = 8_000;
    const tenSeconds = new Float32Array(sampleRate * 10);
    // 0s..5s silent, 5s..8s loud signal
    tenSeconds.fill(0.8, sampleRate * 5, sampleRate * 8);

    const clip = extractFileRecognitionClip([tenSeconds], sampleRate);
    expect(clip.length).toBe(AFP_CLIP_SAMPLE_COUNT);
    expect(computeRms(clip)).toBeGreaterThan(0.75);
  });
});
