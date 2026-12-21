/**
 * Lyric-timestamp + DSP vocal-band (and optional UVR curve) fusion module.
 *
 * Produces unified 100 ms vocal probability curves and quantifies dual-vocal
 * overlap and mid-phrase cut risk during AutoMix candidate scoring.
 */

import {
  AUTOMIX_FRAME_MS,
  type LyricTimingSpan,
  type TrackAnalysis,
  type VocalActivityCurve,
  type VocalActivitySource,
} from "@shared/contract/automix";

const CREDIT_KEYWORD_PATTERN =
  /(?:作词|作曲|编曲|制作人|联合制作|执行制作|监制|混音|母带|录音|配唱|人声编辑|和声编写|和声|吉他|贝斯|鼓|键盘|钢琴|弦乐|管乐|词曲|填词|谱曲|歌词编辑|翻译|统筹|出品|发行|版权|企划|文案|封面|视觉|策划|录混|制作统筹|音频编辑|采样|缩混)/;

const CREDIT_EN_PATTERN =
  /\b(?:lyrics?\s*(?:by|:|\/)|lyricist|composed?\s*(?:by|:)|composer|arranged?\s*(?:by|:)|arranger|produced?\s*(?:by|:)|producer|mixed?\s*(?:by|:)|mixing|mastered?\s*(?:by|:)|mastering|recorded?\s*(?:by|:)|recording|vocals?\s*(?:by|:)|guitar|bass|drums|keyboard|piano|strings|publisher|copyright|credit[s]?|op\s*:|sp\s*:|bpm\s*:)/i;

const SHORT_CJK_CREDIT_PATTERN = /^\s*(?:词|曲|编|混|录|制|唱)\s*[:：/／]/;
const TITLE_DASH_CREDIT_PATTERN = /^\s*[^\s\-—]+\s*[-—]\s*[^\s]+\s*$/;
const PURE_DECORATION_PATTERN = /^[\s\-—–_~·•.,!?。，！？♪♫]+$/;

const ACTIVE_VOCAL_THRESHOLD = 0.35;

export interface VocalFusionOptions {
  analysis: TrackAnalysis;
  lyrics?: readonly LyricTimingSpan[];
  dspWeight?: number;
  lyricWeight?: number;
  uvrWeight?: number;
  /** Soft attack/release edge around lyric spans in seconds. */
  lyricEdgeSec?: number;
}

