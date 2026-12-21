import { describe, expect, it, vi } from "vitest";

import {
  AUTOMIX_ANALYSIS_SCHEMA_VERSION,
  type MixTransitionPlan,
  type TrackAnalysis,
} from "@shared/contract/automix";
import type {
  NativeAudioAutoMixAnalysisRequest,
  NativeAudioAutoMixFeatures,
  NativeAudioEvent,
  NativeAudioHost,
  NativeAudioSnapshot,
  NativeAudioTransitionRequest,
  NativeAudioTransitionResult,
} from "@/types/nativeAudio";
import type { CacheHost } from "@main/service/cache/host";
import {
  createAutoMixService,
  sanitizeAutoMixText,
  toNativeAutoMixPlan,
} from "@main/service/audio/automix";

function createFakeSnapshot(overrides?: Partial<NativeAudioSnapshot>): NativeAudioSnapshot {
  return {
    durationMs: 120_000,
    error: null,
    generation: 2,
    loadId: "load-1",
    phase: "playing",
    playbackRate: 1,
    positionMs: 80_000,
    volume: 80,
    ...overrides,
  };
}

function createFakeFeatures(options?: {
  durationSec?: number;
  bpm?: number;
  ending?: "hard" | "fade-out" | "ring-out";
  vocalBurstTail?: boolean;
  vocalBurstHead?: boolean;
}): NativeAudioAutoMixFeatures {
  const durationSec = options?.durationSec ?? 30;
  const frameCount = Math.round(durationSec * 10);
  const melFrames = Math.round(durationSec * 50);
  const melBands = 128;
  const levels = new Float32Array(frameCount);
  const chroma = new Float32Array(frameCount * 12);
  const mel = new Float32Array(melFrames * melBands);
  const beatPeriod = 60 / (options?.bpm ?? 120);

  for (let i = 0; i < frameCount; i++) {
    const t = i * 0.1;
    const beatPhase = (t % beatPeriod) / beatPeriod;
    let rms = beatPhase < 0.15 ? 0.55 : 0.25;
    if (options?.ending === "fade-out" && t > durationSec - 6) {
      rms *= Math.max(0.05, (durationSec - t) / 6);
    }
    if (options?.ending === "hard" && t > durationSec - 0.5) {
      rms = 0.0001;
    }
    levels[i] = rms;
    // C major triad chroma
    chroma[i * 12 + 0] = 0.9;
    chroma[i * 12 + 4] = 0.7;
    chroma[i * 12 + 7] = 0.8;
  }

  for (let f = 0; f < melFrames; f++) {
    const t = f * 0.02;
    const beatPhase = (t % beatPeriod) / beatPeriod;
    const base = f * melBands;
    const energy = beatPhase < 0.12 ? 0.8 : 0.15;
    mel[base + 12] = Math.log1p(1000 * energy);
    if (
      (options?.vocalBurstTail && t >= durationSec - 8 && t <= durationSec - 2) ||
      (options?.vocalBurstHead && t >= 0.5 && t <= 6)
    ) {
      for (let b = 36; b <= 64; b++) {
        mel[base + b] = Math.log1p(1000 * 0.9);
      }
    }
  }

  const lastAudible = options?.ending === "hard" ? durationSec - 0.5 : durationSec - 0.1;
  return {
    startSeconds: 0,
    endSeconds: durationSec,
    firstAudibleSeconds: 0.1,
    lastAudibleSeconds: lastAudible,
    mel,
    levels,
    chroma,
  };
}

