import { runHtdemucsSegmentGpu, releaseAnalysisGpu, probeWebGpuAvailable } from "./analysisGpu";
import { profilesSettled } from "./profileService";
import { envelopeOf, lastVocalMoment } from "./stemGesture";
import { decodeTrackAtRate, type TrackSource } from "./trackBytes";
import {
  runStemPass,
  startStemReader,
  wholeStemWindow,
  type StemReader,
} from "../stemMixer/folia/stemPass";
import { stemSegmentStarts } from "../stemMixer/folia/stemRange";

// src/lib/player/automix/stems.ts
// Separated audio for the two ends of a transition: the outgoing track's tail and the incoming
// track's head, four stems each, ready to be played as buffers (the "material" half of automix).
//
// Only a WINDOW (STEM_WINDOW_SEC) is separated, never a whole track, and kept at sixteen bits with
// each stem's peak divided out (about 21 MB a window). `other` is the mix minus drums, bass and
// vocals, computed in float so the four stems sum back to the master. The vocal tail measure
// (`vocalEnd`) is taken off the floats before anything is quantised. Separation is WebGPU only: no
// GPU means no stems and the transition falls back to the master crossfade. Bytes come from
// trackBytes.ts (current and next track only).

export type StemName = "drums" | "bass" | "other" | "vocals";
export const STEM_NAMES: readonly StemName[] = ["drums", "bass", "other", "vocals"];

/** The rate htdemucs is bound to. Not a preference - the export has it baked in. */
export const STEM_SAMPLE_RATE = 44100;

/**
 * How much of a track's end (or start) is separated. It must cover the whole overlap the planner may
 * ask for (AUTOMIX_MAX_OVERLAP_SEC, 25 s), or that blend loses its stems and falls back to the crossfade.
 */
export const STEM_WINDOW_SEC = 30;

/** Which end of a track a window came from. A track needs both over its life, never at once. */
export type StemRole = "head" | "tail";

export interface TrackStems {
  /** Media time of the window's first sample. Everything in `buffers` is relative to this. */
  from: number;
  duration: number;
  role: StemRole;
  /** Seconds from `from` to the last moment this track is still singing; null: wrong role or no singing. */
  vocalEnd: number | null;
  /** One stereo buffer per stem, built on first read (a window may never be played). */
  buffers: Record<StemName, AudioBuffer>;
}

/** A window as it is KEPT: sixteen-bit, each stem divided by its own peak. */
interface StemWindow {
  from: number;
  duration: number;
  role: StemRole;
  vocalEnd: number | null;
  /** Samples per channel. */
  length: number;
  /** One array per stem, the two channels laid end to end: [L..., R...]. */
  pcm: Record<StemName, Int16Array>;
  gain: Record<StemName, number>;
}

const PCM_FULL_SCALE = 32767;

/**
 * How far a stem overshoots full scale, or 1. The divisor that keeps it inside the format: `other`
 * and a loud master go past ±1 routinely, and clipping them would be audible in a blend.
 */
export const peakOf = (left: Float32Array, right: Float32Array): number => {
  let peak = 1;
  for (let i = 0; i < left.length; i += 1) {
    const l = left[i] < 0 ? -left[i] : left[i];
    if (l > peak) peak = l;
    const r = right[i] < 0 ? -right[i] : right[i];
    if (r > peak) peak = r;
  }
  return peak;
};

/** Float to int, divided by `gain` on the way in and clamped rather than wrapped. */
export const toPcm = (left: Float32Array, right: Float32Array, gain = 1): Int16Array => {
  const length = left.length;
  const scale = PCM_FULL_SCALE / gain;
  const out = new Int16Array(length * 2);
  for (let i = 0; i < length; i += 1) {
    out[i] = Math.max(-32768, Math.min(32767, Math.round(left[i] * scale)));
    out[length + i] = Math.max(-32768, Math.min(32767, Math.round(right[i] * scale)));
  }
  return out;
};

const toBuffer = (pcm: Int16Array, length: number, gain: number): AudioBuffer => {
  // Constructed rather than taken from the live AudioContext: the rate is htdemucs's, not the context's.
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: STEM_SAMPLE_RATE });
  const channel = new Float32Array(length);
  for (let c = 0; c < 2; c += 1) {
    const base = c * length;
    for (let i = 0; i < length; i += 1) channel[i] = (pcm[base + i] / PCM_FULL_SCALE) * gain;
    buffer.copyToChannel(channel, c);
  }
  return buffer;
};

