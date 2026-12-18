import { AUTOMIX_DURATION_TOLERANCE_SEC, AUTOMIX_MAX_TRACK_SEC } from "@/constants/automix";

// src/lib/player/automix/trackBytes.ts
// One read of a track's bytes for every automix analyser (profile, stems), and one decode per rate
// for callers that ask at the same time. Only the tracks in scope (the current and the next one, see
// `setTrackBytesScope`) keep bytes, in memory; leaving the scope aborts the read and frees them.
// A decode whose duration is not the expected one (a preview, another cut) or longer than
// AUTOMIX_MAX_TRACK_SEC is refused, so nothing is analysed or stored under the wrong track.

/** What the analysers need to know of a track: identity, expected length, and how to get its bytes. */
export interface TrackSource {
  /** Stable track key (the profile cache key is built from it). */
  key: string;
  /** Expected duration in seconds; the decode must match it within AUTOMIX_DURATION_TOLERANCE_SEC. */
  durationSec: number;
  /** Fetched when `readBytes` is absent. Online URLs are allowed to be fetched here. */
  url?: string | null;
  /** Own byte reader (a local file); preferred over `url`. Must honour `signal`. */
  readBytes?: (signal: AbortSignal) => Promise<ArrayBuffer | null>;
}

/** Where a caller's bytes came from, for the log. */
export type TrackBytesSource = "kept" | "joined" | "read";

interface Reading {
  run: Promise<ArrayBuffer | null>;
  controller: AbortController;
}

const kept = new Map<string, ArrayBuffer>();
const reading = new Map<string, Reading>();
const decoding = new Map<string, Promise<AudioBuffer | null>>();
/** Keys whose decode was refused: asking again would only repeat the refusal. */
const refused = new Set<string>();
let scope = new Set<string>();

/** Whether `source` is worth decoding at all, by its expected length. */
export const trackWithinLimits = (durationSec: number): boolean =>
  Number.isFinite(durationSec) && durationSec > 0 && durationSec <= AUTOMIX_MAX_TRACK_SEC;

const defaultRead = async (url: string, signal: AbortSignal): Promise<ArrayBuffer | null> => {
  const response = await fetch(url, { signal });
  if (!response.ok) return null;
  return response.arrayBuffer();
};

/**
 * Names the tracks (current, next) whose bytes may be held. Everything else is dropped now: kept
 * bytes freed, reads under way aborted, refusals forgotten.
 */
export const setTrackBytesScope = (keys: readonly string[]): void => {
  scope = new Set(keys);
  for (const key of [...kept.keys()]) if (!scope.has(key)) kept.delete(key);
  for (const [key, entry] of [...reading]) {
    if (scope.has(key)) continue;
    reading.delete(key);
    entry.controller.abort();
  }
  for (const key of [...refused]) if (!scope.has(key)) refused.delete(key);
};

/** Frees everything and aborts every read (skip, automix off, shutdown). */
export const releaseTrackBytes = (): void => setTrackBytesScope([]);

/**
 * The bytes of a track: the kept ones, a read in flight joined, or one read now (kept when the track
 * is in scope). Each caller gets its own copy because decodeAudioData detaches what it is given.
 * Null: unreadable, aborted, or too long to be analysed.
 */
export const loadTrackBytes = async (
  source: TrackSource,
  signal?: AbortSignal,
): Promise<{ bytes: ArrayBuffer | null; source: TrackBytesSource }> => {
  const { key } = source;
  if (!trackWithinLimits(source.durationSec) || refused.has(key))
    return { bytes: null, source: "read" };
  const found = kept.get(key);
  if (found) return { bytes: found.slice(0), source: "kept" };
  const running = reading.get(key);
  if (running) {
    const bytes = await running.run.catch(() => null);
    return { bytes: bytes && !signal?.aborted ? bytes.slice(0) : null, source: "joined" };
  }
  const controller = new AbortController();
  signal?.addEventListener("abort", () => controller.abort(), { once: true });
  const read = source.readBytes
    ? () => source.readBytes!(controller.signal)
    : source.url
      ? () => defaultRead(source.url!, controller.signal)
      : async () => null;
  const entry: Reading = {
    controller,
    run: read()
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.warn(`[automix] could not read ${key}`, error);
        return null;
      })
      .then((bytes) => {
        if (bytes && !controller.signal.aborted && scope.has(key)) kept.set(key, bytes.slice(0));
        return controller.signal.aborted ? null : bytes;
      }),
  };
  reading.set(key, entry);
  try {
    return { bytes: await entry.run, source: "read" };
  } finally {
    if (reading.get(key) === entry) reading.delete(key);
  }
};

/** Decodes at `sampleRate` in a context of that rate (the rate a model is bound to). */
const decodeAtRate = async (
  bytes: ArrayBuffer,
  sampleRate: number,
): Promise<AudioBuffer | null> => {
  if (typeof OfflineAudioContext === "undefined") return null;
  try {
    return await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(bytes);
  } catch (error) {
    console.warn("[automix] could not decode a track", error);
    return null;
  }
};

/**
 * The track decoded at `sampleRate`, joining a decode of the same key and rate already running;
 * nothing is kept once it answers. Null when the bytes are missing, the track is too long, or its
 * decoded duration is not the expected one (a preview): then the track is refused until it leaves
 * the scope. The AudioBuffer is shared by joiners, so it is read-only.
 */
export const decodeTrackAtRate = async (
  source: TrackSource,
  sampleRate: number,
  signal?: AbortSignal,
  who = "automix",
): Promise<AudioBuffer | null> => {
  const decodeKey = `${sampleRate} ${source.key}`;
  const running = decoding.get(decodeKey);
  if (running) return running;
  const run = (async () => {
    const { bytes } = await loadTrackBytes(source, signal);
    if (!bytes || signal?.aborted) return null;
    const decoded = await decodeAtRate(bytes, sampleRate);
    if (!decoded || signal?.aborted) return null;
    if (
      decoded.duration > AUTOMIX_MAX_TRACK_SEC ||
      Math.abs(decoded.duration - source.durationSec) > AUTOMIX_DURATION_TOLERANCE_SEC
    ) {
      console.info(
        `[automix] ${who}: ${source.key} decodes to ${decoded.duration.toFixed(1)}s, expected ${source.durationSec.toFixed(1)}s, refused`,
      );
      refused.add(source.key);
      kept.delete(source.key);
      return null;
    }
    return decoded;
  })();
  decoding.set(decodeKey, run);
  void run
    .finally(() => {
      if (decoding.get(decodeKey) === run) decoding.delete(decodeKey);
    })
    .catch(() => undefined);
  return run;
};

/** Test-only: forgets everything kept, refused and in flight. */
export const resetTrackBytesForTests = (): void => {
  releaseTrackBytes();
  decoding.clear();
  refused.clear();
};
