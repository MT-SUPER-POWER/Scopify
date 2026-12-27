import { describe, expect, it, vi } from "vitest";

import { createNativeAudioHost } from "@main/service/audio/native";
import type {
  NativeAudioEvent,
  NativeAudioFftData,
  NativeAudioModulePort,
  NativeAudioPlayerPort,
} from "@/types/nativeAudio";
import type { NativeModuleLoader } from "@/types/service/nativeModules/loader";

function createFakePlayer() {
  let eventListener: ((event: unknown) => void) | null = null;
  let deviceListener: ((defaultChanged: boolean) => void) | null = null;
  let generation = 1;
  let speed = 1;
  let volume = 1;
  let state = "idle";
  let position = 0;
  let duration = 0;

  const port: NativeAudioPlayerPort = {
    analyzeTail: vi.fn(async () => 176.5),
    cancelPrepared: vi.fn(),
    getOutputDevices: vi.fn(() => [
      { id: "default", name: "Built-in Output", isDefault: true },
      { id: "dac-1", name: "USB DAC", isDefault: false },
    ]),
    getPlaybackGeneration: vi.fn(() => generation),
    getSpeed: vi.fn(() => speed),
    getStatus: vi.fn(() => ({ state, position, duration, volume, isFinished: state === "ended" })),
    getStreamInfo: vi.fn(() => ({
      deviceName: "Built-in Output",
      isExclusive: false,
      outputSampleRate: 48_000,
      outputChannels: 2,
      outputBits: 32,
      sourceSampleRate: 44_100,
      sourceBits: 16,
      isResampling: true,
      isEqualizerActive: false,
      isTempoActive: false,
      speed,
      isNormalizationActive: false,
      isLimiterActive: false,
    })),
    getVolume: vi.fn(() => volume),
    load: vi.fn(
      async (
        _source: string,
        autoPlay?: boolean,
        _prepared?: string | null,
        start?: number | null,
      ) => {
        generation += 1;
        duration = 180;
        position = start ?? 0;
        state = autoPlay ? "playing" : "paused";
        return { duration };
      },
    ),
    onDeviceChange: vi.fn((cb) => {
      deviceListener = cb;
    }),
    onEvent: vi.fn((cb) => {
      eventListener = cb;
    }),
    pause: vi.fn(() => {
      state = "paused";
    }),
    play: vi.fn(async () => {
      state = "playing";
    }),
    prepareNext: vi.fn(async () => true),
    reinitOutput: vi.fn(async () => {}),
    seek: vi.fn(async (sec: number) => {
      position = sec;
    }),
    setCoverCacheDir: vi.fn(),
    setEqualizerBands: vi.fn(),
    setEqualizerEnabled: vi.fn(),
    setExclusiveMode: vi.fn(async () => {}),
    setFadeDuration: vi.fn(),
    setFftEnabled: vi.fn(),
    setNormalizationEnabled: vi.fn(),
    setOutputDevice: vi.fn(async () => {}),
    setPitch: vi.fn(),
    setPitchSync: vi.fn(),
    setPreampGain: vi.fn(),
    setSpeed: vi.fn((next: number) => {
      speed = next;
    }),
    setVolume: vi.fn((next: number) => {
      volume = next;
    }),
    stop: vi.fn(() => {
      generation += 1;
      state = "stopped";
      position = 0;
      duration = 0;
    }),
    stopDeviceWatcher: vi.fn(),
    supportsDeviceWatcher: vi.fn(() => true),
    transitionToPrepared: vi.fn(async () => {
      generation += 1;
      duration = 210;
      position = 0;
      state = "playing";
      return { duration, preparedPosition: 0.25 };
    }),
  };

  return {
    emit(event: unknown) {
      eventListener?.(event);
    },
    emitDeviceChange(defaultChanged: boolean) {
      deviceListener?.(defaultChanged);
    },
    port,
  };
}

