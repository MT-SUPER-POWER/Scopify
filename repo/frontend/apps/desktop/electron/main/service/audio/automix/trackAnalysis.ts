/**
 * Pure-DSP full-track AutoMix analyzer (P2.3).
 *
 * Zero ML-model requirement: consumes audio feature frames matching Rust
 * `JsAutoMixFeatures` (`levels` 100 ms RMS, `chroma` 12-dim 100 ms frames,
 * optional Slaney 128-band 20 ms `mel` frames) and produces a compact,
 * versioned, JSON-serializable `TrackAnalysis`.
 */

import {
  AUTOMIX_ANALYSIS_SCHEMA_VERSION,
  AUTOMIX_FRAME_MS,
  type AutomixFeatureInput,
  type MixEnding,
  type MixEndingClassification,
  type MusicSection,
  type MusicSectionKind,
  type MusicalMode,
  type PitchClass,
  type TempoRun,
  type TrackAnalysis,
  type TrackKeyInfo,
  type TrackLoudnessSummary,
} from "@shared/contract/automix";

const DEFAULT_MEL_BANDS = 128;
const DEFAULT_MEL_FRAME_MS = 20;
const MEL_MIN_HZ = 30;
const MEL_MAX_HZ = 11_000;
const VOCAL_MIN_HZ = 300;
const VOCAL_MAX_HZ = 3_400;
const SILENCE_RMS_THRESHOLD = 0.001;
const MIN_BPM = 60;
const MAX_BPM = 200;

const PITCH_CLASSES: readonly PitchClass[] = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

// Camelot wheel positions indexed by pitch class (C=0..B=11).
const MAJOR_CAMELOT: readonly string[] = [
  "8B",
  "3B",
  "10B",
  "5B",
  "12B",
  "7B",
  "2B",
  "9B",
  "4B",
  "11B",
  "6B",
  "1B",
];
const MINOR_CAMELOT: readonly string[] = [
  "5A",
  "12A",
  "7A",
  "2A",
  "9A",
  "4A",
  "11A",
  "6A",
  "1A",
  "8A",
  "3A",
  "10A",
];

// Krumhansl-Schmuckler tonal hierarchy profiles.
const KS_MAJOR_PROFILE: readonly number[] = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
const KS_MINOR_PROFILE: readonly number[] = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];

export interface TrackAnalysisInput {
  trackKey: string;
  features: AutomixFeatureInput;
  durationSeconds?: number;
  analyzedAt?: number;
  /** Optional precomputed P2.5 UVR vocal activity curve aligned to 100 ms frames. */
  uvrVocalCurve?: readonly number[];
}

export interface BpmAndBeatEstimate {
  bpm: number;
  confidence: number;
  beatsSec: number[];
  downbeatsSec: number[];
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value <= min ? min : value >= max ? max : value;
}

function round3(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0;
}

function round4(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
}

function hzToMel(hz: number): number {
  return hz < 1000 ? hz / (200 / 3) : 15 + Math.log(hz / 1000) / (Math.log(6.4) / 27);
}

function melToHz(mel: number): number {
  return mel < 15 ? mel * (200 / 3) : 1000 * Math.exp((mel - 15) * (Math.log(6.4) / 27));
}

function getMelBandCenterFrequencies(bandCount: number): number[] {
  const minMel = hzToMel(MEL_MIN_HZ);
  const maxMel = hzToMel(MEL_MAX_HZ);
  const centers = new Array<number>(bandCount);
  for (let b = 0; b < bandCount; b++) {
    const mel = minMel + ((maxMel - minMel) * (b + 1)) / (bandCount + 1);
    centers[b] = melToHz(mel);
  }
  return centers;
}

function toSanitizedArray(values: Float32Array | readonly number[] | undefined): number[] {
  if (!values || values.length === 0) return [];
  const out = new Array<number>(values.length);
  for (let i = 0; i < values.length; i++) {
    out[i] = finiteOrZero(values[i] ?? 0);
  }
  return out;
}

function pearsonCorrelation(a: readonly number[], b: readonly number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  return denom > 1e-12 ? num / denom : 0;
}