function createFakeCacheHost() {
  const kvStore = new Map<string, unknown>();
  const pinned = new Set<string>();
  const blobs = new Map<
    string,
    { filePath: string; filename: string; mime: string | null; sizeBytes: number }
  >();

  const pin = vi.fn((_bucket: string, filename: string) => {
    pinned.add(filename);
  });
  const unpin = vi.fn((_bucket: string, filename: string) => {
    pinned.delete(filename);
  });
  const getScoped = vi.fn(<T>(scope: string, key: string): T | null => {
    const value = kvStore.get(`${scope}:${key}`);
    return value === undefined ? null : (value as T);
  });
  const setScoped = vi.fn((scope: string, key: string, value: unknown) => {
    kvStore.set(`${scope}:${key}`, value);
  });
  const deleteScoped = vi.fn((scope: string, key: string) => {
    kvStore.delete(`${scope}:${key}`);
  });

  const cacheHost = {
    getRootDir: () => "/mock/cache",
    toCacheUrl: (bucket: string, filename: string) => `scopify-cache://${bucket}/${filename}`,
    blobs: {
      get: vi.fn((_bucket: string, blobKey: string) => blobs.get(blobKey) ?? null),
      pin,
      unpin,
      putFromStream: vi.fn(async (input: { blobKey: string; filename: string }) => {
        const entry = {
          filePath: `/mock/cache/songs/${input.filename}`,
          filename: input.filename,
          mime: "audio/flac",
          sizeBytes: 1024,
        };
        blobs.set(input.blobKey, entry);
        return entry;
      }),
      invalidateByFilename: vi.fn(async () => {}),
    },
    kv: {
      getScoped,
      setScoped,
      deleteScoped,
    },
  } as unknown as CacheHost;

  return {
    cacheHost,
    blobs,
    kvStore,
    pinned,
    pin,
    unpin,
    getScoped,
    setScoped,
  };
}

