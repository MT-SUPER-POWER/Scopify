import { afterEach, describe, expect, it, vi } from "vitest";

import { prefetchNextLyricSpans } from "@/hooks/player/useAutoMixTransition";
import type { LyricSource } from "@/types/lyrics/model";
import type { PlayerTrack } from "@/types/player/model";

const sampleTrack: PlayerTrack = {
  album: null,
  artists: [],
  durationMs: 200_000,
  ref: { id: "42", kind: "track", provider: "netease" },
  title: "Next Track",
};

const sampleLyric: LyricSource = {
  code: 200,
  lrc: {
    lyric: "[00:01.00]First line\n[00:04.50]Second line",
    version: 1,
  },
};

afterEach(() => {
  vi.useRealTimers();
});

describe("prefetchNextLyricSpans", () => {
  it("converts fetched LRC lyrics into LyricTimingSpan entries", async () => {
    const controller = new AbortController();
    const loadLyric = vi.fn(async (_track: PlayerTrack, signal: AbortSignal) => {
      expect(signal.aborted).toBe(false);
      return sampleLyric;
    });

    const spans = await prefetchNextLyricSpans(sampleTrack, {
      loadLyric,
      signal: controller.signal,
    });

    expect(loadLyric).toHaveBeenCalledTimes(1);
    expect(spans).toEqual([
      { startSec: 1, endSec: 4.5, text: "First line" },
      { startSec: 4.5, endSec: 9.5, text: "Second line" },
    ]);
  });

  it("converts YRC word-timed lyrics and skips pure music results", async () => {
    const controller = new AbortController();
    const yrcLyric: LyricSource = {
      code: 200,
      yrc: {
        lyric: "[2000,3000](2000,1500,0)Hel(3500,1500,0)lo",
        version: 1,
      },
    };

    const yrcSpans = await prefetchNextLyricSpans(sampleTrack, {
      loadLyric: async () => yrcLyric,
      signal: controller.signal,
    });
    expect(yrcSpans).toEqual([{ startSec: 2, endSec: 5, text: "Hello" }]);

    const pureMusicSpans = await prefetchNextLyricSpans(sampleTrack, {
      loadLyric: async () => ({ code: 200, pureMusic: true }),
      signal: controller.signal,
    });
    expect(pureMusicSpans).toEqual([]);
  });

  it("falls back to [] on rejected or synchronously throwing lyric fetch", async () => {
    const controller = new AbortController();

    const rejected = await prefetchNextLyricSpans(sampleTrack, {
      loadLyric: async () => {
        throw new Error("network down");
      },
      signal: controller.signal,
    });
    expect(rejected).toEqual([]);

    const syncThrown = await prefetchNextLyricSpans(sampleTrack, {
      loadLyric: () => {
        throw new Error("sync boom");
      },
      signal: controller.signal,
    });
    expect(syncThrown).toEqual([]);
  });

  it("falls back to [] on timeout, aborts the inner signal, and ignores late results", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let innerSignal: AbortSignal | undefined;
    let resolveLate!: (lyric: LyricSource | null) => void;

    const promise = prefetchNextLyricSpans(sampleTrack, {
      loadLyric: (_track, signal) => {
        innerSignal = signal;
        return new Promise<LyricSource | null>((resolve) => {
          resolveLate = resolve;
        });
      },
      signal: controller.signal,
      timeoutMs: 2_500,
    });

    await vi.advanceTimersByTimeAsync(2_500);
    const spans = await promise;

    expect(spans).toEqual([]);
    expect(innerSignal?.aborted).toBe(true);

    // Late resolution must be discarded without error.
    resolveLate(sampleLyric);
    await Promise.resolve();
  });

  it("swallows late rejections after timeout or abort", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let rejectLate!: (error: Error) => void;

    const promise = prefetchNextLyricSpans(sampleTrack, {
      loadLyric: () =>
        new Promise<LyricSource | null>((_resolve, reject) => {
          rejectLate = reject;
        }),
      signal: controller.signal,
      timeoutMs: 2_500,
    });

    await vi.advanceTimersByTimeAsync(2_500);
    expect(await promise).toEqual([]);

    rejectLate(new Error("late failure"));
    await Promise.resolve();
  });

  it("aborts cleanly when lookahead is cancelled and discards late lyric results", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let innerSignal: AbortSignal | undefined;
    let resolveLate!: (lyric: LyricSource | null) => void;

    const promise = prefetchNextLyricSpans(sampleTrack, {
      loadLyric: (_track, signal) => {
        innerSignal = signal;
        return new Promise<LyricSource | null>((resolve) => {
          resolveLate = resolve;
        });
      },
      signal: controller.signal,
      timeoutMs: 2_500,
    });

    controller.abort();
    const spans = await promise;

    expect(spans).toEqual([]);
    expect(innerSignal?.aborted).toBe(true);

    resolveLate(sampleLyric);
    await vi.advanceTimersByTimeAsync(2_500);
  });

  it("returns [] immediately when the parent signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const loadLyric = vi.fn(async () => sampleLyric);

    const spans = await prefetchNextLyricSpans(sampleTrack, {
      loadLyric,
      signal: controller.signal,
    });

    expect(spans).toEqual([]);
    expect(loadLyric).not.toHaveBeenCalled();
  });
});
