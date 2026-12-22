import { useEffect } from "react";

import { runtime } from "@/lib/runtime";
import { usePersonalFmStore } from "@/store/module/personalFm";
import { usePlayerStore } from "@/store/module/player";
import type { UseMediaSessionOptions } from "@/types/player/model";

const ARTWORK_SIZES = ["96x96", "128x128", "192x192", "256x256", "384x384", "512x512"] as const;

function buildArtwork(src: string | null | undefined): MediaImage[] {
  if (!src) return [];
  return ARTWORK_SIZES.map((sizes) => ({
    sizes,
    src,
    type: "image/jpeg",
  }));
}

/**
 * Bridges audio playback state, track metadata, and media control actions
 * with the browser Media Session API (and OS media transport controls like Windows SMTC).
 */
export function useMediaSession({ audioEngine, currentTrack, isPlaying }: UseMediaSessionOptions) {
  const usesNativeMediaControls = runtime.capabilities.has("native-audio");

  useEffect(() => {
    if (
      usesNativeMediaControls ||
      typeof window === "undefined" ||
      !("mediaSession" in navigator)
    ) {
      return;
    }

    const mediaSession = navigator.mediaSession;

    const setActionHandlerSafely = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null,
    ) => {
      try {
        mediaSession.setActionHandler(action, handler);
      } catch (error) {
        console.warn(`[MediaSession] Failed to bind ${action} handler`, error);
      }
    };

    setActionHandlerSafely("play", () => {
      usePlayerStore.getState().setIsPlaying(true);
    });

    setActionHandlerSafely("pause", () => {
      usePlayerStore.getState().setIsPlaying(false);
    });

    setActionHandlerSafely("previoustrack", () => {
      void usePlayerStore.getState().playPrev();
    });

    setActionHandlerSafely("nexttrack", () => {
      void usePersonalFmStore.getState().advance();
    });

    setActionHandlerSafely("stop", () => {
      usePlayerStore.getState().setIsPlaying(false);
    });

    setActionHandlerSafely("seekto", (details) => {
      if (details.seekTime != null && Number.isFinite(details.seekTime) && audioEngine) {
        void audioEngine.seek(Math.max(0, details.seekTime) * 1_000);
      }
    });

    setActionHandlerSafely("seekbackward", (details) => {
      if (!audioEngine) return;
      const offset = details.seekOffset ?? 10;
      const positionMs = audioEngine.getMediaSample().positionMs;
      void audioEngine.seek(Math.max(0, positionMs - offset * 1_000));
    });

    setActionHandlerSafely("seekforward", (details) => {
      if (!audioEngine) return;
      const offset = details.seekOffset ?? 10;
      const sample = audioEngine.getMediaSample();
      const maxMs = sample.durationMs > 0 ? sample.durationMs : Number.POSITIVE_INFINITY;
      void audioEngine.seek(Math.min(maxMs, sample.positionMs + offset * 1_000));
    });

    return () => {
      setActionHandlerSafely("play", null);
      setActionHandlerSafely("pause", null);
      setActionHandlerSafely("previoustrack", null);
      setActionHandlerSafely("nexttrack", null);
      setActionHandlerSafely("stop", null);
      setActionHandlerSafely("seekto", null);
      setActionHandlerSafely("seekbackward", null);
      setActionHandlerSafely("seekforward", null);
    };
  }, [audioEngine, usesNativeMediaControls]);

  useEffect(() => {
    if (
      usesNativeMediaControls ||
      typeof window === "undefined" ||
      !("mediaSession" in navigator)
    ) {
      return;
    }

    const mediaSession = navigator.mediaSession;

    if (!currentTrack) {
      try {
        mediaSession.metadata = null;
      } catch (error) {
        console.warn("[MediaSession] Failed to clear metadata", error);
      }
      return;
    }

    const artistName =
      currentTrack.artists
        ?.map((artist) => artist.name)
        .filter(Boolean)
        .join(" / ") || "未知歌手";
    const albumName = currentTrack.album?.title || "";
    const coverUrl = currentTrack.album?.coverUrl || "";

    try {
      mediaSession.metadata = new MediaMetadata({
        album: albumName,
        artist: artistName,
        artwork: buildArtwork(coverUrl),
        title: currentTrack.title || "未知曲目",
      });
    } catch (error) {
      console.warn("[MediaSession] Failed to update metadata", error);
    }
  }, [currentTrack, usesNativeMediaControls]);

  useEffect(() => {
    if (
      usesNativeMediaControls ||
      typeof window === "undefined" ||
      !("mediaSession" in navigator)
    ) {
      return;
    }

    try {
      navigator.mediaSession.playbackState = currentTrack
        ? isPlaying
          ? "playing"
          : "paused"
        : "none";
    } catch (error) {
      console.warn("[MediaSession] Failed to update playback state", error);
    }
  }, [currentTrack, isPlaying, usesNativeMediaControls]);

  useEffect(() => {
    if (
      usesNativeMediaControls ||
      typeof window === "undefined" ||
      !("mediaSession" in navigator) ||
      !("setPositionState" in navigator.mediaSession) ||
      !audioEngine
    ) {
      return;
    }

    const mediaSession = navigator.mediaSession;

    const updateFromEngine = () => {
      if (!currentTrack) return;
      const sample = audioEngine.getMediaSample();
      const durationSec =
        (currentTrack.durationMs ? currentTrack.durationMs / 1_000 : sample.durationMs / 1_000) ||
        0;
      const positionSec = sample.positionMs / 1_000;
      if (durationSec > 0 && Number.isFinite(durationSec) && positionSec <= durationSec) {
        try {
          mediaSession.setPositionState({
            duration: durationSec,
            playbackRate: sample.playbackRate || 1,
            position: Math.max(0, Math.min(positionSec, durationSec)),
          });
        } catch {
          // Ignore transient out-of-range position errors
        }
      }
    };

    updateFromEngine();
    return audioEngine.subscribeMedia((event) => {
      if (
        event.type === "time-update" ||
        event.type === "duration-change" ||
        event.type === "rate-change" ||
        event.type === "playing" ||
        event.type === "pause"
      ) {
        updateFromEngine();
      }
    });
  }, [audioEngine, currentTrack, usesNativeMediaControls]);
}
