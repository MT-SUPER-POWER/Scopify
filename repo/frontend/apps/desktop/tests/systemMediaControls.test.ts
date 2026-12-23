import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import type { PlaybackClockAnchor, PlaybackProjection } from "@shared/contract";
import { initializeSystemMediaControlsService } from "@main/service/playback/systemMediaControls";
import type { PlaybackGateway } from "@/types/service/playback/gateway";
import type { SystemMediaControlsNativeClient } from "@/types/service/playback/systemMediaControls";

function createHarness(options?: {
  fetchCover?: (url: string) => Promise<Buffer | null>;
  platform?: NodeJS.Platform;
  resolveLocalCoverPath?: (url: string) => Promise<string | null> | string | null;
}) {
  let snapshot: PlaybackProjection | null = null;
  let anchor: PlaybackClockAnchor | null = null;
  let currentTime = 1_000;
  let commandCallback: ((err: Error | null, command: string) => void) | null = null;
  const listeners = new Set<(next: PlaybackProjection | null) => void>();
  const callOrder: string[] = [];

  const nativeClient: SystemMediaControlsNativeClient = {
    mediaCtrlClear: vi.fn(() => callOrder.push("clear")),
    mediaCtrlInit: vi.fn((cb) => {
      commandCallback = cb ?? null;
      callOrder.push("init");
      return true;
    }),
    mediaCtrlSetMetadata: vi.fn(() => callOrder.push("metadata")),
    mediaCtrlSetPlaybackState: vi.fn((playing, rate) => callOrder.push(`state:${playing}@${rate}`)),
    mediaCtrlSetTimeline: vi.fn((pos, dur) => callOrder.push(`timeline:${pos}/${dur}`)),
    mediaCtrlShutdown: vi.fn(() => callOrder.push("shutdown")),
  };

  const receipt = { commandId: "cmd-1", status: "accepted" as const };
  const playback: PlaybackGateway = {
    dispatch: vi.fn(async () => receipt),
    dispose: vi.fn(),
    getSnapshot: () => snapshot,
    next: vi.fn(async () => receipt),
    pause: vi.fn(async () => receipt),
    play: vi.fn(async () => receipt),
    previous: vi.fn(async () => receipt),
    seek: vi.fn(async () => receipt),
    setVolume: vi.fn(async () => receipt),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toggle: vi.fn(async () => receipt),
  };

  const service = initializeSystemMediaControlsService({
    fetchCover: options?.fetchCover,
    getPlaybackAnchor: () => anchor,
    nativeClient,
    now: () => currentTime,
    platform: options?.platform ?? "darwin",
    playback,
    resolveLocalCoverPath: options?.resolveLocalCoverPath,
  });

  function push(nextSnapshot: PlaybackProjection | null, nextAnchor: PlaybackClockAnchor | null) {
    snapshot = nextSnapshot;
    anchor = nextAnchor;
    for (const listener of listeners) listener(nextSnapshot);
  }

  return {
    callOrder,
    emitCommand(command: string) {
      commandCallback?.(null, command);
    },
    nativeClient,
    playback,
    push,
    service,
    setNow(ms: number) {
      currentTime = ms;
    },
  };
}

function makeSnapshot(overrides: Partial<PlaybackProjection> = {}): PlaybackProjection {
  return {
    authorityId: "auth-1",
    canControl: true,
    connection: "connected",
    durationMs: 180_000,
    isPlaying: true,
    liked: false,
    lyrics: null,
    lyricsVersion: null,
    phase: "playing",
    positionMs: 0,
    sessionId: "sess-1",
    track: {
      albumTitle: "Test Album",
      artistNames: ["Artist A", "Artist B"],
      artworkUrl: "https://p1.music.126.net/cover.jpg",
      id: "track-1",
      title: "Test Song",
    },
    volume: 100,
    ...overrides,
  };
}