function rmsToDb(rms: number): number {
  return 20 * Math.log10(Math.max(rms, 1e-5));
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp(p, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.min(sorted.length - 1, lo + 1);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

/**
 * Estimates musical key and Camelot wheel code using Krumhansl-Schmuckler
 * correlation over mean 12-dim chroma frames.
 */
export function detectKeyFromChroma(
  chroma: Float32Array | readonly number[],
  frameCount?: number,
): TrackKeyInfo {
  const totalFrames = frameCount ?? Math.floor(chroma.length / 12);
  const mean = new Array<number>(12).fill(0);

  if (totalFrames > 0) {
    let activeFrames = 0;
    for (let f = 0; f < totalFrames; f++) {
      const base = f * 12;
      if (base + 12 > chroma.length) break;
      let energy = 0;
      for (let pc = 0; pc < 12; pc++) {
        const v = Math.max(0, finiteOrZero(chroma[base + pc] ?? 0));
        energy += v * v;
      }
      if (energy <= 1e-8) continue;
      for (let pc = 0; pc < 12; pc++) {
        mean[pc] += Math.max(0, finiteOrZero(chroma[base + pc] ?? 0));
      }
      activeFrames += 1;
    }

    if (activeFrames > 0) {
      let normSq = 0;
      for (let pc = 0; pc < 12; pc++) {
        mean[pc] /= activeFrames;
        normSq += mean[pc] * mean[pc];
      }
      const norm = Math.sqrt(normSq);
      if (norm > 1e-8) {
        for (let pc = 0; pc < 12; pc++) {
          mean[pc] = round4(mean[pc] / norm);
        }
      }
    }
  }

  const chromaNorm = Math.sqrt(mean.reduce((acc, v) => acc + v * v, 0));
  if (chromaNorm <= 1e-6) {
    return {
      pitchClass: "C",
      mode: "major",
      camelot: "8B",
      confidence: 0,
      chroma: mean,
    };
  }

  let bestScore = -Infinity;
  let secondScore = -Infinity;
  let bestRoot = 0;
  let bestMode: MusicalMode = "major";

  for (let root = 0; root < 12; root++) {
    const rotated = new Array<number>(12);
    for (let i = 0; i < 12; i++) {
      rotated[i] = mean[(root + i) % 12];
    }

    const majorCorr = pearsonCorrelation(rotated, KS_MAJOR_PROFILE);
    if (majorCorr > bestScore) {
      secondScore = bestScore;
      bestScore = majorCorr;
      bestRoot = root;
      bestMode = "major";
    } else if (majorCorr > secondScore) {
      secondScore = majorCorr;
    }

    const minorCorr = pearsonCorrelation(rotated, KS_MINOR_PROFILE);
    if (minorCorr > bestScore) {
      secondScore = bestScore;
      bestScore = minorCorr;
      bestRoot = root;
      bestMode = "minor";
    } else if (minorCorr > secondScore) {
      secondScore = minorCorr;
    }
  }

  const rawStrength = clamp((bestScore + 0.1) / 1.05, 0, 1);
  const margin = clamp((bestScore - Math.max(-1, secondScore)) / 0.28, 0, 1);
  const confidence = round4(clamp(rawStrength * 0.65 + margin * 0.35, 0, 1));

  return {
    pitchClass: PITCH_CLASSES[bestRoot],
    mode: bestMode,
    camelot: bestMode === "major" ? MAJOR_CAMELOT[bestRoot] : MINOR_CAMELOT[bestRoot],
    confidence,
    chroma: mean,
  };
}

/**
 * Computes per-frame mel-derived spectral features aligned to the 100 ms level grid.
 */
function extractMelDerivedCurves(
  mel: readonly number[],
  melBands: number,
  melFrameMs: number,
  levels: readonly number[],
  frameMs: number,
): {
  onset100ms: number[];
  onsetFine: number[];
  onsetFineFrameMs: number;
  spectralCentroidNorm: number[];
  dspVocalCurve: number[];
} {
  const targetLen = levels.length;
  const totalMelFrames = melBands > 0 ? Math.floor(mel.length / melBands) : 0;

  if (totalMelFrames < 2 || melBands <= 0) {
    return {
      onset100ms: computeOnsetFromLevels(levels),
      onsetFine: computeOnsetFromLevels(levels),
      onsetFineFrameMs: frameMs,
      spectralCentroidNorm: new Array<number>(targetLen).fill(0.5),
      dspVocalCurve: new Array<number>(targetLen).fill(0),
    };
  }

  const centers = getMelBandCenterFrequencies(melBands);
  const vocalBandIndices: number[] = [];
  for (let b = 0; b < melBands; b++) {
    if (centers[b] >= VOCAL_MIN_HZ && centers[b] <= VOCAL_MAX_HZ) {
      vocalBandIndices.push(b);
    }
  }

  const onsetFine = new Array<number>(totalMelFrames).fill(0);
  const centroidFine = new Array<number>(totalMelFrames).fill(0);
  const vocalFine = new Array<number>(totalMelFrames).fill(0);
  const prevMag = new Float64Array(melBands);

  let maxOnset = 0;
  for (let f = 0; f < totalMelFrames; f++) {
    const base = f * melBands;
    let totalEnergy = 0;
    let weightedFreq = 0;
    let vocalEnergy = 0;
    let logSum = 0;
    let linearSum = 0;
    let positiveFlux = 0;

    for (let b = 0; b < melBands; b++) {
      const logVal = Math.max(0, mel[base + b] ?? 0);
      // Invert Rust `ln(1 + 1000 * energy)` to linear magnitude energy.
      const mag = Math.expm1(logVal) / 1000;
      const diff = mag - prevMag[b];
      if (diff > 0) positiveFlux += diff;
      prevMag[b] = mag;

      totalEnergy += mag;
      weightedFreq += mag * centers[b];
      const floorMag = Math.max(mag, 1e-8);
      logSum += Math.log(floorMag);
      linearSum += floorMag;
    }

    for (const vb of vocalBandIndices) {
      const logVal = Math.max(0, mel[base + vb] ?? 0);
      vocalEnergy += Math.expm1(logVal) / 1000;
    }

    onsetFine[f] = f === 0 ? 0 : positiveFlux;
    if (onsetFine[f] > maxOnset) maxOnset = onsetFine[f];

    if (totalEnergy > 1e-7) {
      const centroidHz = weightedFreq / totalEnergy;
      centroidFine[f] = clamp(
        (hzToMel(centroidHz) - hzToMel(MEL_MIN_HZ)) / (hzToMel(MEL_MAX_HZ) - hzToMel(MEL_MIN_HZ)),
        0,
        1,
      );

      const vocalRatio = clamp(vocalEnergy / totalEnergy, 0, 1);
      const meanLin = linearSum / melBands;
      const geoMean = Math.exp(logSum / melBands);
      const flatness = meanLin > 1e-9 ? clamp(geoMean / meanLin, 0, 1) : 1;
      const tonality = 1 - flatness;
      // Emphasize midrange-dominant, harmonic (non-noise) vocal frames.
      const bandScore = clamp((vocalRatio - 0.16) / 0.52, 0, 1);
      vocalFine[f] = clamp(bandScore * (0.08 + 0.92 * Math.pow(tonality, 1.35)), 0, 1);
    }
  }

  if (maxOnset > 1e-9) {
    for (let f = 0; f < totalMelFrames; f++) {
      onsetFine[f] /= maxOnset;
    }
  }

  const ratio = Math.max(1, frameMs / melFrameMs);
  const onset100ms = new Array<number>(targetLen).fill(0);
  const spectralCentroidNorm = new Array<number>(targetLen).fill(0.5);
  const rawVocal100ms = new Array<number>(targetLen).fill(0);

  for (let i = 0; i < targetLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(totalMelFrames, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    if (start >= totalMelFrames) break;
    let onsetPeak = 0;
    let centroidSum = 0;
    let vocalSum = 0;
    let count = 0;
    for (let f = start; f < end; f++) {
      if (onsetFine[f] > onsetPeak) onsetPeak = onsetFine[f];
      centroidSum += centroidFine[f];
      vocalSum += vocalFine[f];
      count += 1;
    }
    const lvl = levels[i] ?? 0;
    if (count > 0) {
      onset100ms[i] = round4(onsetPeak);
      spectralCentroidNorm[i] = round4(lvl > SILENCE_RMS_THRESHOLD ? centroidSum / count : 0.5);
      // Gate vocal probability smoothly by audible level so silence stays 0.
      const levelGate = clamp((lvl - SILENCE_RMS_THRESHOLD) / 0.03, 0, 1);
      rawVocal100ms[i] = (vocalSum / count) * levelGate;
    }
  }

  // Smooth DSP vocal curve with a 3-frame moving average to reduce frame jitter.
  const dspVocalCurve = new Array<number>(targetLen);
  for (let i = 0; i < targetLen; i++) {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - 1); j <= Math.min(targetLen - 1, i + 1); j++) {
      sum += rawVocal100ms[j];
      n += 1;
    }
    dspVocalCurve[i] = round4(clamp(n > 0 ? sum / n : 0, 0, 1));
  }

  return {
    onset100ms,
    onsetFine,
    onsetFineFrameMs: melFrameMs,
    spectralCentroidNorm,
    dspVocalCurve,
  };
}

/**
 * Computes normalized onset strength solely from a 100 ms RMS envelope when
 * mel frames are unavailable.
 */
export function computeOnsetFromLevels(levels: readonly number[]): number[] {
  if (levels.length === 0) return [];
  const onset = new Array<number>(levels.length).fill(0);
  let maxVal = 0;
  for (let i = 1; i < levels.length; i++) {
    const prev = Math.max(finiteOrZero(levels[i - 1] ?? 0), 1e-4);
    const curr = Math.max(finiteOrZero(levels[i] ?? 0), 1e-4);
    const delta = Math.max(0, curr - prev);
    const logJump = Math.max(0, Math.log(curr / prev)) * curr;
    const score = delta * 0.65 + logJump * 0.35;
    onset[i] = score;
    if (score > maxVal) maxVal = score;
  }
  if (maxVal > 1e-9) {
    for (let i = 0; i < onset.length; i++) {
      onset[i] = round4(onset[i] / maxVal);
    }
  }
  return onset;
}

/**
 * Estimates DSP vocal activity probability aligned to 100 ms frames from
 * Slaney mel spectrogram frames (300 Hz–3.4 kHz energy ratio and tonality).
 */
export function estimateDspVocalCurve(
  mel: readonly number[] | undefined,
  levels: readonly number[],
  melBands = DEFAULT_MEL_BANDS,
  melFrameMs = DEFAULT_MEL_FRAME_MS,
  frameMs = AUTOMIX_FRAME_MS,
): number[] {
  if (!mel || mel.length === 0 || levels.length === 0) {
    return new Array<number>(levels.length).fill(0);
  }
  return extractMelDerivedCurves(mel, melBands, melFrameMs, levels, frameMs).dspVocalCurve;
}

/**
 * Estimates global BPM, confidence, beat grid, and 4/4 downbeats via
 * normalized autocorrelation with octave disambiguation.
 */
export function estimateBpmAndBeats(
  onsetCurve: readonly number[],
  frameMs: number,
  durationSec: number,
  energyCurve?: readonly number[],
): BpmAndBeatEstimate {
  const safeFrameMs = Number.isFinite(frameMs) && frameMs > 0 ? frameMs : AUTOMIX_FRAME_MS;
  const frameSec = safeFrameMs / 1000;
  const n = onsetCurve.length;

  if (n < 6 || durationSec < 1.5) {
    return { bpm: 0, confidence: 0, beatsSec: [], downbeatsSec: [] };
  }

  let mean = 0;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, finiteOrZero(onsetCurve[i] ?? 0));
    mean += v;
    energy += v * v;
  }
  mean /= n;
  const variance = energy / n - mean * mean;
  if (variance <= 1e-6) {
    return { bpm: 0, confidence: 0, beatsSec: [], downbeatsSec: [] };
  }

  const centered = new Float64Array(n);
  let totalVar = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.max(0, finiteOrZero(onsetCurve[i] ?? 0)) - mean;
    centered[i] = d;
    totalVar += d * d;
  }

  const minLag = Math.max(2, Math.floor(60 / MAX_BPM / frameSec));
  const maxLag = Math.min(Math.floor(n * 0.45), Math.ceil(60 / MIN_BPM / frameSec));
  if (minLag >= maxLag) {
    return { bpm: 0, confidence: 0, beatsSec: [], downbeatsSec: [] };
  }

  const autocorr = new Float64Array(maxLag * 2 + 2);
  for (let lag = minLag; lag <= Math.min(n - 2, maxLag * 2); lag++) {
    let sum = 0;
    const count = n - lag;
    for (let i = 0; i < count; i++) {
      sum += centered[i] * centered[i + lag];
    }
    // Scale by overlap length so longer lags are not penalized unfairly.
    autocorr[lag] = sum / Math.max(1, count) / (totalVar / n);
  }

  let bestLag = minLag;
  let bestWeighted = -Infinity;
  let bestRaw = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = 60 / (lag * frameSec);
    if (bpm < MIN_BPM || bpm > MAX_BPM) continue;
    const raw = autocorr[lag];
    const harmonic = lag * 2 < autocorr.length ? Math.max(0, autocorr[lag * 2]) : 0;
    const subHarmonic = lag / 2 >= minLag ? Math.max(0, autocorr[Math.round(lag / 2)]) : 0;
    // Gentle Gaussian log-tempo prior centered around 120 BPM for octave disambiguation.
    const logDist = Math.log2(bpm / 120);
    const prior = Math.exp(-0.5 * (logDist / 0.58) ** 2);
    const combined = (raw * 0.72 + harmonic * 0.2 + subHarmonic * 0.08) * (0.62 + 0.38 * prior);
    if (combined > bestWeighted) {
      bestWeighted = combined;
      bestLag = lag;
      bestRaw = raw;
    }
  }

  // Parabolic interpolation around the winning autocorrelation peak.
  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const left = autocorr[bestLag - 1];
    const center = autocorr[bestLag];
    const right = autocorr[bestLag + 1];
    const denom = left - 2 * center + right;
    if (Math.abs(denom) > 1e-9) {
      const delta = clamp((0.5 * (left - right)) / denom, -0.5, 0.5);
      refinedLag = bestLag + delta;
    }
  }

  let bpm = 60 / (refinedLag * frameSec);
  // Final octave normalization into musical [70, 170] center when harmonic matches.
  if (bpm < 70 && bpm * 2 <= MAX_BPM) {
    bpm *= 2;
  } else if (bpm > 170 && bpm / 2 >= MIN_BPM) {
    bpm /= 2;
  }
  bpm = Math.round(bpm * 100) / 100;

  const periodSec = 60 / bpm;
  const rawConf = clamp(bestRaw / 0.65, 0, 1);

  // Choose beat grid phase maximizing onset energy alignment.
  const phaseSteps = Math.max(8, Math.round(periodSec / Math.max(0.015, frameSec * 0.5)));
  let bestPhase = 0;
  let bestPhaseScore = -Infinity;
  let phaseScoreSum = 0;

  for (let p = 0; p < phaseSteps; p++) {
    const phaseSec = (p / phaseSteps) * periodSec;
    let score = 0;
    let count = 0;
    for (let t = phaseSec; t < durationSec; t += periodSec) {
      const idx = Math.round(t / frameSec);
      if (idx >= 0 && idx < n) {
        score += onsetCurve[idx];
        count += 1;
      }
    }
    const normalized = count > 0 ? score / count : 0;
    phaseScoreSum += normalized;
    if (normalized > bestPhaseScore) {
      bestPhaseScore = normalized;
      bestPhase = phaseSec;
    }
  }

  const avgPhaseScore = phaseScoreSum / phaseSteps;
  const phaseContrast =
    avgPhaseScore > 1e-6
      ? clamp((bestPhaseScore - avgPhaseScore) / (avgPhaseScore * 1.4), 0, 1)
      : 0;
  const confidence = round4(clamp(rawConf * 0.72 + phaseContrast * 0.28, 0, 1));

  if (confidence < 0.08) {
    return { bpm: round3(bpm), confidence, beatsSec: [], downbeatsSec: [] };
  }

  // Generate beat grid with small local peak snapping (±0.06 s) to track slight drift.
  const beatsSec: number[] = [];
  const snapFrames = Math.max(1, Math.round(0.06 / frameSec));
  for (let t = bestPhase; t < durationSec; t += periodSec) {
    const expectedIdx = Math.round(t / frameSec);
    let snappedIdx = expectedIdx;
    let peakVal = -1;
    const lo = Math.max(0, expectedIdx - snapFrames);
    const hi = Math.min(n - 1, expectedIdx + snapFrames);
    for (let idx = lo; idx <= hi; idx++) {
      if (onsetCurve[idx] > peakVal) {
        peakVal = onsetCurve[idx];
        snappedIdx = idx;
      }
    }
    const snappedSec = peakVal > 0.25 ? snappedIdx * frameSec : t;
    const prev = beatsSec[beatsSec.length - 1];
    if (prev === undefined || snappedSec - prev >= periodSec * 0.55) {
      beatsSec.push(round3(clamp(snappedSec, 0, durationSec)));
    }
  }

  // Pick 4/4 downbeat offset maximizing beat onset + local energy.
  const downbeatsSec: number[] = [];
  if (beatsSec.length >= 4) {
    let bestOffset = 0;
    let bestDownbeatScore = -Infinity;
    const energyLen = energyCurve?.length ?? 0;
    const energyFrameSec = energyLen > 0 ? durationSec / energyLen : AUTOMIX_FRAME_MS / 1000;
    for (let offset = 0; offset < 4; offset++) {
      let score = 0;
      let count = 0;
      for (let i = offset; i < beatsSec.length; i += 4) {
        const idx = Math.min(n - 1, Math.round(beatsSec[i] / frameSec));
        let val = onsetCurve[idx] ?? 0;
        if (energyCurve && energyLen > 0) {
          const eIdx = Math.min(energyLen - 1, Math.round(beatsSec[i] / energyFrameSec));
          val = val * 0.7 + (energyCurve[eIdx] ?? 0) * 0.3;
        }
        score += val;
        count += 1;
      }
      const avg = count > 0 ? score / count : 0;
      if (avg > bestDownbeatScore) {
        bestDownbeatScore = avg;
        bestOffset = offset;
      }
    }
    for (let i = bestOffset; i < beatsSec.length; i += 4) {
      downbeatsSec.push(beatsSec[i]);
    }
  }

  return {
    bpm,
    confidence,
    beatsSec,
    downbeatsSec,
  };
}

