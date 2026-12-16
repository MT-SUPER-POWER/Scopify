import { afterEach, describe, expect, test, vi } from "vitest";
import { join } from "node:path";
import type { DiscordPresenceSnapshot, DiscordPresenceStatus } from "@shared/contract";
import {
  buildDiscordActivity,
  createDiscordPresenceController,
  getDiscordActivityKey,
  normalizeDiscordApplicationId,
  normalizeDiscordImageUrl,
  type DiscordNativeActivity,
  type DiscordNativeStatus,
  type DiscordPresenceNativeClient,
} from "../electron/main/service/discordPresence";
import { createNativeModuleLoader } from "../electron/main/service/nativeModules/loader";

const APP_ID = "123456789012345678";
const ALT_APP_ID = "987654321098765432";

function makeSnapshot(overrides: Partial<DiscordPresenceSnapshot> = {}): DiscordPresenceSnapshot {
  return {
    album: "OutRun",
    artist: "Kavinsky",
    coverUrl: "http://cdn.example.com/cover.jpg",
    durationMs: 258_000,
    isPlaying: true,
    positionMs: 12_000,
    sampledAtMs: 1_700_000_000_000,
    title: "Nightcall",
    ...overrides,
  };
}

function createMockNativeClient() {
  let state: DiscordNativeStatus = { applicationId: null, connected: false, error: null };
  let nextConnectResult: DiscordNativeStatus | null = null;
  let nextSetResult: DiscordNativeStatus | null = null;
  let nextClearResult: DiscordNativeStatus | null = null;

  const calls = {
    clear: 0,
    connect: [] as string[],
    disconnect: 0,
    setActivity: [] as DiscordNativeActivity[],
  };

  const client: DiscordPresenceNativeClient = {
    discordConnect: vi.fn(async (applicationId: string) => {
      calls.connect.push(applicationId);
      if (nextConnectResult) {
        const result = nextConnectResult;
        nextConnectResult = null;
        state = result;
        return result;
      }
      state = { applicationId, connected: true, error: null };
      return state;
    }),
    discordSetActivity: vi.fn(async (payload: DiscordNativeActivity) => {
      calls.setActivity.push(payload);
      if (nextSetResult) {
        const result = nextSetResult;
        nextSetResult = null;
        state = result;
        return result;
      }
      state = { applicationId: payload.applicationId, connected: true, error: null };
      return state;
    }),
    discordClearActivity: vi.fn(async () => {
      calls.clear += 1;
      if (nextClearResult) {
        const result = nextClearResult;
        nextClearResult = null;
        state = result;
        return result;
      }
      state = { ...state, connected: true, error: null };
      return state;
    }),
    discordDisconnect: vi.fn(async () => {
      calls.disconnect += 1;
      state = { applicationId: null, connected: false, error: null };
      return state;
    }),
    discordGetStatus: () => ({ ...state }),
  };

  return {
    calls,
    client,
    setNextClearResult(result: DiscordNativeStatus) {
      nextClearResult = result;
    },
    setNextConnectResult(result: DiscordNativeStatus) {
      nextConnectResult = result;
    },
    setNextSetResult(result: DiscordNativeStatus) {
      nextSetResult = result;
    },
  };
}