function createFakeNativeAudioHost(options?: {
  featuresByPath?: Record<string, NativeAudioAutoMixFeatures>;
  analyzeResult?: Awaited<ReturnType<NativeAudioHost["analyzeAutoMix"]>>;
  snapshot?: Partial<NativeAudioSnapshot>;
  transitionImpl?: (request: NativeAudioTransitionRequest) => Promise<NativeAudioTransitionResult>;
}) {
  const listeners = new Set<(event: NativeAudioEvent) => void>();
  const transitionCalls: NativeAudioTransitionRequest[] = [];
  const analyzeCalls: NativeAudioAutoMixAnalysisRequest[] = [];
  let resolveTransition: ((result: NativeAudioTransitionResult) => void) | null = null;

  const ok = async () => ({ status: "accepted" as const, snapshot: createFakeSnapshot() });

  const host: NativeAudioHost = {
    analyzeAutoMix: vi.fn<NativeAudioHost["analyzeAutoMix"]>(async (request) => {
      analyzeCalls.push(request);
      if (options?.analyzeResult) return options.analyzeResult;
      const key = request.source.kind === "file" ? request.source.path : request.source.url;
      const features = options?.featuresByPath?.[key] ?? createFakeFeatures();
      return { status: "accepted" as const, features };
    }),
    analyzeTail: vi.fn<NativeAudioHost["analyzeTail"]>(async () => ({
      status: "accepted" as const,
      tailEndMs: null,
    })),
    cancelPrepared: vi.fn<NativeAudioHost["cancelPrepared"]>(ok),
    dispose: vi.fn<NativeAudioHost["dispose"]>(async () => {}),
    exportAutoMixWindow: vi.fn<NativeAudioHost["exportAutoMixWindow"]>(async () => ({
      status: "accepted" as const,
      sampleCount: 44_100,
    })),
    exportMonoPcm: vi.fn<NativeAudioHost["exportMonoPcm"]>(async () => ({
      status: "accepted" as const,
      sampleCount: 22_050,
    })),
    getAvailability: vi.fn<NativeAudioHost["getAvailability"]>(() => ({
      available: true,
      modulePath: "/mock/engine.node",
    })),
    getOutputDevices: vi.fn<NativeAudioHost["getOutputDevices"]>(() => []),
    getSnapshot: vi.fn<NativeAudioHost["getSnapshot"]>(() => createFakeSnapshot(options?.snapshot)),
    getStreamInfo: vi.fn<NativeAudioHost["getStreamInfo"]>(() => null),
    load: vi.fn<NativeAudioHost["load"]>(ok),
    pause: vi.fn<NativeAudioHost["pause"]>(ok),
    play: vi.fn<NativeAudioHost["play"]>(ok),
    prepareNext: vi.fn<NativeAudioHost["prepareNext"]>(async (req) => ({
      status: "accepted" as const,
      prepared: true,
      preparedId: req.preparedId,
    })),
    reinitOutput: vi.fn<NativeAudioHost["reinitOutput"]>(ok),
    seek: vi.fn<NativeAudioHost["seek"]>(ok),
    setEqualizerBands: vi.fn<NativeAudioHost["setEqualizerBands"]>(ok),
    setEqualizerEnabled: vi.fn<NativeAudioHost["setEqualizerEnabled"]>(ok),
    setExclusiveMode: vi.fn<NativeAudioHost["setExclusiveMode"]>(ok),
    setFadeDuration: vi.fn<NativeAudioHost["setFadeDuration"]>(ok),
    setFftDemand: vi.fn<NativeAudioHost["setFftDemand"]>(),
    setFftEnabled: vi.fn<NativeAudioHost["setFftEnabled"]>(ok),
    setNormalizationEnabled: vi.fn<NativeAudioHost["setNormalizationEnabled"]>(ok),
    setOutputDevice: vi.fn<NativeAudioHost["setOutputDevice"]>(ok),
    setPitch: vi.fn<NativeAudioHost["setPitch"]>(ok),
    setPitchSync: vi.fn<NativeAudioHost["setPitchSync"]>(ok),
    setPreampGain: vi.fn<NativeAudioHost["setPreampGain"]>(ok),
    setSpeed: vi.fn<NativeAudioHost["setSpeed"]>(ok),
    setVolume: vi.fn<NativeAudioHost["setVolume"]>(ok),
    stop: vi.fn<NativeAudioHost["stop"]>(ok),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    subscribeFft: vi.fn<NativeAudioHost["subscribeFft"]>(() => () => {}),
    transitionToPrepared: vi.fn<NativeAudioHost["transitionToPrepared"]>(async (request) => {
      transitionCalls.push(request);
      if (options?.transitionImpl) {
        return options.transitionImpl(request);
      }
      return new Promise<NativeAudioTransitionResult>((resolve) => {
        resolveTransition = resolve;
      });
    }),
  };

  return {
    host,
    transitionCalls,
    analyzeCalls,
    emit(event: NativeAudioEvent) {
      for (const listener of listeners) listener(event);
    },
    completeTransition(completed = true) {
      resolveTransition?.({
        status: "accepted",
        completed,
        durationMs: 30_000,
        preparedPositionMs: 0,
        snapshot: createFakeSnapshot(),
      });
      resolveTransition = null;
    },
  };
}

function makePlan(overrides: Partial<MixTransitionPlan>): MixTransitionPlan {
  return {
    technique: "beat-mix",
    form: "beat-blend",
    outStartSec: 150,
    inStartSec: 1.2,
    durationSec: 6.4,
    outgoingRate: 1.03,
    incomingRate: 0.985,
    rampBackSec: 2.2,
    levelRatio: 1.1,
    score: {
      dimensions: {
        tempoCompatibility: 0.9,
        tempoStability: 0.9,
        harmonicCompatibility: 0.9,
        beatGridAlignment: 0.9,
        vocalClashAvoidance: 0.9,
        endingMatch: 0.85,
        energyContinuity: 0.85,
        loudnessMatch: 0.9,
        sectionBoundary: 0.8,
        spectralBalance: 0.85,
        durationFit: 0.9,
        onsetAttackProfile: 0.85,
        antiRepetition: 1.0,
      },
      weightedBase: 0.88,
      antiRepetitionPenalty: 0,
      total: 0.88,
    },
    reason: "beat-blend: stable tempos and harmonic fit",
    ...overrides,
  };
}

function createFakeAudioResponse(): Response {
  const bytes = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x00, 0x00, 0x00, 0x22]);
  return new Response(bytes, {
    status: 200,
    headers: { "content-type": "audio/flac", "content-length": String(bytes.byteLength) },
  });
}

