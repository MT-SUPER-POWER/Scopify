/**
 * Main-process AutoMix orchestration service (P2.4a).
 *
 * Coordinates `PreloadCache` (`songs` bucket + leases), `AutoMixProfileStore`
 * (`kv_cache` persistence), pure-DSP `TrackAnalysis`, lyric+DSP vocal fusion,
 * 13-dim `MixScore` planning with anti-repetition history, HyPlayer DSP plan
 * mapping, preemption/cancellation, and sanitized `AutoMixStatus` updates.
 */

import {
  AUTOMIX_ENGINE_BOUNDS,
  MIX_FORM_TECHNIQUE,
  type AutoMixConfig,
  type AutoMixConfigPatch,
  type AutoMixLookaheadRequest,
  type AutoMixMode,
  type AutoMixStage,
  type AutoMixStatus,
  type AutoMixSyncResult,
  type AutoMixTrackDescriptor,
  type CrossfadePreference,
  type LyricTimingSpan,
  type MixForm,
  type MixHistoryEntry,
  type MixTechnique,
  type MixTransitionPlan,
  type TrackAnalysis,
} from "@shared/contract/automix";
import type {
  NativeAudioAutoMixPlan,
  NativeAudioEvent,
  NativeAudioFilterSweepSpec,
  NativeAudioHost,
  NativeAudioMixGlideSpec,
  NativeAudioReverbTailSpec,
} from "@/types/nativeAudio";
import type { AiModelsService } from "@main/service/aiModels";
import type { CacheHost } from "@main/service/cache/host";
import { planMixTransition } from "./mixScore";
import { createAutoMixOptionalWorker, type AutoMixOptionalWorker } from "./optionalWorker";
import { createPreloadCache, type PreloadCache, type PreloadFetch } from "./preloadCache";
import { createAutoMixProfileStore, type AutoMixProfileStore } from "./profileStore";
import { analyzeTrack } from "./trackAnalysis";
import { fuseVocalActivity } from "./vocalFusion";

const DEFAULT_HISTORY_LIMIT = 12;
const NORMAL_SPEED_EPSILON = 0.0001;
const MIN_ARM_LEAD_SEC = 0.25;
const SWEEP_MIN_HZ = 20;
const SWEEP_MAX_HZ = 22_050;
const SWEEP_OPEN_LPF_HZ = 20_000;
const SWEEP_MIN_Q = 0.5;
const SWEEP_MAX_Q = 4.0;
const REVERB_MIN_DECAY_SEC = 0.1;
const REVERB_MAX_DECAY_SEC = 12.0;
const REVERB_MIN_DAMPING = 0.0;
const REVERB_MAX_DAMPING = 0.9;
const REVERB_DEFAULT_SEND_CUTOFF = 0.6;
const GLIDE_MAX_RAMP_BACK_SEC = 12.0;

const DEFAULT_AUTOMIX_CONFIG: AutoMixConfig = {
  mode: "automix",
  crossfadePreference: "balanced",
  allowZeroModelFallback: true,
};

export interface AutoMixServiceOptions {
  cacheHost: CacheHost;
  nativeAudioHost: NativeAudioHost;
  aiModels?: AiModelsService;
  optionalWorker?: AutoMixOptionalWorker;
  initialConfig?: Partial<AutoMixConfig>;
  preloadCache?: PreloadCache;
  profileStore?: AutoMixProfileStore;
  fetchImpl?: PreloadFetch;
  historyLimit?: number;
  now?: () => number;
  onLog?: (level: "info" | "warn" | "error", message: string) => void;
}

export interface AutoMixService {
  getConfig(): AutoMixConfig;
  getStatus(): AutoMixStatus;
  getHistory(): MixHistoryEntry[];
  updateConfig(patch: AutoMixConfigPatch): AutoMixConfig;
  syncLookahead(request: AutoMixLookaheadRequest): Promise<AutoMixSyncResult>;
  cancel(reason?: string): AutoMixStatus;
  subscribe(listener: (status: AutoMixStatus) => void): () => void;
  dispose(): void;
}

interface ResolvedLocalTrack {
  filePath: string;
  release: (() => void) | null;
}

interface PendingOperation {
  token: number;
  controller: AbortController;
  sessionId: string;
  preparedId: string;
  nextTrackKey: string;
  currentLeaseRelease: (() => void) | null;
  nextLeaseRelease: (() => void) | null;
  plannedForm: MixForm | null;
  plannedTechnique: MixTechnique | null;
  plannedScore: number | null;
  plannedOutStartSec: number | null;
  plannedInStartSec: number | null;
  plannedDurationSec: number | null;
  plannedReason: string | null;
  armed: boolean;
  transitionActive: boolean;
  historyRecorded: boolean;
  fallbackAttempted: boolean;
  leasesReleased: boolean;
  cancelled: boolean;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value <= min ? min : value >= max ? max : value;
}

