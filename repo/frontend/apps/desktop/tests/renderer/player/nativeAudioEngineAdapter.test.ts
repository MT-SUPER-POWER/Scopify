import { describe, expect, it, vi } from "vitest";

import type {
  NativeAudioEvent,
  NativeAudioLoadRequest,
  NativeAudioOperationResult,
  NativeAudioSnapshot,
} from "@shared/contract/nativeAudio";
import { createNativeAudioEngineAdapter } from "@/lib/player/adapters/nativeAudioEngineAdapter";
import type { RuntimeNativeAudio } from "@/lib/runtime/types";
import type { PlaybackMediaEventType } from "@/types/playback/adapters";

function createFakeNativeRuntime() {
  let eventListener: ((event: NativeAudioEvent) => void) | null = null;
  let snapshot: NativeAudioSnapshot = {
    durationMs: 0,
    error: null,
    generation: 1,
    loadId: null,
    phase: "idle",
    playbackRate: 1,
    positionMs: 0,
    volume: 100,
  };

  const runtime: RuntimeNativeAudio = {
    getAvailability: vi.fn(async () => ({ available: true as const, modulePath: "/mock.node" })),
    getOutputDevices: vi.fn(async () => []),
    getSnapshot: vi.fn(async () => ({ ...snapshot })),
    getStreamInfo: vi.fn(async () => null),
    load: vi.fn(async (req) => {
      snapshot = {
        ...snapshot,
        durationMs: 200_000,
        error: null,
        generation: snapshot.generation + 1,
        loadId: req.loadId,
        phase: req.autoPlay ? "playing" : "paused",
        positionMs: req.startPositionMs ?? 0,
      };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
    onEvent: vi.fn((cb) => {
      eventListener = cb;
      return () => {
        if (eventListener === cb) eventListener = null;
      };
    }),
    onFftData: vi.fn(() => () => {}),
    pause: vi.fn(async () => {
      snapshot = { ...snapshot, phase: "paused" };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
    play: vi.fn(async () => {
      snapshot = { ...snapshot, phase: "playing" };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
    reinitOutput: vi.fn(async () => ({ status: "accepted" as const, snapshot: { ...snapshot } })),
    seek: vi.fn(async (positionMs) => {
      snapshot = { ...snapshot, positionMs };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
    setEqualizerBands: vi.fn(async () => ({
      status: "accepted" as const,
      snapshot: { ...snapshot },
    })),
    setEqualizerEnabled: vi.fn(async () => ({
      status: "accepted" as const,
      snapshot: { ...snapshot },
    })),
    setExclusiveMode: vi.fn(async () => ({
      status: "accepted" as const,
      snapshot: { ...snapshot },
    })),
    setFadeDuration: vi.fn(async () => ({
      status: "accepted" as const,
      snapshot: { ...snapshot },
    })),
    setFftEnabled: vi.fn(async () => ({ status: "accepted" as const, snapshot: { ...snapshot } })),
    setNormalizationEnabled: vi.fn(async () => ({
      status: "accepted" as const,
      snapshot: { ...snapshot },
    })),
    setOutputDevice: vi.fn(async () => ({
      status: "accepted" as const,
      snapshot: { ...snapshot },
    })),
    setPitch: vi.fn(async () => ({ status: "accepted" as const, snapshot: { ...snapshot } })),
    setPitchSync: vi.fn(async () => ({ status: "accepted" as const, snapshot: { ...snapshot } })),
    setPreampGain: vi.fn(async () => ({ status: "accepted" as const, snapshot: { ...snapshot } })),
    setSpeed: vi.fn(async (speed) => {
      snapshot = { ...snapshot, playbackRate: speed };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
    setVolume: vi.fn(async (volume) => {
      snapshot = { ...snapshot, volume };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
    stop: vi.fn(async () => {
      snapshot = { ...snapshot, durationMs: 0, loadId: null, phase: "stopped", positionMs: 0 };
      return { status: "accepted" as const, snapshot: { ...snapshot } };
    }),
  };

  return {
    emit(event: NativeAudioEvent) {
      eventListener?.(event);
    },
    getSnapshot: () => snapshot,
    runtime,
  };
}

describe("createNativeAudioEngineAdapter", () => {
  it("loads a remote source, emits can-play, and resolves waitForSource", async () => {
    const fake = createFakeNativeRuntime();
    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const seen: PlaybackMediaEventType[] = [];
    adapter.subscribeMedia((event) => seen.push(event.type));

    adapter.setRemoteSource("https://cdn.example.com/test.flac", 3);
    const ready = await adapter.waitForSource("https://cdn.example.com/test.flac", () => true);

    expect(ready).toBe(true);
    expect(seen).toContain("load-start");
    expect(seen).toContain("duration-change");
    expect(seen).toContain("can-play");
    expect(adapter.getMediaSample().durationMs).toBe(200_000);
    expect(adapter.getSourceHost()).toBe("cdn.example.com");
  });

  it("handles play, pause, seek, ended, and source-error events", async () => {
    const fake = createFakeNativeRuntime();
    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const seen: PlaybackMediaEventType[] = [];
    adapter.subscribeMedia((event) => seen.push(event.type));

    adapter.setRemoteSource("https://cdn.example.com/test.flac", 1);
    await adapter.waitForSource("https://cdn.example.com/test.flac", () => true);

    await adapter.play();
    expect(adapter.getMediaSample().paused).toBe(false);

    await adapter.seek(45_000);
    expect(fake.runtime.seek).toHaveBeenCalledWith(45_000);
    expect(adapter.getMediaSample().positionMs).toBe(45_000);

    await adapter.pause();
    expect(adapter.getMediaSample().paused).toBe(true);

    fake.emit({
      type: "ended",
      snapshot: { ...fake.getSnapshot(), phase: "ended", positionMs: 200_000 },
    });
    expect(seen).toContain("ended");
    expect(adapter.getMediaSample().ended).toBe(true);

    fake.emit({
      type: "source-error",
      snapshot: {
        ...fake.getSnapshot(),
        phase: "error",
        error: { kind: "source", message: "403 Forbidden", retryable: true },
      },
    });
    expect(seen).toContain("error");
    expect(adapter.getMediaSample().errorMessage).toBe("403 Forbidden");
  });

  it("emits playing/pause once even when pushed state-changed events follow IPC responses", async () => {
    const fake = createFakeNativeRuntime();
    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const seen: PlaybackMediaEventType[] = [];
    adapter.subscribeMedia((event) => seen.push(event.type));

    adapter.setRemoteSource("https://cdn.example.com/test.flac", 2);
    await adapter.waitForSource("https://cdn.example.com/test.flac", () => true);

    await adapter.play();
    fake.emit({
      type: "state-changed",
      snapshot: { ...fake.getSnapshot(), phase: "playing" },
    });
    expect(seen.filter((type) => type === "playing")).toHaveLength(1);

    await adapter.pause();
    fake.emit({
      type: "state-changed",
      snapshot: { ...fake.getSnapshot(), phase: "paused" },
    });
    expect(seen.filter((type) => type === "pause")).toHaveLength(1);
  });

  it("skips pause/seek(0) while loading and defers nonzero seek until load completes", async () => {
    const fake = createFakeNativeRuntime();
    let resolveLoad!: (value: NativeAudioOperationResult) => void;
    const baseLoad = fake.runtime.load;
    fake.runtime.load = vi.fn(
      (req: NativeAudioLoadRequest) =>
        new Promise<NativeAudioOperationResult>((resolve) => {
          resolveLoad = (value) => resolve(value);
          void baseLoad(req);
        }),
    );

    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const seen: PlaybackMediaEventType[] = [];
    adapter.subscribeMedia((event) => seen.push(event.type));

    adapter.setRemoteSource("https://cdn.example.com/slow.flac", 5);
    await adapter.pause();
    await adapter.seek(0);
    expect(fake.runtime.pause).not.toHaveBeenCalled();
    expect(fake.runtime.seek).not.toHaveBeenCalled();

    await adapter.seek(15_000);
    expect(fake.runtime.seek).not.toHaveBeenCalled();

    const waitPromise = adapter.waitForSource("https://cdn.example.com/slow.flac", () => true);
    resolveLoad({
      status: "accepted",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 200_000,
        loadId: "native-rev-5",
        phase: "paused",
      },
    });
    const ready = await waitPromise;

    expect(ready).toBe(true);
    expect(fake.runtime.seek).toHaveBeenCalledTimes(1);
    expect(fake.runtime.seek).toHaveBeenCalledWith(15_000);
    expect(adapter.getMediaSample().positionMs).toBe(15_000);
    expect(seen.indexOf("time-update")).toBeLessThan(seen.indexOf("can-play"));
  });
});
