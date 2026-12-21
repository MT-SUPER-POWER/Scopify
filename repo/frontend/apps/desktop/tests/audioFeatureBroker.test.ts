import { expect, test } from "vitest";
import { createAudioFeatureBroker } from "../electron/main/service/audio/featureBroker";
import { attachNativeAudioFeaturePublisher } from "../electron/main/service/audio/featureBroker/nativePublisher";
import type { AudioFeatureBrokerPort } from "../types/service/audio/featureBroker/port";
import {
  isAudioFeatureDemand,
  type AudioFeatureFrameV1,
  type NativeAudioFftData,
} from "@shared/contract";

function port() {
  const messages: unknown[] = [];
  let receive: ((message: unknown) => void) | undefined;
  let onDisconnect: (() => void) | undefined;
  const transport: AudioFeatureBrokerPort = {
    onMessage(listener) {
      receive = listener;
      return () => {
        receive = undefined;
      };
    },
    onClose(listener) {
      onDisconnect = listener;
      return () => {
        onDisconnect = undefined;
      };
    },
    postMessage(value) {
      messages.push(value);
    },
    close() {
      onDisconnect?.();
    },
  };
  return {
    transport,
    messages,
    demand: () => messages.filter(isAudioFeatureDemand).map((message) => message.active),
    send: (message: unknown) => receive?.(message),
  };
}

const frame = (sequence: number): AudioFeatureFrameV1 => ({
  type: "audio-feature-frame",
  protocolVersion: 1,
  authorityId: "player",
  sessionId: "song",
  streamId: "stream",
  sequence,
  sampledAtMs: sequence * 33,
  spectrum: [1, 2],
  bass: 1,
  lowMid: 2,
  mid: 3,
  power: 4,
  treble: 5,
  vocal: 6,
});

test("publishes demand on the first and last subscription, without flicker on replacement", () => {
  const broker = createAudioFeatureBroker();
  const publisher = port();
  broker.registerPublisher("player", publisher.transport);
  publisher.send(frame(0));
  expect(broker.getDiagnostics().framesAccepted).toBe(0);
  const removeOld = broker.registerSubscriber("a", port().transport);
  const removeA = broker.registerSubscriber("a", port().transport);
  removeOld();
  const b = port();
  broker.registerSubscriber("b", b.transport);
  removeA();
  expect(publisher.demand()).toEqual([false, true]);
  b.transport.close();
  expect(publisher.demand()).toEqual([false, true, false]);
  expect(broker.getDiagnostics().subscriberCount).toBe(0);
  broker.dispose();
});

test("publisher reconnects inherit demand, retaining ACK backpressure and latest frame", () => {
  const broker = createAudioFeatureBroker();
  const sub = port();
  broker.registerSubscriber("controller", sub.transport);
  const old = broker.registerPublisher("main", port().transport);
  const publisher = port();
  broker.registerPublisher("main", publisher.transport);
  old();
  expect(publisher.demand()).toEqual([true]);
  publisher.send(frame(0));
  publisher.send(frame(1));
  publisher.send(frame(2));
  expect(sub.messages).toEqual([frame(0)]);
  sub.send({ type: "audio-feature-ack", sequence: 0, streamId: "stream" });
  expect(sub.messages).toEqual([frame(0), frame(2)]);
  expect(broker.getDiagnostics().pendingOverwrites).toBe(1);
  broker.dispose();
});

test("a failed demand message disconnects only the broken publisher", () => {
  const broker = createAudioFeatureBroker();
  broker.registerSubscriber("a", port().transport);
  const broken = port();
  broken.transport.postMessage = () => {
    throw new Error("closed");
  };
  broker.registerPublisher("main", broken.transport);
  expect(broker.getDiagnostics().activePublisherConnectionId).toBeNull();
  const next = port();
  broker.registerPublisher("main", next.transport);
  expect(next.demand()).toEqual([true]);
  broker.dispose();
});

test("native FFT publisher drives demand and forwards frames directly to subscribers", () => {
  const broker = createAudioFeatureBroker();
  const fftListeners = new Set<(data: NativeAudioFftData) => void>();
  const demandLog: Array<[string, boolean]> = [];
  const detach = attachNativeAudioFeaturePublisher({
    broker,
    getPlaybackIdentity: () => ({ authorityId: "auth-1", isPlaying: true, sessionId: "sess-1" }),
    nativeAudioHost: {
      setFftDemand: (consumer, active) => demandLog.push([consumer, active]),
      subscribeFft: (listener) => {
        fftListeners.add(listener);
        return () => fftListeners.delete(listener);
      },
    },
    nowMs: () => 1234,
  });

  const sub = port();
  broker.registerSubscriber("wallpaper", sub.transport);
  expect(demandLog).toEqual([
    ["wallpaper-broker", false],
    ["wallpaper-broker", true],
  ]);

  const bins = Array.from({ length: 128 }, () => 0.5);
  for (const listener of fftListeners) listener({ ldata: bins, rdata: bins });

  expect(sub.messages).toHaveLength(1);
  const delivered = sub.messages[0] as AudioFeatureFrameV1;
  expect(delivered.authorityId).toBe("auth-1");
  expect(delivered.sessionId).toBe("sess-1");
  expect(delivered.spectrum).toHaveLength(128);
  expect(delivered.sampledAtMs).toBe(1234);

  sub.transport.close();
  expect(demandLog.at(-1)).toEqual(["wallpaper-broker", false]);
  detach();
  broker.dispose();
});
