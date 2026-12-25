import { screen, type BrowserWindow, type Rectangle } from "electron";
import type {
  ActiveWallpaperProfile,
  MainWindowState,
  ElectronDesktopPlaybackWallpaperDriver,
  ElectronDesktopPlaybackWallpaperDriverOptions,
} from "@/types/electronWallpaperDriver";
export type {
  ElectronDesktopPlaybackWallpaperDriver,
  ElectronDesktopPlaybackWallpaperDriverOptions,
} from "@/types/electronWallpaperDriver";

import type {
  DesktopPlaybackWallpaperSystemFallback,
  SystemWallpaperFallbackOperationResult,
} from "@/types/systemWallpaperFallback";
import { wallpaperLog } from "@main/utils/logger";
import { setMainWindowTitleBarOverlayVisible } from "@main/window/mainWindowTitleBarOverlay";
import type { DesktopPlaybackWallpaperDriver } from "@/types/service/desktop/wallpaper/service";
import { shouldUseDesktopPlaybackWallpaperSystemFallback } from "./fallbackPolicy";
import { createNativeWallpaperHost } from "./nativeWallpaperHost";
import { createMacDesktopPlaybackWallpaperDriver } from "./macDriver";
import {
  createAbortError,
  waitForExactWallpaperContentBounds,
  waitForWallpaperPresentation,
} from "./presentation";
import { createWindowsSystemWallpaperFallback } from "./systemWallpaperFallback";
import { resolveWallpaperTargetDisplay } from "./wallpaperTargetDisplay";

/** Selects the platform posture; both backends share the native Rust host and IPC capability. */
export function createElectronDesktopPlaybackWallpaperDriver(
  options: ElectronDesktopPlaybackWallpaperDriverOptions,
): ElectronDesktopPlaybackWallpaperDriver {
  if (process.platform === "darwin") return createMacDesktopPlaybackWallpaperDriver(options);

  const driver = createWindowsDriver(options);
  let pending: Promise<unknown> = Promise.resolve();
  return {
    isWallpaperActive: driver.isWallpaperActive,
    reconcile(preferences, context) {
      const operation = pending.then(() => driver.reconcile(preferences, context));
      pending = operation.catch(() => undefined);
      return operation;
    },
    async dispose() {
      await pending;
      await driver.dispose?.();
    },
  };
}

