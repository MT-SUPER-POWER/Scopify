import { join } from "node:path";
import { app, dialog, Menu, protocol, shell, type BrowserWindow } from "electron";
import { __iconDock, CACHE_SCHEME, desktopConfig, validateDesktopResources } from "@main/constants";
import {
  backendLog,
  coreLog,
  initLogger,
  proxyLog,
  sessionLog,
  wallpaperLog,
  windowLog,
} from "@main/utils/logger";
import { createDesktopBackendController } from "@main/service/backend";
import { createQqMusicBackendController } from "@main/service/backend/qqMusic";
import { createAiModelsService, type AiModelsService } from "@main/service/aiModels";
import {
  createAiModelsProtocolHandler,
  registerAiModelsProtocolScheme,
} from "@main/service/aiModels/protocol";
import { AI_MODELS_SCHEME } from "@main/service/aiModels/manifest";
import { createCacheHost, type CacheHost } from "@main/service/cache/host";
import {
  createCacheProtocolHandler,
  registerCacheProtocolScheme,
} from "@main/service/cache/protocol";
import { createDiscordPresenceController } from "@main/service/discordPresence";
import { createMotionCoverService, type MotionCoverService } from "@main/service/motionCover";
import { createDesktopRendererHost } from "@main/service/renderer";
import { registerExternalLinkHandling } from "@main/service/externalLinks";
import { registerImageSampling } from "@main/service/imageSampling";
import { registerSystemAudioLoopback } from "@main/service/audio/systemLoopback";
import { createUserDataStore, type UserDataStore } from "@main/service/userData";
import { migrateLegacyPlaybackLyricOverrides } from "@main/service/userData/legacyMigration";
import { loadDesktopHostConfig } from "@main/store";
import { restoreMusicSessionCookies } from "@main/utils/musicCookieStore";
import { applyElectronProxy } from "@main/utils/proxy";
import { startProcessMemoryMonitor } from "@main/utils/processMemory";
import { registerLoggingIpc } from "@main/ipc/logging";
import { disposeAppCloseWindow } from "@main/window/appCloseWindow";
import { createMainWindow, notifyMainWindowVisibility } from "@main/window/mainWindow";
import { presentMainWindow } from "@main/window/presentMainWindow";
import { scheduleStartupUpdateCheck } from "@main/service/updates";
import { createWindowServiceHost } from "./serviceHost";
import { createApplicationShutdown } from "./shutdown";
import { createDesktopNotifications } from "@main/service/notifications";
import { registerNotificationsIpc } from "@main/ipc/notifications";

/** Dev runs use their own AUMID so electron.exe never claims the installed app's taskbar identity. */
const APP_USER_MODEL_ID = app.isPackaged ? "com.momo.scopify" : "com.momo.scopify.dev";

let mainWindow: BrowserWindow | null = null;
let creatingWindow = false;
let quitting = false;
let initialized = false;
let stopProcessMemoryMonitor: (() => void) | null = null;
let notifications: ReturnType<typeof createDesktopNotifications> | null = null;
let services: ReturnType<typeof createWindowServiceHost> | null = null;
let userDataStore: UserDataStore | null = null;
let cacheHost: CacheHost | null = null;
let aiModels: AiModelsService | null = null;
let motionCoverService: MotionCoverService | null = null;
let lyricMigration: Promise<unknown> | null = null;

const renderer = createDesktopRendererHost();
const backend = createDesktopBackendController({ log: backendLog }, desktopConfig.backend.netease);
const qqBackend = createQqMusicBackendController({ log: backendLog }, desktopConfig.backend.qq);
backend.onStatusChanged((status) => {
  if (status.state === "running" && status.origin) {
    void restoreMusicSessionCookies(status.origin)
      .then(() => notifications?.refresh())
      .catch((error) =>
        sessionLog.warn("[session] failed to restore music session cookies", error),
      );
  }
});
const discord = createDiscordPresenceController({
  getApplicationId: () => loadDesktopHostConfig().discord.applicationId,
  isEnabled: () => loadDesktopHostConfig().discord.enabled,
  onStatusChange: (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("discord-presence:status-changed", status);
    }
  },
});

async function disposeDataServices() {
  try {
    await motionCoverService?.dispose();
  } catch (error) {
    coreLog.warn("[motion-cover] shutdown failed", error);
  }
  try {
    await aiModels?.dispose();
  } catch (error) {
    coreLog.warn("[ai-models] shutdown failed", error);
  }
  try {
    await cacheHost?.dispose();
  } catch (error) {
    coreLog.warn("[cache] shutdown failed", error);
  }
  // Migration runs independently of the window but may still need its final SQLite transaction.
  await lyricMigration;
  try {
    userDataStore?.close();
  } catch (error) {
    coreLog.warn("[user-data] shutdown failed", error);
  }
}