describe("initializeSystemMediaControlsService", () => {
  it("publishes metadata, timeline, and playback state on track load and clears on idle", () => {
    const fetchCover = vi.fn(async () => null);
    const harness = createHarness({ fetchCover });

    harness.push(makeSnapshot(), {
      positionMs: 12_000,
      rate: 1,
      sampledAtMs: 1_000,
      timelineRevision: 1,
    });

    expect(harness.nativeClient.mediaCtrlSetMetadata).toHaveBeenCalledWith({
      album: "Test Album",
      artist: "Artist A / Artist B",
      coverUrl: "https://p1.music.126.net/cover.jpg",
      durationMs: 180_000,
      title: "Test Song",
    });
    expect(harness.nativeClient.mediaCtrlSetTimeline).toHaveBeenCalledWith(12_000, 180_000);
    expect(harness.nativeClient.mediaCtrlSetPlaybackState).toHaveBeenCalledWith(true, 1);

    harness.push(null, null);
    expect(harness.nativeClient.mediaCtrlClear).toHaveBeenCalledTimes(1);

    harness.service.dispose();
    expect(harness.nativeClient.mediaCtrlShutdown).toHaveBeenCalledTimes(1);
  });

  it("dispatches OS remote media commands to PlaybackGateway", () => {
    const harness = createHarness({ fetchCover: async () => null });

    harness.emitCommand("play");
    harness.emitCommand("pause");
    harness.emitCommand("stop");
    harness.emitCommand("toggle");
    harness.emitCommand("next");
    harness.emitCommand("prev");
    harness.emitCommand("seek:42500");
    harness.emitCommand("seek:-10");
    harness.emitCommand("seek:not-a-number");

    expect(harness.playback.play).toHaveBeenCalledTimes(1);
    expect(harness.playback.pause).toHaveBeenCalledTimes(2);
    expect(harness.playback.toggle).toHaveBeenCalledTimes(1);
    expect(harness.playback.next).toHaveBeenCalledTimes(1);
    expect(harness.playback.previous).toHaveBeenCalledTimes(1);
    expect(harness.playback.seek).toHaveBeenCalledTimes(1);
    expect(harness.playback.seek).toHaveBeenCalledWith(42_500);
  });

  it("updates timeline before playback state on pause and updates timeline on seek revision change", () => {
    const harness = createHarness({ fetchCover: async () => null });

    harness.push(makeSnapshot({ isPlaying: true, phase: "playing" }), {
      positionMs: 10_000,
      rate: 1,
      sampledAtMs: 1_000,
      timelineRevision: 1,
    });
    harness.callOrder.length = 0;

    harness.setNow(6_000);
    harness.push(makeSnapshot({ isPlaying: false, phase: "paused" }), {
      positionMs: 15_000,
      rate: 0,
      sampledAtMs: 6_000,
      timelineRevision: 1,
    });
    expect(harness.callOrder).toEqual(["timeline:15000/180000", "state:false@0"]);

    harness.callOrder.length = 0;
    harness.push(makeSnapshot({ isPlaying: false, phase: "paused" }), {
      positionMs: 90_000,
      rate: 0,
      sampledAtMs: 6_000,
      timelineRevision: 2,
    });
    expect(harness.callOrder).toEqual(["timeline:90000/180000"]);
  });

  it("attaches fetched macOS artwork bytes and drops stale covers after track switch", async () => {
    let resolveFirst!: (bytes: Buffer | null) => void;
    let resolveSecond!: (bytes: Buffer | null) => void;
    const fetchCover = vi.fn((url: string) => {
      if (url.includes("first.jpg")) {
        return new Promise<Buffer | null>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return new Promise<Buffer | null>((resolve) => {
        resolveSecond = resolve;
      });
    });
    const harness = createHarness({ fetchCover, platform: "darwin" });

    harness.push(
      makeSnapshot({
        track: {
          albumTitle: "Album 1",
          artistNames: ["Artist 1"],
          artworkUrl: "https://p1.music.126.net/first.jpg",
          id: "track-1",
          title: "Song 1",
        },
      }),
      { positionMs: 0, rate: 1, sampledAtMs: 1_000, timelineRevision: 1 },
    );
    harness.setNow(4_000);
    harness.push(
      makeSnapshot({
        track: {
          albumTitle: "Album 2",
          artistNames: ["Artist 2"],
          artworkUrl: "https://p1.music.126.net/second.jpg",
          id: "track-2",
          title: "Song 2",
        },
      }),
      { positionMs: 1_000, rate: 1, sampledAtMs: 4_000, timelineRevision: 2 },
    );

    const staleBytes = Buffer.from([1, 2, 3]);
    resolveFirst(staleBytes);
    await Promise.resolve();
    await Promise.resolve();
    expect(harness.nativeClient.mediaCtrlSetMetadata).toHaveBeenCalledTimes(2);

    const secondBytes = Buffer.from([4, 5, 6]);
    harness.setNow(6_000);
    resolveSecond(secondBytes);
    await Promise.resolve();
    await Promise.resolve();

    expect(harness.nativeClient.mediaCtrlSetMetadata).toHaveBeenLastCalledWith({
      album: "Album 2",
      artist: "Artist 2",
      coverData: secondBytes,
      coverUrl: "https://p1.music.126.net/second.jpg",
      durationMs: 180_000,
      title: "Song 2",
    });
    expect(harness.nativeClient.mediaCtrlSetTimeline).toHaveBeenLastCalledWith(3_000, 180_000);
  });

  it("attaches remote and cached local cover bytes on win32 and drops stale covers", async () => {
    let resolveFirst!: (bytes: Buffer | null) => void;
    let resolveSecond!: (bytes: Buffer | null) => void;
    const fetchCover = vi.fn((url: string) => {
      if (url.includes("first.jpg")) {
        return new Promise<Buffer | null>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return new Promise<Buffer | null>((resolve) => {
        resolveSecond = resolve;
      });
    });

    const tempDir = await mkdtemp(join(tmpdir(), "scopify-smc-"));
    const localCoverFile = join(tempDir, "cached.jpg");
    const localBytes = Buffer.from([9, 8, 7]);
    await writeFile(localCoverFile, localBytes);

    try {
      const resolveLocalCoverPath = vi.fn((url: string) =>
        url === "scopify-cache://covers/cached.jpg" ? localCoverFile : null,
      );
      const harness = createHarness({
        fetchCover,
        platform: "win32",
        resolveLocalCoverPath,
      });

      harness.push(
        makeSnapshot({
          track: {
            albumTitle: "Album 1",
            artistNames: ["Artist 1"],
            artworkUrl: "https://p1.music.126.net/first.jpg",
            id: "track-1",
            title: "Song 1",
          },
        }),
        { positionMs: 0, rate: 1, sampledAtMs: 1_000, timelineRevision: 1 },
      );
      harness.setNow(4_000);
      harness.push(
        makeSnapshot({
          track: {
            albumTitle: "Album 2",
            artistNames: ["Artist 2"],
            artworkUrl: "https://p1.music.126.net/second.jpg",
            id: "track-2",
            title: "Song 2",
          },
        }),
        { positionMs: 2_000, rate: 1, sampledAtMs: 4_000, timelineRevision: 2 },
      );

      resolveFirst(Buffer.from([1, 2, 3]));
      await Promise.resolve();
      await Promise.resolve();
      expect(harness.nativeClient.mediaCtrlSetMetadata).toHaveBeenCalledTimes(2);

      const secondBytes = Buffer.from([4, 5, 6]);
      harness.setNow(6_000);
      resolveSecond(secondBytes);
      await Promise.resolve();
      await Promise.resolve();

      expect(harness.nativeClient.mediaCtrlSetMetadata).toHaveBeenLastCalledWith({
        album: "Album 2",
        artist: "Artist 2",
        coverData: secondBytes,
        coverUrl: "https://p1.music.126.net/second.jpg",
        durationMs: 180_000,
        title: "Song 2",
      });
      expect(harness.nativeClient.mediaCtrlSetPlaybackState).toHaveBeenLastCalledWith(true, 1);

      harness.push(
        makeSnapshot({
          track: {
            albumTitle: "Album 3",
            artistNames: ["Artist 3"],
            artworkUrl: "scopify-cache://covers/cached.jpg",
            id: "track-3",
            title: "Song 3",
          },
        }),
        { positionMs: 0, rate: 1, sampledAtMs: 6_000, timelineRevision: 3 },
      );
      await vi.waitFor(() => {
        expect(harness.nativeClient.mediaCtrlSetMetadata).toHaveBeenLastCalledWith({
          album: "Album 3",
          artist: "Artist 3",
          coverData: localBytes,
          coverUrl: "scopify-cache://covers/cached.jpg",
          durationMs: 180_000,
          title: "Song 3",
        });
      });
      expect(resolveLocalCoverPath).toHaveBeenCalledWith("scopify-cache://covers/cached.jpg");
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("updates timeline and playback rate when playback rate changes while playing", () => {
    const harness = createHarness({ fetchCover: async () => null });

    harness.push(makeSnapshot({ isPlaying: true, phase: "playing" }), {
      positionMs: 10_000,
      rate: 1,
      sampledAtMs: 1_000,
      timelineRevision: 1,
    });
    harness.callOrder.length = 0;

    harness.setNow(3_000);
    harness.push(makeSnapshot({ isPlaying: true, phase: "playing" }), {
      positionMs: 12_000,
      rate: 1.5,
      sampledAtMs: 3_000,
      timelineRevision: 1,
    });

    expect(harness.callOrder).toEqual(["timeline:12000/180000", "state:true@1.5"]);
  });

  it("dispatches seek commands to PlaybackGateway on win32", () => {
    const harness = createHarness({ fetchCover: async () => null, platform: "win32" });

    harness.emitCommand("seek:67890");
    expect(harness.playback.seek).toHaveBeenCalledTimes(1);
    expect(harness.playback.seek).toHaveBeenCalledWith(67_890);
  });
});
