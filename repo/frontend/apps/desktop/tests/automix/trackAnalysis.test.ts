import { describe, expect, it } from "vitest";
import { AUTOMIX_ANALYSIS_SCHEMA_VERSION } from "@shared/contract/automix";
import {
  analyzeTrack,
  classifyMixEnding,
  detectKeyFromChroma,
  detectTempoRuns,
  estimateDspVocalCurve,
} from "@main/service/audio/automix/trackAnalysis";

function buildChromaFrames(template: readonly number[], frames: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < frames; i++) {
    out.push(...template);
  }
  return out;
}

function buildBeatLevels(durationSec: number, bpm: number, frameMs = 100): number[] {
  const frames = Math.round((durationSec * 1000) / frameMs);
  const periodSec = 60 / bpm;
  const levels = new Array<number>(frames).fill(0.14);
  for (let i = 0; i < frames; i++) {
    const t = (i * frameMs) / 1000;
    const phase = (t % periodSec) / periodSec;
    if (phase < 0.22) {
      // Strong periodic kick envelope.
      const beatIndex = Math.round(t / periodSec);
      levels[i] = beatIndex % 4 === 0 ? 0.65 : 0.48;
    }
  }
  return levels;
}

function buildMelFromBandProfile(
  frameCount: number,
  melBands: number,
  bandValue: (band: number, frame: number) => number,
): number[] {
  const out = new Array<number>(frameCount * melBands);
  for (let f = 0; f < frameCount; f++) {
    for (let b = 0; b < melBands; b++) {
      // Match Rust `ln(1 + 1000 * energy)`.
      const mag = Math.max(0, bandValue(b, f));
      out[f * melBands + b] = Math.log1p(1000 * mag);
    }
  }
  return out;
}