describe("toNativeAutoMixPlan", () => {
  it("maps beat-blend glide, filter-blend dual sweep, and reverb-tail FDN specs with empty envelopes", () => {
    const beatBlend = toNativeAutoMixPlan(makePlan({ form: "beat-blend" }));
    expect(beatBlend.envelopes).toEqual([]);
    expect(beatBlend.form).toBe("beat-blend");
    expect(beatBlend.glide).toEqual({
      outgoingStartRate: 1,
      outgoingEndRate: 1.03,
      incomingStartRate: 0.985,
      incomingEndRate: 0.985,
      rampBackSeconds: 2.2,
    });

    const filterBlend = toNativeAutoMixPlan(
      makePlan({
        technique: "filter-cut",
        form: "filter-blend",
        outgoingRate: 1,
        incomingRate: 1,
        rampBackSec: 0,
        filterSweep: {
          type: "both",
          startFreqHz: 200,
          endFreqHz: 1800,
          q: 0.707,
          outgoingHpf: true,
          incomingLpf: true,
        },
      }),
    );
    expect(filterBlend.envelopes).toEqual([]);
    expect(filterBlend.filterSweep).toEqual({
      outgoing: { mode: "hpf", startHz: 200, endHz: 1800, q: 0.707 },
      incoming: { mode: "lpf", startHz: 200, endHz: 20_000, q: 0.707 },
    });
    expect(filterBlend.glide).toBeUndefined();

    const reverbTail = toNativeAutoMixPlan(
      makePlan({
        technique: "filter-cut",
        form: "reverb-tail",
        outgoingRate: 1,
        incomingRate: 1,
        rampBackSec: 0,
        filterSweep: {
          type: "lpf",
          startFreqHz: 8500,
          endFreqHz: 1800,
          q: 0.707,
          outgoingHpf: false,
          incomingLpf: false,
        },
        reverbTail: {
          decaySec: 3.2,
          wetMix: 0.55,
          damping: 0.45,
          preDelayMs: 28,
        },
      }),
    );
    expect(reverbTail.filterSweep).toEqual({
      outgoing: { mode: "lpf", startHz: 8500, endHz: 1800, q: 0.707 },
    });
    expect(reverbTail.reverbTail).toEqual({
      decaySeconds: 3.2,
      damping: 0.45,
      wetLevel: 0.55,
      sendCutoff: 0.6,
    });
  });

  it("clamps out-of-bounds DSP parameters to Rust safe intervals", () => {
    const clamped = toNativeAutoMixPlan(
      makePlan({
        durationSec: 40,
        outgoingRate: 1.5,
        incomingRate: 0.5,
        rampBackSec: 99,
        levelRatio: 5,
        filterSweep: {
          type: "hpf",
          startFreqHz: 2,
          endFreqHz: 40_000,
          q: 12,
          outgoingHpf: true,
          incomingLpf: false,
        },
        reverbTail: {
          decaySec: 50,
          wetMix: 2,
          damping: 1.5,
          preDelayMs: 10,
        },
      }),
    );
    expect(clamped.durationSeconds).toBe(18);
    expect(clamped.outgoingRate).toBe(1.08);
    expect(clamped.levelRatio).toBe(2);
    expect(clamped.glide?.incomingStartRate).toBe(0.92);
    expect(clamped.glide?.rampBackSeconds).toBe(12);
    expect(clamped.filterSweep?.outgoing).toEqual({
      mode: "hpf",
      startHz: 20,
      endHz: 22_050,
      q: 4,
    });
    expect(clamped.reverbTail).toEqual({
      decaySeconds: 12,
      damping: 0.9,
      wetLevel: 1,
      sendCutoff: 0.6,
    });
  });
});

