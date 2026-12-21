/**
 * Thin CacheHost persistence layer for versioned AutoMix TrackAnalysis profiles.
 *
 * Uses `kv_cache` with `scope = "playback"` and `category = "automix-profile"`
 * with zero direct SQLite or filesystem access.
 */

import {
  AUTOMIX_ANALYSIS_SCHEMA_VERSION,
  AUTOMIX_DEFAULT_PROFILE_TTL_MS,
  AUTOMIX_PROFILE_KEY_PREFIX,
  type AutoMixEnhancerId,
  type MixEnding,
  type TrackAnalysis,
} from "@shared/contract/automix";
import type { CacheHost } from "@main/service/cache/host";

const VALID_ENDINGS = new Set<MixEnding>(["hard", "ring-out", "fade-out"]);
const VALID_ENHANCERS = new Set<AutoMixEnhancerId>(["beat_this", "skey", "mdx_vocal"]);
const VALID_VOCAL_SOURCES = new Set(["dsp", "lyric", "fused", "uvr"]);
const CAMELOT_PATTERN = /^(?:[1-9]|1[0-2])[AB]$/;

export type AutoMixProfileKv = Pick<CacheHost["kv"], "getScoped" | "setScoped" | "deleteScoped">;

export interface AutoMixProfileStoreOptions {
  cacheHost: { kv: AutoMixProfileKv };
  defaultTtlMs?: number;
  schemaVersion?: number;
}

export interface AutoMixProfileStore {
  get(trackKey: string): TrackAnalysis | null;
  set(trackKey: string, analysis: TrackAnalysis, ttlMs?: number): boolean;
  delete(trackKey: string): void;
  has(trackKey: string): boolean;
  keyFor(trackKey: string): string;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidUvrVocalCurve(value: unknown): boolean {
  if (isFiniteNumberArray(value)) return true;
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.frameMs) &&
    value.frameMs > 0 &&
    typeof value.source === "string" &&
    VALID_VOCAL_SOURCES.has(value.source) &&
    isFiniteNumberArray(value.values)
  );
}

function isValidEnhancers(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) => typeof entry === "string" && VALID_ENHANCERS.has(entry as AutoMixEnhancerId),
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((entry) => isFiniteNumber(entry));
}

function normalizeTrackKey(trackKey: string): string {
  return trackKey.trim();
}

export function buildAutoMixProfileKey(
  trackKey: string,
  schemaVersion = AUTOMIX_ANALYSIS_SCHEMA_VERSION,
): string {
  const normalized = normalizeTrackKey(trackKey);
  if (schemaVersion === AUTOMIX_ANALYSIS_SCHEMA_VERSION) {
    return `${AUTOMIX_PROFILE_KEY_PREFIX}${normalized}`;
  }
  return `automix-profile:v${schemaVersion}:${normalized}`;
}

/**
 * Runtime structural validator ensuring deserialized profiles match the
 * expected schema version and contain only finite numeric fields.
 */
