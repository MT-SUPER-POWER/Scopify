import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import type { PlaybackClockAnchor, PlaybackProjection } from "@shared/contract";

import type {
  SystemMediaControlsNativeClient,
  SystemMediaControlsNativeMetadata,
  SystemMediaControlsService,
  SystemMediaControlsServiceOptions,
} from "@/types/service/playback/systemMediaControls";

export type {
  SystemMediaControlsLogger,
  SystemMediaControlsNativeClient,
  SystemMediaControlsNativeMetadata,
  SystemMediaControlsService,
  SystemMediaControlsServiceOptions,
} from "@/types/service/playback/systemMediaControls";

const COVER_ARTWORK_SIZE = 512;
const SEEK_COMMAND_PREFIX = "seek:";
const nodeRequire = createRequire(import.meta.url);

function asSystemMediaControlsNativeClient(
  candidate: unknown,
): SystemMediaControlsNativeClient | null {
  if (!candidate || typeof candidate !== "object") return null;
  const record = candidate as Partial<SystemMediaControlsNativeClient>;
  if (
    typeof record.mediaCtrlInit !== "function" ||
    typeof record.mediaCtrlSetMetadata !== "function" ||
    typeof record.mediaCtrlSetPlaybackState !== "function" ||
    typeof record.mediaCtrlSetTimeline !== "function" ||
    typeof record.mediaCtrlClear !== "function" ||
    typeof record.mediaCtrlShutdown !== "function"
  ) {
    return null;
  }
  return record as SystemMediaControlsNativeClient;
}

function normalizeRemoteCoverUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.hostname.endsWith("music.126.net")) {
      parsed.protocol = "https:";
      parsed.searchParams.set("param", `${COVER_ARTWORK_SIZE}y${COVER_ARTWORK_SIZE}`);
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function defaultFetchCover(url: string): Promise<Buffer | null> {
  try {
    const electronModule = nodeRequire("electron") as {
      net?: { fetch: typeof fetch };
    };
    const fetcher = electronModule?.net?.fetch ?? fetch;
    const response = await fetcher(url);
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length > 0 ? bytes : null;
  } catch {
    return null;
  }
}

function computePositionMs(
  snapshot: PlaybackProjection,
  anchor: PlaybackClockAnchor | null,
  nowMs: number,
): number {
  let positionMs = anchor?.positionMs ?? snapshot.positionMs;
  if (anchor && snapshot.isPlaying) {
    positionMs += Math.max(0, nowMs - anchor.sampledAtMs) * (anchor.rate || 1);
  }
  const safePosition = Number.isFinite(positionMs) && positionMs > 0 ? positionMs : 0;
  if (snapshot.durationMs > 0 && Number.isFinite(snapshot.durationMs)) {
    return Math.min(safePosition, snapshot.durationMs);
  }
  return safePosition;
}

function resolvePlaybackRate(isPlaying: boolean, anchor: PlaybackClockAnchor | null): number {
  if (!isPlaying) return 0;
  if (anchor && Number.isFinite(anchor.rate) && anchor.rate > 0) return anchor.rate;
  return 1;
}

function buildMetadata(
  snapshot: PlaybackProjection,
  coverData: Buffer | null,
): SystemMediaControlsNativeMetadata | null {
  const track = snapshot.track;
  if (!track) return null;
  const durationMs =
    Number.isFinite(snapshot.durationMs) && snapshot.durationMs > 0
      ? snapshot.durationMs
      : undefined;
  return {
    album: track.albumTitle ?? "",
    artist: track.artistNames.filter(Boolean).join(" / "),
    ...(coverData ? { coverData } : {}),
    ...(track.artworkUrl ? { coverUrl: track.artworkUrl } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    title: track.title,
  };
}

function resolveNativeClient(
  options: SystemMediaControlsServiceOptions,
): SystemMediaControlsNativeClient | null {
  if (options.nativeClient) return options.nativeClient;
  if (!options.loader) return null;
  const loaded = options.loader.loadMediaCtrl();
  if (!loaded.available) {
    options.log?.warn("[system-media] native media-ctrl unavailable", loaded.diagnostic);
    return null;
  }
  const client = asSystemMediaControlsNativeClient(loaded.module);
  if (!client) {
    options.log?.warn("[system-media] native media-ctrl is missing required exports");
    return null;
  }
  return client;
}

/**
 * Bridges Main-process `PlaybackGateway` state and OS Now Playing / transport controls
 * (`MPNowPlayingInfoCenter` & `MPRemoteCommandCenter` on macOS, SMTC on Windows).
 */
export function initializeSystemMediaControlsService(
  options: SystemMediaControlsServiceOptions,
): SystemMediaControlsService {
  const platform = options.platform ?? process.platform;
  if (platform !== "win32" && platform !== "darwin") {
    return { dispose() {} };
  }

  const resolvedClient = resolveNativeClient(options);
  if (!resolvedClient) {
    return { dispose() {} };
  }
  const client: SystemMediaControlsNativeClient = resolvedClient;

  const now = options.now ?? (() => Date.now());
  const fetchCover = options.fetchCover ?? defaultFetchCover;

  let disposed = false;
  let wasActive = false;
  let lastTrackKey: string | null = null;
  let lastIsPlaying: boolean | null = null;
  let lastPlaybackRate: number | null = null;
  let lastTimelineRevision: number | null = null;
  let lastDurationMs: number | null = null;
  let coverCache: { data: Buffer | null; url: string } | null = null;
  let pendingCoverUrl: string | null = null;

  async function resolveCoverPath(rawUrl: string): Promise<string | null> {
    if (rawUrl.startsWith("file://")) {
      try {
        return fileURLToPath(rawUrl);
      } catch {
        return null;
      }
    }
    if (rawUrl.startsWith("scopify-cache://")) {
      return (await options.resolveLocalCoverPath?.(rawUrl)) ?? null;
    }
    return null;
  }

  async function loadCoverBytes(rawUrl: string): Promise<Buffer | null> {
    if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
      const normalized = normalizeRemoteCoverUrl(rawUrl);
      if (!normalized) return null;
      return fetchCover(normalized);
    }
    const localPath = await resolveCoverPath(rawUrl);
    if (!localPath) return null;
    try {
      const bytes = await readFile(localPath);
      return bytes.length > 0 ? bytes : null;
    } catch {
      return null;
    }
  }

  function ensureCoverArtwork(rawUrl: string | undefined) {
    if (!rawUrl) {
      coverCache = null;
      pendingCoverUrl = null;
      return;
    }
    if (coverCache?.url === rawUrl || pendingCoverUrl === rawUrl) return;
    pendingCoverUrl = rawUrl;
    void loadCoverBytes(rawUrl)
      .then((data) => {
        if (disposed || pendingCoverUrl !== rawUrl) return;
        pendingCoverUrl = null;
        coverCache = { data, url: rawUrl };
        if (!data) return;

        const snapshot = options.playback.getSnapshot();
        if (!snapshot?.track || snapshot.phase === "idle") return;
        if (snapshot.track.artworkUrl !== rawUrl) return;

        const metadata = buildMetadata(snapshot, data);
        if (!metadata) return;
        const durationMs =
          Number.isFinite(snapshot.durationMs) && snapshot.durationMs > 0 ? snapshot.durationMs : 0;
        const anchor = options.getPlaybackAnchor();
        const positionMs = computePositionMs(snapshot, anchor, now());
        const playbackRate = resolvePlaybackRate(snapshot.isPlaying, anchor);
        try {
          client.mediaCtrlSetMetadata(metadata);
          client.mediaCtrlSetTimeline(positionMs, durationMs);
          client.mediaCtrlSetPlaybackState(snapshot.isPlaying, playbackRate);
        } catch (error) {
          options.log?.warn("[system-media] failed to apply cover artwork", error);
        }
      })
      .catch((error) => {
        if (pendingCoverUrl === rawUrl) pendingCoverUrl = null;
        options.log?.warn("[system-media] cover fetch failed", error);
      });
  }

  function handleCommand(rawCommand: string) {
    if (disposed || typeof rawCommand !== "string") return;
    if (rawCommand.startsWith(SEEK_COMMAND_PREFIX)) {
      const ms = Number(rawCommand.slice(SEEK_COMMAND_PREFIX.length));
      if (Number.isFinite(ms) && ms >= 0) {
        void options.playback.seek(ms);
      }
      return;
    }
    switch (rawCommand) {
      case "play":
        void options.playback.play();
        break;
      case "pause":
      case "stop":
        void options.playback.pause();
        break;
      case "toggle":
        void options.playback.toggle();
        break;
      case "next":
        void options.playback.next();
        break;
      case "prev":
        void options.playback.previous();
        break;
    }
  }

  function resetTracking() {
    wasActive = false;
    lastTrackKey = null;
    lastIsPlaying = null;
    lastPlaybackRate = null;
    lastTimelineRevision = null;
    lastDurationMs = null;
    coverCache = null;
    pendingCoverUrl = null;
  }

  function sync() {
    if (disposed) return;
    const snapshot = options.playback.getSnapshot();
    const track = snapshot?.track ?? null;
    if (!snapshot || !track || snapshot.phase === "idle") {
      if (wasActive) {
        resetTracking();
        try {
          client.mediaCtrlClear();
        } catch (error) {
          options.log?.warn("[system-media] failed to clear now playing info", error);
        }
      }
      return;
    }

    const durationMs =
      Number.isFinite(snapshot.durationMs) && snapshot.durationMs > 0 ? snapshot.durationMs : 0;
    const artist = track.artistNames.filter(Boolean).join(" / ");
    const album = track.albumTitle ?? "";
    const coverUrl = track.artworkUrl;
    const trackKey = JSON.stringify([
      track.id,
      track.title,
      artist,
      album,
      coverUrl ?? "",
      durationMs,
    ]);
    const anchor = options.getPlaybackAnchor();
    const positionMs = computePositionMs(snapshot, anchor, now());
    const playbackRate = resolvePlaybackRate(snapshot.isPlaying, anchor);

    const activeCoverData = coverUrl && coverCache?.url === coverUrl ? coverCache.data : null;

    if (trackKey !== lastTrackKey) {
      const metadata = buildMetadata(snapshot, activeCoverData);
      if (!metadata) return;
      wasActive = true;
      lastTrackKey = trackKey;
      lastIsPlaying = snapshot.isPlaying;
      lastPlaybackRate = playbackRate;
      lastTimelineRevision = anchor?.timelineRevision ?? null;
      lastDurationMs = durationMs;
      try {
        client.mediaCtrlSetMetadata(metadata);
        client.mediaCtrlSetTimeline(positionMs, durationMs);
        client.mediaCtrlSetPlaybackState(snapshot.isPlaying, playbackRate);
      } catch (error) {
        options.log?.warn("[system-media] failed to update metadata", error);
      }
      ensureCoverArtwork(coverUrl);
      return;
    }

    const timelineRevision = anchor?.timelineRevision ?? null;
    const timelineChanged =
      timelineRevision !== lastTimelineRevision || durationMs !== lastDurationMs;
    const playingChanged = snapshot.isPlaying !== lastIsPlaying;
    const rateChanged = playbackRate !== lastPlaybackRate;

    if (timelineChanged || playingChanged || rateChanged) {
      lastTimelineRevision = timelineRevision;
      lastDurationMs = durationMs;
      try {
        client.mediaCtrlSetTimeline(positionMs, durationMs);
      } catch (error) {
        options.log?.warn("[system-media] failed to update timeline", error);
      }
    }
    if (playingChanged || rateChanged) {
      lastIsPlaying = snapshot.isPlaying;
      lastPlaybackRate = playbackRate;
      try {
        client.mediaCtrlSetPlaybackState(snapshot.isPlaying, playbackRate);
      } catch (error) {
        options.log?.warn("[system-media] failed to update playback state", error);
      }
    }
    ensureCoverArtwork(coverUrl);
  }

  let initialized = false;
  try {
    initialized = client.mediaCtrlInit((err, command) => {
      if (err) {
        options.log?.warn("[system-media] remote command callback error", err);
        return;
      }
      handleCommand(command);
    });
  } catch (error) {
    options.log?.warn("[system-media] failed to initialize native media controls", error);
    return { dispose() {} };
  }

  if (!initialized) {
    options.log?.warn("[system-media] native media controls reported initialization failure");
    return { dispose() {} };
  }

  options.log?.info(`[system-media] initialized native media controls (${platform})`);
  const unsubscribe = options.playback.subscribe(sync);
  sync();

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      resetTracking();
      try {
        client.mediaCtrlShutdown();
      } catch (error) {
        options.log?.warn("[system-media] failed to shut down native media controls", error);
      }
    },
  };
}
