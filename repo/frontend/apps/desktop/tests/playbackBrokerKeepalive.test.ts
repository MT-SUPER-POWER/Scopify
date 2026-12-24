import { afterEach, describe, expect, it, vi } from "vitest";

import { PLAYBACK_PROTOCOL_VERSION, type PlaybackBootstrap } from "@shared/contract";
import { createPlaybackBroker } from "../electron/main/service/playback/broker";
import type { PlaybackBrokerPort } from "../types/service/playback/broker/port";

function createFakeBrokerPort() {
  const sent: unknown[] = [];
  let onMessage: ((message: unknown) => void) | null = null;
  let onClose: (() => void) | null = null;

  const port: PlaybackBrokerPort = {
    close() {
      onClose?.();
    },
    onClose(listener) {
      onClose = listener;
      return () => {
        if (onClose === listener) onClose = null;
      };
    },
    onMessage(listener) {
      onMessage = listener;
      return () => {
        if (onMessage === listener) onMessage = null;
      };
    },
    postMessage(message) {
      sent.push(message);
    },
  };

  return {
    emit(message: unknown) {
      onMessage?.(message);
    },
    port,
    sent,
  };
}

function createBootstrap(sequence = 1): PlaybackBootstrap {
  return {
    anchor: {
      positionMs: 1_000,
      rate: 1,
      sampledAtMs: Date.now(),
      timelineRevision: 0,
    },
    authorityId: "authority-1",
    protocolVersion: PLAYBACK_PROTOCOL_VERSION,
    sequence,
    sessionId: "session-1",
    state: {
      canControl: true,
      durationMs: 180_000,
      liked: false,
      lyrics: null,
      lyricsVersion: null,
      phase: "playing",
      track: null,
      volume: 80,
    },
    type: "bootstrap",
  };
}

describe("playback broker clock-anchor keepalive", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("requests a clock anchor only when a replica is connected and the authority stalls", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T06:00:00Z"));

    const broker = createPlaybackBroker();
    const authority = createFakeBrokerPort();
    const replica = createFakeBrokerPort();

    broker.registerAuthority("main-authority", authority.port);
    authority.emit(createBootstrap(1));

    // No replicas attached: keepalive stays idle.
    vi.advanceTimersByTime(5_000);
    expect(authority.sent).toEqual([]);

    // Authority resumes publishing right before a replica joins.
    authority.emit({
      anchor: { positionMs: 2_000, rate: 1, sampledAtMs: Date.now(), timelineRevision: 0 },
      authorityId: "authority-1",
      protocolVersion: PLAYBACK_PROTOCOL_VERSION,
      sequence: 2,
      sessionId: "session-1",
      type: "clock-anchored",
    });
    const disconnectReplica = broker.registerReplica("companion:dynamic-island", replica.port);

    // Authority actively publishing every second: no extra keepalive request.
    vi.advanceTimersByTime(1_000);
    authority.emit({
      anchor: { positionMs: 3_000, rate: 1, sampledAtMs: Date.now(), timelineRevision: 0 },
      authorityId: "authority-1",
      protocolVersion: PLAYBACK_PROTOCOL_VERSION,
      sequence: 3,
      sessionId: "session-1",
      type: "clock-anchored",
    });
    vi.advanceTimersByTime(1_000);
    expect(authority.sent).toEqual([]);

    // Authority timer throttled in background: broker requests a lightweight clock anchor.
    vi.advanceTimersByTime(1_000);
    expect(authority.sent).toEqual([{ type: "request-clock-anchor" }]);

    // After replica disconnects, broker stops polling the authority.
    disconnectReplica();
    authority.sent.length = 0;
    vi.advanceTimersByTime(5_000);
    expect(authority.sent).toEqual([]);

    broker.dispose();
  });
});
