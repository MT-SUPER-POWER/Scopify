// Automix: where the analysis models and worker come from, and the limits its byte handling keeps.

/** Beat This! (final0) and htdemucs, packed for WebGPU, served by the models host. */
export const AUTOMIX_BEAT_THIS_MODEL_URL = "scopify-models://models/beat_this-wgsl.bin";
export const AUTOMIX_HTDEMUCS_MODEL_URL = "scopify-models://models/htdemucs-wgsl.bin";

/**
 * The analysis worker is built next to the stem mixer worker (`${STEM_MIXER_ASSET_PATH}/analysisGpu.worker.js`);
 * this is the entry `prepare-stem-mixer.ts` bundles for it.
 */
export const AUTOMIX_WORKER_ENTRY = "src/lib/player/automix/analysisGpu.worker.ts";
export const AUTOMIX_WORKER_FILE = "analysisGpu.worker.js";

/** Longest track whose bytes are decoded for analysis; longer ones are skipped, not analysed in part. */
export const AUTOMIX_MAX_TRACK_SEC = 15 * 60;
/** A decode this far from the expected duration is a preview or a different cut, not the track. */
export const AUTOMIX_DURATION_TOLERANCE_SEC = 1;
/** The idle time after which one model, and later the whole worker, lets go of the GPU. */
export const AUTOMIX_MODEL_IDLE_MS = 60_000;
export const AUTOMIX_WORKER_IDLE_MS = 120_000;
/** Largest model file the worker accepts, a guard against a wrong response. */
export const AUTOMIX_MODEL_MAX_BYTES = 256 * 1024 * 1024;
export const AUTOMIX_MODEL_TIMEOUT_MS = 180_000;

/** The profile cache entry (runtime.cache, scope "playback") of one track. */
export const AUTOMIX_PROFILE_KEY_PREFIX = "automix-profile-v1:";
