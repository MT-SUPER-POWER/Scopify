import { useEffect } from "react";

import { scrobbleV1 } from "@/lib/providers/netease/api/scrobble";
import {
  createListeningScrobbleRequest,
  getTrackedListeningDelta,
} from "@/lib/player/listeningScrobble";
import { useLoginStatus } from "@/hooks/auth/useLoginStatus";
import type { UseListeningScrobbleOptions } from "@/types/listeningReport/scrobble";

/** Uploads one meaningful listening session without counting manual seeks as listening time. */
export function useListeningScrobble({ audioEngine, session }: UseListeningScrobbleOptions) {
  const isLoggedIn = useLoginStatus();

  useEffect(() => {
    if (!isLoggedIn || !session || !audioEngine) return;

    let hasSubmitted = false;
    let lastPositionSeconds: number | null = null;
    let listenedSeconds = 0;

    const recordProgress = () => {
      const currentPositionSeconds = audioEngine.getMediaSample().positionMs / 1_000;
      if (!Number.isFinite(currentPositionSeconds) || currentPositionSeconds < 0) return;
      if (lastPositionSeconds !== null) {
        listenedSeconds += getTrackedListeningDelta(lastPositionSeconds, currentPositionSeconds);
      }
      lastPositionSeconds = currentPositionSeconds;
    };

    const beginProgress = () => {
      const currentPositionSeconds = audioEngine.getMediaSample().positionMs / 1_000;
      lastPositionSeconds = Number.isFinite(currentPositionSeconds) ? currentPositionSeconds : null;
    };

    const submit = () => {
      if (hasSubmitted) return;
      recordProgress();
      const request = createListeningScrobbleRequest(session, listenedSeconds);
      if (!request) return;

      hasSubmitted = true;
      void scrobbleV1(request).catch((error: unknown) => {
        console.warn("[player] Failed to upload listening record", {
          error: error instanceof Error ? error.message : "Unknown error",
          songId: session.songId,
        });
      });
    };

    window.addEventListener("pagehide", submit);
    const unsubscribe = audioEngine.subscribeMedia((event) => {
      switch (event.type) {
        case "ended":
          submit();
          break;
        case "pause":
          recordProgress();
          break;
        case "playing":
          beginProgress();
          break;
        case "time-update":
          if (!audioEngine.getMediaSample().paused) recordProgress();
          break;
        default:
          break;
      }
    });
    return () => {
      submit();
      unsubscribe();
      window.removeEventListener("pagehide", submit);
    };
  }, [audioEngine, isLoggedIn, session]);
}