describe("trackAnalysis", () => {
  it("detects BPM, beat grid, downbeats, and stable TempoRuns for steady rhythmic audio", () => {
    const durationSec = 24;
    const levels = buildBeatLevels(durationSec, 120);
    const chroma = buildChromaFrames([1, 0, 0, 0, 0.8, 0, 0, 0.9, 0, 0, 0, 0], levels.length);

    const analysis = analyzeTrack({
      trackKey: "steady-120",
      analyzedAt: 1700000000000,
      features: {
        startSeconds: 0,
        endSeconds: durationSec,
        firstAudibleSeconds: 0,
        lastAudibleSeconds: durationSec,
        levels,
        chroma,
      },
    });

    expect(analysis.schemaVersion).toBe(AUTOMIX_ANALYSIS_SCHEMA_VERSION);
    expect(analysis.trackKey).toBe("steady-120");
    expect(analysis.bpm).toBeGreaterThanOrEqual(116);
    expect(analysis.bpm).toBeLessThanOrEqual(124);
    expect(analysis.bpmConfidence).toBeGreaterThan(0.5);
    expect(analysis.beatsSec.length).toBeGreaterThan(20);
    expect(analysis.downbeatsSec.length).toBeGreaterThan(4);
    expect(analysis.tempoRuns.length).toBeGreaterThanOrEqual(1);
    expect(analysis.tempoRuns[0].stability).toBeGreaterThan(0.75);
    expect(analysis.key.camelot).toBe("8B");
    expect(analysis.sources).toEqual({ rhythm: "dsp", key: "dsp", vocal: "dsp" });

    // Confirm pure JSON serializability (no Float32Array/NaN/Infinity).
    const roundTripped = JSON.parse(JSON.stringify(analysis));
    expect(roundTripped).toEqual(analysis);
  });

  it("excludes rubato free-tempo intervals from TempoRuns", () => {
    // First 6 beats are erratic (rubato), followed by 12 steady 120 BPM beats.
    const rubato = [0.2, 0.95, 1.32, 2.28, 2.75, 3.85];
    const steady: number[] = [];
    for (let i = 0; i < 12; i++) {
      steady.push(4.5 + i * 0.5);
    }
    const runs = detectTempoRuns([...rubato, ...steady], 12, 120, 0.85);
    expect(runs.length).toBe(1);
    expect(runs[0].startSec).toBeGreaterThanOrEqual(4.4);
    expect(runs[0].bpm).toBeCloseTo(120, 0);
    expect(runs[0].stability).toBeGreaterThan(0.9);
  });

  it("maps major and minor chroma templates accurately onto the Camelot wheel", () => {
    const cMajor = detectKeyFromChroma(
      buildChromaFrames([1, 0, 0.3, 0, 0.85, 0.3, 0, 0.9, 0, 0.2, 0, 0.25], 12),
    );
    expect(cMajor.pitchClass).toBe("C");
    expect(cMajor.mode).toBe("major");
    expect(cMajor.camelot).toBe("8B");

    const aMinor = detectKeyFromChroma(
      buildChromaFrames([0.8, 0, 0.3, 0, 0.85, 0.25, 0, 0.2, 0, 1, 0, 0.2], 12),
    );
    expect(aMinor.pitchClass).toBe("A");
    expect(aMinor.mode).toBe("minor");
    expect(aMinor.camelot).toBe("8A");

    const gMajor = detectKeyFromChroma(
      buildChromaFrames([0.3, 0, 0.8, 0, 0.2, 0, 0.25, 1, 0, 0.2, 0, 0.85], 12),
    );
    expect(gMajor.pitchClass).toBe("G");
    expect(gMajor.mode).toBe("major");
    expect(gMajor.camelot).toBe("9B");

    const fSharpMinor = detectKeyFromChroma(
      buildChromaFrames([0, 0.85, 0.2, 0, 0.2, 0, 1, 0, 0, 0.8, 0, 0.25], 12),
    );
    expect(fSharpMinor.pitchClass).toBe("F#");
    expect(fSharpMinor.mode).toBe("minor");
    expect(fSharpMinor.camelot).toBe("11A");
  });

  it("classifies hard, fade-out, and ring-out endings distinctly", () => {
    // Hard ending: full energy straight to end, then abrupt silence.
    const hardLevels = [...new Array<number>(120).fill(0.42), ...new Array<number>(20).fill(0)];
    const hard = classifyMixEnding(hardLevels, 100, 0, 12.0, 14.0);
    expect(hard.kind).toBe("hard");
    expect(hard.trailingSilenceSec).toBeCloseTo(2.0, 2);

    // Fade-out ending: steady linear-dB decay over 6 seconds.
    const fadeLevels = new Array<number>(140).fill(0.42);
    for (let i = 80; i < 140; i++) {
      const dbDrop = -((i - 80) / 10) * 4.2; // -4.2 dB/s
      fadeLevels[i] = 0.42 * Math.pow(10, dbDrop / 20);
    }
    const fadeOut = classifyMixEnding(fadeLevels, 100, 0, 14.0, 14.0);
    expect(fadeOut.kind).toBe("fade-out");
    expect(fadeOut.tailSlopeDbPerSec).toBeLessThan(-2);

    // Ring-out ending: rapid dip followed by a gentle sustained tail (~2.4 s).
    const ringLevels = new Array<number>(120).fill(0.45);
    for (let i = 95; i < 120; i++) {
      ringLevels[i] = i < 100 ? 0.24 : 0.16 - (i - 100) * 0.002;
    }
    ringLevels.push(...new Array<number>(10).fill(0));
    const ringOut = classifyMixEnding(ringLevels, 100, 0, 12.0, 13.0);
    expect(ringOut.kind).toBe("ring-out");
  });

  it("estimates higher DSP vocal activity for midrange harmonic mel energy than noise or bass", () => {
    const levels = new Array<number>(20).fill(0.35);
    const melFrames = 100; // 20 ms per frame -> 2.0 s
    const melBands = 128;

    const vocalMel = buildMelFromBandProfile(melFrames, melBands, (band) =>
      band >= 30 && band <= 65 ? 0.05 : 0.0005,
    );
    const bassMel = buildMelFromBandProfile(melFrames, melBands, (band) =>
      band <= 8 ? 0.08 : 0.0005,
    );
    const noiseMel = buildMelFromBandProfile(melFrames, melBands, () => 0.01);

    const vocalCurve = estimateDspVocalCurve(vocalMel, levels, melBands, 20, 100);
    const bassCurve = estimateDspVocalCurve(bassMel, levels, melBands, 20, 100);
    const noiseCurve = estimateDspVocalCurve(noiseMel, levels, melBands, 20, 100);

    const mean = (arr: readonly number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
    expect(mean(vocalCurve)).toBeGreaterThan(0.5);
    expect(mean(bassCurve)).toBeLessThan(0.15);
    expect(mean(noiseCurve)).toBeLessThan(0.15);
  });

  it("handles silent, very short, and non-finite inputs without NaN or Infinity", () => {
    const silent = analyzeTrack({
      trackKey: "silent",
      features: {
        startSeconds: 0,
        endSeconds: 1.2,
        firstAudibleSeconds: 0,
        lastAudibleSeconds: 1.2,
        levels: new Array<number>(12).fill(0),
        chroma: new Array<number>(144).fill(0),
      },
    });
    expect(silent.bpm).toBe(0);
    expect(silent.bpmConfidence).toBe(0);
    expect(silent.tempoRuns).toEqual([]);
    expect(silent.dspVocalCurve.every((v) => v === 0)).toBe(true);
    expect(Number.isFinite(silent.loudness.integratedDb)).toBe(true);

    const weird = analyzeTrack({
      trackKey: "nan-input",
      features: {
        startSeconds: 0,
        endSeconds: 4,
        firstAudibleSeconds: Number.NaN,
        lastAudibleSeconds: Number.POSITIVE_INFINITY,
        levels: [Number.NaN, 0.2, Number.POSITIVE_INFINITY, 0.3, -1, 0.1],
        chroma: new Array<number>(72).fill(Number.NaN),
      },
    });
    expect(Number.isFinite(weird.durationSec)).toBe(true);
    expect(Number.isFinite(weird.bpm)).toBe(true);
    expect(weird.energyCurve.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
  });
});