function createFakeLoader(player: NativeAudioPlayerPort | null): NativeModuleLoader {
  return {
    loadAudioEngine: () => {
      if (!player) {
        return {
          available: false,
          diagnostic: "missing",
          reason: "module-missing",
        };
      }
      const FakeAudioPlayer = function FakeAudioPlayer() {
        return player;
      } as unknown as NativeAudioModulePort["AudioPlayer"];
      return {
        available: true,
        modulePath: "/mock/scopify-audio-engine.node",
        module: {
          AudioPlayer: FakeAudioPlayer,
          initLogger: vi.fn(),
        },
      };
    },
    loadMediaCtrl: () => ({ available: false, diagnostic: "missing", reason: "module-missing" }),
    loadTaskbarLyric: () => ({ available: false, diagnostic: "missing", reason: "module-missing" }),
    resolveAudioEnginePaths: () => [],
    resolveMediaCtrlPaths: () => [],
    resolveTaskbarLyricPaths: () => [],
  };
}

describe("createNativeAudioHost", () => {
  it("reports unavailable gracefully when native module is missing", () => {
    const host = createNativeAudioHost({ loader: createFakeLoader(null) });
    expect(host.getAvailability()).toEqual({
      available: false,
      diagnostic: "missing",
      reason: "module-missing",
    });
  });

  it("converts ms/s and 0..100 volume units, resolves scopify-cache://, and strips source paths from snapshots", async () => {
    const fake = createFakePlayer();
    const resolveSourcePath = vi.fn(async () => "/cache/audio/track-1.flac");
    const host = createNativeAudioHost({
      loader: createFakeLoader(fake.port),
      resolveSourcePath,
    });

    const events: NativeAudioEvent[] = [];
    host.subscribe((event) => events.push(event));

    const result = await host.load({
      autoPlay: false,
      loadId: "load-1",
      source: { kind: "remote", url: "scopify-cache://audio/track-1.flac" },
      startPositionMs: 12_500,
    });

    expect(resolveSourcePath).toHaveBeenCalledWith("scopify-cache://audio/track-1.flac");
    expect(fake.port.load).toHaveBeenCalledWith("/cache/audio/track-1.flac", false, null, 12.5);
    expect(result.status).toBe("accepted");
    if (result.status === "accepted") {
      expect(result.snapshot.durationMs).toBe(180_000);
      expect(result.snapshot.positionMs).toBe(12_500);
      expect(result.snapshot.phase).toBe("paused");
      expect(JSON.stringify(result.snapshot)).not.toContain("/cache/audio/track-1.flac");
    }

    await host.setVolume(45);
    expect(fake.port.setVolume).toHaveBeenCalledWith(0.45);
    await host.seek(30_000);
    expect(fake.port.seek).toHaveBeenCalledWith(30);
    expect(events.some((e) => e.type === "loaded")).toBe(true);
  });

  it("drops stale generation events and routes fftData separately", async () => {
    const fake = createFakePlayer();
    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });
    const events: NativeAudioEvent[] = [];
    const fftFrames: NativeAudioFftData[] = [];
    host.subscribe((event) => events.push(event));
    host.subscribeFft((data) => fftFrames.push(data));

    await host.load({
      autoPlay: true,
      loadId: "load-gen",
      source: { kind: "remote", url: "https://cdn.example.com/song.flac" },
    });
    const beforeCount = events.length;

    // Stale generation 1 < active generation 2 must be ignored.
    fake.emit({ type: "ended", generation: 1 });
    expect(events.length).toBe(beforeCount);

    // Current generation 2 is forwarded.
    fake.emit({ type: "ended", generation: 2 });
    expect(events.at(-1)?.type).toBe("ended");

    // FFT frames only hit subscribeFft.
    fake.emit({
      type: "fftData",
      generation: 2,
      fftData: { ldata: [0.2, 0.5], rdata: [0.4, 0.7] },
    });
    expect(fftFrames).toEqual([{ ldata: [0.2, 0.5], rdata: [0.4, 0.7] }]);

    // Device changes propagate cleanly.
    fake.emitDeviceChange(true);
    expect(events.at(-1)).toEqual({ type: "device-change", defaultChanged: true });
  });

  it("suppresses premature stateChanged during in-flight load and maps isFinished to ended", async () => {
    const fake = createFakePlayer();
    let rejectLoad!: (error: Error) => void;
    fake.port.load = vi.fn(
      () =>
        new Promise((_, reject) => {
          rejectLoad = reject;
        }),
    );
    fake.port.getStatus = vi.fn(() => ({
      state: "playing",
      position: 2,
      duration: 2,
      volume: 0,
      isFinished: true,
    }));

    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });
    const events: NativeAudioEvent[] = [];
    host.subscribe((event) => events.push(event));

    const loadPromise = host.load({
      autoPlay: false,
      loadId: "load-404",
      source: { kind: "remote", url: "https://cdn.example.com/404.flac" },
    });
    await Promise.resolve();

    // Real Rust engine emits stateChanged("paused") right before rejecting a 404 load.
    fake.emit({ type: "stateChanged", generation: 2, state: "paused" });
    expect(
      events.filter((e) => e.type === "state-changed" && e.snapshot.phase === "paused"),
    ).toHaveLength(0);

    rejectLoad(new Error("[HttpStatus:404] HTTP error status: 404"));
    const result = await loadPromise;
    expect(result.status).toBe("rejected");
    expect(events.at(-1)?.type).toBe("source-error");

    // When Rust reports isFinished=true with state="playing", host must expose phase="ended".
    expect(host.getSnapshot().phase).toBe("ended");
  });

  it("handles prepareNext, transitionToPrepared, cancelPrepared, analyzeTail, and transition-changed without leaking paths", async () => {
    const fake = createFakePlayer();
    const resolveSourcePath = vi.fn(async () => "/secret/cache/songs/next-track.flac");
    const host = createNativeAudioHost({
      loader: createFakeLoader(fake.port),
      resolveSourcePath,
    });
    const events: NativeAudioEvent[] = [];
    host.subscribe((event) => events.push(event));

    // Rejects remote HTTP sources for prepareNext.
    const httpRejected = await host.prepareNext({
      preparedId: "prep-http",
      source: { kind: "remote", url: "https://cdn.example.com/next.flac" },
    });
    expect(httpRejected.status).toBe("rejected");

    // Accepts scopify-cache:// and resolves to local path inside Main only.
    const prepared = await host.prepareNext({
      preparedId: "prep-1",
      source: { kind: "remote", url: "scopify-cache://songs/next-track.flac" },
      startPositionMs: 1_500,
    });
    expect(prepared).toEqual({ status: "accepted", prepared: true, preparedId: "prep-1" });
    expect(fake.port.prepareNext).toHaveBeenCalledWith(
      "prep-1",
      "/secret/cache/songs/next-track.flac",
      1.5,
      null,
    );

    // Emit transitionChanged start and premature pre-commit end while transitionToPrepared is in flight.
    fake.port.transitionToPrepared = vi.fn(async () => {
      fake.emit({
        type: "transitionChanged",
        generation: 2,
        transitionActive: true,
        transitionMode: "crossfade",
        transitionReason: "quiet",
        transitionFadeSeconds: 3.6,
      });
      fake.emit({
        type: "transitionChanged",
        generation: 2,
        transitionActive: false,
      });
      // Premature pre-commit active:false must be suppressed until commit completes.
      expect(events.filter((event) => event.type === "transition-changed")).toHaveLength(1);
      fake.port.getStatus = vi.fn(() => ({
        duration: 210,
        isFinished: false,
        position: 1.25,
        state: "playing",
        volume: 1,
      }));
      return { duration: 210, preparedPosition: 0.25 };
    });

    const transition = await host.transitionToPrepared({
      gapless: false,
      preference: "balanced",
      preparedId: "prep-1",
      remainingMs: 4_000,
      source: { kind: "remote", url: "scopify-cache://songs/next-track.flac" },
    });
    expect(transition.status).toBe("accepted");
    if (transition.status === "accepted") {
      expect(transition.completed).toBe(true);
      expect(transition.durationMs).toBe(210_000);
      expect(transition.preparedPositionMs).toBe(250);
    }

    const transitionEvents = events.filter((event) => event.type === "transition-changed");
    expect(transitionEvents).toHaveLength(2);
    expect(transitionEvents[0]).toMatchObject({
      active: true,
      completed: false,
      fadeSeconds: 3.6,
      mode: "crossfade",
      preparedId: "prep-1",
      reason: "quiet",
      type: "transition-changed",
    });
    expect(transitionEvents[1]).toMatchObject({
      active: false,
      completed: true,
      mode: "crossfade",
      preparedId: "prep-1",
      snapshot: {
        durationMs: 210_000,
        phase: "playing",
        positionMs: 1_250,
      },
      type: "transition-changed",
    });
    expect(JSON.stringify(transitionEvents)).not.toContain("/secret/cache/songs/next-track.flac");
    expect(JSON.stringify(transitionEvents)).not.toContain("scopify-cache://");

    // Cancelled transition emits active:false, completed:false once announced.
    fake.port.transitionToPrepared = vi.fn(async () => {
      fake.emit({
        type: "transitionChanged",
        generation: 3,
        transitionActive: true,
        transitionMode: "crossfade",
        transitionReason: "deadline",
        transitionFadeSeconds: 2.0,
      });
      fake.emit({
        type: "transitionChanged",
        generation: 3,
        transitionActive: false,
      });
      return null;
    });
    const cancelledResult = await host.transitionToPrepared({
      gapless: false,
      preference: "balanced",
      preparedId: "prep-cancel",
      remainingMs: 3_000,
      source: { kind: "remote", url: "scopify-cache://songs/next-track.flac" },
    });
    expect(cancelledResult.status).toBe("accepted");
    if (cancelledResult.status === "accepted") {
      expect(cancelledResult.completed).toBe(false);
    }
    const cancelEvents = events.filter(
      (event) => event.type === "transition-changed" && event.preparedId === "prep-cancel",
    );
    expect(cancelEvents).toHaveLength(2);
    expect(cancelEvents[1]).toMatchObject({
      active: false,
      completed: false,
      preparedId: "prep-cancel",
      type: "transition-changed",
    });

    const tail = await host.analyzeTail(0, 180_000);
    expect(tail).toEqual({ status: "accepted", tailEndMs: 176_500 });
    expect(fake.port.analyzeTail).toHaveBeenCalledWith(0, 180);

    const cancelled = await host.cancelPrepared("prep-1");
    expect(cancelled.status).toBe("accepted");
    expect(fake.port.cancelPrepared).toHaveBeenCalledWith("prep-1");
  });

  it("rejects out-of-bounds AutoMix plans and sanitizes local paths from errors", async () => {
    const fake = createFakePlayer();
    fake.port.prepareNext = vi.fn(async () => {
      throw new Error("failed to open /private/songs/track.flac from https://cdn.example.com/a");
    });
    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });

    const invalidPlan = await host.transitionToPrepared({
      automix: {
        durationSeconds: 20,
        envelopes: [],
        inStartSeconds: 0,
        levelRatio: 1,
        outStartSeconds: 100,
        outgoingRate: 1,
      },
      preference: "balanced",
      preparedId: "prep-bad",
      remainingMs: 5_000,
      source: { kind: "file", path: "/private/songs/track.flac" },
    });
    expect(invalidPlan.status).toBe("rejected");
    if (invalidPlan.status === "rejected") {
      expect(invalidPlan.reason).toBe("invalid-automix-plan");
    }

    const failedPrepare = await host.prepareNext({
      preparedId: "prep-err",
      source: { kind: "file", path: "/private/songs/track.flac" },
    });
    expect(failedPrepare.status).toBe("rejected");
    if (failedPrepare.status === "rejected") {
      expect(failedPrepare.diagnostic).not.toContain("/private/songs/track.flac");
      expect(failedPrepare.diagnostic).not.toContain("https://cdn.example.com/a");
    }
  });

  it("validates and forwards optional HyPlayer DSP fields and supports empty envelopes with form", async () => {
    const fake = createFakePlayer();
    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });

    const validDspPlan = await host.transitionToPrepared({
      automix: {
        durationSeconds: 6.4,
        envelopes: [],
        form: "filter-blend",
        filterSweep: {
          outgoing: { mode: "hpf", startHz: 180, endHz: 2200, q: 0.707 },
          incoming: { mode: "lpf", startHz: 180, endHz: 20_000, q: 0.707 },
        },
        reverbTail: {
          decaySeconds: 2.8,
          damping: 0.45,
          wetLevel: 0.55,
          sendCutoff: 0.6,
        },
        glide: {
          outgoingStartRate: 1,
          outgoingEndRate: 1.03,
          incomingStartRate: 0.985,
          incomingEndRate: 0.985,
          rampBackSeconds: 2.4,
        },
        inStartSeconds: 1.0,
        levelRatio: 1.05,
        outStartSeconds: 120,
        outgoingRate: 1.03,
      },
      preference: "balanced",
      preparedId: "prep-dsp",
      remainingMs: 8_000,
      source: { kind: "file", path: "/private/songs/next.flac" },
    });
    expect(validDspPlan.status).toBe("accepted");
    expect(fake.port.transitionToPrepared).toHaveBeenCalledWith(
      "prep-dsp",
      "/private/songs/next.flac",
      8,
      "balanced",
      null,
      null,
      expect.objectContaining({
        envelopes: [],
        form: "filter-blend",
        filterSweep: {
          outgoing: { mode: "hpf", startHz: 180, endHz: 2200, q: 0.707 },
          incoming: { mode: "lpf", startHz: 180, endHz: 20_000, q: 0.707 },
        },
        reverbTail: {
          decaySeconds: 2.8,
          damping: 0.45,
          wetLevel: 0.55,
          sendCutoff: 0.6,
        },
        glide: {
          outgoingStartRate: 1,
          outgoingEndRate: 1.03,
          incomingStartRate: 0.985,
          incomingEndRate: 0.985,
          rampBackSeconds: 2.4,
        },
      }),
      false,
    );

    // Empty envelopes without form remain rejected.
    const missingForm = await host.transitionToPrepared({
      automix: {
        durationSeconds: 4,
        envelopes: [],
        inStartSeconds: 0,
        levelRatio: 1,
        outStartSeconds: 10,
        outgoingRate: 1,
      },
      preference: "balanced",
      preparedId: "prep-no-form",
      remainingMs: 5_000,
      source: { kind: "file", path: "/private/songs/next.flac" },
    });
    expect(missingForm.status).toBe("rejected");

    // Out-of-bounds filterSweep / reverbTail / glide must be rejected.
    const badFilter = await host.transitionToPrepared({
      automix: {
        durationSeconds: 4,
        envelopes: [],
        form: "filter-beats",
        filterSweep: { outgoing: { mode: "hpf", startHz: 5, endHz: 2000 } },
        inStartSeconds: 0,
        levelRatio: 1,
        outStartSeconds: 10,
        outgoingRate: 1,
      },
      preference: "balanced",
      preparedId: "prep-bad-filter",
      remainingMs: 5_000,
      source: { kind: "file", path: "/private/songs/next.flac" },
    });
    expect(badFilter.status).toBe("rejected");

    const badReverb = await host.transitionToPrepared({
      automix: {
        durationSeconds: 4,
        envelopes: [],
        form: "reverb-tail",
        reverbTail: { decaySeconds: 15, damping: 0.5, wetLevel: 0.5 },
        inStartSeconds: 0,
        levelRatio: 1,
        outStartSeconds: 10,
        outgoingRate: 1,
      },
      preference: "balanced",
      preparedId: "prep-bad-reverb",
      remainingMs: 5_000,
      source: { kind: "file", path: "/private/songs/next.flac" },
    });
    expect(badReverb.status).toBe("rejected");

    const badGlide = await host.transitionToPrepared({
      automix: {
        durationSeconds: 4,
        envelopes: [],
        form: "beat-blend",
        glide: {
          outgoingEndRate: Number.NaN,
          incomingStartRate: 1,
          rampBackSeconds: 2,
        },
        inStartSeconds: 0,
        levelRatio: 1,
        outStartSeconds: 10,
        outgoingRate: 1,
      },
      preference: "balanced",
      preparedId: "prep-bad-glide",
      remainingMs: 5_000,
      source: { kind: "file", path: "/private/songs/next.flac" },
    });
    expect(badGlide.status).toBe("rejected");
  });

  it("exposes analyzeAutoMix for local/cached sources only and sanitizes diagnostics", async () => {
    const analyzeAutoMix = vi.fn(async () => ({
      startSeconds: 0,
      endSeconds: 10,
      firstAudibleSeconds: 0.2,
      lastAudibleSeconds: 9.8,
      mel: new Float32Array([0.1, 0.2]),
      levels: new Float32Array([0.3, 0.4]),
      chroma: new Float32Array(12),
    }));
    const resolveSourcePath = vi.fn(async () => "/secret/cache/songs/a.flac");
    const loader: NativeModuleLoader = {
      ...createFakeLoader(createFakePlayer().port),
      loadAudioEngine: () => {
        const fake = createFakePlayer();
        const FakeAudioPlayer = function FakeAudioPlayer() {
          return fake.port;
        } as unknown as NativeAudioModulePort["AudioPlayer"];
        return {
          available: true,
          modulePath: "/mock/scopify-audio-engine.node",
          module: {
            AudioPlayer: FakeAudioPlayer,
            analyzeAutoMix,
          },
        };
      },
    };
    const host = createNativeAudioHost({ loader, resolveSourcePath });

    const remoteRejected = await host.analyzeAutoMix({
      source: { kind: "remote", url: "https://cdn.example.com/a.flac" },
      startSeconds: 0,
    });
    expect(remoteRejected.status).toBe("rejected");

    const localAccepted = await host.analyzeAutoMix({
      source: { kind: "remote", url: "scopify-cache://songs/a.flac" },
      startSeconds: 0,
      endSeconds: 10,
      tail: false,
    });
    expect(resolveSourcePath).toHaveBeenCalledWith("scopify-cache://songs/a.flac");
    expect(analyzeAutoMix).toHaveBeenCalledWith("/secret/cache/songs/a.flac", 0, 10, false);
    expect(localAccepted.status).toBe("accepted");
    if (localAccepted.status === "accepted") {
      expect(localAccepted.features.mel).toBeInstanceOf(Float32Array);
      expect(localAccepted.features.levels).toBeInstanceOf(Float32Array);
      expect(localAccepted.features.chroma).toBeInstanceOf(Float32Array);
    }

    analyzeAutoMix.mockRejectedValueOnce(
      new Error("decode error /secret/cache/songs/a.flac https://cdn.example.com/x"),
    );
    const failed = await host.analyzeAutoMix({
      source: { kind: "file", path: "/secret/cache/songs/a.flac" },
      startSeconds: 0,
    });
    expect(failed.status).toBe("rejected");
    if (failed.status === "rejected") {
      expect(failed.diagnostic).not.toContain("/secret/cache/songs/a.flac");
      expect(failed.diagnostic).not.toContain("https://cdn.example.com/x");
    }
  });

  it("exposes Main-only exportMonoPcm and exportAutoMixWindow with local-only validation", async () => {
    const exportMonoPcm = vi.fn(async () => 22_050);
    const exportAutoMixWindow = vi.fn(async () => 44_100);
    const loader: NativeModuleLoader = {
      ...createFakeLoader(createFakePlayer().port),
      loadAudioEngine: () => {
        const fake = createFakePlayer();
        const FakeAudioPlayer = function FakeAudioPlayer() {
          return fake.port;
        } as unknown as NativeAudioModulePort["AudioPlayer"];
        return {
          available: true,
          modulePath: "/mock/scopify-audio-engine.node",
          module: {
            AudioPlayer: FakeAudioPlayer,
            exportMonoPcm,
            exportAutoMixWindow,
          },
        };
      },
    };
    const host = createNativeAudioHost({ loader });

    const remoteRejected = await host.exportMonoPcm(
      { kind: "remote", url: "https://cdn.example.com/a.flac" },
      22_050,
      30,
      "/tmp/out.f32",
    );
    expect(remoteRejected.status).toBe("rejected");

    const badRate = await host.exportMonoPcm(
      { kind: "file", path: "/music/a.flac" },
      4_000,
      30,
      "/tmp/out.f32",
    );
    expect(badRate.status).toBe("rejected");

    const monoOk = await host.exportMonoPcm(
      { kind: "file", path: "/music/a.flac" },
      22_050,
      30,
      "/tmp/out.f32",
    );
    expect(monoOk).toEqual({ status: "accepted", sampleCount: 22_050 });
    expect(exportMonoPcm).toHaveBeenCalledWith("/music/a.flac", 22_050, 30, "/tmp/out.f32");

    const winOk = await host.exportAutoMixWindow(
      { kind: "file", path: "/music/a.flac" },
      10,
      40,
      true,
      "/tmp/win.f32",
    );
    expect(winOk).toEqual({ status: "accepted", sampleCount: 44_100 });
    expect(exportAutoMixWindow).toHaveBeenCalledWith("/music/a.flac", 10, 40, true, "/tmp/win.f32");
  });

  it("suppresses post-commit position and stateChanged events until transitionToPrepared emits completed: true", async () => {
    const fake = createFakePlayer();
    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });
    const events: NativeAudioEvent[] = [];
    host.subscribe((event) => events.push(event));

    await host.load({
      autoPlay: true,
      loadId: "track-1",
      source: { kind: "remote", url: "https://cdn.example.com/1.flac" },
    });
    const startGen = fake.port.getPlaybackGeneration!();

    let resolveTransition!: (meta: { duration: number; preparedPosition: number }) => void;
    let markStarted!: () => void;
    const transitionStarted = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    fake.port.transitionToPrepared = vi.fn(() => {
      markStarted();
      return new Promise((resolve) => {
        resolveTransition = resolve;
      });
    });

    const transitionPromise = host.transitionToPrepared({
      preference: "balanced",
      preparedId: "prep-race",
      remainingMs: 10_000,
      source: { kind: "file", path: "/cache/songs/2.flac" },
    });
    await transitionStarted;

    // Overlap starts on startGen.
    fake.emit({
      generation: startGen,
      transitionActive: true,
      transitionFadeSeconds: 3.6,
      transitionMode: "crossfade",
      transitionReason: "quiet",
      type: "transitionChanged",
    });

    const eventsBeforePostCommit = events.length;

    // Simulate Rust commit_prepared_transition(): bumps generation and emits Track #2 position
    // & stateChanged before the NAPI promise resolves back in Main.
    const nextGen = startGen + 1;
    fake.port.getPlaybackGeneration = vi.fn(() => nextGen);
    fake.port.getStatus = vi.fn(() => ({
      state: "playing",
      position: 0.25,
      duration: 210,
      volume: 1,
      isFinished: false,
    }));
    fake.emit({
      duration: 210,
      generation: nextGen,
      position: 0.2,
      type: "position",
    });
    fake.emit({
      generation: nextGen,
      state: "playing",
      type: "stateChanged",
    });

    // Neither premature event may leak before transition-changed(completed: true).
    expect(events.slice(eventsBeforePostCommit)).toEqual([]);

    resolveTransition({ duration: 210, preparedPosition: 0 });
    const result = await transitionPromise;
    expect(result.status).toBe("accepted");
    if (result.status === "accepted") {
      expect(result.completed).toBe(true);
    }

    const postEvents = events.slice(eventsBeforePostCommit);
    expect(postEvents).toHaveLength(1);
    expect(postEvents[0]).toMatchObject({
      active: false,
      completed: true,
      preparedId: "prep-race",
      type: "transition-changed",
    });

    // Subsequent position updates on nextGen flow through normally.
    fake.emit({
      duration: 210,
      generation: nextGen,
      position: 0.8,
      type: "position",
    });
    expect(events.at(-1)).toMatchObject({
      type: "position",
      snapshot: { durationMs: 210_000, generation: nextGen, positionMs: 800 },
    });
  });

  it("auto-reinits output when system default device switches during active playback", async () => {
    vi.useFakeTimers();
    try {
      const fake = createFakePlayer();
      let defaultId = "coreaudio:BuiltInSpeakerDevice";
      let selectedDevice: string | null = null;
      fake.port.getDefaultDeviceId = vi.fn(() => defaultId);
      fake.port.getSelectedDeviceName = vi.fn(() => selectedDevice);
      fake.port.setOutputDevice = vi.fn(async (deviceId?: string | null) => {
        selectedDevice = deviceId ?? null;
      });
      const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });

      await host.load({
        autoPlay: true,
        loadId: "track-1",
        source: { kind: "remote", url: "https://example.com/song.mp3" },
      });

      defaultId = "coreaudio:0C-E4-41-D8-B8-74:output";
      fake.emitDeviceChange(true);
      await vi.advanceTimersByTimeAsync(200);
      expect(fake.port.reinitOutput).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(300);
      expect(fake.port.reinitOutput).toHaveBeenCalledTimes(1);

      await host.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not auto-reinit output on default device change when a specific device is pinned", async () => {
    vi.useFakeTimers();
    try {
      const fake = createFakePlayer();
      let defaultId = "coreaudio:BuiltInSpeakerDevice";
      let selectedDevice: string | null = null;
      fake.port.getDefaultDeviceId = vi.fn(() => defaultId);
      fake.port.getSelectedDeviceName = vi.fn(() => selectedDevice);
      fake.port.setOutputDevice = vi.fn(async (deviceId?: string | null) => {
        selectedDevice = deviceId ?? null;
      });
      const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });

      await host.load({
        autoPlay: true,
        loadId: "track-1",
        source: { kind: "remote", url: "https://example.com/song.mp3" },
      });
      await host.setOutputDevice("coreaudio:BuiltInSpeakerDevice");
      vi.mocked(fake.port.reinitOutput).mockClear();

      defaultId = "coreaudio:0C-E4-41-D8-B8-74:output";
      fake.emitDeviceChange(true);
      await vi.advanceTimersByTimeAsync(600);
      expect(fake.port.reinitOutput).not.toHaveBeenCalled();

      await host.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it("suppresses stale position and ended events while load is in flight", async () => {
    const fake = createFakePlayer();
    let resolveLoad!: (value: { duration: number }) => void;
    fake.port.load = vi.fn(
      () =>
        new Promise<{ duration: number }>((resolve) => {
          resolveLoad = resolve;
        }),
    );

    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });
    const events: NativeAudioEvent[] = [];
    host.subscribe((event) => events.push(event));

    const loadPromise = host.load({
      autoPlay: false,
      loadId: "track-b",
      source: { kind: "remote", url: "https://cdn.example.com/track-b.flac" },
    });
    await Promise.resolve();

    fake.emit({ type: "position", generation: 2, position: 23, duration: 180 });
    fake.emit({ type: "ended", generation: 2 });

    expect(events.filter((e) => e.type === "position")).toHaveLength(0);
    expect(events.filter((e) => e.type === "ended")).toHaveLength(0);
    expect(host.getSnapshot().positionMs).toBe(0);

    resolveLoad({ duration: 68 });
    const result = await loadPromise;
    expect(result.status).toBe("accepted");
    await host.dispose();
  });

  it("ignores superseded play and seek completions after stop", async () => {
    const fake = createFakePlayer();
    let resolvePlay!: () => void;
    let resolveSeek!: () => void;
    fake.port.play = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePlay = resolve;
        }),
    );
    fake.port.seek = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSeek = resolve;
        }),
    );

    const host = createNativeAudioHost({ loader: createFakeLoader(fake.port) });
    const events: NativeAudioEvent[] = [];
    host.subscribe((event) => events.push(event));

    await host.load({
      autoPlay: false,
      loadId: "track-a",
      source: { kind: "remote", url: "https://cdn.example.com/track-a.flac" },
    });

    const playPromise = host.play();
    const seekPromise = host.seek(23_000);
    events.length = 0;

    await host.stop();
    const countAfterStop = events.length;

    resolvePlay();
    resolveSeek();
    await Promise.all([playPromise, seekPromise]);

    expect(events.length).toBe(countAfterStop);
    expect(host.getSnapshot().phase).toBe("stopped");
    expect(host.getSnapshot().positionMs).toBe(0);
    await host.dispose();
  });
});
