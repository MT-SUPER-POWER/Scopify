import { useEffect } from "react";

import { usePlaybackProjectionStore } from "@/hooks/player/usePlaybackProjection";
import { createAudioFeaturePublisherConnection } from "@/lib/audioFeature/publisherConnection";
import { AudioFeatureSourceSampler } from "@/lib/audioFeature/source";
import { runtime } from "@/lib/runtime";

const PUBLISHER_CONNECTION_ID = "main-renderer-audio-feature-publisher";
const RECONNECT_DELAY_MS = 1_000;

/** Only the remote spectrum stream depends on controller demand. Folia samples locally. */
export function useDesktopPlaybackWallpaperAudioPublisher() {
  const projection = usePlaybackProjectionStore();

  useEffect(() => {
    const sampler = new AudioFeatureSourceSampler({
      projection,
      publish: (frame) => runtime.audioFeature.publish(frame),
    });
    const connection = createAudioFeaturePublisherConnection({
      connectionId: PUBLISHER_CONNECTION_ID,
      reconnectDelayMs: RECONNECT_DELAY_MS,
      sampler,
      transport: runtime.audioFeature,
    });

    connection.start();
    return () => connection.dispose();
  }, [projection]);
}
