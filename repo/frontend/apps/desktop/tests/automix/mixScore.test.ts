import { describe, expect, it } from "vitest";
import {
  AUTOMIX_ANALYSIS_SCHEMA_VERSION,
  AUTOMIX_ENGINE_BOUNDS,
  type MixEnding,
  type MixForm,
  type MixHistoryEntry,
  type MixScoreDimensions,
  type MixTransitionPlan,
  type TrackAnalysis,
} from "@shared/contract/automix";
import {
  computeAntiRepetitionPenalty,
  planMixTransition,
  rankMixCandidates,
  scoreHarmonicCompatibility,
} from "@main/service/audio/automix/mixScore";

const ALL_13_DIMENSIONS: readonly (keyof MixScoreDimensions)[] = [
  "tempoCompatibility",
  "tempoStability",
  "harmonicCompatibility",
  "beatGridAlignment",
  "vocalClashAvoidance",
  "endingMatch",
  "energyContinuity",
  "loudnessMatch",
  "sectionBoundary",
  "spectralBalance",
  "durationFit",
  "onsetAttackProfile",
  "antiRepetition",
];

function makeBeats(durationSec: number, bpm: number): { beats: number[]; downbeats: number[] } {
  const period = 60 / bpm;
  const beats: number[] = [];
  const downbeats: number[] = [];
  let idx = 0;
  for (let t = 0; t < durationSec; t += period) {
    const val = Math.round(t * 1000) / 1000;
    beats.push(val);
    if (idx % 4 === 0) downbeats.push(val);
    idx += 1;
  }
  return { beats, downbeats };
}

function makeTrack(options: {
  trackKey: string;
  bpm: number;
  bpmConfidence?: number;
  stable?: boolean;
  camelot?: string;
  keyConfidence?: number;
  ending?: MixEnding;
  centroid?: number;
  durationSec?: number;
  energy?: number;
  onsetPeak?: number;
  integratedRms?: number;
  dspVocalCurve?: number[];
}): TrackAnalysis {
  const durationSec = options.durationSec ?? 60;
  const frameCount = Math.round(durationSec * 10);
  const stable = options.stable ?? true;
  const bpmConfidence = options.bpmConfidence ?? 0.9;
  const { beats, downbeats } =
    bpmConfidence >= 0.3 ? makeBeats(durationSec, options.bpm) : { beats: [], downbeats: [] };
  const energy = options.energy ?? 0.32;
  const energyCurve = new Array<number>(frameCount).fill(energy);
  const onsetCurve = new Array<number>(frameCount).fill(options.onsetPeak ?? 0.35);
  const spectralCentroidNorm = new Array<number>(frameCount).fill(options.centroid ?? 0.45);
  const dspVocalCurve = options.dspVocalCurve ?? new Array<number>(frameCount).fill(0);
  const rms = options.integratedRms ?? 0.25;

  return {
    schemaVersion: AUTOMIX_ANALYSIS_SCHEMA_VERSION,
    trackKey: options.trackKey,
    analyzedAt: 1700000000000,
    durationSec,
    firstAudibleSec: 0,
    lastAudibleSec: durationSec,
    trailingSilenceSec: 0,
    frameMs: 100,
    bpm: options.bpm,
    bpmConfidence,
    beatsSec: beats,
    downbeatsSec: downbeats,
    tempoRuns:
      stable && options.bpm > 0
        ? [
            {
              startSec: 2,
              endSec: durationSec - 1,
              bpm: options.bpm,
              stability: 0.94,
              confidence: bpmConfidence,
            },
          ]
        : [],
    sections: [
      { kind: "intro", startSec: 0, endSec: 12, energy, novelty: 0 },
      { kind: "verse", startSec: 12, endSec: durationSec - 12, energy, novelty: 0.6 },
      {
        kind: "outro",
        startSec: durationSec - 12,
        endSec: durationSec,
        energy: energy * 0.85,
        novelty: 0.7,
      },
    ],
    key: {
      pitchClass: "A",
      mode: "minor",
      camelot: options.camelot ?? "8A",
      confidence: options.keyConfidence ?? 0.9,
      chroma: new Array<number>(12).fill(0.2),
    },
    ending: {
      kind: options.ending ?? "ring-out",
      confidence: 0.85,
      tailSlopeDbPerSec:
        options.ending === "fade-out" ? -3.2 : options.ending === "hard" ? -0.4 : -1.8,
      decayDurationSec: options.ending === "hard" ? 0.3 : options.ending === "fade-out" ? 6.0 : 2.5,
      trailingSilenceSec: 0,
    },
    loudness: {
      integratedRms: rms,
      integratedDb: 20 * Math.log10(rms),
      headRms: rms,
      tailRms: rms,
      dynamicRangeDb: 7,
      peakRms: Math.min(1, rms * 2),
    },
    energyCurve,
    onsetCurve,
    spectralCentroidNorm,
    dspVocalCurve,
    sources: { rhythm: "dsp", key: "dsp", vocal: "dsp" },
  };
}