const shutdown = createApplicationShutdown({
  dispose: async () => {
    sessionLog.info("[session] shutdown");
    stopProcessMemoryMonitor?.();
    stopProcessMemoryMonitor = null;
    notifications?.dispose();
    disposeAppCloseWindow();
    await Promise.allSettled([
      services?.dispose(),
      disposeDataServices(),
      discord.destroy(),
      backend.dispose(),
      qqBackend.dispose(),
    ]);
  },
  onError: (error) => coreLog.error("[app] shutdown cleanup failed", error),
  onStarted: () => {
    quitting = true;
    coreLog.info("[app] quit requested; releasing services");
  },
  exit: () => {
    coreLog.info("[app] exiting process");
    // Cmd+Q, the close dialog and exit IPC already shared before-quit cleanup.
    // Do not start another app.quit() cycle that a window can cancel again.
    app.exit(0);
  },
});

/** Create the UI without making managed Backend availability part of the critical startup path. */
async function createApplicationWindow() {
  if (!services || mainWindow || creatingWindow || quitting) return;
  creatingWindow = true;

  void backend
    .reconcile(loadDesktopHostConfig().backend.netease)
    .then((status) => {
      if (status.state === "error") {
        backendLog.error("[backend] startup failed; continuing into the app", status.error);
      }
    })
    .catch((error) => backendLog.error("[backend] startup reconciliation failed", error));
  void qqBackend
    .reconcile(loadDesktopHostConfig().backend.qq)
    .catch((error) => backendLog.error("[qq-backend] startup reconciliation failed", error));

  try {
    mainWindow = createMainWindow({
      isQuitting: () => quitting,
      onBeforeLoad: services.attach,
      onClosed: () => {
        mainWindow = null;
      },
      onRendererReady: releaseMainWindow,
      renderer,
    });
  } finally {
    creatingWindow = false;
  }
}

async function releaseMainWindow(window: BrowserWindow) {
  if (!services) return;
  await services.waitUntilReady().catch((error) => {
    wallpaperLog.error("[desktop-playback-wallpaper] initialization failed", error);
  });
  if (quitting || window.isDestroyed() || window !== mainWindow) return;
  // The normal show event publishes visibility. The wallpaper driver owns its own window state.
  if (services.isWallpaperActive() || window.isMinimized()) notifyMainWindowVisibility(window);
  else presentMainWindow(window);
  stopProcessMemoryMonitor ??= startProcessMemoryMonitor(() => mainWindow);
}

async function activateMainWindow() {
  if (quitting || !services) return;
  if (!mainWindow) {
    await createApplicationWindow();
    return;
  }
  const window = mainWindow;
  await services.restoreWallpaper();
  if (quitting || window !== mainWindow || services.isWallpaperActive()) return;
  presentMainWindow(window);
}

async function prepareApplication() {
  if (quitting) return;
  const userDataDir = app.getPath("userData");
  const dataDir = join(userDataDir, "data");
  userDataStore = createUserDataStore({ dataDir });
  cacheHost = createCacheHost({
    defaultDir: join(userDataDir, "cache"),
    config: loadDesktopHostConfig().cache,
    log: (message, error) => coreLog.warn(message, error),
  });
  const aiModelsDir = join(userDataDir, "models");
  aiModels = createAiModelsService({
    getDirectory: () => aiModelsDir,
    openPath: (path) => shell.openPath(path),
    log: (message, error) => coreLog.warn(message, error),
  });
  protocol.handle(
    AI_MODELS_SCHEME,
    createAiModelsProtocolHandler(() => aiModelsDir),
  );
  void aiModels.scan().catch((error) => coreLog.warn("[ai-models] initial scan failed", error));
  motionCoverService = createMotionCoverService({
    cacheHost,
    getBackendOrigin: () => backend.getStatus().origin,
    getSource: () => loadDesktopHostConfig().cache.motionCover.source,
    log: (message, error) => coreLog.warn(message, error),
  });
  services = createWindowServiceHost({
    aiModels,
    backendController: backend,
    cacheHost,
    discordPresence: discord,
    getMainWindow: () => mainWindow,
    motionCoverService,
    qqBackendController: qqBackend,
    rendererBaseUrl: renderer.baseUrl,
    userDataStore,
  });
  protocol.handle(CACHE_SCHEME, createCacheProtocolHandler(cacheHost.getRootDir));
  lyricMigration = migrateLegacyPlaybackLyricOverrides({
    legacyCacheRoot: cacheHost.getRootDir(),
    store: userDataStore,
    markerPath: join(dataDir, ".migrated-v2"),
    log: coreLog,
  }).catch((error) => coreLog.warn("[user-data] legacy lyric migration failed", error));

  const notificationOptions = {
    getMainWindow: () => mainWindow,
    getBackendOrigin: () => backend.getStatus().origin,
    showMainWindow: activateMainWindow,
  };
  notifications = createDesktopNotifications(notificationOptions);
  registerNotificationsIpc(notifications, notificationOptions);
  coreLog.info("[app] renderer base URL", { url: renderer.baseUrl });
  if (process.platform === "win32") {
    // autoHideMenuBar still reveals Electron's native menu when Alt is pressed.
    Menu.setApplicationMenu(null);
  }

  await applyElectronProxy(desktopConfig).catch((error) => {
    proxyLog.error("[proxy] failed to apply startup proxy config", error);
  });
  registerImageSampling();
  registerSystemAudioLoopback(renderer.baseUrl);
  await createApplicationWindow().catch((error) => {
    windowLog.error("[window] failed to create the main window", error);
  });
  if (!quitting) cacheHost.startBackgroundMaintenance();

  if (process.platform === "darwin" && !app.isPackaged) {
    // 打包版直接使用 .app 包内 Assets.car / icon.icns，避免运行时用静态 PNG 覆盖原生液态玻璃图标。
    try {
      app.dock?.setIcon(__iconDock);
    } catch (error) {
      coreLog.error("[app] failed to set the macOS Dock icon", error);
    }
  }
  if (mainWindow) scheduleStartupUpdateCheck();
}