/**
 * Segments contiguous stable-tempo runs (`[startSec, endSec, bpm, stability]`)
 * while excluding rubato / free-tempo intros, outros, and tempo jumps.
 */
export function detectTempoRuns(
  beatsSec: readonly number[],
  durationSec: number,
  globalBpm: number,
  globalConfidence: number,
): TempoRun[] {
  if (beatsSec.length < 4 || globalBpm <= 0 || globalConfidence < 0.15) {
    return [];
  }

  const iois: { start: number; end: number; bpm: number }[] = [];
  for (let i = 1; i < beatsSec.length; i++) {
    const dt = beatsSec[i] - beatsSec[i - 1];
    if (dt <= 0.25 || dt >= 1.25) continue;
    const localBpm = 60 / dt;
    if (localBpm >= MIN_BPM && localBpm <= MAX_BPM) {
      iois.push({ start: beatsSec[i - 1], end: beatsSec[i], bpm: localBpm });
    }
  }

  if (iois.length < 3) return [];

  const runs: TempoRun[] = [];
  let runStart = 0;

  const flushRun = (startIdx: number, endIdx: number) => {
    const count = endIdx - startIdx + 1;
    if (count < 3) return;
    const slice = iois.slice(startIdx, endIdx + 1);
    const spanStart = clamp(slice[0].start, 0, durationSec);
    const spanEnd = clamp(slice[slice.length - 1].end, spanStart, durationSec);
    if (spanEnd - spanStart < 1.5) return;

    const meanBpm = slice.reduce((sum, item) => sum + item.bpm, 0) / count;
    const variance = slice.reduce((sum, item) => sum + (item.bpm - meanBpm) ** 2, 0) / count;
    const cv = meanBpm > 0 ? Math.sqrt(variance) / meanBpm : 1;
    // Exclude rubato / unstable stretches from stable TempoRuns.
    if (cv > 0.085) return;

    const stability = round4(clamp(1 - cv / 0.1, 0, 1));
    const confidence = round4(clamp(globalConfidence * (0.65 + 0.35 * stability), 0, 1));
    runs.push({
      startSec: round3(spanStart),
      endSec: round3(spanEnd),
      bpm: Math.round(meanBpm * 100) / 100,
      stability,
      confidence,
    });
  };

  let runningMean = iois[0].bpm;
  for (let i = 1; i < iois.length; i++) {
    const relJump = Math.abs(iois[i].bpm - runningMean) / Math.max(1, runningMean);
    const gap = iois[i].start - iois[i - 1].end;
    if (relJump > 0.075 || gap > 1.2) {
      flushRun(runStart, i - 1);
      runStart = i;
      runningMean = iois[i].bpm;
    } else {
      const len = i - runStart + 1;
      runningMean = runningMean + (iois[i].bpm - runningMean) / len;
    }
  }
  flushRun(runStart, iois.length - 1);

  return runs;
}