/** A stored window seen as something playable, decoded once and only if someone asks. */
const view = (window: StemWindow): TrackStems => {
  let buffers: Record<StemName, AudioBuffer> | null = null;
  return {
    from: window.from,
    duration: window.duration,
    role: window.role,
    vocalEnd: window.vocalEnd,
    get buffers(): Record<StemName, AudioBuffer> {
      if (!buffers) {
        const built = {} as Record<StemName, AudioBuffer>;
        for (const name of STEM_NAMES)
          built[name] = toBuffer(window.pcm[name], window.length, window.gain[name]);
        buffers = built;
      }
      return buffers;
    },
  };
};

/** Whether stems can be made on this machine: WebGPU only. Probed once, so the answer is synchronous. */
let gpuUsable = false;
let probed: Promise<boolean> | null = null;
const probeGpu = (): Promise<boolean> => {
  probed ??= probeWebGpuAvailable().then((ok) => {
    gpuUsable = ok;
    return ok;
  });
  return probed;
};

/** Whether separation can run right now (the cached WebGPU probe; false until the probe has answered). */
export const canSeparateStems = (): boolean => {
  void probeGpu();
  return gpuUsable;
};

const cache = new Map<string, StemWindow>();
const inFlight = new Set<string>();
/**
 * How many windows are kept: the pair a transition is coming for and the pair one just used, so that
 * going back one track (Previous, replaying a blend) costs no new separation. One step of history.
 */
export const MAX_WINDOWS = 4;

/** The key a window is cached under, so a caller can name the pair it still needs. */
export const stemWindowKey = (trackKey: string, role: StemRole): string => `${trackKey}:${role}`;

const explained = new Set<string>();
const explainOnce = (key: string, message: string) => {
  if (explained.has(key)) return;
  explained.add(key);
  console.log(message);
};

/** Tail of the separation queue: one window at a time, so a timing measures the work and not the queue. */
let queue: Promise<void> = Promise.resolve();
let wanted = new Set<string>();
/** Aborted by `releaseStems`; a new one is made after. */
let controller = new AbortController();

/** Names the pair the next transition would use (window keys, see stemWindowKey). Anything else becomes evictable. */
export const setWantedStems = (keys: readonly string[]): void => {
  wanted = new Set(keys);
};

/**
 * Which window to drop when the budget is full: the oldest one NOBODY IS WAITING ON. Age alone evicts
 * the track playing now in favour of a result for a pair the listener already left. `arriving` goes
 * first when it is itself unwanted - but only when the budget is actually full: a paid-for result
 * costs only a slot. Falls back to the oldest when everything is wanted.
 */
export const pickStemVictim = (
  keys: readonly string[],
  stillWanted: ReadonlySet<string>,
  arriving?: string,
): string | undefined =>
  arriving !== undefined && !stillWanted.has(arriving)
    ? arriving
    : (keys.find((key) => !stillWanted.has(key)) ?? keys[0]);

const announced = new Set<string>();

const remember = (key: string, value: StemWindow) => {
  cache.delete(key);
  cache.set(key, value);
  announced.delete(key);
  while (cache.size > MAX_WINDOWS) {
    const victim = pickStemVictim([...cache.keys()], wanted, key);
    if (victim === undefined) break;
    cache.delete(victim);
    // Dropping the arrival IS the eviction; it cannot free a second slot.
    if (victim === key) break;
  }
};

/** Reads a window and marks it as used, so "least recently used" is not "least recently separated". */
const touch = (key: string): StemWindow | null => {
  const found = cache.get(key);
  if (!found) return null;
  cache.delete(key);
  cache.set(key, found);
  return found;
};

/**
 * The stems of a track end by playback key, read late: separation finishes on its own clock and a
 * window that lands between the plan and the gesture is still worth using. The session pins both
 * identities at arm time, so it names the pair instead of re-deriving it from a value that moved on.
 */
export const getStemsByKey = (key: string | null, role: StemRole): TrackStems | null => {
  const found = key ? touch(stemWindowKey(key, role)) : null;
  return found ? view(found) : null;
};

