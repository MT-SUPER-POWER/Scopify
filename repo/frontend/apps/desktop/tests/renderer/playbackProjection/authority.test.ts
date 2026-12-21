import { describe, expect, it, vi } from "vitest";

import { PlaybackAuthority } from "@/lib/playbackProjection/authority";
import type { PlaybackMediaPort, PlaybackMediaSample } from "@/types/playback/mediaPort";
import type { PlaybackSessionState } from "@shared/contract";

function createFakeMediaPort(initial: PlaybackMediaSample) {
  let sample = { ...initial };
  const pause = vi.fn(() => {
    sample = { ...sample, paused: true };
  });
  const play = vi.fn(async () => {
    sample = { ...sample, paused: false };
  });
  const seek = vi.fn((positionMs: number) => {
    sample = { ...sample, positionMs };
  });
  const setVolume = vi.fn((volume: number) => {
    sample = { ...sample, volume };
  });
  const port: PlaybackMediaPort = {
    getSample: () => ({ ...sample }),
    pause,
    play,
    seek,
    setVolume,
    subscribe: () => () => {},
  };
  return { pause, play, port, seek, setVolume };
}

function createState(overrides: Partial<PlaybackSessionState> = {}): PlaybackSessionState {
  return {
    canControl: true,
    durationMs: 225_000,
    liked: false,
    lyrics: null,
    lyricsVersion: null,
    phase: "playing",
    track: {
      artistNames: ["Artist"],
      id: "track-2",
      title: "Track 2",
    },
    volume: 80,
    ...overrides,
  };
}

describe("PlaybackAuthority.beginSession preserveLiveMedia", () => {
  it("does not pause or seek live output when adopting a native transition", () => {
    const media = createFakeMediaPort({
      durationMs: 225_000,
      ended: false,
      errorMessage: null,
      paused: false,
      playbackRate: 1,
      positionMs: 1_900,
      volume: 80,
    });
    const published: unknown[] = [];
    const authority = new PlaybackAuthority({
      clock: { nowMs: () => 1_000 },
      media: media.port,
      publish: (message) => published.push(message),
      scheduler: {
        clearInterval: () => {},
        setInterval: () => 1,
      },
    });

    authority.start(
      createState({
        durationMs: 153_000,
        track: { artistNames: ["Artist"], id: "track-1", title: "Track 1" },
      }),
    );
    media.pause.mockClear();
    media.seek.mockClear();

    authority.beginSession(createState(), {
      positionMs: 1_900,
      preserveLiveMedia: true,
      reason: "track-change",
    });

    expect(media.pause).not.toHaveBeenCalled();
    expect(media.seek).not.toHaveBeenCalled();
    expect(media.setVolume).toHaveBeenCalledWith(80);
    expect(published.length).toBeGreaterThan(0);

    // Normal track change still pauses and seeks to 0.
    authority.beginSession(
      createState({ track: { artistNames: ["A"], id: "track-3", title: "T3" } }),
      {
        positionMs: 0,
        reason: "track-change",
      },
    );
    expect(media.pause).toHaveBeenCalledTimes(1);
    expect(media.seek).toHaveBeenCalledWith(0);

    authority.stop();
  });
});
