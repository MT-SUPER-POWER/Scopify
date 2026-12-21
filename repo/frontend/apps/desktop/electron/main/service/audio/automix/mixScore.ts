/**
 * 13-dimension MixScore multi-candidate planner (P2.3).
 *
 * Evaluates a cartesian product of outgoing outro × incoming intro anchors
 * across all 4 techniques (`gapless`, `crossfade`, `beat-mix`, `filter-cut`)
 * and 7 forms (`beat-blend`, `filter-blend`, `filter-beats`, `play-out`,
 * `reverb-tail`, `gapless`, `crossfade`), applying history-based
 * anti-repetition penalties while enforcing safe engine bounds.
 */

import {
  AUTOMIX_CROSSFADE_PREFERENCES,
  AUTOMIX_ENGINE_BOUNDS,
  MIX_FORM_TECHNIQUE,
  type AutoMixMode,
  type CrossfadePreference,
  type FilterSweepPlan,
  type LyricTimingSpan,
  type MixEnding,
  type MixForm,
  type MixHistoryEntry,
  type MixScoreBreakdown,
  type MixScoreDimensions,
  type MixTechnique,
  type MixTransitionPlan,
  type ReverbTailPlan,
  type TempoRun,
  type TrackAnalysis,
  type TrackKeyInfo,
  type VocalActivityCurve,
} from "@shared/contract/automix";
import { fuseVocalActivity, measureVocalOverlap } from "./vocalFusion";

export interface MixPlannerInput {
  outgoing: TrackAnalysis;
  incoming: TrackAnalysis;
  mode?: AutoMixMode;
  preference?: CrossfadePreference;
  history?: readonly MixHistoryEntry[];
  outgoingLyrics?: readonly LyricTimingSpan[];
  incomingLyrics?: readonly LyricTimingSpan[];
  outgoingVocals?: VocalActivityCurve;
  incomingVocals?: VocalActivityCurve;
  sameAlbumGapless?: boolean;
}

const SCORE_WEIGHTS: Record<Exclude<keyof MixScoreDimensions, "antiRepetition">, number> = {
  tempoCompatibility: 0.13,
  tempoStability: 0.08,
  harmonicCompatibility: 0.11,
  beatGridAlignment: 0.08,
  vocalClashAvoidance: 0.13,
  endingMatch: 0.12,
  energyContinuity: 0.08,
  loudnessMatch: 0.06,
  sectionBoundary: 0.06,
  spectralBalance: 0.05,
  durationFit: 0.05,
  onsetAttackProfile: 0.05,
};

const MAX_ANTI_REPETITION_PENALTY = 0.35;

