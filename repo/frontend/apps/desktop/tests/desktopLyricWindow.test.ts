import { describe, expect, test, vi } from "vitest";

vi.mock("electron", () => ({
  app: { getPath: () => "/tmp" },
  BrowserWindow: class {},
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  powerSaveBlocker: { isStarted: () => false, start: () => 0, stop: vi.fn() },
  screen: {
    getCursorScreenPoint: () => ({ x: 0, y: 0 }),
    getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }),
    getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }),
    on: vi.fn(),
    removeListener: vi.fn(),
  },
}));

vi.mock("@main/constants", () => ({
  __iconWindow: "",
  __preloadScript: "",
}));

vi.mock("@main/utils/logger", () => ({
  windowLog: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

vi.mock("@main/window/tray", () => ({
  getTrayWindow: () => null,
}));

import {
  applyMacWorkspaceBehavior,
  clampBoundsToWorkArea,
} from "../electron/main/window/desktopLyric";

describe("applyMacWorkspaceBehavior", () => {
  test("enables all workspaces on macOS without transforming process type", () => {
    const setVisibleOnAllWorkspaces = vi.fn();

    applyMacWorkspaceBehavior({ setVisibleOnAllWorkspaces }, true, "darwin");
    applyMacWorkspaceBehavior({ setVisibleOnAllWorkspaces }, false, "darwin");

    expect(setVisibleOnAllWorkspaces).toHaveBeenNthCalledWith(1, true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    expect(setVisibleOnAllWorkspaces).toHaveBeenNthCalledWith(2, true, {
      visibleOnFullScreen: false,
      skipTransformProcessType: true,
    });
  });

  test("does nothing on non-macOS platforms", () => {
    const setVisibleOnAllWorkspaces = vi.fn();

    applyMacWorkspaceBehavior({ setVisibleOnAllWorkspaces }, true, "win32");
    applyMacWorkspaceBehavior({ setVisibleOnAllWorkspaces }, true, "linux");

    expect(setVisibleOnAllWorkspaces).not.toHaveBeenCalled();
  });
});

describe("clampBoundsToWorkArea", () => {
  test("clamps off-screen coordinates including negative secondary display bounds", () => {
    const secondary = { x: -1920, y: -1080, width: 1920, height: 1040 };

    expect(
      clampBoundsToWorkArea({ x: -2400, y: -1200, width: 892, height: 160 }, secondary),
    ).toEqual({
      x: -1920,
      y: -1080,
      width: 892,
      height: 160,
    });

    expect(clampBoundsToWorkArea({ x: -200, y: 100, width: 892, height: 160 }, secondary)).toEqual({
      x: -892,
      y: -200,
      width: 892,
      height: 160,
    });
  });

  test("shrinks width to fit narrow workArea while preserving height", () => {
    const narrow = { x: 0, y: 24, width: 640, height: 480 };

    expect(clampBoundsToWorkArea({ x: 100, y: 50, width: 892, height: 160 }, narrow)).toEqual({
      x: 0,
      y: 50,
      width: 640,
      height: 160,
    });
  });
});