function configureChromium() {
  if (process.platform === "win32" || process.platform === "darwin") {
    const current = app.commandLine.getSwitchValue("enable-features");
    const feature = "ReleaseVideoSourceProviderIfNotInUse";
    app.commandLine.appendSwitch("enable-features", current ? `${current},${feature}` : feature);
    const disabled = app.commandLine.getSwitchValue("disable-features");
    const disabledFeature = "HardwareMediaKeyHandling";
    app.commandLine.appendSwitch(
      "disable-features",
      disabled ? `${disabled},${disabledFeature}` : disabledFeature,
    );
  }
  if (!desktopConfig.app.gpuAcceleration) {
    app.disableHardwareAcceleration();
    coreLog.warn("[app] hardware acceleration disabled by configuration");
  } else if (process.platform === "win32") {
    // On a hybrid-graphics laptop Chromium renders on the adapter driving the display, normally the integrated
    // one, and ignores WebGL's powerPreference. The 3D lyric styles and backgrounds saturate an integrated GPU,
    // and the whole interface composites through that same busy GPU. Machines with one GPU are unaffected.
    app.commandLine.appendSwitch("force_high_performance_gpu");
  }
}

function registerLifecycle() {
  app.on("second-instance", () => {
    void activateMainWindow().catch((error) =>
      windowLog.error("[window] activation failed", error),
    );
  });
  app.on("activate", () => {
    // 壁纸模式下主窗口就是壁纸本体，点 Dock 不能顺手拆掉壁纸；退出壁纸走菜单栏或 Dock 右键菜单。
    if (services?.isWallpaperActive()) return;
    void activateMainWindow().catch((error) =>
      windowLog.error("[window] activation failed", error),
    );
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("before-quit", (event) => {
    void shutdown.handleBeforeQuit(event);
  });
}

function registerFatalErrorHandlers() {
  const exitWithError = (title: string, reason: unknown) => {
    coreLog.error(title, reason);
    const message = reason instanceof Error ? reason.message : String(reason);
    dialog.showErrorBox(title, `应用遇到了未处理的错误，即将退出。\n\n${message}`);
    app.exit(1);
  };
  process.on("uncaughtException", (error) => exitWithError("发生未捕获的异常", error));
  process.on("unhandledRejection", (reason) => exitWithError("发生未处理的 Promise 拒绝", reason));
}

/** Register the process lifecycle once; all implementation lives behind the modules above. */
export function initializeApplication() {
  if (initialized) return;
  initialized = true;
  app.name = "Scopify";
  if (process.platform === "win32") app.setAppUserModelId(APP_USER_MODEL_ID);
  initLogger();
  validateDesktopResources();
  // Preload scripts can run before the main BrowserWindow is attached. Keep the
  // bridge-exposure failure path connected to the Main log from the first window onward.
  registerLoggingIpc(null);
  configureChromium();

  if (!app.requestSingleInstanceLock()) {
    coreLog.warn("[app] another instance is already running");
    app.quit();
    return;
  }

  registerCacheProtocolScheme();
  registerAiModelsProtocolScheme();
  registerExternalLinkHandling(renderer.baseUrl);
  registerLifecycle();
  registerFatalErrorHandlers();
  void app.whenReady().then(prepareApplication);
}