describe("createAutoMixService", () => {
  it("analyzes on profile cache miss, persists to kv_cache, and reuses cached profiles on repeat", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost({
      snapshot: { durationMs: 30_000, positionMs: 10_000 },
      featuresByPath: {
        "/music/a.flac": createFakeFeatures({ durationSec: 30, bpm: 120, ending: "ring-out" }),
        "/music/b.flac": createFakeFeatures({ durationSec: 30, bpm: 122, ending: "ring-out" }),
      },
    });
    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
      initialConfig: { mode: "automix", crossfadePreference: "balanced" },
    });

    const first = await service.syncLookahead({
      sessionId: "s1",
      current: { trackKey: "netease:1", sourceUrl: "/music/a.flac", durationMs: 30_000 },
      next: { trackKey: "netease:2", sourceUrl: "/music/b.flac", durationMs: 30_000 },
      positionMs: 10_000,
      durationMs: 30_000,
      isPlaying: true,
    });
    expect(first.status).toBe("armed");
    expect(native.analyzeCalls).toHaveLength(2);
    expect(cache.setScoped).toHaveBeenCalledTimes(2);
    const saved = cache.kvStore.get("playback:automix-profile:v1:netease:1") as TrackAnalysis;
    expect(saved.schemaVersion).toBe(AUTOMIX_ANALYSIS_SCHEMA_VERSION);

    expect(native.transitionCalls).toHaveLength(1);
    expect(native.transitionCalls[0].automix).toBeDefined();
    expect(native.transitionCalls[0].automix?.envelopes).toEqual([]);
    expect(native.transitionCalls[0].automix?.form).toBeTruthy();

    // Complete transition and verify history recorded.
    native.emit({
      type: "transition-changed",
      active: true,
      preparedId: first.preparedId ?? undefined,
      mode: "automix",
      reason: "planned",
      fadeSeconds: 4,
      snapshot: createFakeSnapshot(),
    });
    expect(service.getStatus().stage).toBe("transitioning");
    native.emit({
      type: "transition-changed",
      active: false,
      completed: true,
      preparedId: first.preparedId ?? undefined,
      snapshot: createFakeSnapshot(),
    });
    expect(service.getHistory()).toHaveLength(1);
    expect(service.getStatus().stage).toBe("idle");

    // Second lookahead for same tracks must hit profile cache with zero re-analysis.
    const second = await service.syncLookahead({
      sessionId: "s2",
      current: { trackKey: "netease:1", sourceUrl: "/music/a.flac", durationMs: 30_000 },
      next: { trackKey: "netease:2", sourceUrl: "/music/b.flac", durationMs: 30_000 },
      positionMs: 10_000,
      durationMs: 30_000,
      isPlaying: true,
    });
    expect(second.status).toBe("armed");
    expect(native.analyzeCalls).toHaveLength(2);

    // Cancelled transition (completed: false) must NOT record history.
    native.emit({
      type: "transition-changed",
      active: false,
      completed: false,
      preparedId: second.preparedId ?? undefined,
      snapshot: createFakeSnapshot(),
    });
    expect(service.getHistory()).toHaveLength(1);
    expect(service.getStatus().stage).toBe("idle");

    service.dispose();
  });

  it("incorporates caller-supplied parsed lyric timing spans during planning", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost({
      snapshot: { durationMs: 30_000, positionMs: 8_000 },
      featuresByPath: {
        "/music/out.flac": createFakeFeatures({ durationSec: 30, bpm: 120, vocalBurstTail: false }),
        "/music/in.flac": createFakeFeatures({ durationSec: 30, bpm: 120, vocalBurstHead: false }),
      },
    });
    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
    });

    const result = await service.syncLookahead({
      sessionId: "lyrics-1",
      current: { trackKey: "qq:out", sourceUrl: "/music/out.flac", durationMs: 30_000 },
      next: { trackKey: "qq:in", sourceUrl: "/music/in.flac", durationMs: 30_000 },
      positionMs: 8_000,
      durationMs: 30_000,
      isPlaying: true,
      currentLyrics: [
        { startSec: 12, endSec: 26, text: "Holding this vocal line" },
        { startSec: 0, endSec: 4, text: "作词：测试", isCredit: true },
      ],
      nextLyrics: [{ startSec: 0, endSec: 8, text: "Opening sung verse" }],
    });

    expect(result.status).toBe("armed");
    expect(result.autoMixStatus.score).not.toBeNull();
    expect(native.transitionCalls[0].automix?.form).toBeDefined();
    service.dispose();
  });

  it("preloads remote tracks into songs bucket, holds leases, and releases leases + calls cancelPrepared on cancel", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost();
    const fetchImpl = vi.fn(async () => createFakeAudioResponse());

    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
      fetchImpl,
      initialConfig: { mode: "crossfade" },
    });

    const result = await service.syncLookahead({
      sessionId: "remote-1",
      current: { trackKey: "netease:cur", sourceUrl: "https://cdn.example.com/cur.flac" },
      next: {
        trackKey: "netease:next",
        sourceUrl: "https://cdn.example.com/next.flac",
        headers: { Referer: "https://music.163.com/" },
      },
      positionMs: 110_000,
      durationMs: 120_000,
      isPlaying: true,
    });

    expect(result.status).toBe("armed");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(cache.pinned.size).toBe(1);
    expect(JSON.stringify(service.getStatus())).not.toContain("https://cdn.example.com");
    expect(JSON.stringify(service.getStatus())).not.toContain("/mock/cache/songs");

    const cancelled = service.cancel("manual-skip");
    expect(cancelled.stage).toBe("idle");
    expect(cancelled.active).toBe(false);
    expect(native.host.cancelPrepared).toHaveBeenCalledWith(result.preparedId);
    expect(cache.pinned.size).toBe(0);

    service.dispose();
  });

  it("falls back gracefully to crossfade when analyzeAutoMix is unavailable or fails", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost({
      analyzeResult: {
        status: "unavailable",
        reason: "automix-analysis-unsupported",
        diagnostic: "missing export",
      },
    });
    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
      initialConfig: { mode: "automix", allowZeroModelFallback: true },
    });

    const result = await service.syncLookahead({
      sessionId: "fb-1",
      current: { trackKey: "t1", sourceUrl: "/music/a.flac", durationMs: 30_000 },
      next: { trackKey: "t2", sourceUrl: "/music/b.flac", durationMs: 30_000 },
      positionMs: 22_000,
      durationMs: 30_000,
      isPlaying: true,
    });

    expect(result.status).toBe("fallback");
    expect(result.autoMixStatus.stage).toBe("fallback");
    expect(result.autoMixStatus.form).toBe("crossfade");
    expect(native.transitionCalls).toHaveLength(1);
    expect(native.transitionCalls[0].automix).toBeUndefined();
    expect(native.transitionCalls[0].gapless).toBe(false);

    service.dispose();
  });

  it("skips when speed/pitch modified or mode is off, and sanitizes status strings", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost();
    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
      initialConfig: { mode: "crossfade" },
    });

    const speedSkipped = await service.syncLookahead({
      sessionId: "sp-1",
      current: { trackKey: "a", sourceUrl: "/music/a.flac" },
      next: { trackKey: "b", sourceUrl: "/music/b.flac" },
      positionMs: 100_000,
      durationMs: 120_000,
      playbackRate: 1.25,
    });
    expect(speedSkipped.status).toBe("skipped");
    expect(speedSkipped.reason).toBe("speed-modified");

    const pitchSkipped = await service.syncLookahead({
      sessionId: "pi-1",
      current: { trackKey: "a", sourceUrl: "/music/a.flac" },
      next: { trackKey: "b", sourceUrl: "/music/b.flac" },
      positionMs: 100_000,
      durationMs: 120_000,
      pitchSemitones: 2,
    });
    expect(pitchSkipped.status).toBe("skipped");
    expect(pitchSkipped.reason).toBe("pitch-modified");

    const armed = await service.syncLookahead({
      sessionId: "ok-1",
      current: { trackKey: "a", sourceUrl: "/music/a.flac" },
      next: { trackKey: "b", sourceUrl: "/music/b.flac" },
      positionMs: 100_000,
      durationMs: 120_000,
    });
    expect(armed.status).toBe("armed");

    service.updateConfig({ mode: "off" });
    expect(native.host.cancelPrepared).toHaveBeenCalledWith(armed.preparedId);
    expect(service.getStatus().mode).toBe("off");

    expect(
      sanitizeAutoMixText(
        "failed /Users/alice/Music/song.flac from https://cdn.example.com/a?t=1 and file:///tmp/x.mp3",
      ),
    ).not.toMatch(/\/Users\/alice|https?:\/\/|file:\/\//);

    service.dispose();
  });

  it("caps anti-repetition history ring buffer and records completions from transitionToPrepared", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost({
      transitionImpl: async () => ({
        status: "accepted",
        completed: true,
        durationMs: 30_000,
        preparedPositionMs: 0,
        snapshot: createFakeSnapshot(),
      }),
    });
    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
      historyLimit: 2,
      initialConfig: { mode: "gapless" },
    });

    for (let i = 0; i < 4; i++) {
      await service.syncLookahead({
        sessionId: `h-${i}`,
        current: { trackKey: `c-${i}`, sourceUrl: `/music/c${i}.flac` },
        next: { trackKey: `n-${i}`, sourceUrl: `/music/n${i}.flac` },
        positionMs: 100_000,
        durationMs: 120_000,
      });
      await Promise.resolve();
      await Promise.resolve();
    }

    expect(service.getHistory()).toHaveLength(2);
    expect(service.getHistory().every((entry) => entry.form === "gapless")).toBe(true);
    service.dispose();
  });

  it("enhances cached profiles via injected optionalWorker and persists upgraded fields", async () => {
    const cache = createFakeCacheHost();
    const native = createFakeNativeAudioHost({
      snapshot: { durationMs: 30_000, positionMs: 10_000 },
      featuresByPath: {
        "/music/a.flac": createFakeFeatures({ durationSec: 30, bpm: 120 }),
        "/music/b.flac": createFakeFeatures({ durationSec: 30, bpm: 120 }),
      },
    });
    const enhance = vi.fn(async ({ analysis }: { analysis: TrackAnalysis }) => {
      if (analysis.enhancers?.includes("skey")) {
        return { analysis, applied: [], changed: false };
      }
      return {
        analysis: {
          ...analysis,
          key: { ...analysis.key, pitchClass: "A" as const, mode: "minor" as const, camelot: "8A" },
          uvrVocalCurve: {
            frameMs: 100,
            source: "uvr" as const,
            values: new Array<number>(300).fill(0.25),
          },
          enhancers: ["skey", "mdx_vocal"] as const,
          sources: { ...analysis.sources, key: "skey" as const, vocal: "uvr" as const },
        },
        applied: ["skey" as const, "mdx_vocal" as const],
        changed: true,
      };
    });

    const service = createAutoMixService({
      cacheHost: cache.cacheHost,
      nativeAudioHost: native.host,
      optionalWorker: { enhance },
      initialConfig: { mode: "automix" },
    });

    const res = await service.syncLookahead({
      sessionId: "onnx-1",
      current: { trackKey: "ncm:a", sourceUrl: "/music/a.flac", durationMs: 30_000 },
      next: { trackKey: "ncm:b", sourceUrl: "/music/b.flac", durationMs: 30_000 },
      positionMs: 10_000,
      durationMs: 30_000,
      isPlaying: true,
    });

    expect(res.status).toBe("armed");
    expect(enhance).toHaveBeenCalledTimes(2);
    const saved = cache.kvStore.get("playback:automix-profile:v1:ncm:a") as TrackAnalysis;
    expect(saved.enhancers).toEqual(["skey", "mdx_vocal"]);
    expect(saved.sources.vocal).toBe("uvr");
    expect(saved.key.camelot).toBe("8A");
    service.dispose();
  });
});
