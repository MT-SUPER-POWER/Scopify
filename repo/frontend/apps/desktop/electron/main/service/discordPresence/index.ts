import { createRequire } from "node:module";
import type { App } from "electron";
import type { DiscordNativeActivity, DiscordNativeStatus } from "@scopify/media-ctrl";
import type { DiscordPresenceSnapshot, DiscordPresenceStatus } from "@shared/contract";
import { createNativeModuleLoader } from "@main/service/nativeModules/loader";
import type {
  DiscordPresenceControllerOptions,
  DiscordPresenceNativeClient,
} from "@/types/service/discordPresence";

export type {
  DiscordNativeActivity,
  DiscordNativeStatus,
  DiscordPresenceControllerOptions,
  DiscordPresenceNativeClient,
} from "@/types/service/discordPresence";

const DISCORD_PRESENCE_UPDATE_INTERVAL_MS = 15_000;
const nodeRequire = createRequire(import.meta.url);

function resolveElectronApp(): Pick<App, "getAppPath" | "isPackaged"> | null {
  try {
    const electronModule = nodeRequire("electron") as { app?: App } | string;
    if (typeof electronModule === "object" && electronModule?.app) {
      return electronModule.app;
    }
  } catch {
    // Non-Electron runtime (e.g., Bun unit tests).
  }
  return null;
}

function createDefaultMediaCtrlLoader() {
  return createNativeModuleLoader({
    context: () => {
      const electronApp = resolveElectronApp();
      return {
        appPath: electronApp?.getAppPath() ?? process.cwd(),
        arch: process.arch,
        isPackaged: electronApp?.isPackaged ?? false,
        platform: process.platform,
        resourcesPath: process.resourcesPath ?? process.cwd(),
      };
    },
  });
}

function asDiscordNativeClient(candidate: unknown): DiscordPresenceNativeClient | null {
  if (!candidate || typeof candidate !== "object") return null;
  const record = candidate as Partial<DiscordPresenceNativeClient>;
  if (
    typeof record.discordConnect !== "function" ||
    typeof record.discordSetActivity !== "function" ||
    typeof record.discordClearActivity !== "function" ||
    typeof record.discordDisconnect !== "function"
  ) {
    return null;
  }
  return record as DiscordPresenceNativeClient;
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error);
}

export function normalizeDiscordApplicationId(value: string): string {
  const trimmed = value.trim();
  return /^\d{16,24}$/.test(trimmed) ? trimmed : "";
}

export function normalizeDiscordImageUrl(value: string | null): string {
  if (!value?.trim()) return "";

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    const hostname = url.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".localhost")
    ) {
      return "";
    }
    if (url.protocol === "http:") url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
}