describe("Discord Presence helpers", () => {
  test("normalizes application IDs and rejects invalid values", () => {
    expect(normalizeDiscordApplicationId(`  ${APP_ID}  `)).toBe(APP_ID);
    expect(normalizeDiscordApplicationId("12345")).toBe("");
    expect(normalizeDiscordApplicationId("abc1234567890123456")).toBe("");
    expect(normalizeDiscordApplicationId("")).toBe("");
  });

  test("normalizes cover image URLs and filters local or unsupported origins", () => {
    expect(normalizeDiscordImageUrl("http://cdn.example.com/a.jpg")).toBe(
      "https://cdn.example.com/a.jpg",
    );
    expect(normalizeDiscordImageUrl("https://cdn.example.com/b.png")).toBe(
      "https://cdn.example.com/b.png",
    );
    expect(normalizeDiscordImageUrl("http://localhost:3000/a.jpg")).toBe("");
    expect(normalizeDiscordImageUrl("http://127.0.0.1:8080/a.jpg")).toBe("");
    expect(normalizeDiscordImageUrl("http://api.localhost/a.jpg")).toBe("");
    expect(normalizeDiscordImageUrl("file:///tmp/cover.jpg")).toBe("");
    expect(normalizeDiscordImageUrl(null)).toBe("");
  });

  test("maps playback snapshots into DiscordNativeActivity payloads", () => {
    const playing = buildDiscordActivity(makeSnapshot(), APP_ID);
    expect(playing).toEqual({
      applicationId: APP_ID,
      details: "Nightcall",
      endTimestampMs: 1_700_000_246_000,
      largeImageKey: "https://cdn.example.com/cover.jpg",
      largeImageText: "OutRun",
      smallImageText: "Playing",
      startTimestampMs: 1_699_999_988_000,
      state: "Kavinsky",
    });

    const paused = buildDiscordActivity(
      makeSnapshot({ isPlaying: false, artist: "Nightcall", album: "Nightcall" }),
      APP_ID,
    );
    expect(paused).toEqual({
      applicationId: APP_ID,
      details: "Nightcall",
      largeImageKey: "https://cdn.example.com/cover.jpg",
      largeImageText: "Scopify",
      smallImageText: "Paused",
      state: "Paused - Scopify",
    });

    expect(buildDiscordActivity(makeSnapshot({ title: "   " }), APP_ID)).toBeNull();
    expect(getDiscordActivityKey(null)).toBe("empty");
    expect(getDiscordActivityKey(playing)).not.toBe(getDiscordActivityKey(paused));
  });
});

describe("media-ctrl native module loader", () => {
  const originalOverride = process.env.SCOPIFY_MEDIA_CTRL_PATH;

  afterEach(() => {
    if (originalOverride === undefined) {
      delete process.env.SCOPIFY_MEDIA_CTRL_PATH;
    } else {
      process.env.SCOPIFY_MEDIA_CTRL_PATH = originalOverride;
    }
  });

  test("resolves Windows and macOS dev/packaged binary paths and env override", () => {
    delete process.env.SCOPIFY_MEDIA_CTRL_PATH;

    const winDev = createNativeModuleLoader({
      context: () => ({
        appPath: "/app",
        arch: "x64",
        isPackaged: false,
        platform: "win32",
        resourcesPath: "/resources",
      }),
    });
    expect(winDev.resolveMediaCtrlPaths()).toEqual([
      join("/app", "native", "media-ctrl", "scopify-media-ctrl.win32-x64-msvc.node"),
    ]);

    const macPackaged = createNativeModuleLoader({
      context: () => ({
        appPath: "/app",
        arch: "arm64",
        isPackaged: true,
        platform: "darwin",
        resourcesPath: "/resources",
      }),
    });
    expect(macPackaged.resolveMediaCtrlPaths()).toEqual([
      join("/resources", "native", "media-ctrl", "scopify-media-ctrl.darwin-arm64.node"),
    ]);

    process.env.SCOPIFY_MEDIA_CTRL_PATH = "/custom/scopify-media-ctrl.node";
    expect(macPackaged.resolveMediaCtrlPaths()).toEqual(["/custom/scopify-media-ctrl.node"]);
  });

  test("reports unsupported platforms and missing binaries cleanly", () => {
    delete process.env.SCOPIFY_MEDIA_CTRL_PATH;

    const linuxLoader = createNativeModuleLoader({
      context: () => ({
        appPath: "/app",
        arch: "x64",
        isPackaged: false,
        platform: "linux",
        resourcesPath: "/resources",
      }),
    });
    expect(linuxLoader.loadMediaCtrl()).toMatchObject({
      available: false,
      reason: "platform-unsupported",
    });

    const missingLoader = createNativeModuleLoader({
      context: () => ({
        appPath: "/non-existent-scopify-dir",
        arch: "x64",
        isPackaged: false,
        platform: "win32",
        resourcesPath: "/non-existent-scopify-resources",
      }),
    });
    expect(missingLoader.loadMediaCtrl()).toMatchObject({
      available: false,
      reason: "module-missing",
    });
  });
});