/**
 * Classifies track ending type (`hard`, `ring-out`, `fade-out`) from tail RMS
 * slope, decay profile, and trailing silence.
 */
export function classifyMixEnding(
  energyCurve: readonly number[],
  frameMs: number,
  firstAudibleSec: number,
  lastAudibleSec: number,
  durationSec: number,
): MixEndingClassification {
  const safeFrameMs = Number.isFinite(frameMs) && frameMs > 0 ? frameMs : AUTOMIX_FRAME_MS;
  const frameSec = safeFrameMs / 1000;
  const trailingSilenceSec = round3(Math.max(0, durationSec - lastAudibleSec));

  const activeLevels = energyCurve.filter((v) => v > SILENCE_RMS_THRESHOLD);
  if (activeLevels.length < 4 || lastAudibleSec <= firstAudibleSec) {
    return {
      kind: "ring-out",
      confidence: 0,
      tailSlopeDbPerSec: 0,
      decayDurationSec: 0,
      trailingSilenceSec,
    };
  }

  const sorted = [...activeLevels].sort((a, b) => a - b);
  const bodyRms = Math.max(SILENCE_RMS_THRESHOLD * 2, percentile(sorted, 0.72));
  const bodyThreshold = bodyRms * 0.72;
  const lastIdx = clamp(Math.floor(lastAudibleSec / frameSec), 0, energyCurve.length - 1);

  // Walk backward from lastAudible to find where the signal dropped below body level.
  let decayStartIdx = lastIdx;
  for (let i = lastIdx; i >= 0; i--) {
    if (energyCurve[i] >= bodyThreshold) {
      decayStartIdx = i;
      break;
    }
    decayStartIdx = i;
  }

  const decayDurationSec = round3(Math.max(0, (lastIdx - decayStartIdx) * frameSec));

  // Tail window for linear-dB regression: cap to last 10 s before lastAudible.
  const maxSlopeFrames = Math.round(10 / frameSec);
  const regStart = Math.max(decayStartIdx, lastIdx - maxSlopeFrames);
  const regLen = lastIdx - regStart + 1;

  let slope = 0;
  let r2 = 0;
  if (regLen >= 3) {
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumXY = 0;
    let sumYY = 0;
    for (let i = 0; i < regLen; i++) {
      const x = i * frameSec;
      const y = rmsToDb(energyCurve[regStart + i] ?? 0);
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumXY += x * y;
      sumYY += y * y;
    }
    const denomX = regLen * sumXX - sumX * sumX;
    if (denomX > 1e-9) {
      slope = (regLen * sumXY - sumX * sumY) / denomX;
      const denomY = regLen * sumYY - sumY * sumY;
      if (denomY > 1e-9) {
        const cov = regLen * sumXY - sumX * sumY;
        r2 = clamp((cov * cov) / (denomX * denomY), 0, 1);
      }
    }
  }

  const tailEndWindow = Math.max(1, Math.min(4, Math.floor(lastIdx + 1)));
  let endSum = 0;
  for (let i = lastIdx - tailEndWindow + 1; i <= lastIdx; i++) {
    endSum += energyCurve[i] ?? 0;
  }
  const endRms = endSum / tailEndWindow;
  const endRatio = endRms / bodyRms;

  const afterRms = lastIdx + 1 < energyCurve.length ? (energyCurve[lastIdx + 1] ?? 0) : 0;
  const dropDb = rmsToDb(endRms) - rmsToDb(Math.max(afterRms, SILENCE_RMS_THRESHOLD * 0.1));

  let kind: MixEnding;
  let confidence: number;

  if (decayDurationSec >= 2.2 && slope <= -1.4 && slope >= -18 && r2 >= 0.72 && endRatio < 0.45) {
    kind = "fade-out";
    confidence = clamp(0.45 + 0.4 * r2 + Math.min(0.15, decayDurationSec / 40), 0.4, 0.98);
  } else if (decayDurationSec <= 1.0 || (endRatio >= 0.5 && dropDb >= 8)) {
    kind = "hard";
    confidence = clamp(
      0.5 + 0.35 * clamp(endRatio, 0, 1) + (decayDurationSec <= 0.4 ? 0.12 : 0),
      0.45,
      0.97,
    );
  } else {
    kind = "ring-out";
    confidence = clamp(
      0.48 + 0.25 * clamp(1 - endRatio, 0, 1) + Math.min(0.2, decayDurationSec / 12),
      0.4,
      0.94,
    );
  }

  return {
    kind,
    confidence: round4(confidence),
    tailSlopeDbPerSec: round3(slope),
    decayDurationSec,
    trailingSilenceSec,
  };
}

function chromaCosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < 12; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA * normB);
  return denom > 1e-8 ? clamp(dot / denom, 0, 1) : 1;
}

/**
 * Segments a track into intro/verse/chorus/bridge/outro candidates using
 * combined energy and chroma novelty boundaries.
 */
export function segmentSections(
  energyCurve: readonly number[],
  chroma: readonly number[],
  frameMs: number,
  durationSec: number,
): MusicSection[] {
  const n = energyCurve.length;
  if (n === 0 || durationSec <= 0) return [];

  const safeFrameMs = Number.isFinite(frameMs) && frameMs > 0 ? frameMs : AUTOMIX_FRAME_MS;
  const frameSec = safeFrameMs / 1000;
  const chromaFrames = Math.floor(chroma.length / 12);

  if (durationSec < 12 || n < 20) {
    const avgEnergy = energyCurve.reduce((sum, v) => sum + v, 0) / n;
    return [
      {
        kind: "verse",
        startSec: 0,
        endSec: round3(durationSec),
        energy: round4(avgEnergy),
        novelty: 0,
      },
    ];
  }

  const halfWin = Math.max(4, Math.round(1.6 / frameSec));
  const novelty = new Array<number>(n).fill(0);
  const leftChroma = new Array<number>(12);
  const rightChroma = new Array<number>(12);
  let maxNovelty = 0;

  for (let i = halfWin; i < n - halfWin; i++) {
    let leftEnergy = 0;
    let rightEnergy = 0;
    leftChroma.fill(0);
    rightChroma.fill(0);

    for (let j = i - halfWin; j < i; j++) {
      leftEnergy += energyCurve[j];
      if (j < chromaFrames) {
        const base = j * 12;
        for (let pc = 0; pc < 12; pc++) leftChroma[pc] += chroma[base + pc] ?? 0;
      }
    }
    for (let j = i; j < i + halfWin; j++) {
      rightEnergy += energyCurve[j];
      if (j < chromaFrames) {
        const base = j * 12;
        for (let pc = 0; pc < 12; pc++) rightChroma[pc] += chroma[base + pc] ?? 0;
      }
    }

    leftEnergy /= halfWin;
    rightEnergy /= halfWin;
    const energyNov =
      Math.abs(rightEnergy - leftEnergy) / Math.max(0.05, Math.max(leftEnergy, rightEnergy));
    const chromaNov = chromaFrames > i + halfWin ? 1 - chromaCosine(leftChroma, rightChroma) : 0;
    const val = energyNov * 0.6 + chromaNov * 0.4;
    novelty[i] = val;
    if (val > maxNovelty) maxNovelty = val;
  }

  if (maxNovelty > 1e-6) {
    for (let i = 0; i < n; i++) novelty[i] /= maxNovelty;
  }

  const minGapFrames = Math.max(
    Math.round(6 / frameSec),
    Math.round(Math.min(10, durationSec * 0.16) / frameSec),
  );
  const boundaries: { idx: number; score: number }[] = [{ idx: 0, score: 0 }];

  for (let i = halfWin; i < n - halfWin; i++) {
    const score = novelty[i];
    if (score < 0.32) continue;
    let isPeak = true;
    const checkStart = Math.max(0, i - Math.floor(minGapFrames / 2));
    const checkEnd = Math.min(n - 1, i + Math.floor(minGapFrames / 2));
    for (let j = checkStart; j <= checkEnd; j++) {
      if (novelty[j] > score) {
        isPeak = false;
        break;
      }
    }
    if (!isPeak) continue;
    const prev = boundaries[boundaries.length - 1];
    if (i - prev.idx >= minGapFrames) {
      boundaries.push({ idx: i, score });
    } else if (prev.idx !== 0 && score > prev.score) {
      boundaries[boundaries.length - 1] = { idx: i, score };
    }
  }

  const rawSections: { startSec: number; endSec: number; energy: number; novelty: number }[] = [];
  for (let s = 0; s < boundaries.length; s++) {
    const startIdx = boundaries[s].idx;
    const endIdx = s + 1 < boundaries.length ? boundaries[s + 1].idx : n;
    if (endIdx <= startIdx) continue;
    let sum = 0;
    for (let i = startIdx; i < endIdx; i++) sum += energyCurve[i];
    rawSections.push({
      startSec: round3(startIdx * frameSec),
      endSec: round3(s + 1 < boundaries.length ? endIdx * frameSec : durationSec),
      energy: round4(sum / (endIdx - startIdx)),
      novelty: round4(boundaries[s].score),
    });
  }

  const sortedEnergies = rawSections.map((s) => s.energy).sort((a, b) => a - b);
  const medianEnergy = percentile(sortedEnergies, 0.5);
  const highEnergy = percentile(sortedEnergies, 0.72);

  return rawSections.map((section, idx) => {
    let kind: MusicSectionKind;
    if (idx === 0 && rawSections.length > 1) {
      kind = "intro";
    } else if (idx === rawSections.length - 1 && rawSections.length > 1) {
      kind = "outro";
    } else if (section.energy >= Math.max(highEnergy, medianEnergy * 1.12)) {
      kind = "chorus";
    } else if (section.energy < medianEnergy * 0.85 && idx >= Math.floor(rawSections.length / 2)) {
      kind = "bridge";
    } else {
      kind = "verse";
    }
    return {
      kind,
      startSec: section.startSec,
      endSec: section.endSec,
      energy: section.energy,
      novelty: section.novelty,
    };
  });
}

