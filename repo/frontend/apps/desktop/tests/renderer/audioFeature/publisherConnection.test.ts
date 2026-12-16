import { expect, test } from "bun:test";
import type { AudioFeatureFrameV1, PlaybackProjection } from "@shared/contract";
import { createAudioFeaturePublisherConnection } from "@/lib/audioFeature/publisherConnection";
import { AudioFeatureSourceSampler } from "@/lib/audioFeature/source";

function setup() {
  let state: PlaybackProjection = {
    authorityId: "main",
    sessionId: "one",
    connection: "connected",
    isPlaying: true,
    canControl: true,
    durationMs: 60000,
    liked: false,
    lyrics: null,
    lyricsVersion: null,
    phase: "playing",
    positionMs: 0,
    track: null,
    volume: 80,
  };
  let samples = 0;
  const subscriptions = new Set<() => void>();
  const intervals = new Set<() => void>();
  const retries = new Set<() => void>();
  const ports: { demand: (active: boolean) => void; close: () => void }[] = [];
  const frames: AudioFeatureFrameV1[] = [];
  const sampler = new AudioFeatureSourceSampler({
    projection: {
      getSnapshot: () => state,
      subscribe(listener) {
        subscriptions.add(listener);
        return () => subscriptions.delete(listener);
      },
    },
    timer: {
      setInterval(callback, delay) {
        expect(delay).toBe(33);
        intervals.add(callback);
        return callback as unknown as ReturnType<typeof setInterval>;
      },
      clearInterval(handle) {
        intervals.delete(handle as unknown as () => void);
      },
    },
    getSource: () => ({
      readBands() {
        samples++;
        return { bass: 1, lowMid: 2, mid: 3, power: 4, spectrum: [5, 6], treble: 7, vocal: 8 };
      },
    }),
    publish(frame) {
      frames.push(frame);
      return true;
    },
  });
  const connection = createAudioFeaturePublisherConnection({
    connectionId: "main",
    reconnectDelayMs: 1000,
    sampler,
    timer: {
      setTimeout(callback) {
        retries.add(callback);
        return callback;
      },
      clearTimeout(handle) {
        retries.delete(handle as () => void);
      },
    },
    transport: {
      connect(_role, _id, demand, close) {
        ports.push({ demand, close });
        return () => {};
      },
    },
  });
  connection.start();
  return {
    frames,
    intervals,
    subscriptions,
    ports,
    connection,
    retries,
    samples: () => samples,
    tick() {
      for (const run of intervals) run();
    },
    update(patch: Partial<PlaybackProjection>) {
      state = { ...state, ...patch };
      for (const notify of subscriptions) notify();
    },
  };
}

test("only samples for active listeners, immediately on demand and after resume", () => {
  const t = setup();
  t.ports[0].demand(false);
  for (let i = 0; i < 1818; i++) t.tick();
  expect(t.samples()).toBe(0);
  expect(t.intervals.size).toBe(0);
  expect(t.subscriptions.size).toBe(0);
  t.ports[0].demand(true);
  t.ports[0].demand(true);
  expect(t.frames).toHaveLength(1);
  expect(t.intervals.size).toBe(1);
  t.tick();
  t.update({ isPlaying: false, phase: "paused" });
  expect(t.intervals.size).toBe(0);
  t.tick();
  expect(t.samples()).toBe(2);
  t.update({ isPlaying: true, phase: "playing" });
  expect(t.frames.map((frame) => frame.sequence)).toEqual([0, 1, 2]);
  expect(t.frames[2].streamId).toBe(t.frames[0].streamId);
  t.update({ connection: "disconnected" });
  expect(t.intervals.size).toBe(0);
  t.update({ connection: "connected", sessionId: "two" });
  expect(t.frames[3].sequence).toBe(0);
  expect(t.frames[3].sessionId).toBe("two");
  t.ports[0].demand(false);
  expect(t.subscriptions.size).toBe(0);
  expect(t.intervals.size).toBe(0);
  t.connection.dispose();
});

test("a disconnected port cannot restart sampling and a new port waits for demand", () => {
  const t = setup();
  t.ports[0].demand(true);
  t.ports[0].close();
  t.ports[0].demand(true);
  t.ports[0].close();
  expect(t.intervals.size).toBe(0);
  expect(t.retries.size).toBe(1);
  for (const retry of t.retries) retry();
  t.retries.clear();
  expect(t.ports).toHaveLength(2);
  expect(t.samples()).toBe(1);
  t.ports[1].demand(true);
  expect(t.frames[1].sequence).toBe(0);
  expect(t.frames[1].streamId).not.toBe(t.frames[0].streamId);
  t.ports[1].close();
  t.connection.dispose();
  t.ports[1].demand(true);
  expect(t.retries.size).toBe(0);
  expect(t.subscriptions.size).toBe(0);
  expect(t.intervals.size).toBe(0);
});