export function isValidTrackAnalysis(
  value: unknown,
  expectedSchemaVersion = AUTOMIX_ANALYSIS_SCHEMA_VERSION,
): value is TrackAnalysis {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== expectedSchemaVersion) return false;
  if (typeof value.trackKey !== "string" || !value.trackKey.trim()) return false;
  if (!isFiniteNumber(value.analyzedAt)) return false;
  if (!isFiniteNumber(value.durationSec) || value.durationSec < 0) return false;
  if (!isFiniteNumber(value.firstAudibleSec) || value.firstAudibleSec < 0) return false;
  if (!isFiniteNumber(value.lastAudibleSec) || value.lastAudibleSec < 0) return false;
  if (!isFiniteNumber(value.trailingSilenceSec) || value.trailingSilenceSec < 0) return false;
  if (!isFiniteNumber(value.frameMs) || value.frameMs <= 0) return false;
  if (!isFiniteNumber(value.bpm) || value.bpm < 0) return false;
  if (!isFiniteNumber(value.bpmConfidence) || value.bpmConfidence < 0 || value.bpmConfidence > 1) {
    return false;
  }

  if (!isFiniteNumberArray(value.beatsSec)) return false;
  if (!isFiniteNumberArray(value.downbeatsSec)) return false;
  if (!isFiniteNumberArray(value.energyCurve)) return false;
  if (!isFiniteNumberArray(value.onsetCurve)) return false;
  if (!isFiniteNumberArray(value.spectralCentroidNorm)) return false;
  if (!isFiniteNumberArray(value.dspVocalCurve)) return false;
  if (value.uvrVocalCurve !== undefined && !isValidUvrVocalCurve(value.uvrVocalCurve)) {
    return false;
  }
  if (value.enhancers !== undefined && !isValidEnhancers(value.enhancers)) {
    return false;
  }

  if (!Array.isArray(value.tempoRuns)) return false;
  for (const run of value.tempoRuns) {
    if (!isRecord(run)) return false;
    if (
      !isFiniteNumber(run.startSec) ||
      !isFiniteNumber(run.endSec) ||
      !isFiniteNumber(run.bpm) ||
      !isFiniteNumber(run.stability) ||
      !isFiniteNumber(run.confidence)
    ) {
      return false;
    }
  }

  if (!Array.isArray(value.sections)) return false;
  for (const section of value.sections) {
    if (!isRecord(section)) return false;
    if (
      typeof section.kind !== "string" ||
      !isFiniteNumber(section.startSec) ||
      !isFiniteNumber(section.endSec) ||
      !isFiniteNumber(section.energy) ||
      !isFiniteNumber(section.novelty)
    ) {
      return false;
    }
  }

  if (!isRecord(value.key)) return false;
  if (
    typeof value.key.pitchClass !== "string" ||
    (value.key.mode !== "major" && value.key.mode !== "minor") ||
    typeof value.key.camelot !== "string" ||
    !CAMELOT_PATTERN.test(value.key.camelot) ||
    !isFiniteNumber(value.key.confidence) ||
    !isFiniteNumberArray(value.key.chroma) ||
    value.key.chroma.length !== 12
  ) {
    return false;
  }

  if (!isRecord(value.ending)) return false;
  if (
    typeof value.ending.kind !== "string" ||
    !VALID_ENDINGS.has(value.ending.kind as MixEnding) ||
    !isFiniteNumber(value.ending.confidence) ||
    !isFiniteNumber(value.ending.tailSlopeDbPerSec) ||
    !isFiniteNumber(value.ending.decayDurationSec) ||
    !isFiniteNumber(value.ending.trailingSilenceSec)
  ) {
    return false;
  }

  if (!isRecord(value.loudness)) return false;
  if (
    !isFiniteNumber(value.loudness.integratedRms) ||
    !isFiniteNumber(value.loudness.integratedDb) ||
    !isFiniteNumber(value.loudness.headRms) ||
    !isFiniteNumber(value.loudness.tailRms) ||
    !isFiniteNumber(value.loudness.dynamicRangeDb) ||
    !isFiniteNumber(value.loudness.peakRms)
  ) {
    return false;
  }

  if (!isRecord(value.sources)) return false;
  if (
    typeof value.sources.rhythm !== "string" ||
    typeof value.sources.key !== "string" ||
    typeof value.sources.vocal !== "string"
  ) {
    return false;
  }

  return true;
}

export function createAutoMixProfileStore(
  options: AutoMixProfileStoreOptions,
): AutoMixProfileStore {
  const { cacheHost } = options;
  const schemaVersion = options.schemaVersion ?? AUTOMIX_ANALYSIS_SCHEMA_VERSION;
  const defaultTtlMs = options.defaultTtlMs ?? AUTOMIX_DEFAULT_PROFILE_TTL_MS;

  function keyFor(trackKey: string): string {
    return buildAutoMixProfileKey(trackKey, schemaVersion);
  }

  function get(trackKey: string): TrackAnalysis | null {
    const normalized = normalizeTrackKey(trackKey);
    if (!normalized) return null;
    const cacheKey = keyFor(normalized);
    const cached = cacheHost.kv.getScoped<unknown>("playback", cacheKey);
    if (cached === null || cached === undefined) return null;

    if (!isValidTrackAnalysis(cached, schemaVersion) || cached.trackKey !== normalized) {
      // Gracefully invalidate mismatched schema versions or corrupted payloads.
      cacheHost.kv.deleteScoped("playback", cacheKey);
      return null;
    }

    return cached;
  }

  function set(trackKey: string, analysis: TrackAnalysis, ttlMs = defaultTtlMs): boolean {
    const normalized = normalizeTrackKey(trackKey);
    if (!normalized) return false;
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) return false;
    if (!isValidTrackAnalysis(analysis, schemaVersion)) return false;
    const payload: TrackAnalysis =
      analysis.trackKey === normalized ? analysis : { ...analysis, trackKey: normalized };
    cacheHost.kv.setScoped("playback", keyFor(normalized), payload, ttlMs, "automix-profile");
    return true;
  }

  function remove(trackKey: string): void {
    const normalized = normalizeTrackKey(trackKey);
    if (!normalized) return;
    cacheHost.kv.deleteScoped("playback", keyFor(normalized));
  }

  function has(trackKey: string): boolean {
    return get(trackKey) !== null;
  }

  return {
    get,
    set,
    delete: remove,
    has,
    keyFor,
  };
}