function computeLoudnessSummary(energyCurve: readonly number[]): TrackLoudnessSummary {
  const active = energyCurve.filter((v) => v > SILENCE_RMS_THRESHOLD);
  if (active.length === 0) {
    return {
      integratedRms: 0,
      integratedDb: -100,
      headRms: 0,
      tailRms: 0,
      dynamicRangeDb: 0,
      peakRms: 0,
    };
  }

  const meanSq = active.reduce((sum, v) => sum + v * v, 0) / active.length;
  const integratedRms = Math.sqrt(meanSq);
  const sorted = [...active].sort((a, b) => a - b);
  const peakRms = sorted[sorted.length - 1];
  const p10 = percentile(sorted, 0.1);
  const p95 = percentile(sorted, 0.95);
  const dynamicRangeDb = Math.max(0, rmsToDb(p95) - rmsToDb(p10));

  const edgeFrames = Math.max(1, Math.min(80, Math.floor(energyCurve.length * 0.15)));
  const headRms =
    energyCurve.slice(0, edgeFrames).reduce((sum, v) => sum + v, 0) / Math.max(1, edgeFrames);
  const tailRms =
    energyCurve.slice(-edgeFrames).reduce((sum, v) => sum + v, 0) / Math.max(1, edgeFrames);

  return {
    integratedRms: round4(integratedRms),
    integratedDb: round3(rmsToDb(integratedRms)),
    headRms: round4(headRms),
    tailRms: round4(tailRms),
    dynamicRangeDb: round3(dynamicRangeDb),
    peakRms: round4(peakRms),
  };
}