function assertPlanBounds(plan: MixTransitionPlan): void {
  expect(plan.durationSec).toBeGreaterThanOrEqual(AUTOMIX_ENGINE_BOUNDS.minDurationSec);
  expect(plan.durationSec).toBeLessThanOrEqual(AUTOMIX_ENGINE_BOUNDS.maxDurationSec);
  expect(plan.outgoingRate).toBeGreaterThanOrEqual(AUTOMIX_ENGINE_BOUNDS.minOutgoingRate);
  expect(plan.outgoingRate).toBeLessThanOrEqual(AUTOMIX_ENGINE_BOUNDS.maxOutgoingRate);
  expect(plan.incomingRate).toBeGreaterThanOrEqual(AUTOMIX_ENGINE_BOUNDS.minIncomingRate);
  expect(plan.incomingRate).toBeLessThanOrEqual(AUTOMIX_ENGINE_BOUNDS.maxIncomingRate);
  expect(plan.levelRatio).toBeGreaterThanOrEqual(AUTOMIX_ENGINE_BOUNDS.minLevelRatio);
  expect(plan.levelRatio).toBeLessThanOrEqual(AUTOMIX_ENGINE_BOUNDS.maxLevelRatio);
  expect(Number.isFinite(plan.score.total)).toBe(true);
  expect(Number.isFinite(plan.outStartSec)).toBe(true);
  expect(Number.isFinite(plan.inStartSec)).toBe(true);

  for (const dim of ALL_13_DIMENSIONS) {
    const val = plan.score.dimensions[dim];
    expect(Number.isFinite(val), dim).toBe(true);
    expect(val, dim).toBeGreaterThanOrEqual(0);
    expect(val, dim).toBeLessThanOrEqual(1);
  }
}