export interface StemRequest {
  /** The track: key, expected duration, and where its bytes come from. */
  track: TrackSource;
  role: StemRole;
  /** For the log only. */
  name?: string;
  /** Whether this window is still the one a transition is coming for, asked just before the model. */
  stillWanted?: () => boolean;
}

/** Decodes a track and hands back only the window that will be separated, so the decode can be freed. */
const cutWindow = async (request: StemRequest) => {
  const decoded = await decodeTrackAtRate(
    request.track,
    STEM_SAMPLE_RATE,
    controller.signal,
    `stems ${request.role}`,
  );
  if (!decoded) return null;
  const total = decoded.length;
  const windowLength = Math.min(total, Math.round(STEM_WINDOW_SEC * STEM_SAMPLE_RATE));
  const start = request.role === "tail" ? total - windowLength : 0;
  const left = decoded.getChannelData(0).slice(start, start + windowLength);
  const right =
    decoded.numberOfChannels > 1
      ? decoded.getChannelData(1).slice(start, start + windowLength)
      : left.slice();
  return { left, right, start, total };
};

type StemParts = Record<"drums" | "bass" | "vocals", { left: Float32Array; right: Float32Array }>;

/** The three separated stems of a window (htdemucs order drums, bass, other, vocals; `other` is derived), or null. */
const separateWindow = async (
  left: Float32Array,
  right: Float32Array,
  signal: AbortSignal,
): Promise<StemParts | null> => {
  const length = left.length;
  const channels = (source: "drums" | "bass" | "vocals") =>
    (["left", "right"] as const).map((channel): StemReader => ({
      source,
      channel,
      ...startStemReader(length),
      window: wholeStemWindow(length),
      // 0: nothing is let go, the window keeps the whole stem.
      read: () => 0,
    }));
  const readers = { drums: channels("drums"), bass: channels("bass"), vocals: channels("vocals") };
  // Before the pass only to know it can run: segments are counted by the pass itself.
  if (!stemSegmentStarts(length).length) return null;
  const done = await runStemPass({
    left,
    right,
    readers: () => [...readers.drums, ...readers.bass, ...readers.vocals],
    keepGoing: () => !signal.aborted,
    separate: async (l, r) => {
      const stems = await runHtdemucsSegmentGpu(l, r, signal);
      if (!stems) throw new Error("htdemucs GPU run gave nothing");
      return stems;
    },
  });
  if (!done) return null;
  const part = (pair: StemReader[]) => ({
    left: pair[0].window.samples,
    right: pair[1].window.samples,
  });
  return { drums: part(readers.drums), bass: part(readers.bass), vocals: part(readers.vocals) };
};

/**
 * Separates one window of one track if it has not been separated yet. Safe to call repeatedly; fire
 * and forget: a transition that arrives first uses the master crossfade. A result that arrives after
 * the pair moved on is still kept if a slot is free (see pickStemVictim).
 */