/**
 * Performs pure-DSP full-track analysis producing a versioned `TrackAnalysis`.
 */
export function analyzeTrack(input: TrackAnalysisInput): TrackAnalysis {
  const { features } = input;
  const frameMs = AUTOMIX_FRAME_MS;
  const frameSec = frameMs / 1000;
  const energyCurve = toSanitizedArray(features.levels).map((v) => round4(Math.max(0, v)));
  const chroma = toSanitizedArray(features.chroma);
  const mel = features.mel ? toSanitizedArray(features.mel) : undefined;
  const melBands = features.melBands ?? DEFAULT_MEL_BANDS;
  const melFrameMs = features.melFrameMs ?? DEFAULT_MEL_FRAME_MS;

  const featureDuration = Math.max(
    0,
    finiteOrZero(features.endSeconds) - finiteOrZero(features.startSeconds),
  );
  const levelDuration = energyCurve.length * frameSec;
  const durationSec = round3(
    Math.max(
      0,
      finiteOrZero(input.durationSeconds ?? 0) || Math.max(featureDuration, levelDuration),
    ),
  );

  const rawFirst = finiteOrZero(features.firstAudibleSeconds) - finiteOrZero(features.startSeconds);
  const rawLast = finiteOrZero(features.lastAudibleSeconds) - finiteOrZero(features.startSeconds);

  const hasAudible = energyCurve.some((v) => v > SILENCE_RMS_THRESHOLD);
  const firstAudibleSec = round3(
    hasAudible ? clamp(rawFirst >= 0 ? rawFirst : 0, 0, durationSec) : durationSec,
  );
  const lastAudibleSec = round3(
    hasAudible
      ? clamp(rawLast > firstAudibleSec ? rawLast : durationSec, firstAudibleSec, durationSec)
      : durationSec,
  );
  const trailingSilenceSec = round3(Math.max(0, durationSec - lastAudibleSec));

  const melCurves =
    mel && mel.length > 0
      ? extractMelDerivedCurves(mel, melBands, melFrameMs, energyCurve, frameMs)
      : {
          onset100ms: computeOnsetFromLevels(energyCurve),
          onsetFine: computeOnsetFromLevels(energyCurve),
          onsetFineFrameMs: frameMs,
          spectralCentroidNorm: new Array<number>(energyCurve.length).fill(0.5),
          dspVocalCurve: new Array<number>(energyCurve.length).fill(0),
        };

  const rhythm = estimateBpmAndBeats(
    melCurves.onsetFine,
    melCurves.onsetFineFrameMs,
    durationSec,
    energyCurve,
  );
  const tempoRuns = detectTempoRuns(rhythm.beatsSec, durationSec, rhythm.bpm, rhythm.confidence);
  const key = detectKeyFromChroma(chroma);
  const ending = classifyMixEnding(
    energyCurve,
    frameMs,
    firstAudibleSec,
    lastAudibleSec,
    durationSec,
  );
  const sections = segmentSections(energyCurve, chroma, frameMs, durationSec);
  const loudness = computeLoudnessSummary(energyCurve);

  const uvrVocalCurve = input.uvrVocalCurve
    ? input.uvrVocalCurve.map((v) => round4(clamp(finiteOrZero(v), 0, 1)))
    : undefined;

  return {
    schemaVersion: AUTOMIX_ANALYSIS_SCHEMA_VERSION,
    trackKey: input.trackKey.trim() || "unknown",
    analyzedAt: input.analyzedAt ?? Date.now(),
    durationSec,
    firstAudibleSec,
    lastAudibleSec,
    trailingSilenceSec,
    frameMs,
    bpm: rhythm.bpm,
    bpmConfidence: rhythm.confidence,
    beatsSec: rhythm.beatsSec,
    downbeatsSec: rhythm.downbeatsSec,
    tempoRuns,
    sections,
    key,
    ending,
    loudness,
    energyCurve,
    onsetCurve: melCurves.onset100ms,
    spectralCentroidNorm: melCurves.spectralCentroidNorm,
    dspVocalCurve: melCurves.dspVocalCurve,
    ...(uvrVocalCurve && uvrVocalCurve.length > 0 ? { uvrVocalCurve } : {}),
    sources: {
      rhythm: "dsp",
      key: "dsp",
      vocal: uvrVocalCurve && uvrVocalCurve.length > 0 ? "uvr" : "dsp",
    },
  };
}
