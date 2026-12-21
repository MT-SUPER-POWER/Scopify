import {
  AUDIO_FEATURE_PROTOCOL_VERSION,
  fftDataToAudioFeatureBands,
  isAudioFeatureDemand,
  type AudioFeatureFrameV1,
} from "@shared/contract";

import type { NativeAudioHost } from "@/types/nativeAudio";
import type { AudioFeatureBroker } from "@/types/service/audio/featureBroker";
import type { AudioFeatureBrokerPort } from "@/types/service/audio/featureBroker/port";

const NATIVE_PUBLISHER_CONNECTION_ID = "main-native-audio-publisher";
const NATIVE_FFT_CONSUMER_ID = "wallpaper-broker";

export interface NativeAudioFeaturePlaybackIdentity {
  authorityId: string;
  isPlaying: boolean;
  sessionId: string;
}

export interface NativeAudioFeaturePublisherOptions {
  broker: Pick<AudioFeatureBroker, "registerPublisher">;
  getPlaybackIdentity: () => NativeAudioFeaturePlaybackIdentity | null;
  nativeAudioHost: Pick<NativeAudioHost, "setFftDemand" | "subscribeFft">;
  nowMs?: () => number;
}

/**
 * Publishes FFT frames produced by Main's Rust audio engine directly into the
 * Main-process audio feature broker, eliminating the Renderer round-trip timer.
 */
export function attachNativeAudioFeaturePublisher(
  options: NativeAudioFeaturePublisherOptions,
): () => void {
  const nowMs = options.nowMs ?? (() => Date.now());
  let disposed = false;
  let demandActive = false;
  let streamSequence = 0;
  let frameSequence = 0;
  let activeAuthorityId: string | null = null;
  let activeSessionId: string | null = null;
  let activeStreamId: string | null = null;
  let onBrokerMessage: ((message: unknown) => void) | null = null;
  let onBrokerClose: (() => void) | null = null;

  const port: AudioFeatureBrokerPort = {
    close() {
      onBrokerMessage = null;
      const close = onBrokerClose;
      onBrokerClose = null;
      close?.();
    },
    onClose(listener) {
      onBrokerClose = listener;
      return () => {
        if (onBrokerClose === listener) onBrokerClose = null;
      };
    },
    onMessage(listener) {
      onBrokerMessage = listener;
      return () => {
        if (onBrokerMessage === listener) onBrokerMessage = null;
      };
    },
    postMessage(value) {
      if (disposed || !isAudioFeatureDemand(value)) return;
      demandActive = value.active;
      options.nativeAudioHost.setFftDemand(NATIVE_FFT_CONSUMER_ID, value.active);
    },
  };

  const unregisterPublisher = options.broker.registerPublisher(
    NATIVE_PUBLISHER_CONNECTION_ID,
    port,
  );
  const unsubscribeFft = options.nativeAudioHost.subscribeFft((data) => {
    if (disposed || !demandActive || !onBrokerMessage) return;
    const identity = options.getPlaybackIdentity();
    if (!identity || !identity.isPlaying || !identity.authorityId || !identity.sessionId) return;

    if (
      activeAuthorityId !== identity.authorityId ||
      activeSessionId !== identity.sessionId ||
      !activeStreamId
    ) {
      activeAuthorityId = identity.authorityId;
      activeSessionId = identity.sessionId;
      streamSequence += 1;
      frameSequence = 0;
      activeStreamId = `native-fft-${streamSequence.toString(36)}`;
    }

    const bands = fftDataToAudioFeatureBands(data);
    const frame: AudioFeatureFrameV1 = {
      authorityId: identity.authorityId,
      bass: bands.bass,
      lowMid: bands.lowMid,
      mid: bands.mid,
      power: bands.power,
      protocolVersion: AUDIO_FEATURE_PROTOCOL_VERSION,
      sampledAtMs: nowMs(),
      sequence: frameSequence,
      sessionId: identity.sessionId,
      spectrum: bands.spectrum,
      streamId: activeStreamId,
      treble: bands.treble,
      type: "audio-feature-frame",
      vocal: bands.vocal,
    };
    frameSequence += 1;
    onBrokerMessage(frame);
  });

  return () => {
    if (disposed) return;
    disposed = true;
    demandActive = false;
    unsubscribeFft();
    options.nativeAudioHost.setFftDemand(NATIVE_FFT_CONSUMER_ID, false);
    unregisterPublisher();
  };
}
