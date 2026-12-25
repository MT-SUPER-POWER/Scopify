import type { BrowserWindow } from "electron";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  setMainWindowTitleBarOverlayVisible,
  setMainWindowTitleBarSymbolColor,
} from "../electron/main/window/mainWindowTitleBarOverlay";

const TRANSPARENT = "rgba(0,0,0,0)";

function createFakeWindow(setTitleBarOverlay = vi.fn()) {
  const window = {
    isDestroyed: () => false,
    setTitleBarOverlay,
  } as unknown as BrowserWindow;
  return { setTitleBarOverlay, window };
}

describe("main window title bar overlay", () => {
  const originalPlatform = process.platform;

  beforeEach(() => {
    Object.defineProperty(process, "platform", { value: "win32" });
  });

  afterEach(() => {
    Object.defineProperty(process, "platform", { value: originalPlatform });
  });

  test("hiding makes the window button symbols transparent", () => {
    const { setTitleBarOverlay, window } = createFakeWindow();

    setMainWindowTitleBarOverlayVisible(window, false);

    expect(setTitleBarOverlay).toHaveBeenCalledTimes(1);
    expect(setTitleBarOverlay).toHaveBeenCalledWith({
      color: TRANSPARENT,
      height: 56,
      symbolColor: TRANSPARENT,
    });
  });

  test("restoring while already visible does nothing", () => {
    const { setTitleBarOverlay, window } = createFakeWindow();

    setMainWindowTitleBarOverlayVisible(window, true);

    expect(setTitleBarOverlay).not.toHaveBeenCalled();
  });

  test("theme colors set while hidden are applied when the buttons return", () => {
    const { setTitleBarOverlay, window } = createFakeWindow();

    setMainWindowTitleBarOverlayVisible(window, false);
    setTitleBarOverlay.mockClear();
    setMainWindowTitleBarSymbolColor(window, "#111111");
    expect(setTitleBarOverlay).not.toHaveBeenCalled();

    setMainWindowTitleBarOverlayVisible(window, true);
    expect(setTitleBarOverlay).toHaveBeenCalledTimes(1);
    expect(setTitleBarOverlay).toHaveBeenCalledWith({
      color: TRANSPARENT,
      height: 56,
      symbolColor: "#111111",
    });
  });

  test("theme colors are applied immediately while the buttons are visible", () => {
    const { setTitleBarOverlay, window } = createFakeWindow();

    setMainWindowTitleBarSymbolColor(window, "#ffffff");

    expect(setTitleBarOverlay).toHaveBeenCalledWith({
      color: TRANSPARENT,
      height: 56,
      symbolColor: "#ffffff",
    });
  });

  test("windows without an overlay are ignored", () => {
    const { window } = createFakeWindow(
      vi.fn(() => {
        throw new TypeError("Titlebar overlay is not enabled");
      }),
    );

    expect(() => setMainWindowTitleBarOverlayVisible(window, false)).not.toThrow();
  });

  test("other errors still surface", () => {
    const { window } = createFakeWindow(
      vi.fn(() => {
        throw new TypeError("Could not parse color as CSS color");
      }),
    );

    expect(() => setMainWindowTitleBarSymbolColor(window, "nope")).toThrow(TypeError);
  });

  test("macOS leaves the overlay untouched", () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    const { setTitleBarOverlay, window } = createFakeWindow();

    setMainWindowTitleBarOverlayVisible(window, false);
    setMainWindowTitleBarSymbolColor(window, "#111111");

    expect(setTitleBarOverlay).not.toHaveBeenCalled();
  });
});
