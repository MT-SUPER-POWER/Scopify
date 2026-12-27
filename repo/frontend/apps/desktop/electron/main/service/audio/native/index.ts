import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

import type { NativeAudioHostOptions } from "@/types/service/audio/native";
export type { NativeAudioHostOptions } from "@/types/service/audio/native";

import type {
  NativeAudioAutoMixAnalysisRequest,
  NativeAudioAutoMixAnalysisResult,
  NativeAudioAutoMixFeatures,
  NativeAudioAutoMixForm,
  NativeAudioAutoMixPlan,
  NativeAudioAvailability,
  NativeAudioDevice,
  NativeAudioEvent,
  NativeAudioFailure,
  NativeAudioFftData,
  NativeAudioFilterSweepLeg,
  NativeAudioFilterSweepMode,
  NativeAudioFilterSweepSpec,
  NativeAudioHost,
  NativeAudioLoadRequest,
  NativeAudioMixGlideSpec,
  NativeAudioModulePort,
  NativeAudioOperationResult,
  NativeAudioPcmExportResult,
  NativeAudioPhase,
  NativeAudioPlayerPort,
  NativeAudioPrepareNextRequest,
  NativeAudioPrepareResult,
  NativeAudioReverbTailSpec,
  NativeAudioSnapshot,
  NativeAudioSource,
  NativeAudioStreamInfo,
  NativeAudioTailAnalysisResult,
  NativeAudioTransitionMode,
  NativeAudioTransitionReason,
  NativeAudioTransitionRequest,
  NativeAudioTransitionResult,
} from "@/types/nativeAudio";

export type {
  NativeAudioAutoMixAnalysisRequest,
  NativeAudioAutoMixAnalysisResult,
  NativeAudioAutoMixEnvelope,
  NativeAudioAutoMixFeatures,
  NativeAudioAutoMixForm,
  NativeAudioAutoMixPlan,
  NativeAudioAvailability,
  NativeAudioDevice,
  NativeAudioEvent,
  NativeAudioFailure,
  NativeAudioFailureKind,
  NativeAudioFftData,
  NativeAudioFilterSweepLeg,
  NativeAudioFilterSweepMode,
  NativeAudioFilterSweepSpec,
  NativeAudioHost,
  NativeAudioLoadRequest,
  NativeAudioMixGlideSpec,
  NativeAudioOperationResult,
  NativeAudioPhase,
  NativeAudioPrepareNextRequest,
  NativeAudioPrepareResult,
  NativeAudioReverbTailSpec,
  NativeAudioSnapshot,
  NativeAudioSource,
  NativeAudioStreamInfo,
  NativeAudioTailAnalysisResult,
  NativeAudioTransitionMode,
  NativeAudioTransitionPreference,
  NativeAudioTransitionReason,
  NativeAudioTransitionRequest,
  NativeAudioTransitionResult,
} from "@/types/nativeAudio";

const VOLUME_SCALE = 100;
const EQ_BAND_COUNT = 10;
const EQ_MIN_DB = -15;
const EQ_MAX_DB = 15;
const PREAMP_MIN_DB = -12;
const PREAMP_MAX_DB = 12;
const DEVICE_CHANGE_DEBOUNCE_MS = 200;
const DEVICE_REINIT_DELAY_MS = 300;

const INITIAL_SNAPSHOT: NativeAudioSnapshot = {
  durationMs: 0,
  error: null,
  generation: 0,
  loadId: null,
  phase: "idle",
  playbackRate: 1,
  positionMs: 0,
  volume: VOLUME_SCALE,
};

/**
 * Owns the single optional Rust FFmpeg/CPAL/WASAPI `AudioPlayer` inside Electron Main.
 *
 * Units exposed by this host always match Scopify's playback contract:
 * - time values (`positionMs`, `durationMs`, `startPositionMs`) are milliseconds
 * - `volume` is on the 0..100 scale
 * - source URLs and absolute local paths never leave Main in snapshots or events
 */
