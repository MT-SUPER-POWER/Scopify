import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PLAYBACK_PROGRESS_SAMPLE_INTERVAL_MS } from "@/constants/performance";
import { createCompanionLyricClock } from "@/lib/lyrics/companionLyricClock";
import { ManualPlaybackClock } from "@/lib/playbackProjection/clock";
import { createPlaybackProjectionStore } from "@/lib/playbackProjection/externalStore";
import { subscribePlaybackFrames } from "@/lib/playbackProjection/frameClock";
import { createPlaybackReplica } from "@/lib/playbackProjection/replica";

const original = {
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
};
const frames = new Map<number, FrameRequestCallback>();
const timers = new Map<number, { due: number; callback: () => void }>();
let time: ManualPlaybackClock;
let id = 0;

beforeEach(() => {
  time = new ManualPlaybackClock();
  vi.spyOn(performance, "now").mockImplementation(() => time.nowMs());
  Object.assign(globalThis, {
    requestAnimationFrame(callback: FrameRequestCallback) {
      frames.set(++id, callback);
      return id;
    },
    cancelAnimationFrame(handle: number) {
      frames.delete(handle);
    },
    setTimeout(callback: () => void, ms: number) {
      timers.set(++id, { due: time.nowMs() + ms, callback });
      return id;
    },
    clearTimeout(handle: number) {
      timers.delete(handle);
    },
  });
});
afterEach(() => {
  Object.assign(globalThis, original);
  vi.spyOn(performance, "now").mockRestore();
  timers.clear();
  frames.clear();
});

function advance(to: number) {
  for (const [handle, timer] of timers) {
    if (timer.due > to) continue;
    timers.delete(handle);
    time.setNowMs(timer.due);
    timer.callback();
  }
  time.setNowMs(to);
  const pending = [...frames.values()];
  frames.clear();
  for (const frame of pending) frame(to);
}

function setup(rate = 1) {
  const replica = createPlaybackReplica({ clock: time, disconnectAfterMs: 60000 });
  const envelope = { protocolVersion: 1 as const, authorityId: "a", sessionId: "s" };
  replica.receive({
    ...envelope,
    type: "bootstrap",
    sequence: 1,
    state: {
      phase: "playing",
      durationMs: 60000,
      track: null,
      lyrics: null,
      lyricsVersion: null,
      liked: false,
      canControl: true,
      volume: 80,
    },
    anchor: { sampledAtMs: 0, positionMs: 0, rate, timelineRevision: 0 },
  });
  const store = createPlaybackProjectionStore(replica);
  const reads = vi.spyOn(store, "samplePositionMs");
  return { store, replica, reads, envelope };
}

test("staggered progress consumers and a full-rate stage use one clock per projection", () => {
  const { store, reads } = setup();
  const regular: number[] = [];
  const late: number[] = [];
  const stage: number[] = [];
  const intervalMs = PLAYBACK_PROGRESS_SAMPLE_INTERVAL_MS["30"];
  const off1 = subscribePlaybackFrames(store, { intervalMs, onPosition: (ms) => regular.push(ms) });
  advance(13);
  const off2 = subscribePlaybackFrames(store, { intervalMs, onPosition: (ms) => late.push(ms) });
  const offStage = subscribePlaybackFrames(store, {
    intervalMs: 0,
    onPosition: (ms) => stage.push(ms),
  });
  expect(regular).toEqual([0]);
  expect(late).toEqual([13]);
  reads.mockClear();
  for (let n = 1; n <= 144; n++) {
    expect(frames.size).toBe(1);
    advance(13 + (n * 1000) / 144);
  }
  expect(reads).toHaveBeenCalledTimes(144);
  expect(stage).toHaveLength(145);
  expect(regular).toHaveLength(31);
  expect(regular.slice(1)).toEqual(late.slice(1));
  offStage();
  off1();
  off2();
  expect(frames.size + timers.size).toBe(0);
  store.dispose();
});

test("fixed rates stay in sync at multiple refresh rates without replaying missed frames", () => {
  for (const hz of [60, 120, 144, 180]) {
    for (const setting of ["30", "60", "display"] as const) {
      time = new ManualPlaybackClock();
      const { store, reads } = setup();
      const samples: number[] = [];
      const stop = subscribePlaybackFrames(store, {
        intervalMs: PLAYBACK_PROGRESS_SAMPLE_INTERVAL_MS[setting],
        onPosition: (ms) => samples.push(ms),
      });
      for (let n = 1; n <= hz * 2; n++) advance((n * 1000) / hz);
      expect(samples.length).toBe(1 + (setting === "display" ? hz : Number(setting)) * 2);
      expect(reads).toHaveBeenCalledTimes(samples.length);
      const before = samples.length;
      advance(5000);
      expect(samples.length).toBe(before + 1);
      expect(samples.at(-1)).toBe(5000);
      stop();
      store.dispose();
    }
  }
});

test("disposing the provider clears both deferred and frame-based work before child cleanup", () => {
  for (const intervalMs of [0, 1000 / 30]) {
    const { store } = setup();
    const stop = subscribePlaybackFrames(store, { intervalMs, onPosition: () => {} });
    expect(frames.size + timers.size).toBe(1);
    store.dispose();
    expect(frames.size + timers.size).toBe(0);
    stop();
  }
});

test("lyrics sleep between boundaries and follow offsets, playback rate, seeks and disconnects", () => {
  const { store, reads, replica, envelope } = setup(2);
  const lines = [
    { startTime: 1, endTime: 9, words: [], fullText: "long" },
    { startTime: 4, endTime: 5, words: [], fullText: "short" },
  ];
  const lyrics = createCompanionLyricClock(store, lines, 500);
  const stop = lyrics.subscribe(() => {});
  reads.mockClear();
  for (let i = 1; i <= 100; i++) advance(i * 7);
  expect(reads).not.toHaveBeenCalled();
  expect(lyrics.getSnapshot()).toBe(-1);
  advance(750);
  expect(lyrics.getSnapshot()).toBe(0);
  advance(2250);
  expect(lyrics.getSnapshot()).toBe(1);
  advance(2750);
  expect(lyrics.getSnapshot()).toBe(1);
  advance(2757);
  expect(lyrics.getSnapshot()).toBe(0);
  replica.receive({
    ...envelope,
    type: "timeline-discontinued",
    sequence: 2,
    reason: "seek",
    anchor: { sampledAtMs: time.nowMs(), positionMs: 500, rate: 0.5, timelineRevision: 1 },
  });
  expect(lyrics.getSnapshot()).toBe(-1);
  advance(4757);
  expect(lyrics.getSnapshot()).toBe(0);
  expect(timers.size).toBe(1);
  replica.disconnect();
  expect(timers.size + frames.size).toBe(0);
  stop();
  store.dispose();
});
