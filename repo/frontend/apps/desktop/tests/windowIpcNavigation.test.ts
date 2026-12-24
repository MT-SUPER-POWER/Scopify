import type { BrowserWindow } from "electron";
import { beforeEach, describe, expect, test, vi } from "vitest";

const listeners = new Map<string, (...args: unknown[]) => void>();
const hideTrayWindow = vi.fn();
const presentMainWindow = vi.fn();
const ipcLogError = vi.fn();

vi.mock("electron", () => ({
  ipcMain: {
    handle: vi.fn(),
    on: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
      listeners.set(channel, listener);
    }),
  },
  nativeTheme: { themeSource: "dark" },
  screen: { getDisplayMatching: vi.fn(() => ({ displayFrequency: 60 })) },
}));

vi.mock("@main/utils/logger", () => ({
  ipcLog: { error: ipcLogError, info: vi.fn(), warn: vi.fn() },
}));

vi.mock("@main/window/login", () => ({ loginWindow: null }));
vi.mock("@main/window/mainWindow", () => ({ MAIN_WINDOW_TITLE_BAR_HEIGHT: 56 }));
vi.mock("@main/window/presentMainWindow", () => ({ presentMainWindow }));
vi.mock("@main/window/tray", () => ({ hideTrayWindow }));

const { registerWindowIpc } = await import("../electron/main/ipc/window");

function createFakeMainWindow() {
  const send = vi.fn();
  const window = {
    isDestroyed: () => false,
    webContents: {
      isDestroyed: () => false,
      send,
    },
  } as unknown as BrowserWindow;
  return { send, window };
}

describe("window IPC navigate-main-window", () => {
  beforeEach(() => {
    listeners.clear();
    hideTrayWindow.mockClear();
    presentMainWindow.mockClear();
    ipcLogError.mockClear();
  });

  test("hides tray, awaits onMainWindowRequested, then sends navigate-to", async () => {
    const order: string[] = [];
    hideTrayWindow.mockImplementation(() => order.push("hide-tray"));
    let resolveReveal!: () => void;
    const onMainWindowRequested = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          order.push("reveal-start");
          resolveReveal = () => {
            order.push("reveal-done");
            resolve();
          };
        }),
    );

    const { send, window } = createFakeMainWindow();
    send.mockImplementation(() => order.push("send-navigate"));

    registerWindowIpc(window, onMainWindowRequested);
    const handler = listeners.get("navigate-main-window");
    expect(handler).toBeDefined();

    handler!({}, "/setting");
    expect(hideTrayWindow).toHaveBeenCalledTimes(1);
    expect(onMainWindowRequested).toHaveBeenCalledTimes(1);
    expect(presentMainWindow).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    resolveReveal();
    await Promise.resolve();
    await Promise.resolve();

    expect(send).toHaveBeenCalledWith("navigate-to", "/setting");
    expect(order).toEqual(["hide-tray", "reveal-start", "reveal-done", "send-navigate"]);
  });

  test("falls back to presentMainWindow when onMainWindowRequested is omitted", async () => {
    const { send, window } = createFakeMainWindow();
    registerWindowIpc(window);
    const handler = listeners.get("navigate-main-window");
    expect(handler).toBeDefined();

    handler!({}, "/setting");
    await Promise.resolve();

    expect(hideTrayWindow).toHaveBeenCalledTimes(1);
    expect(presentMainWindow).toHaveBeenCalledWith(window);
    expect(send).toHaveBeenCalledWith("navigate-to", "/setting");
  });
});