describe("mixScore", () => {
  it("scores Camelot wheel distances monotonically and moderates low-confidence keys", () => {
    const key = (camelot: string, confidence = 1) => ({
      pitchClass: "A" as const,
      mode: "minor" as const,
      camelot,
      confidence,
      chroma: new Array<number>(12).fill(0),
    });

    const same = scoreHarmonicCompatibility(key("8A"), key("8A"));
    const adjacent = scoreHarmonicCompatibility(key("8A"), key("9A"));
    const relative = scoreHarmonicCompatibility(key("8A"), key("8B"));
    const clash = scoreHarmonicCompatibility(key("8A"), key("2A"));
    const uncertain = scoreHarmonicCompatibility(key("8A", 0), key("2A", 0));

    expect(same).toBe(1);
    expect(adjacent).toBeGreaterThan(relative);
    expect(relative).toBeGreaterThan(clash);
    expect(uncertain).toBeCloseTo(0.55, 2);
  });

  it("reaches all 7 MixForms across the 4 techniques with safe engine bounds", () => {
    const seenForms = new Set<MixForm>();

    // 1. gapless
    const gaplessPlan = planMixTransition({
      outgoing: makeTrack({ trackKey: "g1", bpm: 120, ending: "hard" }),
      incoming: makeTrack({ trackKey: "g2", bpm: 120 }),
      sameAlbumGapless: true,
    });
    assertPlanBounds(gaplessPlan);
    expect(gaplessPlan.form).toBe("gapless");
    expect(gaplessPlan.technique).toBe("gapless");
    seenForms.add(gaplessPlan.form);

    // 2. beat-blend
    const beatBlendPlan = planMixTransition({
      outgoing: makeTrack({
        trackKey: "b1",
        bpm: 124,
        camelot: "8A",
        ending: "ring-out",
        centroid: 0.45,
      }),
      incoming: makeTrack({ trackKey: "b2", bpm: 125, camelot: "9A", centroid: 0.46 }),
    });
    assertPlanBounds(beatBlendPlan);
    expect(beatBlendPlan.form).toBe("beat-blend");
    expect(beatBlendPlan.technique).toBe("beat-mix");
    seenForms.add(beatBlendPlan.form);

    // 3. filter-blend (matched BPM, clashing Camelot + spectral mismatch)
    const filterBlendPlan = planMixTransition({
      outgoing: makeTrack({
        trackKey: "fb1",
        bpm: 124,
        camelot: "8A",
        ending: "ring-out",
        centroid: 0.25,
      }),
      incoming: makeTrack({ trackKey: "fb2", bpm: 124, camelot: "2A", centroid: 0.72 }),
    });
    assertPlanBounds(filterBlendPlan);
    expect(filterBlendPlan.form).toBe("filter-blend");
    expect(filterBlendPlan.technique).toBe("filter-cut");
    expect(filterBlendPlan.filterSweep).toBeDefined();
    seenForms.add(filterBlendPlan.form);

    // 4. filter-beats (clear rhythm, notable BPM jump ~15%)
    const filterBeatsPlan = planMixTransition({
      outgoing: makeTrack({
        trackKey: "ft1",
        bpm: 112,
        camelot: "8A",
        ending: "ring-out",
        onsetPeak: 0.75,
      }),
      incoming: makeTrack({ trackKey: "ft2", bpm: 130, camelot: "2A", onsetPeak: 0.78 }),
    });
    assertPlanBounds(filterBeatsPlan);
    expect(filterBeatsPlan.form).toBe("filter-beats");
    expect(filterBeatsPlan.technique).toBe("filter-cut");
    expect(filterBeatsPlan.filterSweep).toBeDefined();
    seenForms.add(filterBeatsPlan.form);

    // 5. reverb-tail (hard ending, non-same-album)
    const reverbPlan = planMixTransition({
      outgoing: makeTrack({
        trackKey: "r1",
        bpm: 100,
        camelot: "8A",
        ending: "hard",
        onsetPeak: 0.6,
      }),
      incoming: makeTrack({ trackKey: "r2", bpm: 126, camelot: "3B", onsetPeak: 0.7 }),
    });
    assertPlanBounds(reverbPlan);
    expect(reverbPlan.form).toBe("reverb-tail");
    expect(reverbPlan.technique).toBe("filter-cut");
    expect(reverbPlan.reverbTail).toBeDefined();
    seenForms.add(reverbPlan.form);

    // 6. play-out (fade-out ending, unstable/mismatched tempo)
    const playOutPlan = planMixTransition({
      outgoing: makeTrack({
        trackKey: "p1",
        bpm: 90,
        stable: false,
        bpmConfidence: 0.2,
        ending: "fade-out",
      }),
      incoming: makeTrack({ trackKey: "p2", bpm: 132, stable: false, bpmConfidence: 0.2 }),
    });
    assertPlanBounds(playOutPlan);
    expect(playOutPlan.form).toBe("play-out");
    expect(playOutPlan.technique).toBe("crossfade");
    seenForms.add(playOutPlan.form);

    // 7. crossfade (ambient/unstable tempo, ring-out ending)
    const crossfadePlan = planMixTransition({
      outgoing: makeTrack({
        trackKey: "c1",
        bpm: 0,
        stable: false,
        bpmConfidence: 0,
        ending: "ring-out",
      }),
      incoming: makeTrack({ trackKey: "c2", bpm: 0, stable: false, bpmConfidence: 0 }),
      mode: "crossfade",
      history: [{ technique: "crossfade", form: "play-out" }],
    });
    assertPlanBounds(crossfadePlan);
    expect(crossfadePlan.form).toBe("crossfade");
    expect(crossfadePlan.technique).toBe("crossfade");
    seenForms.add(crossfadePlan.form);

    expect(seenForms.size).toBe(7);
  });

  it("applies anti-repetition penalty against recent history and shifts the winner form", () => {
    const outgoing = makeTrack({ trackKey: "rep1", bpm: 124, camelot: "8A", ending: "ring-out" });
    const incoming = makeTrack({ trackKey: "rep2", bpm: 125, camelot: "9A" });

    const freshWinner = planMixTransition({ outgoing, incoming, history: [] });
    expect(freshWinner.score.antiRepetitionPenalty).toBe(0);
    expect(freshWinner.score.dimensions.antiRepetition).toBe(1);

    const history: MixHistoryEntry[] = [
      { technique: freshWinner.technique, form: freshWinner.form },
      { technique: freshWinner.technique, form: freshWinner.form },
      { technique: freshWinner.technique, form: freshWinner.form },
    ];
    expect(
      computeAntiRepetitionPenalty(freshWinner.form, freshWinner.technique, history),
    ).toBeGreaterThan(0.25);

    const rotatedWinner = planMixTransition({ outgoing, incoming, history });
    assertPlanBounds(rotatedWinner);
    expect(rotatedWinner.form).not.toBe(freshWinner.form);
  });

  it("penalizes vocal clash when outgoing lyrics overlap incoming vocals", () => {
    const outgoing = makeTrack({ trackKey: "v1", bpm: 124, camelot: "8A", ending: "ring-out" });
    const incoming = makeTrack({ trackKey: "v2", bpm: 124, camelot: "8A" });

    const ranked = rankMixCandidates({
      outgoing,
      incoming,
      outgoingLyrics: [{ startSec: 48, endSec: 57, text: "Singing all the way to the end" }],
      incomingLyrics: [{ startSec: 0, endSec: 12, text: "Opening right with vocals" }],
    });

    const lateClean = ranked.find((c) => c.outStartSec >= 57);
    const midClash = ranked.find(
      (c) => c.outStartSec <= 53 && c.inStartSec <= 1 && c.form === "beat-blend",
    );
    expect(lateClean).toBeDefined();
    expect(midClash).toBeDefined();
    if (lateClean && midClash) {
      expect(lateClean.score.dimensions.vocalClashAvoidance).toBeGreaterThan(
        midClash.score.dimensions.vocalClashAvoidance,
      );
    }
  });

  it("computes levelRatio as incoming / outgoing to match Rust level_curve", () => {
    const quieterIncoming = planMixTransition({
      outgoing: makeTrack({ trackKey: "loud-out", bpm: 124, integratedRms: 0.4 }),
      incoming: makeTrack({ trackKey: "quiet-in", bpm: 124, integratedRms: 0.25 }),
    });
    assertPlanBounds(quieterIncoming);
    expect(quieterIncoming.levelRatio).toBeLessThan(1.0);
    expect(quieterIncoming.levelRatio).toBeCloseTo(0.625, 3);

    const louderIncoming = planMixTransition({
      outgoing: makeTrack({ trackKey: "quiet-out", bpm: 124, integratedRms: 0.25 }),
      incoming: makeTrack({ trackKey: "loud-in", bpm: 124, integratedRms: 0.4 }),
    });
    assertPlanBounds(louderIncoming);
    expect(louderIncoming.levelRatio).toBeGreaterThan(1.0);
    expect(louderIncoming.levelRatio).toBeCloseTo(1.6, 3);

    const clampedHigh = planMixTransition({
      outgoing: makeTrack({ trackKey: "tiny-out", bpm: 124, integratedRms: 0.1 }),
      incoming: makeTrack({ trackKey: "huge-in", bpm: 124, integratedRms: 0.5 }),
    });
    expect(clampedHigh.levelRatio).toBe(AUTOMIX_ENGINE_BOUNDS.maxLevelRatio);

    const clampedLow = planMixTransition({
      outgoing: makeTrack({ trackKey: "huge-out", bpm: 124, integratedRms: 0.5 }),
      incoming: makeTrack({ trackKey: "tiny-in", bpm: 124, integratedRms: 0.1 }),
    });
    expect(clampedLow.levelRatio).toBe(AUTOMIX_ENGINE_BOUNDS.minLevelRatio);
  });
});