function isAutoMixMode(value: unknown): value is AutoMixMode {
  return value === "off" || value === "gapless" || value === "crossfade" || value === "automix";
}

function isCrossfadePreference(value: unknown): value is CrossfadePreference {
  return value === "conservative" || value === "balanced" || value === "eager";
}

function isHttpUrl(rawUrl: string): boolean {
  return rawUrl.startsWith("http://") || rawUrl.startsWith("https://");
}

/** Strips URLs and absolute local filesystem paths before exposing strings over IPC. */
export function sanitizeAutoMixText(raw: string | null): string | null {
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/file:\/\/[^\s"'<>]+/gi, "[path]")
    .replace(/scopify-cache:\/\/[^\s"'<>]+/gi, "[cache]")
    .replace(/[A-Za-z]:\\[^\s"'<>]+/g, "[path]")
    .replace(/(^|[\s"'(:])(?:\/[A-Za-z0-9._-]+){2,}/g, "$1[path]");
}

function normalizeAutoMixConfig(base: AutoMixConfig, patch?: AutoMixConfigPatch): AutoMixConfig {
  if (!patch) return { ...base };
  return {
    mode: isAutoMixMode(patch.mode) ? patch.mode : base.mode,
    crossfadePreference: isCrossfadePreference(patch.crossfadePreference)
      ? patch.crossfadePreference
      : base.crossfadePreference,
    allowZeroModelFallback:
      typeof patch.allowZeroModelFallback === "boolean"
        ? patch.allowZeroModelFallback
        : base.allowZeroModelFallback,
  };
}

/**
 * Maps a planner `MixTransitionPlan` to the Rust-compatible `NativeAudioAutoMixPlan`
 * with strict finite range clamping matching `crossfade.rs` and DSP node invariants.
 */
export function toNativeAutoMixPlan(plan: MixTransitionPlan): NativeAudioAutoMixPlan {
  const durationSeconds = clamp(
    plan.durationSec,
    AUTOMIX_ENGINE_BOUNDS.minDurationSec,
    AUTOMIX_ENGINE_BOUNDS.maxDurationSec,
  );
  const outgoingRate = clamp(
    plan.outgoingRate,
    AUTOMIX_ENGINE_BOUNDS.minOutgoingRate,
    AUTOMIX_ENGINE_BOUNDS.maxOutgoingRate,
  );
  const incomingRate = clamp(
    plan.incomingRate,
    AUTOMIX_ENGINE_BOUNDS.minIncomingRate,
    AUTOMIX_ENGINE_BOUNDS.maxIncomingRate,
  );
  const rampBackSeconds = clamp(plan.rampBackSec, 0, GLIDE_MAX_RAMP_BACK_SEC);
  const levelRatio = clamp(
    plan.levelRatio,
    AUTOMIX_ENGINE_BOUNDS.minLevelRatio,
    AUTOMIX_ENGINE_BOUNDS.maxLevelRatio,
  );

  const nativePlan: NativeAudioAutoMixPlan = {
    outStartSeconds: Math.max(0, Number.isFinite(plan.outStartSec) ? plan.outStartSec : 0),
    inStartSeconds: Math.max(0, Number.isFinite(plan.inStartSec) ? plan.inStartSec : 0),
    durationSeconds,
    outgoingRate,
    levelRatio,
    envelopes: [],
    form: plan.form,
  };

  if (plan.filterSweep) {
    const startHz = clamp(plan.filterSweep.startFreqHz, SWEEP_MIN_HZ, SWEEP_MAX_HZ);
    const endHz = clamp(plan.filterSweep.endFreqHz, SWEEP_MIN_HZ, SWEEP_MAX_HZ);
    const q = clamp(plan.filterSweep.q, SWEEP_MIN_Q, SWEEP_MAX_Q);
    const sweep: NativeAudioFilterSweepSpec = {};

    if (plan.filterSweep.outgoingHpf) {
      sweep.outgoing = { mode: "hpf", startHz, endHz, q };
    } else if (plan.filterSweep.type === "lpf" && !plan.filterSweep.incomingLpf) {
      // Used by `reverb-tail`: soften the outgoing tail with LPF as it feeds the FDN.
      sweep.outgoing = { mode: "lpf", startHz, endHz, q };
    }

    if (plan.filterSweep.incomingLpf) {
      sweep.incoming = {
        mode: "lpf",
        startHz: clamp(Math.min(startHz, endHz), SWEEP_MIN_HZ, SWEEP_MAX_HZ),
        endHz: SWEEP_OPEN_LPF_HZ,
        q,
      };
    }

    if (sweep.outgoing || sweep.incoming) {
      nativePlan.filterSweep = sweep;
    }
  }

  if (plan.reverbTail) {
    const reverbTail: NativeAudioReverbTailSpec = {
      decaySeconds: clamp(plan.reverbTail.decaySec, REVERB_MIN_DECAY_SEC, REVERB_MAX_DECAY_SEC),
      damping: clamp(plan.reverbTail.damping, REVERB_MIN_DAMPING, REVERB_MAX_DAMPING),
      wetLevel: clamp(plan.reverbTail.wetMix, 0, 1),
      sendCutoff: REVERB_DEFAULT_SEND_CUTOFF,
    };
    nativePlan.reverbTail = reverbTail;
  }

  const hasRateOffset =
    Math.abs(outgoingRate - 1) > NORMAL_SPEED_EPSILON ||
    Math.abs(incomingRate - 1) > NORMAL_SPEED_EPSILON ||
    rampBackSeconds > 0;
  if (hasRateOffset) {
    const glide: NativeAudioMixGlideSpec = {
      outgoingStartRate: 1,
      outgoingEndRate: outgoingRate,
      incomingStartRate: incomingRate,
      incomingEndRate: incomingRate,
      rampBackSeconds,
    };
    nativePlan.glide = glide;
  }

  return nativePlan;
}

/** Creates the main-process AutoMix orchestration service. */
export function createAutoMixService(options: AutoMixServiceOptions): AutoMixService {
  const { cacheHost, nativeAudioHost } = options;
  const preloadCache =
    options.preloadCache ??
    createPreloadCache({
      cacheHost,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    });
  const profileStore = options.profileStore ?? createAutoMixProfileStore({ cacheHost });
  const historyLimit = Math.max(1, Math.floor(options.historyLimit ?? DEFAULT_HISTORY_LIMIT));
  const now = options.now ?? (() => Date.now());
  const log = options.onLog ?? (() => {});
  const optionalWorker =
    options.optionalWorker ??
    (options.aiModels
      ? createAutoMixOptionalWorker({
          aiModels: options.aiModels,
          nativeAudioHost,
          onLog: log,
        })
      : null);

  let config: AutoMixConfig = normalizeAutoMixConfig(DEFAULT_AUTOMIX_CONFIG, options.initialConfig);
  let disposed = false;
  let nextToken = 1;
  let pending: PendingOperation | null = null;
  const history: MixHistoryEntry[] = [];
  const listeners = new Set<(status: AutoMixStatus) => void>();

  let status: AutoMixStatus = {
    stage: "idle",
    mode: config.mode,
    active: false,
    technique: null,
    form: null,
    reason: null,
    durationSec: null,
    score: null,
    outStartSec: null,
    inStartSec: null,
    trackKey: null,
    updatedAt: now(),
  };

  function cloneStatus(value: AutoMixStatus): AutoMixStatus {
    return { ...value };
  }

  function emitStatus(patch: Partial<Omit<AutoMixStatus, "updatedAt">>): AutoMixStatus {
    status = {
      ...status,
      ...patch,
      mode: patch.mode ?? config.mode,
      reason: patch.reason !== undefined ? sanitizeAutoMixText(patch.reason) : status.reason,
      trackKey:
        patch.trackKey !== undefined ? sanitizeAutoMixText(patch.trackKey) : status.trackKey,
      updatedAt: now(),
    };
    const snapshot = cloneStatus(status);
    for (const listener of listeners) {
      listener(snapshot);
    }
    return snapshot;
  }

  function releaseOpLeases(op: PendingOperation): void {
    if (op.leasesReleased) return;
    op.leasesReleased = true;
    const releaseCurrent = op.currentLeaseRelease;
    const releaseNext = op.nextLeaseRelease;
    op.currentLeaseRelease = null;
    op.nextLeaseRelease = null;
    releaseCurrent?.();
    releaseNext?.();
  }

  function recordHistory(op: PendingOperation): void {
    if (op.historyRecorded || !op.plannedForm || !op.plannedTechnique) return;
    op.historyRecorded = true;
    history.push({
      technique: op.plannedTechnique,
      form: op.plannedForm,
      timestamp: now(),
    });
    while (history.length > historyLimit) {
      history.shift();
    }
  }

  function isStale(op: PendingOperation): boolean {
    return disposed || op.cancelled || op.controller.signal.aborted || pending !== op;
  }

  function cancelPending(reason?: string): AutoMixStatus {
    const active = pending;
    pending = null;
    if (active) {
      active.cancelled = true;
      active.controller.abort();
      if (!active.historyRecorded) {
        void nativeAudioHost.cancelPrepared(active.preparedId).catch(() => {});
      }
      releaseOpLeases(active);
    }
    return emitStatus({
      stage: "idle",
      active: false,
      technique: null,
      form: null,
      reason: reason ?? null,
      durationSec: null,
      score: null,
      outStartSec: null,
      inStartSec: null,
      trackKey: null,
    });
  }

  function handleNativeAudioEvent(event: NativeAudioEvent): void {
    if (disposed || event.type !== "transition-changed") return;
    const active = pending;
    if (!active) return;
    if (event.preparedId && event.preparedId !== active.preparedId) return;

    if (event.active) {
      active.transitionActive = true;
      const form: MixForm | null =
        active.plannedForm ??
        (event.mode === "gapless" ? "gapless" : event.mode === "crossfade" ? "crossfade" : null);
      const technique: MixTechnique | null =
        active.plannedTechnique ?? (form ? MIX_FORM_TECHNIQUE[form] : null);
      emitStatus({
        stage: "transitioning",
        active: true,
        form,
        technique,
        reason: event.reason ?? active.plannedReason,
        durationSec: event.fadeSeconds ?? active.plannedDurationSec,
        trackKey: active.nextTrackKey,
      });
      return;
    }

    if (active.transitionActive || event.preparedId === active.preparedId) {
      if (event.completed === true) {
        recordHistory(active);
      }
      releaseOpLeases(active);
      if (pending === active) {
        pending = null;
      }
      emitStatus({
        stage: "idle",
        active: false,
        technique: null,
        form: null,
        reason: null,
        durationSec: null,
        score: null,
        outStartSec: null,
        inStartSec: null,
        trackKey: null,
      });
    }
  }

  const unsubscribeNative = nativeAudioHost.subscribe(handleNativeAudioEvent);

  async function resolveTrackLocal(
    descriptor: AutoMixTrackDescriptor,
    signal: AbortSignal,
  ): Promise<ResolvedLocalTrack | null> {
    const trackKey = descriptor.trackKey.trim();
    if (!trackKey) return null;

    const rawUrl = descriptor.sourceUrl?.trim();
    if (!rawUrl) {
      const cached = preloadCache.getCached(trackKey);
      if (!cached) return null;
      return {
        filePath: cached.filePath,
        release: preloadCache.pin(cached.filename),
      };
    }

    if (isHttpUrl(rawUrl)) {
      const entry = await preloadCache.prefetch({
        blobKey: trackKey,
        url: rawUrl,
        ...(descriptor.headers ? { headers: descriptor.headers } : {}),
        pin: true,
        signal,
      });
      return {
        filePath: entry.filePath,
        release: entry.release ?? null,
      };
    }

    const filePath = await preloadCache.resolveLocalPath(rawUrl);
    if (!filePath) return null;
    const cached = preloadCache.getCached(trackKey);
    const release =
      cached && cached.filePath === filePath ? preloadCache.pin(cached.filename) : null;
    return { filePath, release };
  }

  async function maybeEnhanceProfile(
    trackKey: string,
    analysis: TrackAnalysis,
    localPath: string | null,
    signal: AbortSignal,
  ): Promise<TrackAnalysis> {
    if (!optionalWorker || !localPath || signal.aborted) return analysis;
    try {
      const enhanced = await optionalWorker.enhance({
        analysis,
        localPath,
        signal,
      });
      if (enhanced.changed && !signal.aborted) {
        profileStore.set(trackKey, enhanced.analysis);
        return enhanced.analysis;
      }
      return analysis;
    } catch (error) {
      log(
        "warn",
        `[automix] optional ONNX enhancement skipped: ${sanitizeAutoMixText(String(error)) ?? "unknown"}`,
      );
      return analysis;
    }
  }

  async function getOrAnalyzeTrack(
    descriptor: AutoMixTrackDescriptor,
    localPath: string | null,
    signal: AbortSignal,
  ): Promise<TrackAnalysis | null> {
    const trackKey = descriptor.trackKey.trim();
    if (!trackKey) return null;

    const cachedProfile = profileStore.get(trackKey);
    if (cachedProfile) {
      return maybeEnhanceProfile(trackKey, cachedProfile, localPath, signal);
    }

    if (!localPath || signal.aborted) return null;
    const endSeconds =
      typeof descriptor.endMs === "number" &&
      Number.isFinite(descriptor.endMs) &&
      descriptor.endMs > 0
        ? descriptor.endMs / 1_000
        : typeof descriptor.durationMs === "number" &&
            Number.isFinite(descriptor.durationMs) &&
            descriptor.durationMs > 0
          ? descriptor.durationMs / 1_000
          : undefined;

    const result = await nativeAudioHost.analyzeAutoMix({
      source: { kind: "file", path: localPath },
      startSeconds: 0,
      ...(endSeconds !== undefined ? { endSeconds } : {}),
      tail: false,
    });
    if (signal.aborted || result.status !== "accepted") {
      if (result.status !== "accepted") {
        log("warn", `[automix] analysis unavailable (${result.reason})`);
      }
      return null;
    }

    const analysis = analyzeTrack({
      trackKey,
      features: result.features,
      ...(endSeconds !== undefined ? { durationSeconds: endSeconds } : {}),
      analyzedAt: now(),
    });
    profileStore.set(trackKey, analysis);
    return maybeEnhanceProfile(trackKey, analysis, localPath, signal);
  }

  function monitorTransition(
    op: PendingOperation,
    transitionPromise: Promise<Awaited<ReturnType<NativeAudioHost["transitionToPrepared"]>>>,
    fallbackArgs: {
      nextFilePath: string;
      remainingMs: number;
      currentEndMs?: number;
      nextEndMs?: number;
      allowFallback: boolean;
    },
  ): void {
    transitionPromise
      .then(async (result) => {
        if (isStale(op)) return;
        if (result.status === "accepted" && result.completed) {
          recordHistory(op);
          releaseOpLeases(op);
          if (pending === op) pending = null;
          emitStatus({
            stage: "idle",
            active: false,
            technique: null,
            form: null,
            reason: null,
            durationSec: null,
            score: null,
            outStartSec: null,
            inStartSec: null,
            trackKey: null,
          });
          return;
        }

        if (fallbackArgs.allowFallback && !op.fallbackAttempted && !isStale(op)) {
          op.fallbackAttempted = true;
          const fallbackReason =
            result.status === "accepted"
              ? "automix-not-armed-fallback"
              : `automix-${result.reason}`;
          await armSimpleTransition(op, {
            mode: "crossfade",
            stage: "fallback",
            reason: fallbackReason,
            nextFilePath: fallbackArgs.nextFilePath,
            remainingMs: fallbackArgs.remainingMs,
            currentEndMs: fallbackArgs.currentEndMs,
            nextEndMs: fallbackArgs.nextEndMs,
            startPositionMs: 0,
            allowFallback: false,
          });
          return;
        }

        releaseOpLeases(op);
        if (pending === op) pending = null;
        emitStatus({
          stage: "idle",
          active: false,
          technique: null,
          form: null,
          reason: result.status === "accepted" ? "transition-not-armed" : result.reason,
          durationSec: null,
          score: null,
          outStartSec: null,
          inStartSec: null,
          trackKey: null,
        });
      })
      .catch((error: unknown) => {
        if (isStale(op)) return;
        log(
          "warn",
          `[automix] transition failed: ${sanitizeAutoMixText(String(error)) ?? "unknown"}`,
        );
        releaseOpLeases(op);
        if (pending === op) pending = null;
        emitStatus({
          stage: "idle",
          active: false,
          technique: null,
          form: null,
          reason: "transition-error",
          durationSec: null,
          score: null,
          outStartSec: null,
          inStartSec: null,
          trackKey: null,
        });
      });
  }

  function resolveLiveTiming(request: AutoMixLookaheadRequest): {
    positionMs: number;
    remainingMs: number;
  } {
    const live = nativeAudioHost.getSnapshot();
    const durationMs = live.durationMs > 0 ? live.durationMs : request.durationMs;
    const positionMs =
      live.durationMs > 0 && Number.isFinite(live.positionMs) && live.positionMs >= 0
        ? live.positionMs
        : request.positionMs;
    return {
      positionMs,
      remainingMs: Math.max(0, durationMs - positionMs),
    };
  }

  async function armSimpleTransition(
    op: PendingOperation,
    args: {
      mode: "gapless" | "crossfade";
      stage: AutoMixStage;
      reason: string;
      nextFilePath: string;
      remainingMs: number;
      currentEndMs?: number;
      nextEndMs?: number;
      startPositionMs: number;
      allowFallback: boolean;
      getLiveRemainingMs?: () => number;
    },
  ): Promise<AutoMixSyncResult> {
    const prepResult = await nativeAudioHost.prepareNext({
      preparedId: op.preparedId,
      source: { kind: "file", path: args.nextFilePath },
      ...(args.startPositionMs > 0 ? { startPositionMs: args.startPositionMs } : {}),
    });
    if (isStale(op)) {
      releaseOpLeases(op);
      return {
        status: "cancelled",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "cancelled",
      };
    }
    if (prepResult.status !== "accepted" || !prepResult.prepared) {
      releaseOpLeases(op);
      if (pending === op) pending = null;
      const reason = prepResult.status === "accepted" ? "prepare-rejected" : prepResult.reason;
      const nextStatus = emitStatus({
        stage: "idle",
        active: false,
        technique: null,
        form: null,
        reason,
        durationSec: null,
        score: null,
        outStartSec: null,
        inStartSec: null,
        trackKey: null,
      });
      return { status: "error", preparedId: null, autoMixStatus: nextStatus, reason };
    }

    const form: MixForm = args.mode === "gapless" ? "gapless" : "crossfade";
    op.armed = true;
    op.plannedForm = form;
    op.plannedTechnique = MIX_FORM_TECHNIQUE[form];
    op.plannedScore = null;
    op.plannedOutStartSec = null;
    op.plannedInStartSec = args.startPositionMs > 0 ? args.startPositionMs / 1_000 : 0;
    op.plannedDurationSec = null;
    op.plannedReason = args.reason;

    const nextStatus = emitStatus({
      stage: args.stage,
      active: false,
      technique: op.plannedTechnique,
      form,
      reason: args.reason,
      durationSec: null,
      score: null,
      outStartSec: null,
      inStartSec: op.plannedInStartSec,
      trackKey: op.nextTrackKey,
    });

    const liveRemainingMs = args.getLiveRemainingMs ? args.getLiveRemainingMs() : args.remainingMs;
    const transitionPromise = nativeAudioHost.transitionToPrepared({
      preparedId: op.preparedId,
      source: { kind: "file", path: args.nextFilePath },
      remainingMs: liveRemainingMs,
      preference: config.crossfadePreference,
      gapless: args.mode === "gapless",
      ...(args.currentEndMs !== undefined ? { currentEndMs: args.currentEndMs } : {}),
      ...(args.nextEndMs !== undefined ? { nextEndMs: args.nextEndMs } : {}),
    });

    monitorTransition(op, transitionPromise, {
      nextFilePath: args.nextFilePath,
      remainingMs: liveRemainingMs,
      currentEndMs: args.currentEndMs,
      nextEndMs: args.nextEndMs,
      allowFallback: args.allowFallback,
    });

    return {
      status: args.stage === "fallback" ? "fallback" : "armed",
      preparedId: op.preparedId,
      autoMixStatus: nextStatus,
      reason: nextStatus.reason,
    };
  }

  async function syncLookahead(request: AutoMixLookaheadRequest): Promise<AutoMixSyncResult> {
    if (disposed) {
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "disposed",
      };
    }

    if (config.mode === "off") {
      const nextStatus = cancelPending("mode-off");
      return { status: "skipped", preparedId: null, autoMixStatus: nextStatus, reason: "mode-off" };
    }
    if (request.isPlaying === false) {
      const nextStatus = cancelPending("not-playing");
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: nextStatus,
        reason: "not-playing",
      };
    }
    if (request.repeatMode === "one") {
      const nextStatus = cancelPending("repeat-one");
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: nextStatus,
        reason: "repeat-one",
      };
    }
    if (
      request.playbackRate !== undefined &&
      (!Number.isFinite(request.playbackRate) ||
        Math.abs(request.playbackRate - 1) >= NORMAL_SPEED_EPSILON)
    ) {
      const nextStatus = cancelPending("speed-modified");
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: nextStatus,
        reason: "speed-modified",
      };
    }
    if (request.pitchSemitones !== undefined && request.pitchSemitones !== 0) {
      const nextStatus = cancelPending("pitch-modified");
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: nextStatus,
        reason: "pitch-modified",
      };
    }
    if (!request.current.trackKey.trim() || !request.next.trackKey.trim()) {
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "missing-track-key",
      };
    }
    if (
      !Number.isFinite(request.durationMs) ||
      request.durationMs <= 0 ||
      !Number.isFinite(request.positionMs) ||
      request.positionMs < 0
    ) {
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "invalid-timing",
      };
    }
    const remainingMs = Math.max(0, request.durationMs - request.positionMs);
    if (remainingMs <= 0) {
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "no-remaining-time",
      };
    }

    const nextTrackKey = request.next.trackKey.trim();
    if (
      pending &&
      pending.sessionId === request.sessionId &&
      pending.nextTrackKey === nextTrackKey &&
      pending.armed
    ) {
      return {
        status: "armed",
        preparedId: pending.preparedId,
        autoMixStatus: cloneStatus(status),
        reason: status.reason,
      };
    }

    // Preempt any prior lookahead/armed transition when the queue or session changes.
    if (pending) {
      cancelPending("preempted");
    }

    const token = nextToken++;
    const preparedId = request.preparedId?.trim() || `automix-${request.sessionId}-${token}`;
    const op: PendingOperation = {
      token,
      controller: new AbortController(),
      sessionId: request.sessionId,
      preparedId,
      nextTrackKey,
      currentLeaseRelease: null,
      nextLeaseRelease: null,
      plannedForm: null,
      plannedTechnique: null,
      plannedScore: null,
      plannedOutStartSec: null,
      plannedInStartSec: null,
      plannedDurationSec: null,
      plannedReason: null,
      armed: false,
      transitionActive: false,
      historyRecorded: false,
      fallbackAttempted: false,
      leasesReleased: false,
      cancelled: false,
    };
    pending = op;

    emitStatus({
      stage: "preloading",
      active: false,
      technique: null,
      form: null,
      reason: null,
      durationSec: null,
      score: null,
      outStartSec: null,
      inStartSec: null,
      trackKey: nextTrackKey,
    });

    let nextLocal: ResolvedLocalTrack | null = null;
    try {
      nextLocal = await resolveTrackLocal(request.next, op.controller.signal);
    } catch (error) {
      if (isStale(op)) {
        releaseOpLeases(op);
        return {
          status: "cancelled",
          preparedId: null,
          autoMixStatus: cloneStatus(status),
          reason: "cancelled",
        };
      }
      log(
        "warn",
        `[automix] next-track preload failed: ${sanitizeAutoMixText(String(error)) ?? "unknown"}`,
      );
      releaseOpLeases(op);
      if (pending === op) pending = null;
      const nextStatus = emitStatus({
        stage: "idle",
        active: false,
        reason: "preload-failed",
        trackKey: null,
      });
      return {
        status: "error",
        preparedId: null,
        autoMixStatus: nextStatus,
        reason: "preload-failed",
      };
    }

    if (isStale(op)) {
      nextLocal?.release?.();
      releaseOpLeases(op);
      return {
        status: "cancelled",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "cancelled",
      };
    }
    if (!nextLocal) {
      releaseOpLeases(op);
      if (pending === op) pending = null;
      const nextStatus = emitStatus({
        stage: "idle",
        active: false,
        reason: "next-track-unavailable",
        trackKey: null,
      });
      return {
        status: "skipped",
        preparedId: null,
        autoMixStatus: nextStatus,
        reason: "next-track-unavailable",
      };
    }
    op.nextLeaseRelease = nextLocal.release;

    if (config.mode === "gapless" || config.mode === "crossfade") {
      return armSimpleTransition(op, {
        mode: config.mode,
        stage: "armed",
        reason: config.mode === "gapless" ? "gapless-mode" : "crossfade-mode",
        nextFilePath: nextLocal.filePath,
        remainingMs: resolveLiveTiming(request).remainingMs,
        currentEndMs: request.current.endMs,
        nextEndMs: request.next.endMs,
        startPositionMs: 0,
        allowFallback: false,
        getLiveRemainingMs: () => resolveLiveTiming(request).remainingMs,
      });
    }

    // Optional current-track caching for full-track AutoMix tail analysis when remote.
    let currentLocal: ResolvedLocalTrack | null = null;
    try {
      currentLocal = await resolveTrackLocal(request.current, op.controller.signal);
    } catch {
      currentLocal = null;
    }
    if (isStale(op)) {
      currentLocal?.release?.();
      releaseOpLeases(op);
      return {
        status: "cancelled",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "cancelled",
      };
    }
    if (currentLocal) {
      op.currentLeaseRelease = currentLocal.release;
    }

    emitStatus({
      stage: "analyzing",
      active: false,
      trackKey: nextTrackKey,
    });

    const [currentAnalysis, nextAnalysis] = await Promise.all([
      getOrAnalyzeTrack(request.current, currentLocal?.filePath ?? null, op.controller.signal),
      getOrAnalyzeTrack(request.next, nextLocal.filePath, op.controller.signal),
    ]);
    if (isStale(op)) {
      releaseOpLeases(op);
      return {
        status: "cancelled",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "cancelled",
      };
    }

    if (!currentAnalysis || !nextAnalysis) {
      if (!config.allowZeroModelFallback) {
        releaseOpLeases(op);
        if (pending === op) pending = null;
        const nextStatus = emitStatus({
          stage: "idle",
          active: false,
          reason: "analysis-unavailable",
          trackKey: null,
        });
        return {
          status: "skipped",
          preparedId: null,
          autoMixStatus: nextStatus,
          reason: "analysis-unavailable",
        };
      }
      return armSimpleTransition(op, {
        mode: "crossfade",
        stage: "fallback",
        reason: "analysis-unavailable-fallback-crossfade",
        nextFilePath: nextLocal.filePath,
        remainingMs: resolveLiveTiming(request).remainingMs,
        currentEndMs: request.current.endMs,
        nextEndMs: request.next.endMs,
        startPositionMs: 0,
        allowFallback: false,
        getLiveRemainingMs: () => resolveLiveTiming(request).remainingMs,
      });
    }

    emitStatus({
      stage: "planning",
      active: false,
      trackKey: nextTrackKey,
    });

    const currentLyrics: readonly LyricTimingSpan[] | undefined =
      request.currentLyrics ?? request.current.lyrics;
    const nextLyrics: readonly LyricTimingSpan[] | undefined =
      request.nextLyrics ?? request.next.lyrics;
    const outgoingVocals = fuseVocalActivity({
      analysis: currentAnalysis,
      lyrics: currentLyrics,
    });
    const incomingVocals = fuseVocalActivity({
      analysis: nextAnalysis,
      lyrics: nextLyrics,
    });

    const sameAlbumGapless =
      request.sameAlbumGapless === true ||
      Boolean(
        request.current.albumKey &&
        request.next.albumKey &&
        request.current.albumKey === request.next.albumKey,
      );

    const plan = planMixTransition({
      outgoing: currentAnalysis,
      incoming: nextAnalysis,
      mode: "automix",
      preference: config.crossfadePreference,
      history,
      outgoingVocals,
      incomingVocals,
      sameAlbumGapless,
    });

    const liveBeforeArm = resolveLiveTiming(request);
    const currentPosSec = liveBeforeArm.positionMs / 1_000;
    if (plan.outStartSec < currentPosSec + MIN_ARM_LEAD_SEC) {
      const fallbackMode = plan.form === "gapless" ? "gapless" : "crossfade";
      return armSimpleTransition(op, {
        mode: fallbackMode,
        stage: "fallback",
        reason: `out-start-passed-fallback-${fallbackMode}`,
        nextFilePath: nextLocal.filePath,
        remainingMs: liveBeforeArm.remainingMs,
        currentEndMs: request.current.endMs,
        nextEndMs: request.next.endMs,
        startPositionMs: 0,
        allowFallback: false,
        getLiveRemainingMs: () => resolveLiveTiming(request).remainingMs,
      });
    }

    const nativePlan = toNativeAutoMixPlan(plan);
    const startPositionMs = Math.round(nativePlan.inStartSeconds * 1_000);
    const prepResult = await nativeAudioHost.prepareNext({
      preparedId: op.preparedId,
      source: { kind: "file", path: nextLocal.filePath },
      ...(startPositionMs > 0 ? { startPositionMs } : {}),
    });
    if (isStale(op)) {
      releaseOpLeases(op);
      return {
        status: "cancelled",
        preparedId: null,
        autoMixStatus: cloneStatus(status),
        reason: "cancelled",
      };
    }
    if (prepResult.status !== "accepted" || !prepResult.prepared) {
      releaseOpLeases(op);
      if (pending === op) pending = null;
      const reason = prepResult.status === "accepted" ? "prepare-rejected" : prepResult.reason;
      const nextStatus = emitStatus({
        stage: "idle",
        active: false,
        reason,
        trackKey: null,
      });
      return { status: "error", preparedId: null, autoMixStatus: nextStatus, reason };
    }

    op.armed = true;
    op.plannedForm = plan.form;
    op.plannedTechnique = plan.technique;
    op.plannedScore = plan.score.total;
    op.plannedOutStartSec = nativePlan.outStartSeconds;
    op.plannedInStartSec = nativePlan.inStartSeconds;
    op.plannedDurationSec = nativePlan.durationSeconds;
    op.plannedReason = sanitizeAutoMixText(plan.reason);

    const nextStatus = emitStatus({
      stage: "armed",
      active: false,
      technique: plan.technique,
      form: plan.form,
      reason: op.plannedReason,
      durationSec: nativePlan.durationSeconds,
      score: plan.score.total,
      outStartSec: nativePlan.outStartSeconds,
      inStartSec: nativePlan.inStartSeconds,
      trackKey: nextTrackKey,
    });

    const liveAfterPrep = resolveLiveTiming(request);
    const transitionPromise = nativeAudioHost.transitionToPrepared({
      preparedId: op.preparedId,
      source: { kind: "file", path: nextLocal.filePath },
      remainingMs: liveAfterPrep.remainingMs,
      preference: config.crossfadePreference,
      gapless: plan.form === "gapless",
      automix: nativePlan,
      ...(request.current.endMs !== undefined ? { currentEndMs: request.current.endMs } : {}),
      ...(request.next.endMs !== undefined ? { nextEndMs: request.next.endMs } : {}),
    });

    monitorTransition(op, transitionPromise, {
      nextFilePath: nextLocal.filePath,
      remainingMs: liveAfterPrep.remainingMs,
      currentEndMs: request.current.endMs,
      nextEndMs: request.next.endMs,
      allowFallback: true,
    });

    return {
      status: "armed",
      preparedId: op.preparedId,
      autoMixStatus: nextStatus,
      reason: nextStatus.reason,
    };
  }

  return {
    getConfig: () => ({ ...config }),
    getStatus: () => cloneStatus(status),
    getHistory: () => history.map((entry) => ({ ...entry })),
    updateConfig(patch) {
      config = normalizeAutoMixConfig(config, patch);
      if (config.mode === "off") {
        cancelPending("mode-off");
      } else {
        emitStatus({ mode: config.mode });
      }
      return { ...config };
    },
    syncLookahead,
    cancel: cancelPending,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelPending("disposed");
      unsubscribeNative();
      preloadCache.dispose();
      listeners.clear();
    },
  };
}