export const ensureStems = async (request: StemRequest): Promise<void> => {
  if (!(await probeGpu())) return;
  const key = stemWindowKey(request.track.key, request.role);
  if (inFlight.has(key)) return;
  if (cache.has(key)) {
    if (!announced.has(key)) {
      announced.add(key);
      console.log(`[Automix] the ${request.role} of "${request.name ?? key}" is already separated`);
    }
    return;
  }
  inFlight.add(key);
  const signal = controller.signal;
  const label = request.name ?? request.track.key;
  console.log(`[Automix] separating the ${request.role} of "${label}"`);

  const ahead = queue;
  let release = () => {};
  queue = new Promise<void>((resolve) => {
    release = resolve;
  });

  try {
    await ahead;
    // Behind every profile queued so far: the profile is what the plan needs first.
    await profilesSettled();
    if (signal.aborted) return;

    const started = performance.now();
    const cut = await cutWindow(request);
    if (!cut) {
      explainOnce(
        key,
        `[Automix] cannot separate the ${request.role} of "${label}": its audio is not available`,
      );
      return;
    }
    const { left, right, start } = cut;
    const windowLength = left.length;

    // Last check before the expensive part: the wait and the decode are long enough for the listener
    // to have moved on twice. Nothing is cached, so coming back asks again.
    if (signal.aborted || (request.stillWanted && !request.stillWanted())) {
      console.log(
        `[Automix] dropped the ${request.role} of "${label}": no longer the pair a transition is coming for`,
      );
      return;
    }
    const modelStarted = performance.now();
    const parts = await separateWindow(left, right, signal);
    if (!parts) {
      console.log(`[Automix] could not separate the ${request.role} of "${label}" on the GPU`);
      return;
    }

    const pcm = {} as Record<StemName, Int16Array>;
    const gain = {} as Record<StemName, number>;
    const store = (name: StemName, l: Float32Array, r: Float32Array) => {
      gain[name] = peakOf(l, r);
      pcm[name] = toPcm(l, r, gain[name]);
    };
    for (const name of ["drums", "bass", "vocals"] as const)
      store(name, parts[name].left, parts[name].right);
    // `other` by subtraction, in float before quantising: htdemucs' rows only sum back to the mix
    // within about -31 dB, and deriving the fourth makes a window at unity match the master exactly.
    const otherL = new Float32Array(windowLength);
    const otherR = new Float32Array(windowLength);
    for (let i = 0; i < windowLength; i += 1) {
      otherL[i] = left[i] - parts.drums.left[i] - parts.bass.left[i] - parts.vocals.left[i];
      otherR[i] = right[i] - parts.drums.right[i] - parts.bass.right[i] - parts.vocals.right[i];
    }
    store("other", otherL, otherR);

    // Measured now, off the floats in hand and against the mix actually playing, not the sum of the rows.
    const vocalEnd =
      request.role !== "tail"
        ? null
        : lastVocalMoment(
            envelopeOf([parts.vocals.left, parts.vocals.right], STEM_SAMPLE_RATE),
            envelopeOf([left, right], STEM_SAMPLE_RATE),
          );

    remember(key, {
      from: start / STEM_SAMPLE_RATE,
      duration: windowLength / STEM_SAMPLE_RATE,
      role: request.role,
      vocalEnd,
      length: windowLength,
      pcm,
      gain,
    });
    const modelSec = (performance.now() - modelStarted) / 1000;
    const totalSec = (performance.now() - started) / 1000;
    const sung =
      request.role !== "tail"
        ? ""
        : vocalEnd === null
          ? ", no singing anywhere in it"
          : `, still singing at ${(start / STEM_SAMPLE_RATE + vocalEnd).toFixed(2)}s`;
    console.log(
      `[Automix] separated the ${request.role} of "${label}"` +
        ` (${(windowLength / STEM_SAMPLE_RATE).toFixed(1)}s from ${(start / STEM_SAMPLE_RATE).toFixed(1)}s)` +
        ` - ${modelSec.toFixed(1)}s in the model on the GPU, ${totalSec.toFixed(1)}s with the decode${sung}`,
    );
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError"))
      console.warn("[Automix] separation failed", error);
  } finally {
    inFlight.delete(key);
    // Unconditionally, after a throw too: a slot never handed back stalls every window.
    release();
  }
};

/** Drops every window, aborts every separation under way and lets the GPU go (automix off, shutdown). */
export const releaseStems = (): void => {
  controller.abort();
  controller = new AbortController();
  cache.clear();
  announced.clear();
  wanted = new Set();
  releaseAnalysisGpu();
};

/** What this build can do for a transition. */
export interface TransitionCapabilities {
  /** Bar lines from the model rather than from the built-in estimator. */
  beatGrid: boolean;
  /** Separated stems, which is the whole of what the vocal-exit gesture needs. */
  stems: boolean;
  /** Both. */
  full: boolean;
  /** Always true in this app; kept for the planner's wording. */
  desktop: boolean;
}

/**
 * Lives here rather than in transitionStrategy because that module is imported by a settings store
 * and this one reaches the byte cache: keep it out of that graph. Both abilities are the WebGPU
 * probe's answer; `false` until the probe (started on first call) has answered.
 */
export const transitionCapabilities = (): TransitionCapabilities => {
  const stems = canSeparateStems();
  return { beatGrid: stems, stems, full: stems, desktop: true };
};

/** As `transitionCapabilities`, but waits for the probe: for a UI that wants the settled answer. */
export const probeTransitionCapabilities = async (): Promise<TransitionCapabilities> => {
  await probeGpu();
  return transitionCapabilities();
};