describe("createDiscordPresenceController", () => {
  test("publishes activity, throttles steady playback for 15s, and flushes on seek discontinuity", async () => {
    const mockNative = createMockNativeClient();
    const statuses: DiscordPresenceStatus[] = [];
    let currentTime = 1_700_000_000_000;

    const controller = createDiscordPresenceController({
      getApplicationId: () => APP_ID,
      isEnabled: () => true,
      nativeClient: mockNative.client,
      now: () => currentTime,
      onStatusChange: (next) => statuses.push(next),
    });

    const first = await controller.publishSnapshot(
      makeSnapshot({ positionMs: 10_000, sampledAtMs: currentTime }),
    );
    expect(first.connected).toBe(true);
    expect(first.error).toBeNull();
    expect(mockNative.calls.connect).toEqual([APP_ID]);
    expect(mockNative.calls.setActivity).toHaveLength(1);

    // 5 seconds later, continuous playback: should be throttled.
    currentTime += 5_000;
    await controller.publishSnapshot(
      makeSnapshot({ positionMs: 15_000, sampledAtMs: currentTime }),
    );
    expect(mockNative.calls.setActivity).toHaveLength(1);

    // Seek jump > 2s while still inside the 15s window: must bypass throttle.
    currentTime += 1_000;
    await controller.publishSnapshot(
      makeSnapshot({ positionMs: 60_000, sampledAtMs: currentTime }),
    );
    expect(mockNative.calls.setActivity).toHaveLength(2);

    // Steady playback 15s after the seek update: throttle window elapsed, updates again.
    currentTime += 15_000;
    await controller.publishSnapshot(
      makeSnapshot({ positionMs: 75_000, sampledAtMs: currentTime }),
    );
    expect(mockNative.calls.setActivity).toHaveLength(3);
    expect(statuses.some((entry) => entry.connected)).toBe(true);
  });

  test("clears activity on empty title and disconnects when disabled or destroyed", async () => {
    const mockNative = createMockNativeClient();
    let enabled = true;
    const controller = createDiscordPresenceController({
      getApplicationId: () => APP_ID,
      isEnabled: () => enabled,
      nativeClient: mockNative.client,
    });

    await controller.publishSnapshot(makeSnapshot());
    expect(mockNative.calls.setActivity).toHaveLength(1);

    // Empty title clears activity once and ignores duplicate empty snapshots.
    await controller.publishSnapshot(makeSnapshot({ title: "" }));
    await controller.publishSnapshot(makeSnapshot({ title: "   " }));
    expect(mockNative.calls.clear).toBe(1);

    // Disabling disconnects the native client and keeps configured=true.
    enabled = false;
    const disabledStatus = await controller.refresh();
    expect(mockNative.calls.disconnect).toBe(1);
    expect(disabledStatus.connected).toBe(false);
    expect(disabledStatus.enabled).toBe(false);
    expect(disabledStatus.configured).toBe(true);
    expect(disabledStatus.error).toBeNull();

    // Re-enable, reconnect, then destroy explicitly.
    enabled = true;
    await controller.publishSnapshot(makeSnapshot());
    expect(controller.getStatus().connected).toBe(true);
    await controller.destroy();
    expect(mockNative.calls.disconnect).toBe(2);
    expect(controller.getStatus().connected).toBe(false);
  });

  test("propagates native connection errors and missing module diagnostics cleanly", async () => {
    const missingLoader = {
      loadMediaCtrl: () => ({
        available: false as const,
        diagnostic: "The native media control module was not found.",
        reason: "module-missing" as const,
      }),
    };

    const missingController = createDiscordPresenceController({
      getApplicationId: () => APP_ID,
      isEnabled: () => true,
      loader: missingLoader,
    });

    const missingStatus = await missingController.testConnection();
    expect(missingStatus.connected).toBe(false);
    expect(missingStatus.error).toBe("The native media control module was not found.");

    const mockNative = createMockNativeClient();
    const statusHistory: DiscordPresenceStatus[] = [];
    let appId = APP_ID;

    const controller = createDiscordPresenceController({
      getApplicationId: () => appId,
      isEnabled: () => true,
      nativeClient: mockNative.client,
      onStatusChange: (next) => statusHistory.push(next),
    });

    mockNative.setNextConnectResult({
      applicationId: APP_ID,
      connected: false,
      error: "Discord IPC pipe not found",
    });

    const failedStatus = await controller.testConnection();
    expect(failedStatus.connected).toBe(false);
    expect(failedStatus.error).toBe("Discord IPC pipe not found");

    // Switching application ID connects to the new ID and clears the previous error.
    appId = ALT_APP_ID;
    const recoveredStatus = await controller.publishSnapshot(makeSnapshot());
    expect(recoveredStatus.connected).toBe(true);
    expect(recoveredStatus.applicationId).toBe(ALT_APP_ID);
    expect(recoveredStatus.error).toBeNull();
    expect(mockNative.calls.connect).toEqual([APP_ID, ALT_APP_ID]);
    expect(statusHistory.at(-1)?.connected).toBe(true);
  });
});