const ENDING_FORM_MATRIX: Record<MixEnding, Record<MixForm, number>> = {
  hard: {
    "reverb-tail": 0.96,
    gapless: 0.92,
    "filter-beats": 0.84,
    "filter-blend": 0.56,
    "beat-blend": 0.44,
    crossfade: 0.42,
    "play-out": 0.46,
  },
  "ring-out": {
    "beat-blend": 0.9,
    "filter-blend": 0.88,
    "play-out": 0.86,
    crossfade: 0.82,
    "filter-beats": 0.72,
    "reverb-tail": 0.64,
    gapless: 0.45,
  },
  "fade-out": {
    "play-out": 0.96,
    crossfade: 0.88,
    "filter-blend": 0.74,
    "beat-blend": 0.66,
    "filter-beats": 0.56,
    "reverb-tail": 0.44,
    gapless: 0.36,
  },
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value <= min ? min : value >= max ? max : value;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function round3(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0;
}

function round4(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
}

function parseCamelot(code: string): { num: number; letter: "A" | "B" } | null {
  const match = /^([1-9]|1[0-2])([AB])$/.exec(code.trim().toUpperCase());
  if (!match) return null;
  return { num: Number(match[1]), letter: match[2] as "A" | "B" };
}

/**
 * Returns circular Camelot wheel distance and mode compatibility.
 */
export function scoreHarmonicCompatibility(outKey: TrackKeyInfo, inKey: TrackKeyInfo): number {
  const a = parseCamelot(outKey.camelot);
  const b = parseCamelot(inKey.camelot);
  if (!a || !b) return 0.55;

  const rawDiff = Math.abs(a.num - b.num);
  const wheelSteps = Math.min(rawDiff, 12 - rawDiff);
  const sameLetter = a.letter === b.letter;

  let base: number;
  if (wheelSteps === 0 && sameLetter) {
    base = 1.0;
  } else if (wheelSteps === 1 && sameLetter) {
    base = 0.9;
  } else if (wheelSteps === 0 && !sameLetter) {
    base = 0.85;
  } else if (wheelSteps === 1 && !sameLetter) {
    base = 0.72;
  } else if (wheelSteps === 2 && sameLetter) {
    base = 0.55;
  } else if (wheelSteps === 2 && !sameLetter) {
    base = 0.45;
  } else if (wheelSteps === 3) {
    base = 0.34;
  } else {
    base = 0.18;
  }

  // Pull toward neutral when either key confidence is weak.
  const confidenceWeight = clamp01(Math.min(outKey.confidence, inKey.confidence));
  return round4(0.55 * (1 - confidenceWeight) + base * confidenceWeight);
}

/**
 * Finds the best tempo ratio between two BPMs considering half-time and
 * double-time relationships.
 */
export function computeEffectiveTempoRatio(
  outBpm: number,
  inBpm: number,
): { ratio: number; relativeDiff: number; matchedInBpm: number } {
  if (!Number.isFinite(outBpm) || !Number.isFinite(inBpm) || outBpm <= 0 || inBpm <= 0) {
    return { ratio: 1, relativeDiff: 1, matchedInBpm: inBpm };
  }

  const candidates = [inBpm, inBpm * 2, inBpm * 0.5];
  let bestMatched = inBpm;
  let bestDiff = Infinity;

  for (const cand of candidates) {
    const diff = Math.abs(cand - outBpm) / outBpm;
    if (diff < bestDiff) {
      bestDiff = diff;
      bestMatched = cand;
    }
  }

  return {
    ratio: bestMatched / outBpm,
    relativeDiff: bestDiff,
    matchedInBpm: bestMatched,
  };
}

function findTempoRunAt(runs: readonly TempoRun[], timeSec: number): TempoRun | null {
  let best: TempoRun | null = null;
  let bestDist = Infinity;
  for (const run of runs) {
    if (timeSec >= run.startSec && timeSec <= run.endSec) {
      return run;
    }
    const dist = Math.min(Math.abs(timeSec - run.startSec), Math.abs(timeSec - run.endSec));
    if (dist <= 3.0 && dist < bestDist) {
      bestDist = dist;
      best = run;
    }
  }
  return best;
}

function averageCurveSlice(
  curve: readonly number[],
  frameMs: number,
  startSec: number,
  endSec: number,
  fallback = 0,
): number {
  if (curve.length === 0 || frameMs <= 0) return fallback;
  const frameSec = frameMs / 1000;
  const lo = clamp(Math.floor(startSec / frameSec), 0, curve.length - 1);
  const hi = clamp(Math.ceil(endSec / frameSec), lo, curve.length - 1);
  let sum = 0;
  let count = 0;
  for (let i = lo; i <= hi; i++) {
    sum += Number.isFinite(curve[i]) ? curve[i] : fallback;
    count += 1;
  }
  return count > 0 ? sum / count : fallback;
}

function peakCurveSlice(
  curve: readonly number[],
  frameMs: number,
  startSec: number,
  endSec: number,
): number {
  if (curve.length === 0 || frameMs <= 0) return 0;
  const frameSec = frameMs / 1000;
  const lo = clamp(Math.floor(startSec / frameSec), 0, curve.length - 1);
  const hi = clamp(Math.ceil(endSec / frameSec), lo, curve.length - 1);
  let peak = 0;
  for (let i = lo; i <= hi; i++) {
    const val = Number.isFinite(curve[i]) ? curve[i] : 0;
    if (val > peak) peak = val;
  }
  return peak;
}

function nearestBeatAlignmentScore(
  beats: readonly number[],
  downbeats: readonly number[],
  timeSec: number,
): number {
  if (beats.length === 0) return 0.3;

  let minBeatDist = Infinity;
  for (const beat of beats) {
    const d = Math.abs(beat - timeSec);
    if (d < minBeatDist) minBeatDist = d;
  }
  let minDownbeatDist = Infinity;
  for (const db of downbeats) {
    const d = Math.abs(db - timeSec);
    if (d < minDownbeatDist) minDownbeatDist = d;
  }

  const beatScore = Math.exp(-minBeatDist / 0.14);
  const downbeatBonus = downbeats.length > 0 ? Math.exp(-minDownbeatDist / 0.16) * 0.25 : 0;
  return clamp01(beatScore * 0.8 + downbeatBonus);
}

function sectionBoundaryScore(
  analysis: TrackAnalysis,
  timeSec: number,
  role: "outgoing" | "incoming",
): number {
  if (analysis.sections.length === 0) return 0.5;
  let best = 0.35;

  for (const section of analysis.sections) {
    const distStart = Math.abs(timeSec - section.startSec);
    const distEnd = Math.abs(timeSec - section.endSec);
    const nearEdge = Math.exp(-Math.min(distStart, distEnd) / 2.2);
    let roleBonus = 0;

    if (role === "outgoing") {
      if (section.kind === "outro" && timeSec >= section.startSec - 1.5) roleBonus = 0.3;
      else if (
        section.kind === "chorus" &&
        timeSec > section.startSec + 2 &&
        timeSec < section.endSec - 2
      ) {
        roleBonus = -0.25;
      }
    } else {
      if (section.kind === "intro" && timeSec <= section.endSec + 1) roleBonus = 0.3;
      else if (section.kind === "verse" && distStart > 2.5 && timeSec < section.endSec - 2) {
        roleBonus = -0.2;
      }
    }

    best = Math.max(best, clamp01(0.45 + nearEdge * 0.4 + roleBonus));
  }

  return round4(best);
}

/**
 * Computes recency-weighted anti-repetition penalty against recent mix history.
 */
export function computeAntiRepetitionPenalty(
  form: MixForm,
  technique: MixTechnique,
  history: readonly MixHistoryEntry[],
): number {
  if (history.length === 0) return 0;
  const recent = history.slice(-6).reverse();
  let penalty = 0;

  for (let i = 0; i < recent.length; i++) {
    const entry = recent[i];
    const decay = Math.pow(0.68, i);
    if (entry.form === form) {
      penalty += 0.18 * decay;
    } else if (entry.technique === technique) {
      penalty += 0.07 * decay;
    }
  }

  return round4(clamp(penalty, 0, MAX_ANTI_REPETITION_PENALTY));
}

function buildUniqueAnchors(
  candidates: readonly number[],
  minSpacingSec: number,
  maxCount: number,
): number[] {
  const sorted = [...candidates].filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  const unique: number[] = [];
  for (const val of sorted) {
    if (unique.length === 0 || val - unique[unique.length - 1] >= minSpacingSec) {
      unique.push(round3(val));
    }
  }
  if (unique.length <= maxCount) return unique;

  // Evenly sample while preserving first and last anchors.
  const sampled: number[] = [];
  for (let i = 0; i < maxCount; i++) {
    const idx = Math.round((i * (unique.length - 1)) / (maxCount - 1));
    sampled.push(unique[idx]);
  }
  return sampled;
}

function collectOutgoingAnchors(
  analysis: TrackAnalysis,
  vocals: VocalActivityCurve,
  maxSearchSec: number,
): number[] {
  const end = Math.min(analysis.durationSec, analysis.lastAudibleSec);
  const earliest = Math.max(0, end - Math.max(12, maxSearchSec));
  const raw: number[] = [Math.max(0, end - 1.2), Math.max(0, end - 4.0), Math.max(0, end - 8.0)];

  // Downbeats / beats in the tail region.
  for (const db of analysis.downbeatsSec) {
    if (db >= earliest && db <= end - 0.8) raw.push(db);
  }
  if (raw.length < 6) {
    for (const beat of analysis.beatsSec) {
      if (beat >= earliest && beat <= end - 0.8) raw.push(beat);
    }
  }

  // Outro / section start boundaries.
  for (const section of analysis.sections) {
    if (section.startSec >= earliest && section.startSec <= end - 0.8) {
      raw.push(section.startSec);
    }
  }

  // End of last vocal phrase (breathing room anchor).
  const frameSec = vocals.frameMs / 1000;
  for (let i = vocals.values.length - 1; i >= 0; i--) {
    const t = i * frameSec;
    if (t < earliest) break;
    if (vocals.values[i] >= 0.35) {
      const release = Math.min(end - 0.8, t + 0.35);
      if (release >= earliest) raw.push(release);
      break;
    }
  }

  return buildUniqueAnchors(raw, 1.4, 6);
}

function collectIncomingAnchors(
  analysis: TrackAnalysis,
  vocals: VocalActivityCurve,
  maxSearchSec: number,
): number[] {
  const start = clamp(analysis.firstAudibleSec, 0, Math.min(8, analysis.durationSec * 0.4));
  const latest = Math.min(analysis.durationSec * 0.35, start + Math.max(6, maxSearchSec));
  const raw: number[] = [start];

  for (const db of analysis.downbeatsSec) {
    if (db >= start && db <= latest) raw.push(db);
  }
  if (raw.length < 4) {
    for (const beat of analysis.beatsSec) {
      if (beat >= start && beat <= latest) raw.push(beat);
    }
  }
  for (const section of analysis.sections) {
    if (section.kind === "intro" && section.startSec >= start && section.startSec <= latest) {
      raw.push(section.startSec);
    }
  }

  // First vocal entry minus lead-in.
  const frameSec = vocals.frameMs / 1000;
  for (let i = 0; i < vocals.values.length; i++) {
    const t = i * frameSec;
    if (t > latest) break;
    if (vocals.values[i] >= 0.35) {
      const lead = Math.max(start, t - 2.0);
      raw.push(lead);
      break;
    }
  }

  return buildUniqueAnchors(raw, 0.9, 4);
}

function pickDurationForForm(
  form: MixForm,
  outBpm: number,
  preference: CrossfadePreference,
  remainingAvailableSec: number,
): number {
  const spec = AUTOMIX_CROSSFADE_PREFERENCES[preference];
  const barSec = outBpm > 0 ? (60 / outBpm) * 4 : 2.0;

  let target: number;
  switch (form) {
    case "gapless":
      target = AUTOMIX_ENGINE_BOUNDS.minDurationSec;
      break;
    case "crossfade":
      target = spec.maxFadeSec;
      break;
    case "play-out":
      target = Math.max(1.5, Math.min(spec.maxFadeSec, 3.0));
      break;
    case "beat-blend":
      target = barSec * 4;
      break;
    case "filter-blend":
      target = barSec * 3;
      break;
    case "filter-beats":
      target = barSec * 2;
      break;
    case "reverb-tail":
      target = Math.max(2.0, Math.min(5.5, barSec * 2));
      break;
  }

  const bounded = clamp(
    target,
    AUTOMIX_ENGINE_BOUNDS.minDurationSec,
    Math.min(
      AUTOMIX_ENGINE_BOUNDS.maxDurationSec,
      Math.max(AUTOMIX_ENGINE_BOUNDS.minDurationSec, remainingAvailableSec),
    ),
  );
  return round3(bounded);
}

function buildFilterSweep(
  form: MixForm,
  spectralDiff: number,
  outCentroid: number,
  inCentroid: number,
): FilterSweepPlan | undefined {
  if (form === "filter-blend") {
    return {
      type: "both",
      startFreqHz: spectralDiff > 0.25 ? 240 : 180,
      endFreqHz: outCentroid > inCentroid ? 1600 : 2200,
      q: 0.707,
      outgoingHpf: true,
      incomingLpf: true,
    };
  }
  if (form === "filter-beats") {
    return {
      type: "hpf",
      startFreqHz: 140,
      endFreqHz: 3200,
      q: 1.1,
      outgoingHpf: true,
      incomingLpf: false,
    };
  }
  if (form === "reverb-tail") {
    return {
      type: "lpf",
      startFreqHz: 8500,
      endFreqHz: 1800,
      q: 0.707,
      outgoingHpf: false,
      incomingLpf: false,
    };
  }
  return undefined;
}

function buildReverbTail(form: MixForm, durationSec: number): ReverbTailPlan | undefined {
  if (form !== "reverb-tail") return undefined;
  return {
    decaySec: round3(clamp(durationSec * 0.9, 1.5, 5.5)),
    wetMix: 0.55,
    damping: 0.45,
    preDelayMs: 28,
  };
}

function computeLevelRatio(outgoing: TrackAnalysis, incoming: TrackAnalysis): number {
  const outRms = outgoing.loudness.integratedRms;
  const inRms = incoming.loudness.integratedRms;
  if (outRms <= 1e-4 || inRms <= 1e-4) return 1;
  // Matches Rust `transition_mix::level_curve`: ratio = incoming / outgoing.
  return round4(
    clamp(inRms / outRms, AUTOMIX_ENGINE_BOUNDS.minLevelRatio, AUTOMIX_ENGINE_BOUNDS.maxLevelRatio),
  );
}

function getEligibleForms(mode: AutoMixMode): MixForm[] {
  if (mode === "gapless" || mode === "off") return ["gapless"];
  if (mode === "crossfade") return ["crossfade", "play-out"];
  return [
    "beat-blend",
    "filter-blend",
    "filter-beats",
    "play-out",
    "reverb-tail",
    "crossfade",
    "gapless",
  ];
}

function explainDecision(
  form: MixForm,
  dims: MixScoreDimensions,
  outEnding: MixEnding,
  antiRepPenalty: number,
): string {
  const notes: string[] = [];
  if (form === "beat-blend") notes.push("stable tempos and harmonic fit");
  else if (form === "filter-blend") notes.push("sweep carving harmonic/spectral overlap");
  else if (form === "filter-beats") notes.push("beat-synced filter cut across tempo/energy shift");
  else if (form === "reverb-tail") notes.push(`FDN reverb tail bridging ${outEnding} ending`);
  else if (form === "play-out") notes.push(`preserving ${outEnding} ending before next track`);
  else if (form === "gapless") notes.push("tight gapless handoff");
  else notes.push("equal-power smooth crossfade");

  if (dims.vocalClashAvoidance < 0.65) notes.push("vocal clash minimized");
  if (antiRepPenalty > 0.05) notes.push("diversity adjusted");
  return `${form}: ${notes.join("; ")}`;
}

function scoreCandidate(
  input: MixPlannerInput,
  outgoingVocals: VocalActivityCurve,
  incomingVocals: VocalActivityCurve,
  outStartSec: number,
  inStartSec: number,
  form: MixForm,
  preference: CrossfadePreference,
  history: readonly MixHistoryEntry[],
): MixTransitionPlan {
  const { outgoing, incoming } = input;
  const technique: MixTechnique = MIX_FORM_TECHNIQUE[form];
  const sameAlbumGapless = input.sameAlbumGapless === true;

  const outRun = findTempoRunAt(outgoing.tempoRuns, outStartSec);
  const inRun = findTempoRunAt(incoming.tempoRuns, inStartSec);
  const outBpm = outRun?.bpm ?? outgoing.bpm;
  const inBpm = inRun?.bpm ?? incoming.bpm;
  const outStability = outRun?.stability ?? outgoing.bpmConfidence * 0.6;
  const inStability = inRun?.stability ?? incoming.bpmConfidence * 0.6;
  const hasStableBoth = outRun !== null && inRun !== null && outBpm > 0 && inBpm > 0;
  const hasClearRhythm =
    Math.min(outgoing.bpmConfidence, incoming.bpmConfidence) >= 0.42 && outBpm > 0 && inBpm > 0;

  const maxAvailable = Math.max(
    AUTOMIX_ENGINE_BOUNDS.minDurationSec,
    Math.min(outgoing.lastAudibleSec - outStartSec, incoming.durationSec - inStartSec),
  );
  const durationSec = pickDurationForForm(form, outBpm, preference, maxAvailable);

  const tempoInfo = computeEffectiveTempoRatio(outBpm, inBpm);
  const rawTempoCompat =
    outBpm > 0 && inBpm > 0 ? clamp01(1 - tempoInfo.relativeDiff / 0.24) : 0.35;

  // 1. Tempo compatibility (tailored to technique suitability).
  let tempoCompatibility: number;
  if (form === "beat-blend") {
    tempoCompatibility =
      tempoInfo.relativeDiff <= 0.08 && hasStableBoth
        ? clamp01(0.75 + 0.25 * (1 - tempoInfo.relativeDiff / 0.08))
        : rawTempoCompat * 0.38;
  } else if (form === "filter-blend") {
    tempoCompatibility =
      tempoInfo.relativeDiff <= 0.12 && hasClearRhythm
        ? clamp01(0.65 + 0.35 * (1 - tempoInfo.relativeDiff / 0.12))
        : rawTempoCompat * 0.52;
  } else if (form === "filter-beats") {
    tempoCompatibility =
      hasClearRhythm && tempoInfo.relativeDiff >= 0.06 && tempoInfo.relativeDiff <= 0.24
        ? 0.88
        : hasClearRhythm && tempoInfo.relativeDiff < 0.06
          ? 0.62
          : rawTempoCompat * 0.42;
  } else if (form === "crossfade" || form === "play-out") {
    tempoCompatibility = hasStableBoth && tempoInfo.relativeDiff <= 0.06 ? 0.52 : 0.78;
  } else {
    tempoCompatibility = 0.72;
  }

  // 2. Tempo stability.
  const pairStability = (outStability + inStability) / 2;
  const tempoStability =
    form === "beat-blend"
      ? hasStableBoth
        ? clamp01(pairStability * 1.1)
        : pairStability * 0.32
      : form === "filter-beats"
        ? hasClearRhythm
          ? clamp01(0.35 + pairStability * 0.65)
          : 0.3
        : form === "crossfade" || form === "play-out"
          ? hasStableBoth
            ? 0.52
            : 0.94
          : clamp01(0.55 + pairStability * 0.35);

  // 3. Harmonic / Camelot compatibility.
  const rawHarmony = scoreHarmonicCompatibility(outgoing.key, incoming.key);
  const harmonicCompatibility =
    form === "filter-blend" && rawHarmony < 0.62
      ? clamp01(0.76 + (0.62 - rawHarmony) * 0.35)
      : form === "beat-blend"
        ? rawHarmony
        : form === "reverb-tail" || form === "gapless" || form === "play-out"
          ? clamp01(0.55 + rawHarmony * 0.4)
          : clamp01(0.35 + rawHarmony * 0.65);

  // 4. Beat / downbeat grid alignment.
  const outAlign = nearestBeatAlignmentScore(outgoing.beatsSec, outgoing.downbeatsSec, outStartSec);
  const inAlign = nearestBeatAlignmentScore(incoming.beatsSec, incoming.downbeatsSec, inStartSec);
  const rawAlign = (outAlign + inAlign) / 2;
  const beatGridAlignment =
    form === "beat-blend" || form === "filter-beats" ? rawAlign : clamp01(0.52 + rawAlign * 0.38);

  // 5. Vocal clash avoidance (fused lyric + DSP/UVR).
  const vocalMetrics = measureVocalOverlap(
    outgoingVocals,
    incomingVocals,
    outStartSec,
    inStartSec,
    durationSec,
  );
  const clashPenalty =
    vocalMetrics.overlapRatio * 0.55 +
    vocalMetrics.meanProduct * 0.35 +
    (vocalMetrics.outgoingCutMidPhrase ? 0.25 : 0) +
    (vocalMetrics.incomingMidPhrase ? 0.15 : 0);
  let vocalClashAvoidance = clamp01(1 - clashPenalty);
  if (
    (form === "gapless" || form === "play-out" || form === "reverb-tail") &&
    vocalMetrics.overlapRatio > 0.2
  ) {
    vocalClashAvoidance = clamp01(vocalClashAvoidance + 0.2);
  }

  // 6. MixEnding match.
  let endingMatch = ENDING_FORM_MATRIX[outgoing.ending.kind][form];
  if (form === "gapless" && sameAlbumGapless) {
    endingMatch = 1.0;
  }

  // 7. Energy continuity.
  const outEnergy = averageCurveSlice(
    outgoing.energyCurve,
    outgoing.frameMs,
    outStartSec,
    outStartSec + Math.min(durationSec, 3.0),
    outgoing.loudness.tailRms,
  );
  const inEnergy = averageCurveSlice(
    incoming.energyCurve,
    incoming.frameMs,
    inStartSec,
    inStartSec + Math.min(durationSec, 3.0),
    incoming.loudness.headRms,
  );
  const energyDiff = Math.abs(outEnergy - inEnergy);
  let energyContinuity = clamp01(1 - energyDiff * 2.2);
  if (form === "filter-beats" && energyDiff > 0.18) {
    energyContinuity = clamp01(energyContinuity + 0.25);
  } else if (form === "reverb-tail" && outEnergy < 0.08) {
    energyContinuity = clamp01(energyContinuity + 0.12);
  }

  // 8. Loudness match & safe gain compensation.
  const levelRatio = computeLevelRatio(outgoing, incoming);
  const gainDb = Math.abs(20 * Math.log10(levelRatio));
  const loudnessMatch = clamp01(1 - gainDb / 10);

  // 9. Section boundary alignment.
  const sectionBoundary =
    (sectionBoundaryScore(outgoing, outStartSec, "outgoing") +
      sectionBoundaryScore(incoming, inStartSec, "incoming")) /
    2;

  // 10. Spectral balance / brightness match.
  const outCentroid = averageCurveSlice(
    outgoing.spectralCentroidNorm,
    outgoing.frameMs,
    outStartSec,
    outStartSec + durationSec,
    0.5,
  );
  const inCentroid = averageCurveSlice(
    incoming.spectralCentroidNorm,
    incoming.frameMs,
    inStartSec,
    inStartSec + durationSec,
    0.5,
  );
  const spectralDiff = Math.abs(outCentroid - inCentroid);
  const spectralBalance =
    form === "filter-blend" && spectralDiff >= 0.2
      ? clamp01(0.78 + Math.min(0.22, spectralDiff * 0.4))
      : clamp01(1 - spectralDiff * 1.6);

  // 11. Duration fit.
  const preferredDur =
    form === "gapless"
      ? 1.0
      : form === "crossfade" || form === "play-out"
        ? AUTOMIX_CROSSFADE_PREFERENCES[preference].maxFadeSec
        : outBpm > 0
          ? (60 / outBpm) * (form === "beat-blend" ? 16 : form === "filter-blend" ? 12 : 8)
          : 4.0;
  const clampedPreferred = clamp(
    preferredDur,
    AUTOMIX_ENGINE_BOUNDS.minDurationSec,
    AUTOMIX_ENGINE_BOUNDS.maxDurationSec,
  );
  const durationFit = clamp01(1 - Math.abs(durationSec - clampedPreferred) / 8.0);

  // 12. Onset / attack profile.
  const inAttackPeak = peakCurveSlice(
    incoming.onsetCurve,
    incoming.frameMs,
    inStartSec,
    inStartSec + 0.8,
  );
  const outTailOnset = peakCurveSlice(
    outgoing.onsetCurve,
    outgoing.frameMs,
    outStartSec,
    outStartSec + 0.8,
  );
  const collision = inAttackPeak * outTailOnset;
  const onsetAttackProfile =
    form === "gapless" || form === "filter-beats" || form === "reverb-tail"
      ? inAttackPeak >= 0.6
        ? 0.9
        : 0.62
      : clamp01(1 - collision * 0.85);

  // 13. Anti-repetition penalty against recent mix history.
  const antiRepetitionPenalty = computeAntiRepetitionPenalty(form, technique, history);
  const antiRepetition = clamp01(1 - antiRepetitionPenalty / MAX_ANTI_REPETITION_PENALTY);

  const dimensions: MixScoreDimensions = {
    tempoCompatibility: round4(tempoCompatibility),
    tempoStability: round4(tempoStability),
    harmonicCompatibility: round4(harmonicCompatibility),
    beatGridAlignment: round4(beatGridAlignment),
    vocalClashAvoidance: round4(vocalClashAvoidance),
    endingMatch: round4(endingMatch),
    energyContinuity: round4(energyContinuity),
    loudnessMatch: round4(loudnessMatch),
    sectionBoundary: round4(sectionBoundary),
    spectralBalance: round4(spectralBalance),
    durationFit: round4(durationFit),
    onsetAttackProfile: round4(onsetAttackProfile),
    antiRepetition: round4(antiRepetition),
  };

  let weightedBase =
    dimensions.tempoCompatibility * SCORE_WEIGHTS.tempoCompatibility +
    dimensions.tempoStability * SCORE_WEIGHTS.tempoStability +
    dimensions.harmonicCompatibility * SCORE_WEIGHTS.harmonicCompatibility +
    dimensions.beatGridAlignment * SCORE_WEIGHTS.beatGridAlignment +
    dimensions.vocalClashAvoidance * SCORE_WEIGHTS.vocalClashAvoidance +
    dimensions.endingMatch * SCORE_WEIGHTS.endingMatch +
    dimensions.energyContinuity * SCORE_WEIGHTS.energyContinuity +
    dimensions.loudnessMatch * SCORE_WEIGHTS.loudnessMatch +
    dimensions.sectionBoundary * SCORE_WEIGHTS.sectionBoundary +
    dimensions.spectralBalance * SCORE_WEIGHTS.spectralBalance +
    dimensions.durationFit * SCORE_WEIGHTS.durationFit +
    dimensions.onsetAttackProfile * SCORE_WEIGHTS.onsetAttackProfile;

  // Same-album gapless explicitly prioritizes clean zero-gap continuity.
  if (form === "gapless" && sameAlbumGapless) {
    weightedBase = Math.min(1, weightedBase + 0.35);
  }
  // Reward filter-blend specifically when harmony conflicts or spectrum collides at matched BPM.
  if (
    form === "filter-blend" &&
    hasClearRhythm &&
    tempoInfo.relativeDiff <= 0.12 &&
    (rawHarmony < 0.6 || spectralDiff >= 0.2)
  ) {
    weightedBase = Math.min(1, weightedBase + 0.14);
  }
  // Reward filter-beats when both tracks are rhythmic with a notable tempo jump.
  if (
    form === "filter-beats" &&
    hasClearRhythm &&
    tempoInfo.relativeDiff > 0.08 &&
    tempoInfo.relativeDiff <= 0.24
  ) {
    weightedBase = Math.min(1, weightedBase + 0.16);
  }
  // Reward reverb-tail cleanly on hard endings without forcing same-album gapless.
  if (form === "reverb-tail" && outgoing.ending.kind === "hard" && !sameAlbumGapless) {
    weightedBase = Math.min(1, weightedBase + 0.14);
  }

  const total = round4(clamp(weightedBase - antiRepetitionPenalty, 0, 1));
  const score: MixScoreBreakdown = {
    dimensions,
    weightedBase: round4(clamp01(weightedBase)),
    antiRepetitionPenalty,
    total,
  };

  // Compute safe MixGlide playback rates and post-handoff RampBack duration.
  const canGlide =
    (form === "beat-blend" || form === "filter-beats") &&
    outBpm > 0 &&
    inBpm > 0 &&
    tempoInfo.relativeDiff <= 0.08;
  const targetRatio = canGlide ? clamp(tempoInfo.ratio, 0.92, 1.08) : 1;
  const outgoingRate = round4(
    clamp(
      targetRatio,
      AUTOMIX_ENGINE_BOUNDS.minOutgoingRate,
      AUTOMIX_ENGINE_BOUNDS.maxOutgoingRate,
    ),
  );
  const incomingRate = round4(
    canGlide
      ? clamp(
          1 / Math.sqrt(Math.max(0.5, targetRatio)),
          AUTOMIX_ENGINE_BOUNDS.minIncomingRate,
          AUTOMIX_ENGINE_BOUNDS.maxIncomingRate,
        )
      : 1,
  );
  const rampBackSec =
    canGlide && Math.abs(incomingRate - 1) > 0.004
      ? round3(clamp(inBpm > 0 ? (60 / inBpm) * 4 : 2.0, 0.8, 4.0))
      : 0;

  const filterSweep = buildFilterSweep(form, spectralDiff, outCentroid, inCentroid);
  const reverbTail = buildReverbTail(form, durationSec);

  return {
    technique,
    form,
    outStartSec: round3(clamp(outStartSec, 0, Math.max(0, outgoing.durationSec))),
    inStartSec: round3(clamp(inStartSec, 0, Math.max(0, incoming.durationSec))),
    durationSec: round3(
      clamp(
        durationSec,
        AUTOMIX_ENGINE_BOUNDS.minDurationSec,
        AUTOMIX_ENGINE_BOUNDS.maxDurationSec,
      ),
    ),
    outgoingRate,
    incomingRate,
    rampBackSec,
    levelRatio,
    ...(filterSweep ? { filterSweep } : {}),
    ...(reverbTail ? { reverbTail } : {}),
    score,
    reason: explainDecision(form, dimensions, outgoing.ending.kind, antiRepetitionPenalty),
  };
}

/**
 * Evaluates all candidate `(outStartSec, inStartSec, form)` combinations and
 * returns them sorted descending by total `MixScore`.
 */
export function rankMixCandidates(input: MixPlannerInput): MixTransitionPlan[] {
  const mode = input.mode ?? "automix";
  const preference = input.preference ?? "balanced";
  const history = input.history ?? [];

  const outgoingVocals =
    input.outgoingVocals ??
    fuseVocalActivity({
      analysis: input.outgoing,
      lyrics: input.outgoingLyrics,
    });
  const incomingVocals =
    input.incomingVocals ??
    fuseVocalActivity({
      analysis: input.incoming,
      lyrics: input.incomingLyrics,
    });

  const searchSec =
    mode === "crossfade"
      ? Math.max(6, AUTOMIX_CROSSFADE_PREFERENCES[preference].searchWindowSec * 3)
      : 16;
  const outAnchors =
    mode === "gapless" || mode === "off"
      ? [round3(Math.max(0, input.outgoing.lastAudibleSec - AUTOMIX_ENGINE_BOUNDS.minDurationSec))]
      : collectOutgoingAnchors(input.outgoing, outgoingVocals, searchSec);
  const inAnchors =
    mode === "gapless" || mode === "off"
      ? [round3(clamp(input.incoming.firstAudibleSec, 0, input.incoming.durationSec))]
      : collectIncomingAnchors(input.incoming, incomingVocals, 8);

  const forms = getEligibleForms(mode);
  const candidates: MixTransitionPlan[] = [];

  for (const outStartSec of outAnchors) {
    for (const inStartSec of inAnchors) {
      for (const form of forms) {
        candidates.push(
          scoreCandidate(
            input,
            outgoingVocals,
            incomingVocals,
            outStartSec,
            inStartSec,
            form,
            preference,
            history,
          ),
        );
      }
    }
  }

  candidates.sort((a, b) => b.score.total - a.score.total || a.outStartSec - b.outStartSec);
  return candidates;
}

/**
 * Selects the highest-scoring AutoMix transition plan within safe engine bounds.
 */
export function planMixTransition(input: MixPlannerInput): MixTransitionPlan {
  const ranked = rankMixCandidates(input);
  return ranked[0];
}