function createWindowsDriver(
  options: ElectronDesktopPlaybackWallpaperDriverOptions,
): ElectronDesktopPlaybackWallpaperDriver {
  const systemWallpaperFallback =
    options.systemWallpaperFallback === undefined
      ? process.platform === "win32"
        ? createWindowsSystemWallpaperFallback()
        : null
      : options.systemWallpaperFallback;
  let activeProfile: ActiveWallpaperProfile | null = null;
  let normalWindowState: MainWindowState | null = null;
  let operationRevision = 0;
  const nativeHost = createNativeWallpaperHost({
    onLost: (diagnostic) => options.onHostLost?.(diagnostic),
  });

  const getWindow = () => (options.mainWindow.isDestroyed() ? null : options.mainWindow);

  const restoreMainWindow = async ({ focus, signal }: { focus: boolean; signal?: AbortSignal }) => {
    const window = getWindow();
    const wasAttached = nativeHost.isAttached();
    const state = normalWindowState;
    const restoreStartedAt = Date.now();
    // 先藏起来再脱离桌面：样式恢复和缩回原尺寸都在看不见的状态下完成，不会露出一帧铺满全屏的画面
    if (window && wasAttached) window.hide();
    if (!(await nativeHost.detach(signal))) {
      const error = "The native wallpaper helper could not detach the main window.";
      wallpaperLog.error(`[desktop-playback-wallpaper] ${error}`);
      return { error, success: false } as const;
    }
    const detachMs = Date.now() - restoreStartedAt;

    activeProfile = null;
    normalWindowState = null;
    if (!window) return { changed: false, success: true } as const;

    window.setSkipTaskbar(false);
    setMainWindowTitleBarOverlayVisible(window, true);
    if (state) {
      window.setAlwaysOnTop(state.alwaysOnTop);
      window.setMovable(state.movable);
      window.setResizable(state.resizable);
      // Changing resizability refreshes Chromium's native size constraints on Windows.
      // Restore the configured minimum afterwards so detach does not leave it at 0×0.
      window.setMinimumSize(state.minimumSize[0], state.minimumSize[1]);
      window.setBounds(state.bounds);
      if (state.fullScreen) window.setFullScreen(true);
      else if (state.maximized) window.maximize();
      else if (state.minimized && !focus) window.minimize();
    }

    if (focus || state?.visible) {
      if (window.isMinimized()) window.restore();
      window.show();
      if (focus) window.focus();
    } else if (state || wasAttached) {
      // A disabled wallpaper also reconciles on startup. Hiding the unpainted
      // window then can suspend its first frame before Electron emits ready-to-show.
      window.hide();
    }
    if (wasAttached) {
      wallpaperLog.info("[desktop-playback-wallpaper] main window restored from Windows desktop", {
        bounds: state?.bounds ?? null,
        detachMs,
        totalMs: Date.now() - restoreStartedAt,
      });
    }
    return { changed: wasAttached, success: true } as const;
  };

  return {
    async dispose() {
      operationRevision += 1;
      systemWallpaperFallback?.dispose();
      await restoreMainWindow({ focus: false });
      await nativeHost.dispose();
    },

    isWallpaperActive() {
      return nativeHost.isAttached();
    },

    async reconcile(preferences, { reason, signal }) {
      const reconcileStartedAt = Date.now();
      operationRevision += 1;
      const revision = operationRevision;
      const hasVisibleLayer = preferences.layers.background || preferences.layers.lyrics;
      if (!preferences.enabled || !hasVisibleLayer) {
        const fallbackResult = await restoreSystemWallpaperFallback(
          systemWallpaperFallback,
          preferences.enabled ? "no-visible-layer" : "disabled",
          signal,
        );
        if (!fallbackResult.success) return toFallbackFault(fallbackResult);
        const restoreResult = await restoreMainWindow({
          focus: reason === "configure",
          signal,
        });
        if (!restoreResult.success) {
          return {
            diagnostic: restoreResult.error,
            retryable: true,
            state: "faulted",
          };
        }
        return null;
      }

      if (process.platform !== "win32") {
        systemWallpaperFallback?.restoreSync("unsupported-platform");
        await restoreMainWindow({ focus: reason === "configure", signal });
        return {
          diagnostic: "Desktop playback wallpaper requires Windows Explorer.",
          state: "unsupported",
        };
      }

      const window = getWindow();
      if (!window) {
        return {
          diagnostic: "The main window closed before it could enter wallpaper mode.",
          retryable: true,
          state: "faulted",
        };
      }

      // Folia 7452afd2: the wallpaper covers the display the main window is on, not always the
      // primary one. While attached, the window *is* the display, so the session's display and
      // the bounds captured before attach stand in for it.
      const attached = nativeHost.isAttached();
      const display =
        resolveWallpaperTargetDisplay({
          screen,
          sessionDisplayId: attached ? activeProfile?.displayId : null,
          windowBounds: attached ? normalWindowState?.bounds : readOrdinaryWindowBounds(window),
        }) ?? screen.getPrimaryDisplay();
      const nextProfile: ActiveWallpaperProfile = {
        bounds: { ...display.bounds },
        displayId: String(display.id),
      };
      if (nativeHost.isAttached() && activeProfile && profilesMatch(activeProfile, nextProfile)) {
        const fallbackResult = await reconcileSystemWallpaperFallback(
          systemWallpaperFallback,
          window,
          preferences,
          signal,
        );
        if (!fallbackResult.success) return toFallbackFault(fallbackResult);
        return { displayId: activeProfile.displayId, state: "running" };
      }

      const restoreResult = await restoreSystemWallpaperFallback(
        systemWallpaperFallback,
        "main-window-reconfigured",
        signal,
      );
      if (!restoreResult.success) return toFallbackFault(restoreResult);
      if (nativeHost.isAttached()) {
        const detachResult = await restoreMainWindow({ focus: false, signal });
        if (!detachResult.success) {
          return {
            diagnostic: detachResult.error,
            retryable: true,
            state: "faulted",
          };
        }
      }

      normalWindowState = captureMainWindowState(window);
      window.hide();
      if (window.isMinimized()) window.restore();
      if (window.isFullScreen()) window.setFullScreen(false);
      if (window.isMaximized()) window.unmaximize();
      window.setMinimumSize(0, 0);
      window.setMovable(false);
      window.setResizable(false);
      setMainWindowTitleBarOverlayVisible(window, false);
      window.setBounds(nextProfile.bounds);

      try {
        await waitForWallpaperPresentation(window, signal);
        throwIfSuperseded(signal, revision, operationRevision);
        const attachResult = await nativeHost.attach(window, signal);
        throwIfSuperseded(signal, revision, operationRevision);
        const contentBounds = await waitForExactWallpaperContentBounds(
          window,
          nextProfile.bounds,
          signal,
        );
        activeProfile = nextProfile;
        window.setAlwaysOnTop(false);
        window.setSkipTaskbar(true);
        window.showInactive();

        const fallbackResult = await reconcileSystemWallpaperFallback(
          systemWallpaperFallback,
          window,
          preferences,
          signal,
        );
        wallpaperLog.info("[desktop-playback-wallpaper] main window fallback settled", {
          elapsedMs: Date.now() - reconcileStartedAt,
          enabled: preferences.systemWallpaperFallback,
          success: fallbackResult.success,
        });
        throwIfSuperseded(signal, revision, operationRevision);
        if (!fallbackResult.success) {
          await restoreMainWindow({ focus: true, signal });
          return toFallbackFault(fallbackResult);
        }

        wallpaperLog.info("[desktop-playback-wallpaper] main window attached to Windows desktop", {
          displayId: nextProfile.displayId,
          elapsedMs: Date.now() - reconcileStartedAt,
          host: attachResult,
          contentBounds,
          layers: preferences.layers,
        });
        return { displayId: nextProfile.displayId, state: "running" };
      } catch (error) {
        wallpaperLog.error("[desktop-playback-wallpaper] reconcile failed", error);
        systemWallpaperFallback?.restoreSync("start-failure");
        await restoreMainWindow({ focus: !signal.aborted });
        if (signal.aborted || revision !== operationRevision) throw error;
        return {
          diagnostic: error instanceof Error ? error.message : String(error),
          retryable: true,
          state: "faulted",
        };
      }
    },
  };
}