export function createNativeAudioHost(options: NativeAudioHostOptions): NativeAudioHost {
  let availability: NativeAudioAvailability | null = null;
  let disposed = false;
  let nativeModule: NativeAudioModulePort | null = null;
  let player: NativeAudioPlayerPort | null = null;
  let activeGeneration = 0;
  let requestRevision = 0;
  let inFlightLoadRevision: number | null = null;
  let preparedId: string | null = null;
  let activeTransitionPreparedId: string | null = null;
  let activeTransitionStartGeneration: number | null = null;
  let activeTransitionAnnounced = false;
  let activeTransitionMode: NativeAudioTransitionMode | undefined;
  let snapshot: NativeAudioSnapshot = { ...INITIAL_SNAPSHOT };
  const listeners = new Set<(event: NativeAudioEvent) => void>();
  const fftListeners = new Set<(data: NativeAudioFftData) => void>();
  const fftConsumers = new Set<string>();
  let fftActive = false;
  let selectedOutputDeviceId: string | null = null;
  let lastDefaultDeviceId: string | null | undefined = undefined;
  let outputBroken = false;
  let deviceDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let reinitRetryTimer: ReturnType<typeof setTimeout> | null = null;
  let reinitInFlight: Promise<void> | null = null;
  let pendingDeviceReinit = false;
  let pendingDefaultChanged = false;

  function cancelPendingDeviceReinit() {
    if (deviceDebounceTimer !== null) {
      clearTimeout(deviceDebounceTimer);
      deviceDebounceTimer = null;
    }
    if (reinitRetryTimer !== null) {
      clearTimeout(reinitRetryTimer);
      reinitRetryTimer = null;
    }
    pendingDeviceReinit = false;
    pendingDefaultChanged = false;
  }

  function isFollowingSystemDefault(activePlayer: NativeAudioPlayerPort): boolean {
    if (selectedOutputDeviceId !== null) return false;
    const selectedFromNative = safeReadSelectedDeviceName(activePlayer);
    return selectedFromNative === null || selectedFromNative === "default";
  }

  function hasActivePlaybackSession(): boolean {
    return (
      snapshot.loadId !== null &&
      snapshot.phase !== "idle" &&
      snapshot.phase !== "stopped" &&
      snapshot.phase !== "ended"
    );
  }

  function runAutoReinit(activePlayer: NativeAudioPlayerPort, attempt: number) {
    const startedDefaultId = safeReadDefaultDeviceId(activePlayer);
    reinitInFlight = activePlayer
      .reinitOutput()
      .then(() => {
        if (disposed || player !== activePlayer) return;
        outputBroken = false;
        snapshot = readPlayerSnapshot(activePlayer, snapshot);
        notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
        notify({ type: "device-change", defaultChanged: true });
      })
      .catch(() => {
        if (disposed || player !== activePlayer) return;
        if (attempt === 0) {
          reinitRetryTimer = setTimeout(() => {
            reinitRetryTimer = null;
            pendingDeviceReinit = false;
            if (!disposed && player === activePlayer) {
              runAutoReinit(activePlayer, attempt + 1);
            }
          }, DEVICE_REINIT_DELAY_MS);
          return;
        }
        outputBroken = true;
      })
      .finally(() => {
        reinitInFlight = null;
        if (disposed || player !== activePlayer || reinitRetryTimer !== null) return;
        const shouldFollowUp = pendingDeviceReinit;
        pendingDeviceReinit = false;
        if (!shouldFollowUp) return;
        const currentDefaultId = safeReadDefaultDeviceId(activePlayer);
        if (
          isFollowingSystemDefault(activePlayer) &&
          (outputBroken || currentDefaultId !== startedDefaultId)
        ) {
          requestAutoReinit(activePlayer);
        }
      });
  }

  function requestAutoReinit(activePlayer: NativeAudioPlayerPort) {
    if (disposed || player !== activePlayer) return;
    if (reinitInFlight !== null || reinitRetryTimer !== null) {
      pendingDeviceReinit = true;
      return;
    }
    reinitRetryTimer = setTimeout(() => {
      reinitRetryTimer = null;
      if (!disposed && player === activePlayer) {
        runAutoReinit(activePlayer, 0);
      }
    }, DEVICE_REINIT_DELAY_MS);
  }

  function handleDebouncedDeviceChange(
    activePlayer: NativeAudioPlayerPort,
    defaultChanged: boolean,
  ) {
    if (disposed || player !== activePlayer) return;
    const hasDefaultIdApi = typeof activePlayer.getDefaultDeviceId === "function";
    const currentDefaultId = safeReadDefaultDeviceId(activePlayer);
    const defaultSwitched = hasDefaultIdApi
      ? lastDefaultDeviceId !== undefined && lastDefaultDeviceId !== currentDefaultId
      : defaultChanged;
    if (hasDefaultIdApi) {
      lastDefaultDeviceId = currentDefaultId;
    }

    if (!isFollowingSystemDefault(activePlayer)) return;
    if (!hasActivePlaybackSession() && !outputBroken) return;

    const deviceAvailable = !hasDefaultIdApi || currentDefaultId !== null;
    if ((defaultSwitched || outputBroken) && deviceAvailable) {
      requestAutoReinit(activePlayer);
    }
  }

  function scheduleDeviceChangeReinit(
    activePlayer: NativeAudioPlayerPort,
    defaultChanged: boolean,
  ) {
    pendingDefaultChanged ||= defaultChanged;
    if (deviceDebounceTimer !== null) clearTimeout(deviceDebounceTimer);
    deviceDebounceTimer = setTimeout(() => {
      deviceDebounceTimer = null;
      const mergedDefaultChanged = pendingDefaultChanged;
      pendingDefaultChanged = false;
      handleDebouncedDeviceChange(activePlayer, mergedDefaultChanged);
    }, DEVICE_CHANGE_DEBOUNCE_MS);
  }

  function syncFftDemand(target: NativeAudioPlayerPort | null = player) {
    const nextActive = fftConsumers.size > 0;
    if (!target || nextActive === fftActive) return;
    try {
      target.setFftEnabled(nextActive);
      fftActive = nextActive;
    } catch {
      // Leave fftActive unchanged so the next demand update retries.
    }
  }

  function getAvailability(): NativeAudioAvailability {
    if (disposed) {
      return {
        available: false,
        diagnostic: "The native audio host has been disposed.",
        reason: "disposed",
      };
    }
    if (availability) return { ...availability };

    const loaded = options.loader.loadAudioEngine();
    if (!loaded.available) {
      availability = {
        available: false,
        diagnostic: loaded.diagnostic,
        reason: loaded.reason,
      };
      return { ...availability };
    }

    const module = asNativeAudioModule(loaded.module);
    if (!module) {
      availability = {
        available: false,
        diagnostic:
          "The loaded native audio module does not expose AudioPlayer (the binary may be outdated). Run `pnpm --filter @scopify/desktop run audio:build`.",
        reason: "invalid-native-module",
      };
      return { ...availability };
    }

    try {
      if (options.logDir && typeof module.initLogger === "function") {
        module.initLogger(options.logDir, Boolean(options.isDev));
      }
      const candidate = new module.AudioPlayer();
      if (options.coverCacheDir) {
        candidate.setCoverCacheDir(options.coverCacheDir);
      }
      candidate.onEvent(handleNativeEvent);
      if (candidate.supportsDeviceWatcher?.() && typeof candidate.onDeviceChange === "function") {
        candidate.onDeviceChange((defaultChanged) => {
          if (disposed) return;
          const isDefaultChange = Boolean(defaultChanged);
          notify({ type: "device-change", defaultChanged: isDefaultChange });
          scheduleDeviceChangeReinit(candidate, isDefaultChange);
        });
      }
      player = candidate;
      nativeModule = module;
      lastDefaultDeviceId = safeReadDefaultDeviceId(candidate);
      outputBroken = false;
      fftActive = false;
      syncFftDemand(candidate);
      activeGeneration = safeGeneration(candidate);
      snapshot = readPlayerSnapshot(candidate, snapshot);
      availability = { available: true, modulePath: loaded.modulePath };
    } catch (error) {
      availability = {
        available: false,
        diagnostic: `The native audio player could not be created: ${describeError(error)}`,
        reason: "invalid-native-module",
      };
    }

    return { ...availability };
  }

  function requirePlayer():
    | { ok: true; player: NativeAudioPlayerPort }
    | { ok: false; result: { diagnostic: string; reason: string; status: "unavailable" } } {
    const status = getAvailability();
    if (!status.available || !player) {
      return {
        ok: false,
        result: {
          diagnostic: status.available ? "Native audio player is unavailable." : status.diagnostic,
          reason: status.available ? "player-unavailable" : status.reason,
          status: "unavailable",
        },
      };
    }
    return { ok: true, player };
  }

  async function resolveLoadSource(request: NativeAudioLoadRequest): Promise<string | null> {
    const { source } = request;
    if (source.kind === "file") {
      if (!source.path || source.path.includes("\0") || !isAbsolute(source.path)) return null;
      return source.path;
    }
    const rawUrl = source.url.trim();
    if (!rawUrl || rawUrl.includes("\0")) return null;
    if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
      return rawUrl;
    }
    if (rawUrl.startsWith("file://")) {
      try {
        return fileURLToPath(rawUrl);
      } catch {
        return null;
      }
    }
    if (rawUrl.startsWith("scopify-cache://")) {
      if (!options.resolveSourcePath) return null;
      return options.resolveSourcePath(rawUrl);
    }
    return null;
  }

  async function load(request: NativeAudioLoadRequest): Promise<NativeAudioOperationResult> {
    if (!request.loadId || !request.loadId.trim()) {
      return rejected("invalid-load-id", "A non-empty loadId is required.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;

    const resolvedSource = await resolveLoadSource(request);
    if (!resolvedSource) {
      return rejected(
        "unsupported-source",
        "The audio source cannot be opened by the native engine.",
      );
    }

    const revision = ++requestRevision;
    inFlightLoadRevision = revision;
    cancelPendingDeviceReinit();
    preparedId = null;
    activeTransitionPreparedId = null;
    activeTransitionStartGeneration = null;
    const autoPlay = Boolean(request.autoPlay);
    const startPositionSec =
      typeof request.startPositionMs === "number" &&
      Number.isFinite(request.startPositionMs) &&
      request.startPositionMs > 0
        ? request.startPositionMs / 1_000
        : null;

    snapshot = {
      ...snapshot,
      durationMs: 0,
      error: null,
      loadId: request.loadId,
      phase: "loading",
      positionMs: startPositionSec !== null ? startPositionSec * 1_000 : 0,
    };
    notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });

    try {
      const metadata = await active.player.load(resolvedSource, autoPlay, null, startPositionSec);
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during load.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      if (revision !== requestRevision) {
        return accepted();
      }
      const nextGeneration = safeGeneration(active.player);
      activeGeneration = Math.max(activeGeneration, nextGeneration);
      outputBroken = false;
      const durationMs = parseMetadataDurationMs(metadata);
      snapshot = {
        ...readPlayerSnapshot(active.player, snapshot),
        durationMs: durationMs > 0 ? durationMs : snapshot.durationMs,
        error: null,
        generation: activeGeneration,
        loadId: request.loadId,
        phase: autoPlay ? "playing" : "paused",
      };
      notify({ type: "loaded", snapshot: cloneSnapshot(snapshot) });
      notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
      return accepted();
    } catch (error) {
      if (revision !== requestRevision || disposed) {
        return accepted();
      }
      const failure = toFailure("source", error, true);
      snapshot = {
        ...snapshot,
        error: failure,
        phase: "error",
      };
      notify({ type: "source-error", snapshot: cloneSnapshot(snapshot) });
      return rejected("load-failed", failure.message);
    } finally {
      if (inFlightLoadRevision === revision) {
        inFlightLoadRevision = null;
      }
    }
  }

  async function play(): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    const revision = requestRevision;
    try {
      await active.player.play();
      if (disposed || revision !== requestRevision) return accepted();
      snapshot = { ...readPlayerSnapshot(active.player, snapshot), error: null, phase: "playing" };
      notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
      return accepted();
    } catch (error) {
      if (disposed || revision !== requestRevision) return accepted();
      return rejected("play-failed", describeError(error));
    }
  }

  async function pause(): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.pause();
      snapshot = { ...readPlayerSnapshot(active.player, snapshot), phase: "paused" };
      notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
      return accepted();
    } catch (error) {
      return rejected("pause-failed", describeError(error));
    }
  }

  async function stop(): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    requestRevision += 1;
    inFlightLoadRevision = null;
    cancelPendingDeviceReinit();
    outputBroken = false;
    preparedId = null;
    activeTransitionPreparedId = null;
    activeTransitionStartGeneration = null;
    activeTransitionAnnounced = false;
    activeTransitionMode = undefined;
    try {
      active.player.stop();
      activeGeneration = Math.max(activeGeneration, safeGeneration(active.player));
      snapshot = {
        ...snapshot,
        durationMs: 0,
        error: null,
        generation: activeGeneration,
        loadId: null,
        phase: "stopped",
        positionMs: 0,
      };
      notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
      return accepted();
    } catch (error) {
      return rejected("stop-failed", describeError(error));
    }
  }

  async function seek(positionMs: number): Promise<NativeAudioOperationResult> {
    if (!Number.isFinite(positionMs) || positionMs < 0) {
      return rejected("invalid-position", "Seek position must be a finite non-negative number.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    const revision = requestRevision;
    try {
      await active.player.seek(positionMs / 1_000);
      if (disposed || revision !== requestRevision) return accepted();
      activeGeneration = Math.max(activeGeneration, safeGeneration(active.player));
      snapshot = {
        ...readPlayerSnapshot(active.player, snapshot),
        positionMs,
      };
      notify({ type: "position", snapshot: cloneSnapshot(snapshot) });
      return accepted();
    } catch (error) {
      if (disposed || revision !== requestRevision) return accepted();
      return rejected("seek-failed", describeError(error));
    }
  }

  async function setVolume(volume: number): Promise<NativeAudioOperationResult> {
    if (!Number.isFinite(volume)) {
      return rejected("invalid-volume", "Volume must be finite.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    const clamped = Math.max(0, Math.min(VOLUME_SCALE, volume));
    try {
      active.player.setVolume(clamped / VOLUME_SCALE);
      snapshot = { ...snapshot, volume: clamped };
      return accepted();
    } catch (error) {
      return rejected("volume-failed", describeError(error));
    }
  }

  async function setSpeed(speed: number): Promise<NativeAudioOperationResult> {
    if (!Number.isFinite(speed) || speed <= 0) {
      return rejected("invalid-speed", "Playback speed must be positive and finite.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    const clamped = Math.max(0.5, Math.min(2, speed));
    try {
      active.player.setSpeed(clamped);
      snapshot = { ...snapshot, playbackRate: clamped };
      return accepted();
    } catch (error) {
      return rejected("speed-failed", describeError(error));
    }
  }

  async function setPitch(semitones: number): Promise<NativeAudioOperationResult> {
    if (!Number.isFinite(semitones)) {
      return rejected("invalid-pitch", "Pitch shift must be finite.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.setPitch(Math.max(-12, Math.min(12, Math.round(semitones))));
      return accepted();
    } catch (error) {
      return rejected("pitch-failed", describeError(error));
    }
  }

  async function setPitchSync(sync: boolean): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.setPitchSync(Boolean(sync));
      return accepted();
    } catch (error) {
      return rejected("pitch-sync-failed", describeError(error));
    }
  }

  async function setFadeDuration(durationMs: number): Promise<NativeAudioOperationResult> {
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      return rejected("invalid-fade", "Fade duration must be non-negative.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.setFadeDuration(Math.round(durationMs));
      return accepted();
    } catch (error) {
      return rejected("fade-failed", describeError(error));
    }
  }

  async function setNormalizationEnabled(enabled: boolean): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.setNormalizationEnabled(Boolean(enabled));
      return accepted();
    } catch (error) {
      return rejected("normalization-failed", describeError(error));
    }
  }

  async function setEqualizerEnabled(enabled: boolean): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.setEqualizerEnabled(Boolean(enabled));
      return accepted();
    } catch (error) {
      return rejected("eq-failed", describeError(error));
    }
  }

  async function setEqualizerBands(gainsDb: number[]): Promise<NativeAudioOperationResult> {
    if (!Array.isArray(gainsDb) || gainsDb.length !== EQ_BAND_COUNT) {
      return rejected("invalid-eq-bands", `Equalizer expects exactly ${EQ_BAND_COUNT} bands.`);
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    const clamped = gainsDb.map((value) =>
      Number.isFinite(value) ? Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, value)) : 0,
    );
    try {
      active.player.setEqualizerBands(clamped);
      return accepted();
    } catch (error) {
      return rejected("eq-bands-failed", describeError(error));
    }
  }

  async function setPreampGain(preampDb: number): Promise<NativeAudioOperationResult> {
    if (!Number.isFinite(preampDb)) {
      return rejected("invalid-preamp", "Preamp gain must be finite.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      active.player.setPreampGain(Math.max(PREAMP_MIN_DB, Math.min(PREAMP_MAX_DB, preampDb)));
      return accepted();
    } catch (error) {
      return rejected("preamp-failed", describeError(error));
    }
  }

  function setFftDemand(consumer: string, active: boolean): void {
    if (disposed || !consumer) return;
    if (active) fftConsumers.add(consumer);
    else fftConsumers.delete(consumer);
    syncFftDemand();
  }

  async function setFftEnabled(enabled: boolean): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      setFftDemand("renderer", Boolean(enabled));
      return accepted();
    } catch (error) {
      return rejected("fft-failed", describeError(error));
    }
  }

  function getOutputDevices(): NativeAudioDevice[] {
    const active = requirePlayer();
    if (!active.ok) return [];
    try {
      return parseDevices(active.player.getOutputDevices());
    } catch {
      return [];
    }
  }

  async function setOutputDevice(deviceId: string | null): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    cancelPendingDeviceReinit();
    try {
      const normalized = deviceId && deviceId !== "default" ? deviceId : null;
      await active.player.setOutputDevice(normalized);
      selectedOutputDeviceId = normalized;
      outputBroken = false;
      return accepted();
    } catch (error) {
      return rejected("output-device-failed", describeError(error));
    }
  }

  async function setExclusiveMode(enabled: boolean): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      await active.player.setExclusiveMode(Boolean(enabled));
      return accepted();
    } catch (error) {
      return rejected("exclusive-mode-failed", describeError(error));
    }
  }

  async function reinitOutput(): Promise<NativeAudioOperationResult> {
    const active = requirePlayer();
    if (!active.ok) return active.result;
    try {
      await active.player.reinitOutput();
      snapshot = readPlayerSnapshot(active.player, snapshot);
      notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
      return accepted();
    } catch (error) {
      return rejected("reinit-failed", describeError(error));
    }
  }

  async function resolveLocalOnlySource(
    request: Pick<NativeAudioPrepareNextRequest, "preparedId" | "source">,
  ): Promise<string | null> {
    const resolved = await resolveLoadSource({
      loadId: request.preparedId,
      source: request.source,
    });
    if (!resolved) return null;
    if (resolved.startsWith("http://") || resolved.startsWith("https://")) return null;
    return resolved;
  }

  async function prepareNext(
    request: NativeAudioPrepareNextRequest,
  ): Promise<NativeAudioPrepareResult> {
    const nextId = request.preparedId?.trim();
    if (!nextId) {
      return rejected("invalid-prepared-id", "A non-empty preparedId is required.");
    }
    if (
      request.startPositionMs !== undefined &&
      (!Number.isFinite(request.startPositionMs) || request.startPositionMs < 0)
    ) {
      return rejected("invalid-position", "Start position must be a finite non-negative number.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    if (typeof active.player.prepareNext !== "function") {
      return {
        diagnostic: "The loaded native audio module does not support prepareNext.",
        reason: "transition-unsupported",
        status: "unavailable",
      };
    }

    const resolvedSource = await resolveLocalOnlySource({
      preparedId: nextId,
      source: request.source,
    });
    if (!resolvedSource) {
      return rejected(
        "unsupported-source",
        "Preload transitions require a local or cached audio file.",
      );
    }

    const startPositionSec =
      typeof request.startPositionMs === "number" && request.startPositionMs > 0
        ? request.startPositionMs / 1_000
        : null;
    preparedId = nextId;
    try {
      const prepared = await active.player.prepareNext(
        nextId,
        resolvedSource,
        startPositionSec,
        null,
      );
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during prepareNext.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      if (!prepared && preparedId === nextId) {
        preparedId = null;
      }
      return { status: "accepted", prepared: Boolean(prepared), preparedId: nextId };
    } catch (error) {
      if (preparedId === nextId) preparedId = null;
      return rejected("prepare-failed", sanitizeDiagnostic(describeError(error), resolvedSource));
    }
  }

  async function cancelPrepared(id: string): Promise<NativeAudioOperationResult> {
    const targetId = id?.trim();
    if (!targetId) {
      return rejected("invalid-prepared-id", "A non-empty preparedId is required.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    if (preparedId === targetId) preparedId = null;
    if (activeTransitionPreparedId === targetId) {
      activeTransitionPreparedId = null;
      activeTransitionStartGeneration = null;
      activeTransitionAnnounced = false;
      activeTransitionMode = undefined;
    }
    try {
      active.player.cancelPrepared?.(targetId);
      return accepted();
    } catch (error) {
      return rejected("cancel-prepared-failed", sanitizeDiagnostic(describeError(error)));
    }
  }

  async function transitionToPrepared(
    request: NativeAudioTransitionRequest,
  ): Promise<NativeAudioTransitionResult> {
    const targetId = request.preparedId?.trim();
    if (!targetId) {
      return rejected("invalid-prepared-id", "A non-empty preparedId is required.");
    }
    if (!Number.isFinite(request.remainingMs) || request.remainingMs < 0) {
      return rejected("invalid-remaining", "Remaining duration must be finite and non-negative.");
    }
    if (!parseTransitionPreference(request.preference)) {
      return rejected("invalid-preference", "Unsupported transition preference.");
    }
    const sanitizedPlan = request.automix ? sanitizeAutoMixPlan(request.automix) : null;
    if (request.automix && !sanitizedPlan) {
      return rejected("invalid-automix-plan", "AutoMix plan violates native engine bounds.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    if (typeof active.player.transitionToPrepared !== "function") {
      return {
        diagnostic: "The loaded native audio module does not support transitionToPrepared.",
        reason: "transition-unsupported",
        status: "unavailable",
      };
    }

    const resolvedSource = await resolveLocalOnlySource({
      preparedId: targetId,
      source: request.source,
    });
    if (!resolvedSource) {
      return rejected("unsupported-source", "Transitions require a local or cached audio file.");
    }

    const nextEndSec =
      typeof request.nextEndMs === "number" && Number.isFinite(request.nextEndMs)
        ? request.nextEndMs / 1_000
        : null;
    const currentEndSec =
      typeof request.currentEndMs === "number" && Number.isFinite(request.currentEndMs)
        ? request.currentEndMs / 1_000
        : null;

    const inferredMode: NativeAudioTransitionMode = request.automix
      ? "automix"
      : request.gapless
        ? "gapless"
        : "crossfade";
    activeTransitionPreparedId = targetId;
    activeTransitionStartGeneration = Math.max(activeGeneration, safeGeneration(active.player));
    activeTransitionAnnounced = false;
    activeTransitionMode = inferredMode;
    try {
      const metadata = await active.player.transitionToPrepared(
        targetId,
        resolvedSource,
        request.remainingMs / 1_000,
        request.preference,
        nextEndSec,
        currentEndSec,
        sanitizedPlan,
        request.gapless ?? false,
      );
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during transition.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      const wasAnnounced = activeTransitionAnnounced;
      const resolvedMode = activeTransitionMode ?? inferredMode;
      if (activeTransitionPreparedId === targetId) {
        activeTransitionPreparedId = null;
        activeTransitionStartGeneration = null;
        activeTransitionAnnounced = false;
        activeTransitionMode = undefined;
      }
      if (metadata === null || metadata === undefined) {
        if (wasAnnounced) {
          notify({
            active: false,
            completed: false,
            ...(resolvedMode ? { mode: resolvedMode } : {}),
            preparedId: targetId,
            snapshot: cloneSnapshot(snapshot),
            type: "transition-changed",
          });
        }
        return {
          completed: false,
          durationMs: 0,
          preparedPositionMs: null,
          snapshot: cloneSnapshot(snapshot),
          status: "accepted",
        };
      }
      if (preparedId === targetId) preparedId = null;
      activeGeneration = Math.max(activeGeneration, safeGeneration(active.player));
      const durationMs = parseMetadataDurationMs(metadata);
      const preparedPositionMs = parseMetadataPreparedPositionMs(metadata);
      snapshot = {
        ...readPlayerSnapshot(active.player, snapshot),
        durationMs: durationMs > 0 ? durationMs : snapshot.durationMs,
        error: null,
        generation: activeGeneration,
        phase: "playing",
      };
      notify({
        active: false,
        completed: true,
        ...(resolvedMode ? { mode: resolvedMode } : {}),
        preparedId: targetId,
        snapshot: cloneSnapshot(snapshot),
        type: "transition-changed",
      });
      return {
        completed: true,
        durationMs,
        preparedPositionMs,
        snapshot: cloneSnapshot(snapshot),
        status: "accepted",
      };
    } catch (error) {
      const wasAnnounced = activeTransitionAnnounced;
      const resolvedMode = activeTransitionMode ?? inferredMode;
      if (activeTransitionPreparedId === targetId) {
        activeTransitionPreparedId = null;
        activeTransitionStartGeneration = null;
        activeTransitionAnnounced = false;
        activeTransitionMode = undefined;
      }
      if (preparedId === targetId) preparedId = null;
      if (wasAnnounced && !disposed) {
        notify({
          active: false,
          completed: false,
          ...(resolvedMode ? { mode: resolvedMode } : {}),
          preparedId: targetId,
          snapshot: cloneSnapshot(snapshot),
          type: "transition-changed",
        });
      }
      return rejected(
        "transition-failed",
        sanitizeDiagnostic(describeError(error), resolvedSource),
      );
    }
  }

  async function analyzeAutoMix(
    request: NativeAudioAutoMixAnalysisRequest,
  ): Promise<NativeAudioAutoMixAnalysisResult> {
    if (!Number.isFinite(request.startSeconds) || request.startSeconds < 0) {
      return rejected("invalid-range", "Analysis startSeconds must be finite and non-negative.");
    }
    if (
      request.endSeconds !== undefined &&
      (!Number.isFinite(request.endSeconds) || request.endSeconds <= request.startSeconds)
    ) {
      return rejected("invalid-range", "Analysis endSeconds must exceed startSeconds.");
    }
    const status = getAvailability();
    if (!status.available || !nativeModule) {
      return {
        diagnostic: status.available ? "Native audio module is unavailable." : status.diagnostic,
        reason: status.available ? "module-unavailable" : status.reason,
        status: "unavailable",
      };
    }
    if (typeof nativeModule.analyzeAutoMix !== "function") {
      return {
        diagnostic: "The loaded native audio module does not support analyzeAutoMix.",
        reason: "automix-analysis-unsupported",
        status: "unavailable",
      };
    }
    const resolvedSource = await resolveLocalOnlySource({
      preparedId: "automix-analysis",
      source: request.source,
    });
    if (!resolvedSource) {
      return rejected(
        "unsupported-source",
        "AutoMix analysis requires a local or cached audio file.",
      );
    }
    try {
      const rawFeatures = await nativeModule.analyzeAutoMix(
        resolvedSource,
        request.startSeconds,
        request.endSeconds ?? null,
        Boolean(request.tail),
      );
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during analyzeAutoMix.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      const features = parseAutoMixFeatures(rawFeatures);
      if (!features) {
        return rejected(
          "invalid-analysis-output",
          "Native audio engine returned malformed AutoMix features.",
        );
      }
      return { status: "accepted", features };
    } catch (error) {
      return rejected(
        "analyze-automix-failed",
        sanitizeDiagnostic(describeError(error), resolvedSource),
      );
    }
  }

  async function exportMonoPcm(
    source: NativeAudioSource,
    targetSampleRate: number,
    maxSeconds: number,
    targetPath: string,
  ): Promise<NativeAudioPcmExportResult> {
    if (
      !Number.isFinite(targetSampleRate) ||
      targetSampleRate < 8_000 ||
      targetSampleRate > 48_000
    ) {
      return rejected(
        "invalid-sample-rate",
        "targetSampleRate must be finite and within [8000, 48000].",
      );
    }
    if (!Number.isFinite(maxSeconds) || maxSeconds <= 0) {
      return rejected("invalid-duration", "maxSeconds must be finite and positive.");
    }
    if (!targetPath || targetPath.includes("\0") || !isAbsolute(targetPath)) {
      return rejected("invalid-target-path", "targetPath must be an absolute filesystem path.");
    }
    const status = getAvailability();
    if (!status.available || !nativeModule) {
      return {
        diagnostic: status.available ? "Native audio module is unavailable." : status.diagnostic,
        reason: status.available ? "module-unavailable" : status.reason,
        status: "unavailable",
      };
    }
    if (typeof nativeModule.exportMonoPcm !== "function") {
      return {
        diagnostic: "The loaded native audio module does not support exportMonoPcm.",
        reason: "export-mono-pcm-unsupported",
        status: "unavailable",
      };
    }
    const resolvedSource = await resolveLocalOnlySource({
      preparedId: "export-mono-pcm",
      source,
    });
    if (!resolvedSource) {
      return rejected("unsupported-source", "PCM export requires a local or cached audio file.");
    }
    try {
      const count = await nativeModule.exportMonoPcm(
        resolvedSource,
        Math.round(targetSampleRate),
        maxSeconds,
        targetPath,
      );
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during exportMonoPcm.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      return { status: "accepted", sampleCount: Number.isFinite(count) && count >= 0 ? count : 0 };
    } catch (error) {
      return rejected(
        "export-mono-pcm-failed",
        sanitizeDiagnostic(describeError(error), resolvedSource),
      );
    }
  }

  async function exportAutoMixWindow(
    source: NativeAudioSource,
    startSeconds: number,
    endSeconds: number | null | undefined,
    tail: boolean,
    targetPath: string,
  ): Promise<NativeAudioPcmExportResult> {
    if (!Number.isFinite(startSeconds) || startSeconds < 0) {
      return rejected("invalid-range", "startSeconds must be finite and non-negative.");
    }
    if (
      endSeconds !== undefined &&
      endSeconds !== null &&
      (!Number.isFinite(endSeconds) || endSeconds <= startSeconds)
    ) {
      return rejected("invalid-range", "endSeconds must exceed startSeconds.");
    }
    if (!targetPath || targetPath.includes("\0") || !isAbsolute(targetPath)) {
      return rejected("invalid-target-path", "targetPath must be an absolute filesystem path.");
    }
    const status = getAvailability();
    if (!status.available || !nativeModule) {
      return {
        diagnostic: status.available ? "Native audio module is unavailable." : status.diagnostic,
        reason: status.available ? "module-unavailable" : status.reason,
        status: "unavailable",
      };
    }
    if (typeof nativeModule.exportAutoMixWindow !== "function") {
      return {
        diagnostic: "The loaded native audio module does not support exportAutoMixWindow.",
        reason: "export-window-unsupported",
        status: "unavailable",
      };
    }
    const resolvedSource = await resolveLocalOnlySource({
      preparedId: "export-automix-window",
      source,
    });
    if (!resolvedSource) {
      return rejected("unsupported-source", "PCM export requires a local or cached audio file.");
    }
    try {
      const frames = await nativeModule.exportAutoMixWindow(
        resolvedSource,
        startSeconds,
        endSeconds ?? null,
        Boolean(tail),
        targetPath,
      );
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during exportAutoMixWindow.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      return {
        status: "accepted",
        sampleCount: Number.isFinite(frames) && frames >= 0 ? frames : 0,
      };
    } catch (error) {
      return rejected(
        "export-automix-window-failed",
        sanitizeDiagnostic(describeError(error), resolvedSource),
      );
    }
  }

  async function analyzeTail(
    startMs: number,
    endMs: number,
  ): Promise<NativeAudioTailAnalysisResult> {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs <= startMs) {
      return rejected("invalid-range", "Tail analysis range must satisfy 0 <= startMs < endMs.");
    }
    const active = requirePlayer();
    if (!active.ok) return active.result;
    if (typeof active.player.analyzeTail !== "function") {
      return {
        diagnostic: "The loaded native audio module does not support analyzeTail.",
        reason: "transition-unsupported",
        status: "unavailable",
      };
    }
    try {
      const tailEndSeconds = await active.player.analyzeTail(startMs / 1_000, endMs / 1_000);
      if (disposed) {
        return {
          diagnostic: "The native audio host was disposed during analyzeTail.",
          reason: "disposed",
          status: "unavailable",
        };
      }
      return {
        status: "accepted",
        tailEndMs:
          typeof tailEndSeconds === "number" && Number.isFinite(tailEndSeconds)
            ? tailEndSeconds * 1_000
            : null,
      };
    } catch (error) {
      return rejected("analyze-tail-failed", sanitizeDiagnostic(describeError(error)));
    }
  }

  function getStreamInfo(): NativeAudioStreamInfo | null {
    const active = requirePlayer();
    if (!active.ok) return null;
    try {
      return parseStreamInfo(active.player.getStreamInfo());
    } catch {
      return null;
    }
  }

  function handleNativeEvent(raw: unknown) {
    if (disposed || !isRecord(raw) || typeof raw.type !== "string") return;

    if (raw.type === "fftData") {
      if (fftListeners.size === 0) return;
      const data = parseFftData(raw.fftData);
      if (!data) return;
      for (const listener of fftListeners) listener(data);
      return;
    }

    const generation =
      typeof raw.generation === "number" && Number.isFinite(raw.generation) ? raw.generation : 0;
    if (generation < activeGeneration) return;
    // Rust increments load_token and spawns the next track's position timer before
    // `transitionToPrepared()` resolves in Main. Suppress those post-commit ticks until
    // the authoritative `transition-changed(completed: true)` event is emitted.
    if (
      activeTransitionPreparedId !== null &&
      activeTransitionStartGeneration !== null &&
      generation > activeTransitionStartGeneration &&
      (raw.type === "position" || raw.type === "stateChanged")
    ) {
      return;
    }
    if (generation > activeGeneration) activeGeneration = generation;

    switch (raw.type) {
      case "stateChanged": {
        if (inFlightLoadRevision !== null) return;
        const phase = parsePhase(raw.state);
        if (!phase) return;
        snapshot = {
          ...snapshot,
          error: phase === "error" ? snapshot.error : null,
          generation,
          phase,
        };
        notify({ type: "state-changed", snapshot: cloneSnapshot(snapshot) });
        return;
      }
      case "position": {
        if (inFlightLoadRevision !== null) return;
        const positionMs =
          typeof raw.position === "number" && Number.isFinite(raw.position) && raw.position >= 0
            ? raw.position * 1_000
            : snapshot.positionMs;
        const durationMs =
          typeof raw.duration === "number" && Number.isFinite(raw.duration) && raw.duration >= 0
            ? raw.duration * 1_000
            : snapshot.durationMs;
        snapshot = { ...snapshot, durationMs, generation, positionMs };
        notify({ type: "position", snapshot: cloneSnapshot(snapshot) });
        return;
      }
      case "ended": {
        if (inFlightLoadRevision !== null) return;
        snapshot = {
          ...snapshot,
          generation,
          phase: "ended",
          positionMs: snapshot.durationMs > 0 ? snapshot.durationMs : snapshot.positionMs,
        };
        notify({ type: "ended", snapshot: cloneSnapshot(snapshot) });
        return;
      }
      case "sourceError": {
        const failure: NativeAudioFailure = {
          kind: "source",
          message: typeof raw.reason === "string" ? raw.reason : "Native audio source error.",
          retryable: true,
        };
        snapshot = { ...snapshot, error: failure, generation, phase: "error" };
        notify({ type: "source-error", snapshot: cloneSnapshot(snapshot) });
        return;
      }
      case "outputFailed": {
        const failure: NativeAudioFailure = {
          kind: "output",
          message: typeof raw.reason === "string" ? raw.reason : "Native audio output failed.",
          retryable: true,
        };
        outputBroken = true;
        snapshot = { ...snapshot, error: failure, generation, phase: "error" };
        notify({ type: "output-failed", snapshot: cloneSnapshot(snapshot) });
        return;
      }
      case "outputStalled": {
        outputBroken = true;
        notify({ type: "output-stalled", snapshot: cloneSnapshot(snapshot) });
        if (player && snapshot.phase === "playing" && isFollowingSystemDefault(player)) {
          requestAutoReinit(player);
        }
        return;
      }
      case "outputFallback": {
        const reason = typeof raw.reason === "string" ? raw.reason : "unavailable";
        notify({ type: "output-fallback", reason, snapshot: cloneSnapshot(snapshot) });
        return;
      }
      case "transitionChanged": {
        const active = Boolean(raw.transitionActive);
        const mode = parseTransitionMode(raw.transitionMode);
        const reason = parseTransitionReason(raw.transitionReason);
        const fadeSeconds =
          typeof raw.transitionFadeSeconds === "number" &&
          Number.isFinite(raw.transitionFadeSeconds) &&
          raw.transitionFadeSeconds >= 0
            ? raw.transitionFadeSeconds
            : undefined;
        const eventPreparedId = activeTransitionPreparedId ?? preparedId ?? undefined;
        if (active) {
          activeTransitionAnnounced = true;
          if (mode) activeTransitionMode = mode;
          notify({
            active: true,
            completed: false,
            ...(fadeSeconds !== undefined ? { fadeSeconds } : {}),
            ...(mode ? { mode } : {}),
            ...(eventPreparedId ? { preparedId: eventPreparedId } : {}),
            ...(reason ? { reason } : {}),
            snapshot: cloneSnapshot(snapshot),
            type: "transition-changed",
          });
          return;
        }
        // Rust emits `transitionChanged(active: false)` before `commit_prepared_transition()`
        // swaps the live source, duration, and decoder. Suppress that premature event here;
        // `transitionToPrepared()` emits the authoritative post-commit event once resolved.
        if (activeTransitionPreparedId !== null) {
          return;
        }
        activeTransitionAnnounced = false;
        activeTransitionMode = undefined;
        notify({
          active: false,
          completed: false,
          ...(fadeSeconds !== undefined ? { fadeSeconds } : {}),
          ...(mode ? { mode } : {}),
          ...(eventPreparedId ? { preparedId: eventPreparedId } : {}),
          ...(reason ? { reason } : {}),
          snapshot: cloneSnapshot(snapshot),
          type: "transition-changed",
        });
        return;
      }
      default:
        return;
    }
  }

  function accepted(): NativeAudioOperationResult {
    return { status: "accepted", snapshot: cloneSnapshot(snapshot) };
  }

  function rejected(
    reason: string,
    diagnostic: string,
  ): { diagnostic: string; reason: string; status: "rejected" } {
    return { status: "rejected", reason, diagnostic };
  }

  function notify(event: NativeAudioEvent) {
    for (const listener of listeners) listener(event);
  }

  return {
    async dispose() {
      if (disposed) return;
      disposed = true;
      requestRevision += 1;
      inFlightLoadRevision = null;
      cancelPendingDeviceReinit();
      selectedOutputDeviceId = null;
      lastDefaultDeviceId = undefined;
      outputBroken = false;
      preparedId = null;
      activeTransitionPreparedId = null;
      activeTransitionStartGeneration = null;
      activeTransitionAnnounced = false;
      activeTransitionMode = undefined;
      const active = player;
      player = null;
      nativeModule = null;
      listeners.clear();
      fftListeners.clear();
      fftConsumers.clear();
      fftActive = false;
      try {
        active?.stopDeviceWatcher?.();
      } catch {
        // Ignore teardown failures from OS watchers.
      }
      try {
        active?.stop();
      } catch {
        // Ignore teardown failures if the output device is already gone.
      }
    },
    analyzeAutoMix,
    analyzeTail,
    cancelPrepared,
    exportAutoMixWindow,
    exportMonoPcm,
    getAvailability,
    getOutputDevices,
    getSnapshot() {
      if (player && !disposed) {
        snapshot = readPlayerSnapshot(player, snapshot);
      }
      return cloneSnapshot(snapshot);
    },
    getStreamInfo,
    load,
    pause,
    play,
    prepareNext,
    reinitOutput,
    seek,
    setEqualizerBands,
    setEqualizerEnabled,
    setExclusiveMode,
    setFadeDuration,
    setFftDemand,
    setFftEnabled,
    setNormalizationEnabled,
    setOutputDevice,
    setPitch,
    setPitchSync,
    setPreampGain,
    setSpeed,
    setVolume,
    stop,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    subscribeFft(listener) {
      fftListeners.add(listener);
      return () => {
        fftListeners.delete(listener);
      };
    },
    transitionToPrepared,
  };
}

function asNativeAudioModule(value: unknown): NativeAudioModulePort | null {
  if (!isRecord(value) || typeof value.AudioPlayer !== "function") return null;
  return value as unknown as NativeAudioModulePort;
}

function safeGeneration(player: NativeAudioPlayerPort): number {
  try {
    const value = player.getPlaybackGeneration();
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function safeReadDefaultDeviceId(player: NativeAudioPlayerPort): string | null {
  try {
    if (typeof player.getDefaultDeviceId !== "function") return null;
    const value = player.getDefaultDeviceId();
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function safeReadSelectedDeviceName(player: NativeAudioPlayerPort): string | null {
  try {
    if (typeof player.getSelectedDeviceName !== "function") return null;
    const value = player.getSelectedDeviceName();
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function readPlayerSnapshot(
  player: NativeAudioPlayerPort,
  fallback: NativeAudioSnapshot,
): NativeAudioSnapshot {
  try {
    const raw = player.getStatus();
    if (!isRecord(raw)) return fallback;
    const phase = raw.isFinished === true ? "ended" : (parsePhase(raw.state) ?? fallback.phase);
    const positionMs =
      typeof raw.position === "number" && Number.isFinite(raw.position) && raw.position >= 0
        ? raw.position * 1_000
        : fallback.positionMs;
    const durationMs =
      typeof raw.duration === "number" && Number.isFinite(raw.duration) && raw.duration >= 0
        ? raw.duration * 1_000
        : fallback.durationMs;
    const volume =
      typeof raw.volume === "number" && Number.isFinite(raw.volume)
        ? Math.max(0, Math.min(VOLUME_SCALE, raw.volume * VOLUME_SCALE))
        : fallback.volume;
    const rawSpeed = player.getSpeed();
    const playbackRate =
      typeof rawSpeed === "number" && Number.isFinite(rawSpeed) && rawSpeed > 0
        ? rawSpeed
        : fallback.playbackRate;
    return {
      ...fallback,
      durationMs,
      generation: safeGeneration(player),
      phase,
      playbackRate,
      positionMs,
      volume,
    };
  } catch {
    return fallback;
  }
}

function parseMetadataDurationMs(metadata: unknown): number {
  if (!isRecord(metadata)) return 0;
  const duration = metadata.duration;
  return typeof duration === "number" && Number.isFinite(duration) && duration >= 0
    ? duration * 1_000
    : 0;
}

function parseMetadataPreparedPositionMs(metadata: unknown): number | null {
  if (!isRecord(metadata)) return null;
  const preparedPosition = metadata.preparedPosition;
  return typeof preparedPosition === "number" &&
    Number.isFinite(preparedPosition) &&
    preparedPosition >= 0
    ? preparedPosition * 1_000
    : null;
}

function parseTransitionPreference(value: unknown): boolean {
  return value === "balanced" || value === "conservative" || value === "eager";
}

function parseTransitionMode(value: unknown): NativeAudioTransitionMode | undefined {
  if (value === "gapless" || value === "crossfade" || value === "automix") return value;
  return undefined;
}

function parseTransitionReason(value: unknown): NativeAudioTransitionReason | undefined {
  if (value === "quiet" || value === "planned" || value === "eof" || value === "deadline") {
    return value;
  }
  return undefined;
}

const VALID_AUTOMIX_FORMS = new Set<NativeAudioAutoMixForm>([
  "beat-blend",
  "crossfade",
  "filter-beats",
  "filter-blend",
  "gapless",
  "play-out",
  "reverb-tail",
]);

const SWEEP_MIN_HZ = 20;
const SWEEP_MAX_HZ = 22_050;
const SWEEP_MIN_Q = 0.5;
const SWEEP_MAX_Q = 4.0;
const REVERB_MIN_DECAY_SEC = 0.1;
const REVERB_MAX_DECAY_SEC = 12.0;
const REVERB_MIN_DAMPING = 0.0;
const REVERB_MAX_DAMPING = 0.9;
const REVERB_MIN_SEND_CUTOFF = 0.1;
const REVERB_MAX_SEND_CUTOFF = 1.0;
const GLIDE_MIN_RATE = 0.92;
const GLIDE_MAX_RATE = 1.08;
const GLIDE_MAX_RAMP_BACK_SEC = 12.0;

function isValidFiniteRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function sanitizeFilterSweepLeg(value: unknown): NativeAudioFilterSweepLeg | null {
  if (!isRecord(value)) return null;
  const mode: NativeAudioFilterSweepMode | null =
    value.mode === "hpf" || value.mode === "lpf" ? value.mode : null;
  if (!mode) return null;
  if (
    !isValidFiniteRange(value.startHz, SWEEP_MIN_HZ, SWEEP_MAX_HZ) ||
    !isValidFiniteRange(value.endHz, SWEEP_MIN_HZ, SWEEP_MAX_HZ)
  ) {
    return null;
  }
  if (value.q !== undefined && !isValidFiniteRange(value.q, SWEEP_MIN_Q, SWEEP_MAX_Q)) {
    return null;
  }
  return {
    mode,
    startHz: value.startHz,
    endHz: value.endHz,
    ...(value.q !== undefined ? { q: value.q } : {}),
  };
}

function sanitizeFilterSweepSpec(value: unknown): NativeAudioFilterSweepSpec | null {
  if (!isRecord(value)) return null;
  const result: NativeAudioFilterSweepSpec = {};
  if (value.outgoing !== undefined) {
    const outgoing = sanitizeFilterSweepLeg(value.outgoing);
    if (!outgoing) return null;
    result.outgoing = outgoing;
  }
  if (value.incoming !== undefined) {
    const incoming = sanitizeFilterSweepLeg(value.incoming);
    if (!incoming) return null;
    result.incoming = incoming;
  }
  return result;
}

function sanitizeReverbTailSpec(value: unknown): NativeAudioReverbTailSpec | null {
  if (!isRecord(value)) return null;
  if (
    !isValidFiniteRange(value.decaySeconds, REVERB_MIN_DECAY_SEC, REVERB_MAX_DECAY_SEC) ||
    !isValidFiniteRange(value.damping, REVERB_MIN_DAMPING, REVERB_MAX_DAMPING) ||
    !isValidFiniteRange(value.wetLevel, 0, 1)
  ) {
    return null;
  }
  if (
    value.sendCutoff !== undefined &&
    !isValidFiniteRange(value.sendCutoff, REVERB_MIN_SEND_CUTOFF, REVERB_MAX_SEND_CUTOFF)
  ) {
    return null;
  }
  return {
    decaySeconds: value.decaySeconds,
    damping: value.damping,
    wetLevel: value.wetLevel,
    ...(value.sendCutoff !== undefined ? { sendCutoff: value.sendCutoff } : {}),
  };
}

function sanitizeMixGlideSpec(value: unknown): NativeAudioMixGlideSpec | null {
  if (!isRecord(value)) return null;
  if (
    !isValidFiniteRange(value.outgoingEndRate, GLIDE_MIN_RATE, GLIDE_MAX_RATE) ||
    !isValidFiniteRange(value.incomingStartRate, GLIDE_MIN_RATE, GLIDE_MAX_RATE) ||
    !isValidFiniteRange(value.rampBackSeconds, 0, GLIDE_MAX_RAMP_BACK_SEC)
  ) {
    return null;
  }
  if (
    value.outgoingStartRate !== undefined &&
    !isValidFiniteRange(value.outgoingStartRate, GLIDE_MIN_RATE, GLIDE_MAX_RATE)
  ) {
    return null;
  }
  if (
    value.incomingEndRate !== undefined &&
    !isValidFiniteRange(value.incomingEndRate, GLIDE_MIN_RATE, GLIDE_MAX_RATE)
  ) {
    return null;
  }
  return {
    outgoingEndRate: value.outgoingEndRate,
    incomingStartRate: value.incomingStartRate,
    rampBackSeconds: value.rampBackSeconds,
    ...(value.outgoingStartRate !== undefined
      ? { outgoingStartRate: value.outgoingStartRate }
      : {}),
    ...(value.incomingEndRate !== undefined ? { incomingEndRate: value.incomingEndRate } : {}),
  };
}

function sanitizeAutoMixPlan(plan: NativeAudioAutoMixPlan): NativeAudioAutoMixPlan | null {
  if (
    !isValidFiniteRange(plan.durationSeconds, 1, 18) ||
    !isValidFiniteRange(plan.outgoingRate, GLIDE_MIN_RATE, GLIDE_MAX_RATE) ||
    !isValidFiniteRange(plan.levelRatio, 0.5, 2) ||
    !Number.isFinite(plan.outStartSeconds) ||
    plan.outStartSeconds < 0 ||
    !Number.isFinite(plan.inStartSeconds) ||
    plan.inStartSeconds < 0 ||
    !Array.isArray(plan.envelopes)
  ) {
    return null;
  }

  const hasForm = plan.form !== undefined;
  if (hasForm && (typeof plan.form !== "string" || !VALID_AUTOMIX_FORMS.has(plan.form))) {
    return null;
  }

  // HyPlayer forms do not require legacy 8-stem envelopes; empty envelopes require an explicit form.
  if (plan.envelopes.length === 0) {
    if (!hasForm) return null;
  } else if (
    plan.envelopes.length !== 8 ||
    !plan.envelopes.every(
      (span) =>
        isRecord(span) &&
        typeof span.startSeconds === "number" &&
        typeof span.endSeconds === "number" &&
        Number.isFinite(span.startSeconds) &&
        Number.isFinite(span.endSeconds) &&
        span.startSeconds >= 0 &&
        span.endSeconds > span.startSeconds &&
        span.endSeconds <= plan.durationSeconds,
    )
  ) {
    return null;
  }

  const sanitized: NativeAudioAutoMixPlan = {
    durationSeconds: plan.durationSeconds,
    envelopes: plan.envelopes.map((span) => ({
      startSeconds: span.startSeconds,
      endSeconds: span.endSeconds,
    })),
    inStartSeconds: plan.inStartSeconds,
    levelRatio: plan.levelRatio,
    outStartSeconds: plan.outStartSeconds,
    outgoingRate: plan.outgoingRate,
  };

  if (plan.form !== undefined) {
    sanitized.form = plan.form;
  }
  if (plan.filterSweep !== undefined) {
    const filterSweep = sanitizeFilterSweepSpec(plan.filterSweep);
    if (!filterSweep) return null;
    sanitized.filterSweep = filterSweep;
  }
  if (plan.reverbTail !== undefined) {
    const reverbTail = sanitizeReverbTailSpec(plan.reverbTail);
    if (!reverbTail) return null;
    sanitized.reverbTail = reverbTail;
  }
  if (plan.glide !== undefined) {
    const glide = sanitizeMixGlideSpec(plan.glide);
    if (!glide) return null;
    sanitized.glide = glide;
  }

  return sanitized;
}

function toFloat32Array(value: unknown): Float32Array | null {
  if (value instanceof Float32Array) {
    return value;
  }
  if (Array.isArray(value) && value.every((entry) => typeof entry === "number")) {
    return Float32Array.from(value);
  }
  return null;
}

function parseAutoMixFeatures(raw: unknown): NativeAudioAutoMixFeatures | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.startSeconds !== "number" ||
    !Number.isFinite(raw.startSeconds) ||
    typeof raw.endSeconds !== "number" ||
    !Number.isFinite(raw.endSeconds) ||
    typeof raw.firstAudibleSeconds !== "number" ||
    !Number.isFinite(raw.firstAudibleSeconds) ||
    typeof raw.lastAudibleSeconds !== "number" ||
    !Number.isFinite(raw.lastAudibleSeconds)
  ) {
    return null;
  }
  const mel = toFloat32Array(raw.mel);
  const levels = toFloat32Array(raw.levels);
  const chroma = toFloat32Array(raw.chroma);
  if (!mel || !levels || !chroma) return null;
  return {
    startSeconds: raw.startSeconds,
    endSeconds: raw.endSeconds,
    firstAudibleSeconds: raw.firstAudibleSeconds,
    lastAudibleSeconds: raw.lastAudibleSeconds,
    mel,
    levels,
    chroma,
  };
}

function sanitizeDiagnostic(message: string, secret?: string | null): string {
  let sanitized = message;
  if (secret) {
    sanitized = sanitized.split(secret).join("[source]");
  }
  return sanitized
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/file:\/\/[^\s"'<>]+/gi, "[path]")
    .replace(/scopify-cache:\/\/[^\s"'<>]+/gi, "[cache]");
}

function parsePhase(value: unknown): NativeAudioPhase | null {
  switch (value) {
    case "ended":
    case "error":
    case "idle":
    case "loading":
    case "paused":
    case "playing":
    case "stopped":
      return value;
    default:
      return null;
  }
}

function parseDevices(raw: unknown): NativeAudioDevice[] {
  if (!Array.isArray(raw)) return [];
  const devices: NativeAudioDevice[] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.name !== "string") {
      continue;
    }
    devices.push({
      id: entry.id,
      name: entry.name,
      isDefault: Boolean(entry.isDefault),
    });
  }
  return devices;
}

function parseStreamInfo(raw: unknown): NativeAudioStreamInfo | null {
  if (!isRecord(raw) || typeof raw.deviceName !== "string") return null;
  return {
    deviceName: raw.deviceName,
    isExclusive: Boolean(raw.isExclusive),
    outputSampleRate: finiteNumber(raw.outputSampleRate),
    outputChannels: finiteNumber(raw.outputChannels),
    outputBits: finiteNumber(raw.outputBits),
    sourceSampleRate: finiteNumber(raw.sourceSampleRate),
    sourceBits: finiteNumber(raw.sourceBits),
    isResampling: Boolean(raw.isResampling),
    isEqualizerActive: Boolean(raw.isEqualizerActive),
    isTempoActive: Boolean(raw.isTempoActive),
    speed: finiteNumber(raw.speed, 1),
    isNormalizationActive: Boolean(raw.isNormalizationActive),
    isLimiterActive: Boolean(raw.isLimiterActive),
  };
}

function parseFftData(raw: unknown): NativeAudioFftData | null {
  if (!isRecord(raw) || !Array.isArray(raw.ldata) || !Array.isArray(raw.rdata)) return null;
  return {
    ldata: raw.ldata.map((v) => finiteNumber(v)),
    rdata: raw.rdata.map((v) => finiteNumber(v)),
  };
}

function cloneSnapshot(value: NativeAudioSnapshot): NativeAudioSnapshot {
  return { ...value, error: value.error ? { ...value.error } : null };
}

function toFailure(
  kind: NativeAudioFailure["kind"],
  error: unknown,
  retryable: boolean,
): NativeAudioFailure {
  return {
    kind,
    message: describeError(error),
    retryable,
  };
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === "string" && error ? error : "Unknown native audio error.";
}

function finiteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
