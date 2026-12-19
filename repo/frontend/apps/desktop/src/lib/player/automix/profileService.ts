import { runtime } from "@/lib/runtime";
import { AUTOMIX_DURATION_TOLERANCE_SEC, AUTOMIX_PROFILE_KEY_PREFIX } from "@/constants/automix";

import { analyseBeatGrid, melSpectrogram } from "./beatThis";
import { probeWebGpuAvailable } from "./analysisGpu";
import { decodeTrackAtRate, setTrackBytesScope, type TrackSource } from "./trackBytes";
import {
  analyseTrack,
  PROFILE_SAMPLE_RATE,
  TRACK_PROFILE_VERSION,
  type TrackProfile,
} from "./trackProfile";

// src/lib/player/automix/profileService.ts
// Measures a track once (bytes -> decode -> Beat This! on WebGPU -> analyseTrack) and remembers the
// answer: in memory, and as a small JSON in runtime.cache (scope "playback"). Only the current and
// next track are measured (`setAnalysisScope`); the work is serial because a decode is tens of MB.
// No GPU means no beat grid and no profile from here: the planner falls back to the deck's live
// measurement. The maths is trackProfile.ts; the bytes are trackBytes.ts.

const MAX_PROFILES = 200;
/** A profile describes the file, not the session: kept a month. */
const PROFILE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const profiles = new Map<string, TrackProfile | null>();
const inFlight = new Map<string, AbortController>();
let queue: Promise<unknown> = Promise.resolve();
let wanted: ReadonlySet<string> = new Set();
const profileListeners = new Set<() => void>();

const storageKey = (trackKey: string) => `${AUTOMIX_PROFILE_KEY_PREFIX}${trackKey}`;

/** What `ensureTrackProfile` needs: the track (see TrackSource) and a name for the log. */
export interface ProfileRequest {
  track: TrackSource;
  /** For the log only. */
  name?: string;
}

/**
 * Narrows analysis to these track keys (current, next). Work queued for another track is dropped
 * when its turn comes, a read or beat model run under way for one is aborted, and the shared bytes
 * of every other track are freed. Dropped tracks are simply measured later if they come back.
 */
export const setAnalysisScope = (keys: readonly string[]): void => {
  wanted = new Set(keys);
  setTrackBytesScope(keys);
  for (const [key, controller] of inFlight) if (!wanted.has(key)) controller.abort();
};

/**
 * Resolves once everything queued for analysis so far has finished. Awaited by separation: a profile
 * gates the plan itself, stems only its rendering, so the cheaper input goes first.
 */
export const profilesSettled = (): Promise<unknown> => queue;

/** Told each time a track's profile is measured or read back. Returns the unsubscribe. */
export const onTrackProfile = (listener: () => void): (() => void) => {
  profileListeners.add(listener);
  return () => {
    profileListeners.delete(listener);
  };
};

/** What the planner reads, by track key. Synchronous on purpose: a plan cannot wait on a decode. */
export const getTrackProfile = (trackKey: string | null | undefined): TrackProfile | null =>
  trackKey ? (profiles.get(trackKey) ?? null) : null;

const remember = (key: string, profile: TrackProfile | null) => {
  profiles.delete(key);
  profiles.set(key, profile);
  while (profiles.size > MAX_PROFILES) {
    const oldest = profiles.keys().next().value;
    if (oldest === undefined) break;
    profiles.delete(oldest);
  }
  profileListeners.forEach((listener) => listener());
};

/** A stored profile is used only if it is of this version, whole-file, and of this file's length. */
const readStored = async (track: TrackSource): Promise<TrackProfile | null> => {
  try {
    const stored = await runtime.cache.getScoped<TrackProfile>("playback", storageKey(track.key));
    if (!stored || stored.version !== TRACK_PROFILE_VERSION || stored.partial) return null;
    if (Math.abs(stored.duration - track.durationSec) > AUTOMIX_DURATION_TOLERANCE_SEC) return null;
    return stored;
  } catch {
    return null;
  }
};

const saveStored = async (key: string, profile: TrackProfile): Promise<void> => {
  try {
    await runtime.cache.setScoped(
      "playback",
      storageKey(key),
      profile,
      PROFILE_TTL_MS,
      "automix-profile",
    );
  } catch (error) {
    console.warn("[Automix] could not store a profile", error);
  }
};

/**
 * Measures a track if it has not been measured yet. Safe to call repeatedly: a track already
 * measured or under way is left alone. Every outcome is remembered, failures included, so a track
 * that cannot be analysed is not retried on every pass. Not scoped tracks (see setAnalysisScope)
 * are dropped when their turn comes and leave nothing behind.
 */
export const ensureTrackProfile = async (request: ProfileRequest): Promise<void> => {
  const { track } = request;
  const key = track.key;
  if (inFlight.has(key) || profiles.has(key)) return;
  const controller = new AbortController();
  inFlight.set(key, controller);
  const label = request.name ?? key;

  queue = queue.then(async () => {
    try {
      if (!wanted.has(key) || controller.signal.aborted) {
        console.log(
          `[Automix] not analysing "${label}": not the current or the next track when its turn came`,
        );
        return;
      }
      if (!(await probeWebGpuAvailable())) {
        console.log(`[Automix] not analysing "${label}": no WebGPU`);
        return;
      }
      const stored = await readStored(track);
      if (stored && stored.gridless === false) {
        remember(key, stored);
        console.log(
          `[Automix] "${label}" was measured on an earlier run: ${stored.bpm ? `${Math.round(stored.bpm)} BPM` : "no tempo"}, ${stored.loudness.toFixed(1)} LUFS`,
        );
        return;
      }

      const buffer = await decodeTrackAtRate(
        track,
        PROFILE_SAMPLE_RATE,
        controller.signal,
        "automix profile",
      );
      // No bytes, a preview or a track too long is not a verdict on the track: nothing is remembered.
      if (!buffer || controller.signal.aborted || !wanted.has(key)) return;

      // Mid is the mono sum, side the off-centre half that makes a voice findable; null for mono.
      const left = buffer.getChannelData(0);
      const stereo = buffer.numberOfChannels > 1;
      const right = stereo ? buffer.getChannelData(1) : left;
      const mid = new Float32Array(buffer.length);
      const side = stereo ? new Float32Array(buffer.length) : null;
      for (let i = 0; i < mid.length; i += 1) {
        mid[i] = (left[i] + right[i]) / 2;
        if (side) side[i] = (left[i] - right[i]) / 2;
      }

      const grid = await analyseBeatGrid(await melSpectrogram(mid), { signal: controller.signal });
      if (controller.signal.aborted) return;
      const profile = await analyseTrack(mid, buffer.sampleRate, { side, grid, gridless: false });
      remember(key, profile);
      if (!profile) return;
      await saveStored(key, profile);
      console.log(
        `[Automix] analysed "${label}": ${profile.bpm ? `${Math.round(profile.bpm)} BPM (${grid ? "Beat This!" : "estimated"})` : "no tempo"}, ${profile.loudness.toFixed(1)} LUFS, lead-in ${profile.leadIn.toFixed(2)}s`,
      );
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      )
        return;
      console.warn("[Automix] track analysis failed", error);
      remember(key, null);
    } finally {
      inFlight.delete(key);
    }
  });

  await queue;
};

/** Drops the in-memory side and aborts what is running. Stored profiles stay: they describe the file. */
export const clearTrackProfileRuntime = (): void => {
  for (const controller of inFlight.values()) controller.abort();
  profiles.clear();
  inFlight.clear();
  wanted = new Set();
  setTrackBytesScope([]);
};