/** A minimized window reports a parked off-screen rect; its restore rect is where it lives. */
function readOrdinaryWindowBounds(window: BrowserWindow): Rectangle {
  return window.isMinimized() ? window.getNormalBounds() : window.getBounds();
}

function captureMainWindowState(window: BrowserWindow): MainWindowState {
  const minimumSize = window.getMinimumSize();
  return {
    alwaysOnTop: window.isAlwaysOnTop(),
    bounds: window.isMaximized() ? window.getNormalBounds() : { ...window.getBounds() },
    fullScreen: window.isFullScreen(),
    maximized: window.isMaximized(),
    minimized: window.isMinimized(),
    minimumSize: [minimumSize[0] ?? 0, minimumSize[1] ?? 0],
    movable: window.isMovable(),
    resizable: window.isResizable(),
    visible: window.isVisible(),
  };
}

async function reconcileSystemWallpaperFallback(
  fallback: DesktopPlaybackWallpaperSystemFallback | null,
  window: BrowserWindow,
  preferences: Parameters<DesktopPlaybackWallpaperDriver["reconcile"]>[0],
  signal: AbortSignal,
): Promise<SystemWallpaperFallbackOperationResult> {
  if (!shouldUseDesktopPlaybackWallpaperSystemFallback(preferences)) {
    return restoreSystemWallpaperFallback(fallback, "preference-disabled", signal);
  }
  if (!fallback) {
    return {
      error: "Windows system-wallpaper fallback is unavailable in this runtime.",
      success: false,
    };
  }
  return fallback.apply(window, signal);
}

async function restoreSystemWallpaperFallback(
  fallback: DesktopPlaybackWallpaperSystemFallback | null,
  reason: string,
  signal: AbortSignal,
): Promise<SystemWallpaperFallbackOperationResult> {
  if (!fallback?.isApplied()) return { changed: false, success: true };
  return fallback.restore(reason, signal);
}

function toFallbackFault(
  result: Extract<SystemWallpaperFallbackOperationResult, { success: false }>,
) {
  return {
    diagnostic: `Windows taskbar fallback failed: ${result.error}`,
    retryable: true,
    state: "faulted" as const,
  };
}

function profilesMatch(left: ActiveWallpaperProfile, right: ActiveWallpaperProfile) {
  return (
    left.displayId === right.displayId &&
    left.bounds.x === right.bounds.x &&
    left.bounds.y === right.bounds.y &&
    left.bounds.width === right.bounds.width &&
    left.bounds.height === right.bounds.height
  );
}

function throwIfSuperseded(signal: AbortSignal, revision: number, activeRevision: number) {
  if (!signal.aborted && revision === activeRevision) return;
  throw createAbortError();
}
