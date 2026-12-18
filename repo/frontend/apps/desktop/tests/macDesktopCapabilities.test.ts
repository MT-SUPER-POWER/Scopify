import type { BrowserWindow } from "electron";
import { expect, test, vi } from "vitest";
import { getDesktopBridgeCapabilities } from "@shared/contract/bridge";

const capabilities = new Set(getDesktopBridgeCapabilities("darwin"));

test("macOS keeps desktop lyrics and wallpaper without Windows controls or Dynamic Island", () => {
  expect(capabilities.has("desktop-lyrics")).toBe(true);
  expect(capabilities.has("desktop-playback-wallpaper")).toBe(true);
  expect(capabilities.has("desktop-icons")).toBe(false);
  expect(capabilities.has("dynamic-island")).toBe(false);
  expect(capabilities.has("taskbar-lyric")).toBe(false);
});

test("macOS rejects legacy island IPC without creating a window or changing preferences", async () => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  vi.doMock("electron", () => ({
    ipcMain: { handle: handlers.set.bind(handlers) },
  }));
  vi.doMock("@main/constants", () => ({}));
  vi.doMock("@main/utils/logger", () => ({}));
  vi.doMock("@main/utils/userDataJson", () => ({}));
  vi.doMock("@main/window/tray", () => ({}));
  const original = process.platform;
  try {
    Object.defineProperty(process, "platform", { value: "darwin" });
    const { initializeDynamicIslandCompanion, getDynamicIslandWindow } =
      await import("@main/window/dynamicIsland");
    initializeDynamicIslandCompanion({} as BrowserWindow, { rendererBaseUrl: "http://localhost" });
    expect(handlers.get("dynamic-island:open")?.()).toBe(false);
    expect(handlers.get("dynamic-island:toggle")?.()).toBe(false);
    expect(handlers.get("dynamic-island:update-preferences")?.({}, { enabled: true })).toBeNull();
    expect(getDynamicIslandWindow()).toBeNull();
  } finally {
    Object.defineProperty(process, "platform", { value: original });
  }
});
