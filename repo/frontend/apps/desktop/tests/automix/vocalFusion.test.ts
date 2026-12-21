import { describe, expect, it } from "vitest";
import {
  AUTOMIX_ANALYSIS_SCHEMA_VERSION,
  type TrackAnalysis,
  type VocalActivityCurve,
} from "@shared/contract/automix";
import {
  buildLyricVocalCurve,
  filterLyricSpans,
  fuseVocalActivity,
  isLyricCreditLine,
  measureVocalOverlap,
} from "@main/service/audio/automix/vocalFusion";

function makeBaseAnalysis(overrides: Partial<TrackAnalysis> = {}): TrackAnalysis {
  return {
    schemaVersion: AUTOMIX_ANALYSIS_SCHEMA_VERSION,
    trackKey: "vocal-test",
    analyzedAt: 1700000000000,
    durationSec: 10,
    firstAudibleSec: 0,
    lastAudibleSec: 10,
    trailingSilenceSec: 0,
    frameMs: 100,
    bpm: 120,
    bpmConfidence: 0.8,
    beatsSec: [],
    downbeatsSec: [],
    tempoRuns: [],
    sections: [],
    key: {
      pitchClass: "C",
      mode: "major",
      camelot: "8B",
      confidence: 0.8,
      chroma: new Array<number>(12).fill(0),
    },
    ending: {
      kind: "ring-out",
      confidence: 0.7,
      tailSlopeDbPerSec: -2,
      decayDurationSec: 2,
      trailingSilenceSec: 0,
    },
    loudness: {
      integratedRms: 0.25,
      integratedDb: -12,
      headRms: 0.2,
      tailRms: 0.2,
      dynamicRangeDb: 6,
      peakRms: 0.4,
    },
    energyCurve: new Array<number>(100).fill(0.25),
    onsetCurve: new Array<number>(100).fill(0.1),
    spectralCentroidNorm: new Array<number>(100).fill(0.5),
    dspVocalCurve: new Array<number>(100).fill(0.05),
    sources: { rhythm: "dsp", key: "dsp", vocal: "dsp" },
    ...overrides,
  };
}

describe("vocalFusion", () => {
  it("filters out Chinese and English lyric credit headers while keeping sung lines", () => {
    const credits = [
      "作词：林夕",
      "作曲: 陈小霞",
      "编曲 / 张三",
      "混音：王五",
      "词：周杰伦",
      "曲：方文山",
      "Lyrics by John Doe",
      "Composed by Jane Smith",
      "Producer: Alex",
      "Mastered by Bob",
      "♪♫",
      "   ",
    ];
    for (const line of credits) {
      expect(isLyricCreditLine(line), line).toBe(true);
    }

    const sung = ["如果时间可以重来", "We keep dancing through the night", "你还记得吗"];
    for (const line of sung) {
      expect(isLyricCreditLine(line), line).toBe(false);
    }

    const filtered = filterLyricSpans([
      { startSec: 0, endSec: 2, text: "作词：张三" },
      { startSec: 2, endSec: 4, text: "Explicit credit", isCredit: true },
      { startSec: 4, endSec: 4.01, text: "too short" },
      { startSec: 5, endSec: 8, text: "你是我唯一的星光" },
    ]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].text).toBe("你是我唯一的星光");
  });

  it("projects lyric spans onto a 100 ms grid with soft attack/release edges", () => {
    const curve = buildLyricVocalCurve(
      [{ startSec: 2.0, endSec: 4.0, text: "Sing along" }],
      10,
      100,
      0.3,
    );
    expect(curve).toHaveLength(100);
    expect(curve[0]).toBe(0);
    expect(curve[18]).toBeGreaterThan(0);
    expect(curve[18]).toBeLessThan(1);
    expect(curve[30]).toBe(1);
    expect(curve[60]).toBe(0);
  });

  it("fuses lyrics with DSP vocal energy and lets UVR curves override DSP", () => {
    const dspVocalCurve = new Array<number>(100).fill(0.05);
    // Wordless humming detected by DSP at 8.0-9.0 s.
    for (let i = 80; i < 90; i++) dspVocalCurve[i] = 0.85;

    const dspOnly = fuseVocalActivity({ analysis: makeBaseAnalysis({ dspVocalCurve }) });
    expect(dspOnly.source).toBe("dsp");
    expect(dspOnly.values[85]).toBeCloseTo(0.85, 2);

    const fused = fuseVocalActivity({
      analysis: makeBaseAnalysis({ dspVocalCurve }),
      lyrics: [{ startSec: 2.0, endSec: 4.0, text: "Main vocal phrase" }],
    });
    expect(fused.source).toBe("fused");
    expect(fused.values[30]).toBeGreaterThan(0.8);
    expect(fused.values[85]).toBeGreaterThan(0.25);

    const uvrCurve = new Array<number>(100).fill(0.02);
    for (let i = 50; i < 65; i++) uvrCurve[i] = 0.92;
    const uvrOnly = fuseVocalActivity({
      analysis: makeBaseAnalysis({ dspVocalCurve, uvrVocalCurve: uvrCurve }),
    });
    expect(uvrOnly.source).toBe("uvr");
    expect(uvrOnly.values[55]).toBeCloseTo(0.92, 2);
    expect(uvrOnly.values[85]).toBeCloseTo(0.02, 2);
  });

  it("measures dual-vocal overlap and mid-phrase cuts accurately", () => {
    const outgoing: VocalActivityCurve = {
      frameMs: 100,
      source: "fused",
      values: new Array<number>(100).fill(0).map((_, i) => (i >= 60 && i <= 90 ? 0.9 : 0)),
    };
    const incoming: VocalActivityCurve = {
      frameMs: 100,
      source: "fused",
      values: new Array<number>(100).fill(0).map((_, i) => (i >= 10 && i <= 40 ? 0.85 : 0)),
    };

    const clashing = measureVocalOverlap(outgoing, incoming, 7.0, 1.0, 2.0);
    expect(clashing.overlapRatio).toBeGreaterThan(0.8);
    expect(clashing.meanProduct).toBeGreaterThan(0.6);
    expect(clashing.outgoingCutMidPhrase).toBe(true);
    expect(clashing.incomingMidPhrase).toBe(true);

    const clean = measureVocalOverlap(outgoing, incoming, 9.2, 0.0, 0.8);
    expect(clean.overlapRatio).toBe(0);
    expect(clean.meanProduct).toBe(0);
    expect(clean.outgoingCutMidPhrase).toBe(false);
    expect(clean.incomingMidPhrase).toBe(false);
  });
});