export interface VocalOverlapMetrics {
  overlapFrames: number;
  overlapRatio: number;
  meanProduct: number;
  peakProduct: number;
  outgoingTailActivity: number;
  incomingHeadActivity: number;
  outgoingCutMidPhrase: boolean;
  incomingMidPhrase: boolean;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

/**
 * Returns true if a lyric line represents song credits or metadata rather than
 * sung vocal content.
 */
export function isLyricCreditLine(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (PURE_DECORATION_PATTERN.test(trimmed)) return true;
  if (SHORT_CJK_CREDIT_PATTERN.test(trimmed)) return true;
  if (CREDIT_KEYWORD_PATTERN.test(trimmed)) return true;
  if (CREDIT_EN_PATTERN.test(trimmed)) return true;
  // Filter standalone "Title - Artist" header lines only when explicitly short and credit-like.
  if (trimmed.length <= 24 && TITLE_DASH_CREDIT_PATTERN.test(trimmed) && /\s[-—]\s/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Filters out invalid timestamps, explicit credit tags, and detected credit
 * header lines from parsed lyric timing spans.
 */
export function filterLyricSpans(spans: readonly LyricTimingSpan[]): LyricTimingSpan[] {
  const kept: LyricTimingSpan[] = [];
  for (const span of spans) {
    if (span.isCredit) continue;
    if (!Number.isFinite(span.startSec) || !Number.isFinite(span.endSec)) continue;
    const startSec = Math.max(0, span.startSec);
    const endSec = Math.max(startSec, span.endSec);
    if (endSec - startSec < 0.05) continue;
    if (span.text !== undefined && isLyricCreditLine(span.text)) continue;
    kept.push({
      ...span,
      startSec,
      endSec,
      confidence: span.confidence === undefined ? 1 : clamp01(span.confidence),
    });
  }
  return kept.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
}

/**
 * Projects filtered lyric timing spans onto a uniform frame grid with soft
 * cosine-like attack and release ramps.
 */
export function buildLyricVocalCurve(
  spans: readonly LyricTimingSpan[],
  durationSec: number,
  frameMs = AUTOMIX_FRAME_MS,
  edgeSoftSec = 0.25,
): number[] {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const safeFrameMs = Number.isFinite(frameMs) && frameMs > 0 ? frameMs : AUTOMIX_FRAME_MS;
  const frameSec = safeFrameMs / 1000;
  const frameCount = Math.max(0, Math.ceil(safeDuration / frameSec));
  if (frameCount === 0) return [];

  const curve = new Array<number>(frameCount).fill(0);
  const filtered = filterLyricSpans(spans);
  const softEdge = Math.max(0, edgeSoftSec);

  for (const span of filtered) {
    const conf = span.confidence ?? 1;
    const startIdx = Math.max(0, Math.floor((span.startSec - softEdge) / frameSec));
    const endIdx = Math.min(frameCount - 1, Math.ceil((span.endSec + softEdge) / frameSec));

    for (let i = startIdx; i <= endIdx; i++) {
      const centerSec = (i + 0.5) * frameSec;
      let envelope = 0;
      if (centerSec >= span.startSec && centerSec <= span.endSec) {
        envelope = 1;
      } else if (softEdge > 0 && centerSec < span.startSec) {
        const t = 1 - (span.startSec - centerSec) / softEdge;
        envelope = t > 0 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : 0;
      } else if (softEdge > 0 && centerSec > span.endSec) {
        const t = 1 - (centerSec - span.endSec) / softEdge;
        envelope = t > 0 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : 0;
      }
      const value = clamp01(envelope * conf);
      if (value > curve[i]) {
        curve[i] = value;
      }
    }
  }

  return curve;
}

function resampleCurve(values: readonly number[], targetLength: number): number[] {
  if (targetLength <= 0) return [];
  if (values.length === 0) return new Array<number>(targetLength).fill(0);
  if (values.length === targetLength) return values.map(clamp01);

  const out = new Array<number>(targetLength);
  const scale = (values.length - 1) / Math.max(1, targetLength - 1);
  for (let i = 0; i < targetLength; i++) {
    const pos = i * scale;
    const lo = Math.floor(pos);
    const hi = Math.min(values.length - 1, lo + 1);
    const frac = pos - lo;
    const interpolated = (values[lo] ?? 0) * (1 - frac) + (values[hi] ?? 0) * frac;
    out[i] = clamp01(interpolated);
  }
  return out;
}

/**
 * Fuses lyric timing spans with DSP vocal-band activity (and optional UVR
 * MDX-Net vocal activity curve override from `TrackAnalysis`).
 */
export function fuseVocalActivity(options: VocalFusionOptions): VocalActivityCurve {
  const { analysis, lyrics, lyricEdgeSec = 0.25 } = options;
  const frameMs = analysis.frameMs > 0 ? analysis.frameMs : AUTOMIX_FRAME_MS;
  const uvrValues = Array.isArray(analysis.uvrVocalCurve)
    ? analysis.uvrVocalCurve
    : analysis.uvrVocalCurve?.values;
  const frameCount = Math.max(
    analysis.dspVocalCurve.length,
    analysis.energyCurve.length,
    uvrValues?.length ?? 0,
    Math.ceil(Math.max(0, analysis.durationSec) / (frameMs / 1000)),
  );

  const hasUvr = Array.isArray(uvrValues) && uvrValues.length > 0;
  const filteredLyrics = lyrics ? filterLyricSpans(lyrics) : [];
  const hasLyrics = filteredLyrics.length > 0;

  if (frameCount === 0) {
    const source: VocalActivitySource = hasUvr ? "uvr" : hasLyrics ? "fused" : "dsp";
    return { frameMs, source, values: [] };
  }

  const baseCurve = hasUvr
    ? resampleCurve(uvrValues ?? [], frameCount)
    : resampleCurve(analysis.dspVocalCurve, frameCount);

  if (!hasLyrics) {
    return {
      frameMs,
      source: hasUvr ? "uvr" : "dsp",
      values: baseCurve,
    };
  }

  const lyricCurve = buildLyricVocalCurve(
    filteredLyrics,
    Math.max(analysis.durationSec, frameCount * (frameMs / 1000)),
    frameMs,
    lyricEdgeSec,
  );
  const alignedLyrics = resampleCurve(lyricCurve, frameCount);

  const signalWeight = hasUvr ? (options.uvrWeight ?? 0.65) : (options.dspWeight ?? 0.35);
  const lyricWeight = options.lyricWeight ?? (hasUvr ? 0.35 : 0.65);
  const weightSum = Math.max(1e-6, signalWeight + lyricWeight);
  const wSignal = signalWeight / weightSum;
  const wLyric = lyricWeight / weightSum;

  const fused = new Array<number>(frameCount);
  for (let i = 0; i < frameCount; i++) {
    const sig = baseCurve[i];
    const lyr = alignedLyrics[i];
    const weighted = wSignal * sig + wLyric * lyr;
    // Never suppress strong lyric presence just because DSP misses quiet singing,
    // and never completely zero out strong UVR backing vocals/ad-libs.
    const floorBoost = hasUvr ? Math.max(sig * 0.85, lyr * 0.72) : lyr * 0.82;
    fused[i] = clamp01(Math.max(weighted, floorBoost));
  }

  return {
    frameMs,
    source: "fused",
    values: fused,
  };
}

function sampleCurveAt(curve: VocalActivityCurve, timeSec: number): number {
  if (curve.values.length === 0 || !Number.isFinite(timeSec) || timeSec < 0) return 0;
  const frameSec = (curve.frameMs > 0 ? curve.frameMs : AUTOMIX_FRAME_MS) / 1000;
  const exact = timeSec / frameSec;
  const lo = Math.floor(exact);
  if (lo >= curve.values.length) return 0;
  const hi = Math.min(curve.values.length - 1, lo + 1);
  const frac = exact - lo;
  return clamp01(curve.values[lo] * (1 - frac) + curve.values[hi] * frac);
}

/**
 * Quantifies dual-vocal overlap and mid-phrase cut severity across a candidate
 * transition window `[outStartSec, outStartSec + durationSec]` overlaid with
 * `[inStartSec, inStartSec + durationSec]`.
 */
export function measureVocalOverlap(
  outgoing: VocalActivityCurve,
  incoming: VocalActivityCurve,
  outStartSec: number,
  inStartSec: number,
  durationSec: number,
): VocalOverlapMetrics {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const stepSec = Math.max(
    0.05,
    Math.min(
      outgoing.frameMs > 0 ? outgoing.frameMs : AUTOMIX_FRAME_MS,
      incoming.frameMs > 0 ? incoming.frameMs : AUTOMIX_FRAME_MS,
    ) / 1000,
  );
  const steps = Math.max(1, Math.round(safeDuration / stepSec));

  let overlapFrames = 0;
  let sumProduct = 0;
  let peakProduct = 0;
  let sumOut = 0;
  let sumIn = 0;

  for (let i = 0; i < steps; i++) {
    const offset = (i + 0.5) * (safeDuration / steps);
    const outVal = sampleCurveAt(outgoing, outStartSec + offset);
    const inVal = sampleCurveAt(incoming, inStartSec + offset);
    const product = outVal * inVal;
    sumOut += outVal;
    sumIn += inVal;
    sumProduct += product;
    if (product > peakProduct) peakProduct = product;
    if (outVal >= ACTIVE_VOCAL_THRESHOLD && inVal >= ACTIVE_VOCAL_THRESHOLD) {
      overlapFrames += 1;
    }
  }

  const outBefore = sampleCurveAt(outgoing, Math.max(0, outStartSec - 0.15));
  const outAt = sampleCurveAt(outgoing, outStartSec + 0.05);
  const inAt = sampleCurveAt(incoming, inStartSec + 0.05);
  const inShortlyAfter = sampleCurveAt(incoming, inStartSec + 0.25);

  return {
    overlapFrames,
    overlapRatio: overlapFrames / steps,
    meanProduct: sumProduct / steps,
    peakProduct,
    outgoingTailActivity: sumOut / steps,
    incomingHeadActivity: sumIn / steps,
    outgoingCutMidPhrase: outBefore >= ACTIVE_VOCAL_THRESHOLD && outAt >= ACTIVE_VOCAL_THRESHOLD,
    incomingMidPhrase: inAt >= ACTIVE_VOCAL_THRESHOLD && inShortlyAfter >= ACTIVE_VOCAL_THRESHOLD,
  };
}