function normalizeDiscordActivityText(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

function isDuplicateDiscordActivityText(value: string, existingValues: string[]) {
  const normalizedValue = normalizeDiscordActivityText(value);
  return (
    Boolean(normalizedValue) && existingValues.some((existing) => normalizedValue === existing)
  );
}

function buildDiscordSubtitle(snapshot: DiscordPresenceSnapshot) {
  const title = snapshot.title.trim();
  const normalizedTitle = normalizeDiscordActivityText(title);
  const artist = snapshot.artist.trim();
  if (!isDuplicateDiscordActivityText(artist, [normalizedTitle])) return artist || "Scopify";

  const album = snapshot.album.trim();
  if (!isDuplicateDiscordActivityText(album, [normalizedTitle])) return album;

  return "Scopify";
}

function buildDiscordCoverCaption(snapshot: DiscordPresenceSnapshot, subtitle: string) {
  const excludedValues = [
    normalizeDiscordActivityText(snapshot.title),
    normalizeDiscordActivityText(subtitle),
  ];
  const album = snapshot.album.trim();
  if (!isDuplicateDiscordActivityText(album, excludedValues)) return album;

  return "Scopify";
}

export function buildDiscordActivity(
  snapshot: DiscordPresenceSnapshot,
  applicationId = "",
): DiscordNativeActivity | null {
  const title = snapshot.title.trim();
  if (!title) return null;

  const subtitle = buildDiscordSubtitle(snapshot);
  const coverUrl = normalizeDiscordImageUrl(snapshot.coverUrl);
  const activity: DiscordNativeActivity = {
    applicationId: normalizeDiscordApplicationId(applicationId),
    details: title.slice(0, 128),
    smallImageText: snapshot.isPlaying ? "Playing" : "Paused",
    state: snapshot.isPlaying ? subtitle.slice(0, 128) : `Paused - ${subtitle.slice(0, 118)}`,
  };

  if (coverUrl) {
    activity.largeImageKey = coverUrl;
    activity.largeImageText = buildDiscordCoverCaption(snapshot, subtitle).slice(0, 128);
  }

  const durationMs = Math.max(0, snapshot.durationMs);
  const positionMs = Math.max(0, snapshot.positionMs);
  if (snapshot.isPlaying && durationMs > positionMs + 1_000) {
    const sampledAtMs = Number.isFinite(snapshot.sampledAtMs) ? snapshot.sampledAtMs : Date.now();
    activity.startTimestampMs = Math.max(0, sampledAtMs - positionMs);
    activity.endTimestampMs = sampledAtMs + durationMs - positionMs;
  }

  return activity;
}

export function getDiscordActivityKey(activity: DiscordNativeActivity | null): string {
  if (!activity) return "empty";
  return JSON.stringify({
    details: activity.details,
    largeImageKey: activity.largeImageKey,
    largeImageText: activity.largeImageText,
    state: activity.state,
  });
}

function hasPositionDiscontinuity(
  previous: DiscordPresenceSnapshot | null,
  current: DiscordPresenceSnapshot,
) {
  if (!previous || !previous.isPlaying || !current.isPlaying) return false;
  const elapsedMs = Math.max(0, current.sampledAtMs - previous.sampledAtMs);
  const expectedPositionMs = previous.positionMs + elapsedMs;
  return Math.abs(current.positionMs - expectedPositionMs) > 2_000;
}

interface ActiveNativeSession {
  applicationId: string;
  client: DiscordPresenceNativeClient;
}

export function createDiscordPresenceController({
  getApplicationId,
  isEnabled,
  loader,
  nativeClient,
  now,
  onStatusChange,
}: DiscordPresenceControllerOptions) {
  const getNow = now ?? (() => Date.now());
  const mediaCtrlLoader = loader ?? createDefaultMediaCtrlLoader();
  let resolvedNativeClient: DiscordPresenceNativeClient | null = nativeClient ?? null;
  let nativeLoadError: string | null = null;
  let hasActiveSession = false;
  let connectingPromise: Promise<ActiveNativeSession | null> | null = null;
  let currentApplicationId = "";
  let lastActivityKey = "";
  let lastSnapshot: DiscordPresenceSnapshot | null = null;
  let lastUpdateAtMs = 0;
  let status: DiscordPresenceStatus = {
    applicationId: null,
    configured: false,
    connected: false,
    enabled: false,
    error: null,
    updatedAtMs: getNow(),
  };

  function publishStatus(patch: Partial<DiscordPresenceStatus>) {
    const nextStatus: DiscordPresenceStatus = { ...status, ...patch, updatedAtMs: getNow() };
    const changed =
      nextStatus.applicationId !== status.applicationId ||
      nextStatus.configured !== status.configured ||
      nextStatus.connected !== status.connected ||
      nextStatus.enabled !== status.enabled ||
      nextStatus.error !== status.error;
    status = nextStatus;
    if (changed) onStatusChange?.({ ...status });
    return { ...status };
  }

  function applyNativeStatus(
    nativeStatus: DiscordNativeStatus,
    fallbackApplicationId: string | null = status.applicationId,
  ) {
    return publishStatus({
      applicationId: nativeStatus.applicationId ?? fallbackApplicationId,
      connected: nativeStatus.connected,
      error: nativeStatus.error ?? null,
    });
  }

  function resolveNativeClient():
    { client: DiscordPresenceNativeClient; error: null } | { client: null; error: string } {
    if (resolvedNativeClient) return { client: resolvedNativeClient, error: null };
    if (nativeLoadError) return { client: null, error: nativeLoadError };

    const loaded = mediaCtrlLoader.loadMediaCtrl();
    if (!loaded.available) {
      nativeLoadError = loaded.diagnostic;
      return { client: null, error: loaded.diagnostic };
    }

    const client = asDiscordNativeClient(loaded.module);
    if (!client) {
      nativeLoadError =
        "The loaded native media control module is missing required Discord RPC exports.";
      return { client: null, error: nativeLoadError };
    }

    resolvedNativeClient = client;
    return { client, error: null };
  }

  async function destroyClient() {
    connectingPromise = null;
    currentApplicationId = "";
    lastActivityKey = "";
    lastUpdateAtMs = 0;
    const shouldDisconnect = hasActiveSession || status.connected;
    hasActiveSession = false;
    if (!shouldDisconnect || !resolvedNativeClient) {
      if (status.connected) {
        publishStatus({ connected: false, error: null });
      }
      return;
    }

    try {
      await resolvedNativeClient.discordDisconnect();
    } catch {
      // Disconnecting is best effort.
    }
    publishStatus({ connected: false, error: null });
  }

  async function ensureConnected(): Promise<ActiveNativeSession | null> {
    const applicationId = normalizeDiscordApplicationId(getApplicationId());
    const enabled = isEnabled();
    publishStatus({
      applicationId: applicationId || null,
      configured: Boolean(applicationId),
      enabled,
    });

    if (!enabled || !applicationId) {
      await destroyClient();
      publishStatus({
        connected: false,
        error: enabled ? "A valid Discord Application ID is required." : null,
      });
      return null;
    }

    const resolved = resolveNativeClient();
    if (!resolved.client) {
      hasActiveSession = false;
      publishStatus({ connected: false, error: resolved.error });
      return null;
    }

    if (hasActiveSession && status.connected && currentApplicationId === applicationId) {
      return { applicationId, client: resolved.client };
    }
    if (connectingPromise && currentApplicationId === applicationId) {
      return connectingPromise;
    }

    if (currentApplicationId && currentApplicationId !== applicationId) {
      lastActivityKey = "";
      lastUpdateAtMs = 0;
    }

    const client = resolved.client;
    currentApplicationId = applicationId;
    connectingPromise = (async () => {
      try {
        const nativeStatus = await client.discordConnect(applicationId);
        hasActiveSession = nativeStatus.connected;
        applyNativeStatus(nativeStatus, applicationId);
        return nativeStatus.connected ? { applicationId, client } : null;
      } catch (error) {
        hasActiveSession = false;
        publishStatus({
          connected: false,
          error: describeError(error),
        });
        return null;
      } finally {
        connectingPromise = null;
      }
    })();
    return connectingPromise;
  }

  async function publishSnapshot(snapshot: DiscordPresenceSnapshot) {
    const previousSnapshot = lastSnapshot;
    lastSnapshot = snapshot;
    const active = await ensureConnected();
    if (!active) return { ...status };

    const activity = buildDiscordActivity(snapshot, active.applicationId);
    if (!activity) {
      if (lastActivityKey !== "empty") {
        try {
          const nativeStatus = await active.client.discordClearActivity();
          if (nativeStatus.connected) {
            lastActivityKey = "empty";
            lastUpdateAtMs = 0;
          } else {
            hasActiveSession = false;
          }
          applyNativeStatus(nativeStatus, active.applicationId);
        } catch (error) {
          hasActiveSession = false;
          publishStatus({
            connected: false,
            error: describeError(error),
          });
        }
      }
      return { ...status };
    }

    const activityKey = getDiscordActivityKey(activity);
    const currentTime = getNow();
    if (
      activityKey === lastActivityKey &&
      !hasPositionDiscontinuity(previousSnapshot, snapshot) &&
      currentTime - lastUpdateAtMs < DISCORD_PRESENCE_UPDATE_INTERVAL_MS
    ) {
      return { ...status };
    }

    try {
      const nativeStatus = await active.client.discordSetActivity(activity);
      if (nativeStatus.connected) {
        hasActiveSession = true;
        lastActivityKey = activityKey;
        lastUpdateAtMs = currentTime;
      } else {
        hasActiveSession = false;
      }
      applyNativeStatus(nativeStatus, active.applicationId);
    } catch (error) {
      hasActiveSession = false;
      publishStatus({
        connected: false,
        error: describeError(error),
      });
    }
    return { ...status };
  }

  async function testConnection() {
    await ensureConnected();
    return { ...status };
  }

  return {
    destroy: destroyClient,
    getStatus: () => ({ ...status }),
    publishSnapshot,
    refresh: () => (lastSnapshot ? publishSnapshot(lastSnapshot) : Promise.resolve({ ...status })),
    testConnection,
  };
}
