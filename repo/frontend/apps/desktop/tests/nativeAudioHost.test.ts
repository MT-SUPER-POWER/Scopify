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
});
