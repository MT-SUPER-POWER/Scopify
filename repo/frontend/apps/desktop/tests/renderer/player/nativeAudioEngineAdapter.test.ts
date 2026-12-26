import { describe, expect, it, vi } from "vitest";

import type {
  NativeAudioEvent,
  NativeAudioLoadRequest,
  NativeAudioOperationResult,
  NativeAudioSnapshot,
} from "@shared/contract/nativeAudio";
import { PlaybackAuthority } from "@/lib/playbackProjection/authority";
import { createPlaybackReplica } from "@/lib/playbackProjection/replica";
import {
  createNativeAudioEngineAdapter,
  createPlaybackMediaPort,
} from "@/lib/player/adapters/nativeAudioEngineAdapter";
import { shouldTriggerLookaheadTransition } from "@/hooks/player/useAutoMixTransition";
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
    analyzeTail: vi.fn(async () => ({ status: "accepted" as const, tailEndMs: null })),
    cancelPrepared: vi.fn(async () => ({ status: "accepted" as const, snapshot: { ...snapshot } })),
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
    prepareNext: vi.fn(async (req) => ({
      prepared: true,
      preparedId: req.preparedId,
      status: "accepted" as const,
    })),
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
    transitionToPrepared: vi.fn(async () => ({
      completed: true,
      durationMs: 210_000,
      preparedPositionMs: 0,
      snapshot: { ...snapshot, durationMs: 210_000, phase: "playing" as const, positionMs: 0 },
      status: "accepted" as const,
    })),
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
    expect(seen.indexOf("seeked")).toBeGreaterThan(-1);
    expect(seen.indexOf("seeked")).toBeLessThan(seen.indexOf("time-update"));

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

  it("clears a queued nonzero seek when seek(0) arrives while loading", async () => {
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
    adapter.setRemoteSource("https://cdn.example.com/reset.flac", 6);
    await adapter.seek(15_000);
    await adapter.seek(0);
    expect(adapter.getMediaSample().positionMs).toBe(0);

    const waitPromise = adapter.waitForSource("https://cdn.example.com/reset.flac", () => true);
    resolveLoad({
      status: "accepted",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 200_000,
        loadId: "native-rev-6",
        phase: "paused",
        positionMs: 0,
      },
    });
    const ready = await waitPromise;

    expect(ready).toBe(true);
    expect(fake.runtime.seek).not.toHaveBeenCalled();
    expect(adapter.getMediaSample().positionMs).toBe(0);
  });

  it("adopts a transitioned source without triggering a second load or stop and keeps activeLoadId aligned", async () => {
    const fake = createFakeNativeRuntime();
    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const seen: PlaybackMediaEventType[] = [];
    adapter.subscribeMedia((event) => seen.push(event.type));

    adapter.setRemoteSource("scopify-cache://songs/track-1.flac", 1);
    await adapter.waitForSource("scopify-cache://songs/track-1.flac", () => true);
    await adapter.play();
    expect(fake.runtime.load).toHaveBeenCalledTimes(1);
    expect(fake.runtime.stop).not.toHaveBeenCalled();

    seen.length = 0;
    fake.emit({
      active: true,
      fadeSeconds: 3.6,
      mode: "crossfade",
      preparedId: "prep-1",
      reason: "quiet",
      snapshot: fake.getSnapshot(),
      type: "transition-changed",
    });

    fake.emit({
      active: false,
      completed: true,
      mode: "crossfade",
      preparedId: "prep-1",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 240_000,
        phase: "playing",
        positionMs: 1_850,
      },
      type: "transition-changed",
    });
    expect(adapter.getMediaSample().durationMs).toBe(240_000);
    expect(adapter.getMediaSample().positionMs).toBe(1_850);
    expect(adapter.getMediaSample().paused).toBe(false);

    adapter.adoptTransitionSource("scopify-cache://songs/track-2.flac", 2, {
      durationMs: 240_000,
      positionMs: 1_850,
    });

    // Zero double load, zero stop, zero pause, zero seek.
    expect(fake.runtime.load).toHaveBeenCalledTimes(1);
    expect(fake.runtime.stop).not.toHaveBeenCalled();
    expect(fake.runtime.pause).not.toHaveBeenCalled();
    expect(fake.runtime.seek).not.toHaveBeenCalled();
    expect(adapter.isCurrentSource("scopify-cache://songs/track-2.flac")).toBe(true);
    expect(adapter.isSourceLoading()).toBe(false);
    expect(adapter.getMediaSample().paused).toBe(false);
    expect(adapter.getMediaSample().durationMs).toBe(240_000);
    expect(adapter.getMediaSample().positionMs).toBe(1_850);
    expect(seen).toContain("duration-change");
    expect(seen).toContain("can-play");
    expect(seen).toContain("playing");

    // Subsequent events still carrying the original Main loadId must not be dropped.
    fake.emit({
      type: "position",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 240_000,
        loadId: "native-rev-1",
        phase: "playing",
        positionMs: 12_000,
      },
    });
    expect(adapter.getMediaSample().positionMs).toBe(12_000);
  });

  it("gates lookahead transitions on mode, repeat-one, speed, pitch, and remaining time", () => {
    const base = {
      durationMs: 180_000,
      enabled: true,
      lookaheadMs: 35_000,
      mode: "crossfade" as const,
      paused: false,
      pitchSemitones: 0,
      playbackRate: 1,
      positionMs: 150_000,
      repeatMode: "off",
    };

    expect(shouldTriggerLookaheadTransition(base)).toBe(true);
    expect(shouldTriggerLookaheadTransition({ ...base, mode: "gapless" })).toBe(true);
    expect(shouldTriggerLookaheadTransition({ ...base, mode: "off" })).toBe(false);
    expect(shouldTriggerLookaheadTransition({ ...base, mode: "automix" })).toBe(true);
    expect(shouldTriggerLookaheadTransition({ ...base, positionMs: 100_000 })).toBe(false);
    expect(shouldTriggerLookaheadTransition({ ...base, repeatMode: "one" })).toBe(false);
    expect(shouldTriggerLookaheadTransition({ ...base, playbackRate: 1.25 })).toBe(false);
    expect(shouldTriggerLookaheadTransition({ ...base, pitchSemitones: 2 })).toBe(false);
    expect(shouldTriggerLookaheadTransition({ ...base, paused: true })).toBe(false);
  });

  it("filters explicit seeked events out of PlaybackAuthority media port notifications", async () => {
    const fake = createFakeNativeRuntime();
    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const port = createPlaybackMediaPort(adapter);
    const forwarded: string[] = [];
    port.subscribe((event) => forwarded.push(event));

    adapter.setRemoteSource("https://cdn.example.com/test.flac", 1);
    await adapter.waitForSource("https://cdn.example.com/test.flac", () => true);
    forwarded.length = 0;

    await adapter.seek(20_000);
    expect(forwarded).not.toContain("seeked");
    expect(forwarded).not.toContain("time-update");
  });

  it("drops stale Track A IPC responses and events during track switch so PlaybackReplica never latches at 23s", async () => {
    const fake = createFakeNativeRuntime();
    let resolvePause!: (value: NativeAudioOperationResult) => void;
    let resolveSeek!: (value: NativeAudioOperationResult) => void;
    fake.runtime.pause = vi.fn(
      () =>
        new Promise<NativeAudioOperationResult>((resolve) => {
          resolvePause = resolve;
        }),
    );
    fake.runtime.seek = vi.fn(
      () =>
        new Promise<NativeAudioOperationResult>((resolve) => {
          resolveSeek = resolve;
        }),
    );

    let nowMs = 1_000;
    const clock = { nowMs: () => nowMs };
    const adapter = createNativeAudioEngineAdapter(fake.runtime);
    const replica = createPlaybackReplica({ clock });
    replica.connect();
    const authority = new PlaybackAuthority({
      clock,
      media: createPlaybackMediaPort(adapter),
      publish: (message) => {
        replica.receive(message);
      },
      scheduler: {
        clearInterval: () => {},
        setInterval: () => 1,
      },
    });

    adapter.setRemoteSource("https://cdn.example.com/track-a.flac", 1);
    await adapter.waitForSource("https://cdn.example.com/track-a.flac", () => true);
    await adapter.play();
    fake.emit({
      type: "position",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 180_000,
        loadId: "native-rev-1",
        phase: "playing",
        positionMs: 23_000,
      },
    });
    authority.start({
      canControl: true,
      durationMs: 180_000,
      liked: false,
      lyrics: null,
      lyricsVersion: null,
      phase: "playing",
      track: { artistNames: ["A"], id: "track-a", title: "Track A" },
      volume: 100,
    });
    expect(replica.getSnapshot().positionMs).toBe(23_000);

    // Track switch sequence: child usePlaybackAuthority runs beginSession first,
    // then parent usePlaybackMediaSource runs clearSource before IPC resolves.
    authority.beginSession(
      {
        canControl: true,
        durationMs: 68_000,
        liked: false,
        lyrics: null,
        lyricsVersion: null,
        phase: "loading",
        track: { artistNames: ["B"], id: "track-b", title: "Track B" },
        volume: 100,
      },
      { positionMs: 0, reason: "track-change" },
    );
    adapter.clearSource(2);

    // Stale Track A IPC responses and events arrive after clearSource.
    resolvePause({
      status: "accepted",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 180_000,
        loadId: "native-rev-1",
        phase: "paused",
        positionMs: 23_000,
      },
    });
    resolveSeek({
      status: "accepted",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 180_000,
        loadId: "native-rev-1",
        phase: "paused",
        positionMs: 23_000,
      },
    });
    await Promise.resolve();
    await Promise.resolve();

    fake.emit({
      type: "position",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 180_000,
        loadId: "native-rev-1",
        phase: "playing",
        positionMs: 23_000,
      },
    });
    fake.emit({
      type: "state-changed",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 180_000,
        loadId: "native-rev-1",
        phase: "playing",
        positionMs: 23_000,
      },
    });

    expect(adapter.getMediaSample().positionMs).toBe(0);
    nowMs = 2_000;
    authority.publishClockAnchor();
    expect(replica.getSnapshot().positionMs).toBe(0);

    // Delayed stopped event with loadId: null must not clobber Track B's newly started load.
    adapter.setRemoteSource("https://cdn.example.com/track-b.flac", 2);
    fake.emit({
      type: "state-changed",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 0,
        loadId: null,
        phase: "stopped",
        positionMs: 23_000,
      },
    });
    expect(adapter.getMediaSample().positionMs).toBe(0);

    await adapter.waitForSource("https://cdn.example.com/track-b.flac", () => true);
    fake.emit({
      type: "position",
      snapshot: {
        ...fake.getSnapshot(),
        durationMs: 68_000,
        loadId: "native-rev-2",
        phase: "playing",
        positionMs: 0,
      },
    });
    nowMs = 3_000;
    await adapter.play();
    nowMs = 6_000;
    expect(replica.getSnapshot().positionMs).toBe(3_000);

    authority.stop();
  });

  it("records seek position locally without calling nativeAudio.seek when no source is loaded", async () => {
    const fake = createFakeNativeRuntime();
    const adapter = createNativeAudioEngineAdapter(fake.runtime);

    await adapter.seek(18_500);
    expect(fake.runtime.seek).not.toHaveBeenCalled();
    expect(adapter.getMediaSample().positionMs).toBe(18_500);
  });
});
