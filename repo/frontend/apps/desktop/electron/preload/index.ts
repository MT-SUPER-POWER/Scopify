import { contextBridge, ipcRenderer } from "electron";
import { getDesktopBridgeCapabilities } from "@shared/contract/bridge";
import { isAudioFeatureDemand } from "@shared/contract/audioFeature";
import type { ElectronRendererMessagePort } from "@/types/preload";
import type {
  DesktopBridge,
  DesktopIconVisibilityState,
  DesktopLyricCommand,
  DesktopLyricPreferences,
  DesktopLyricPreferencesUpdate,
  DesktopHostConfig,
  DesktopBackendStatus,
  DesktopPlaybackControllerLayout,
  DesktopPlaybackWallpaperModel,
  DesktopPlaybackWallpaperPreferencesUpdate,
  DynamicIslandCommand,
  DynamicIslandPreferencesUpdate,
  TaskbarLyricCommand,
  TaskbarLyricPreferencesUpdate,
  AudioFeatureAck,
  AudioFeatureConnectionArgs,
  AudioFeatureFrameV1,
  McpClientConfiguration,
  McpConnectionTestResult,
  McpStatus,
  PlaybackTransportPayload,
  PlaybackTransportRole,
  RendererLogEvent,
} from "@shared/contract";

/** 订阅主进程单向推送的频道，返回取消订阅函数。 */
function subscribeChannel<T>(channel: string, callback: (value: T) => void) {
  const listener = (_event: Electron.IpcRendererEvent, value: T) => {
    callback(value);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

let playbackTransportPort: ElectronRendererMessagePort | null = null;
let audioFeatureTransportPort: ElectronRendererMessagePort | null = null;

function closePlaybackTransportPort() {
  const port = playbackTransportPort;
  playbackTransportPort = null;
  if (!port) return;
  port.onmessage = null;
  port.onmessageerror = null;
  port.onclose = null;
  port.close();
}

function closeAudioFeatureTransportPort() {
  const port = audioFeatureTransportPort;
  audioFeatureTransportPort = null;
  if (!port) return;
  port.onmessage = null;
  port.onmessageerror = null;
  port.onclose = null;
  port.close();
}

const electronAPI: DesktopBridge = {
  capabilities: getDesktopBridgeCapabilities(process.platform),
  configureNotifications: (session) => ipcRenderer.invoke("notifications:configure", session),
  getNotifications: () => ipcRenderer.invoke("notifications:get"),
  refreshNotifications: () => ipcRenderer.invoke("notifications:refresh"),
  markNotificationsRead: (ids) => ipcRenderer.invoke("notifications:read", ids),
  updateNotificationPreferences: (preferences) =>
    ipcRenderer.invoke("notifications:preferences", preferences),
  testDesktopNotification: () => ipcRenderer.invoke("notifications:test"),
  onNotificationsChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      snapshot: Parameters<typeof callback>[0],
    ) => callback(snapshot);
    ipcRenderer.on("notifications:changed", listener);
    return () => ipcRenderer.removeListener("notifications:changed", listener);
  },
  getAiModelsSnapshot: () => ipcRenderer.invoke("ai-models:get-snapshot"),
  downloadAiModel: (id) => ipcRenderer.invoke("ai-models:download", id),
  cancelAiModelDownload: (id) => ipcRenderer.invoke("ai-models:cancel", id),
  deleteAiModel: (id) => ipcRenderer.invoke("ai-models:delete", id),
  deleteAllAiModels: () => ipcRenderer.invoke("ai-models:delete-all"),
  rescanAiModels: () => ipcRenderer.invoke("ai-models:rescan"),
  openAiModelsDirectory: () => ipcRenderer.invoke("ai-models:open-directory"),
  onAiModelsChanged: (callback) => subscribeChannel("ai-models:changed", callback),
  getNativeAudioAvailability: () => ipcRenderer.invoke("native-audio:get-availability"),
  getNativeAudioSnapshot: () => ipcRenderer.invoke("native-audio:get-snapshot"),
  getNativeAudioStreamInfo: () => ipcRenderer.invoke("native-audio:get-stream-info"),
  loadNativeAudio: (request) => ipcRenderer.invoke("native-audio:load", request),
  prepareNextNativeAudio: (request) => ipcRenderer.invoke("native-audio:prepare-next", request),
  cancelPreparedNativeAudio: (preparedId) =>
    ipcRenderer.invoke("native-audio:cancel-prepared", preparedId),
  transitionToPreparedNativeAudio: (request) =>
    ipcRenderer.invoke("native-audio:transition-to-prepared", request),
  analyzeNativeAudioTail: (startMs, endMs) =>
    ipcRenderer.invoke("native-audio:analyze-tail", startMs, endMs),
  playNativeAudio: () => ipcRenderer.invoke("native-audio:play"),
  pauseNativeAudio: () => ipcRenderer.invoke("native-audio:pause"),
  stopNativeAudio: () => ipcRenderer.invoke("native-audio:stop"),
  seekNativeAudio: (positionMs) => ipcRenderer.invoke("native-audio:seek", positionMs),
  setNativeAudioVolume: (volume) => ipcRenderer.invoke("native-audio:set-volume", volume),
  setNativeAudioSpeed: (speed) => ipcRenderer.invoke("native-audio:set-speed", speed),
  setNativeAudioPitch: (semitones) => ipcRenderer.invoke("native-audio:set-pitch", semitones),
  setNativeAudioPitchSync: (sync) => ipcRenderer.invoke("native-audio:set-pitch-sync", sync),
  setNativeAudioFadeDuration: (durationMs) =>
    ipcRenderer.invoke("native-audio:set-fade-duration", durationMs),
  setNativeAudioNormalizationEnabled: (enabled) =>
    ipcRenderer.invoke("native-audio:set-normalization-enabled", enabled),
  setNativeAudioEqualizerEnabled: (enabled) =>
    ipcRenderer.invoke("native-audio:set-equalizer-enabled", enabled),
  setNativeAudioEqualizerBands: (gainsDb) =>
    ipcRenderer.invoke("native-audio:set-equalizer-bands", gainsDb),
  setNativeAudioPreampGain: (preampDb) =>
    ipcRenderer.invoke("native-audio:set-preamp-gain", preampDb),
  setNativeAudioFftEnabled: (enabled) =>
    ipcRenderer.invoke("native-audio:set-fft-enabled", enabled),
  getNativeAudioOutputDevices: () => ipcRenderer.invoke("native-audio:get-output-devices"),
  setNativeAudioOutputDevice: (deviceId) =>
    ipcRenderer.invoke("native-audio:set-output-device", deviceId),
  setNativeAudioExclusiveMode: (enabled) =>
    ipcRenderer.invoke("native-audio:set-exclusive-mode", enabled),
  reinitNativeAudioOutput: () => ipcRenderer.invoke("native-audio:reinit-output"),
  onNativeAudioEvent: (callback) => subscribeChannel("native-audio:event", callback),
  onNativeAudioFftData: (callback) => subscribeChannel("native-audio:fft", callback),
  getAutoMixStatus: () => ipcRenderer.invoke("automix:get-status"),
  updateAutoMixConfig: (patch) => ipcRenderer.invoke("automix:update-config", patch),
  syncAutoMixLookahead: (request) => ipcRenderer.invoke("automix:sync-lookahead", request),
  cancelAutoMix: (reason) => ipcRenderer.invoke("automix:cancel", reason),
  onAutoMixStatusChanged: (callback) => subscribeChannel("automix:status-changed", callback),
  getBackendStatus: () => ipcRenderer.invoke("backend:get-status"),
  getQqBackendStatus: () => ipcRenderer.invoke("qq-backend:get-status"),
  connectAudioFeatureTransport: (...args: AudioFeatureConnectionArgs) => {
    const [role, connectionId, receive, onClose] = args;
    closeAudioFeatureTransportPort();
    const channel = new MessageChannel();
    const port = channel.port1 as ElectronRendererMessagePort;
    audioFeatureTransportPort = port;
    port.onmessage = (event) => {
      if (audioFeatureTransportPort !== port) return;
      if (role === "publisher") {
        if (isAudioFeatureDemand(event.data)) receive(event.data.active);
        return;
      }
      const frame = event.data as AudioFeatureFrameV1;
      if (frame?.type !== "audio-feature-frame") return;
      try {
        receive(frame);
      } finally {
        try {
          port.postMessage({
            sequence: frame.sequence,
            streamId: frame.streamId,
            type: "audio-feature-ack",
          } satisfies AudioFeatureAck);
        } catch {
          // The main process owns transport failure handling; do not fall back to IPC.
        }
      }
    };
    port.onmessageerror = () => {
      if (audioFeatureTransportPort !== port) return;
      closeAudioFeatureTransportPort();
      onClose();
    };
    port.onclose = () => {
      if (audioFeatureTransportPort !== port) return;
      audioFeatureTransportPort = null;
      onClose();
    };
    port.start();
    ipcRenderer.postMessage("audio-feature-transport:connect", { connectionId, role }, [
      channel.port2,
    ]);

    return () => {
      if (audioFeatureTransportPort === port) closeAudioFeatureTransportPort();
    };
  },
  connectPlaybackTransport: (
    role: PlaybackTransportRole,
    connectionId: string,
    onPayload: (payload: PlaybackTransportPayload) => void,
    onClose: () => void,
  ) => {
    closePlaybackTransportPort();
    const channel = new MessageChannel();
    const port = channel.port1 as ElectronRendererMessagePort;
    playbackTransportPort = port;
    port.onmessage = (event) => onPayload(event.data as PlaybackTransportPayload);
    port.onmessageerror = () => {
      if (playbackTransportPort !== port) return;
      closePlaybackTransportPort();
      onClose();
    };
    port.onclose = () => {
      if (playbackTransportPort !== port) return;
      playbackTransportPort = null;
      onClose();
    };
    port.start();
    ipcRenderer.postMessage("playback-transport:connect", { connectionId, role }, [channel.port2]);

    return () => {
      if (playbackTransportPort === port) closePlaybackTransportPort();
    };
  },
  relaunchApp: () => {
    ipcRenderer.send("relaunch-app");
  },
  reloadMainWindow: () => ipcRenderer.send("main-window-reload"),
  restartMcp: (): Promise<McpStatus> => ipcRenderer.invoke("mcp:restart"),
  restartBackend: (): Promise<DesktopBackendStatus> => ipcRenderer.invoke("backend:restart"),
  restartQqBackend: (): Promise<DesktopBackendStatus> => ipcRenderer.invoke("qq-backend:restart"),
  stopBackend: (): Promise<DesktopBackendStatus> => ipcRenderer.invoke("backend:stop"),
  stopQqBackend: (): Promise<DesktopBackendStatus> => ipcRenderer.invoke("qq-backend:stop"),
  getMcpClientConfiguration: (): Promise<McpClientConfiguration> =>
    ipcRenderer.invoke("mcp:get-client-configuration"),
  rotateMcpCredential: (): Promise<McpClientConfiguration> =>
    ipcRenderer.invoke("mcp:rotate-credential"),
  testMcpConnection: (): Promise<McpConnectionTestResult> =>
    ipcRenderer.invoke("mcp:test-connection"),
  getBridgeInfo: () => ipcRenderer.invoke("bridge:get-info"),
  getDiscordPresenceStatus: () => ipcRenderer.invoke("discord-presence:get-status"),
  testDiscordPresenceConnection: () => ipcRenderer.invoke("discord-presence:test-connection"),
  getMusicCookie: () => ipcRenderer.sendSync("get-music-cookie"),
  setPlayerPlaying: (isPlaying) => {
    ipcRenderer.send("player-state-changed", { isPlaying });
  },
  sendPlaybackTransportPayload: (payload: PlaybackTransportPayload) => {
    const port = playbackTransportPort;
    if (!port) return false;
    try {
      port.postMessage(payload);
      return true;
    } catch {
      return false;
    }
  },
  publishAudioFeatureFrame: (frame: AudioFeatureFrameV1) => {
    const port = audioFeatureTransportPort;
    if (!port) return false;
    try {
      port.postMessage(frame);
      return true;
    } catch {
      return false;
    }
  },
  enterFullScreen: () => ipcRenderer.send("window-enter-full-screen"),
  exitFullScreen: () => ipcRenderer.send("window-exit-full-screen"),
  setTitleBarSymbolColor: (color) => ipcRenderer.send("update-titlebar-color", color),
  onFullScreenChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, data: { isFullScreen: boolean }) =>
      callback(data.isFullScreen);
    ipcRenderer.on("window-full-screen-changed", listener);
    return () => ipcRenderer.removeListener("window-full-screen-changed", listener);
  },
  onWindowVisibilityChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, isVisible: boolean) => callback(isVisible);
    ipcRenderer.on("window-visibility-changed", listener);
    return () => ipcRenderer.removeListener("window-visibility-changed", listener);
  },
  openLoginWindow: () => {
    ipcRenderer.send("open-login-window");
  },
  exitApp: () => {
    ipcRenderer.send("exit-app");
  },
  minimizeApp: () => {
    ipcRenderer.send("minimize-to-tray");
  },
  minimizeMainWindow: () => {
    ipcRenderer.send("main-window-minimize");
  },
  sendAppCloseAction: (action: "minimize" | "exit" | "cancel", remember: boolean) => {
    ipcRenderer.send("app-close-action", action, remember);
  },
  selectDirectory: (defaultPath?: string) =>
    ipcRenderer.invoke("dialog:select-directory", defaultPath),
  getVideoExportCaptureSource: () => ipcRenderer.invoke("video-export:get-capture-source"),
  prepareVideoExportWindow: (size) => ipcRenderer.invoke("video-export:prepare-window", size),
  restoreVideoExportWindow: () => ipcRenderer.invoke("video-export:restore-window"),
  selectVideoExportFile: (request) => ipcRenderer.invoke("video-export:select-file", request),
  writeVideoExportFile: (filePath, data) =>
    ipcRenderer.invoke("video-export:write-file", filePath, data),
  getHostConfig: () => ipcRenderer.invoke("config:get-host"),
  getHostname: () => ipcRenderer.invoke("app:get-hostname"),
  getDisplayRefreshRate: () => ipcRenderer.invoke("window:get-display-refresh-rate"),
  getLogDirectory: () => ipcRenderer.invoke("logger:get-directory"),
  getMcpStatus: (): Promise<McpStatus> => ipcRenderer.invoke("mcp:get-status"),
  openCurrentLog: () => ipcRenderer.invoke("logger:open-current"),
  openLogDirectory: () => ipcRenderer.invoke("logger:open-directory"),
  getDesktopIconVisibility: () => ipcRenderer.invoke("desktop-icons:get-visibility"),
  toggleDeveloperTools: () => ipcRenderer.invoke("developer-tools:toggle"),
  updateHostConfig: (config: DesktopHostConfig) => ipcRenderer.invoke("config:update-host", config),
  writeLog: (event) => ipcRenderer.invoke("logger:write", event),
  getPageCache: (key) => ipcRenderer.invoke("cache:get", key),
  setPageCache: (key, value, ttlMs) => ipcRenderer.invoke("cache:set", key, value, ttlMs),
  deletePageCache: (key) => ipcRenderer.invoke("cache:delete", key),
  clearPageCache: () => ipcRenderer.invoke("cache:clear"),
  getPageCacheStats: () => ipcRenderer.invoke("cache:get-stats"),
  getCache: (scope, key) => ipcRenderer.invoke("cache:get-scoped", scope, key),
  getCacheWithStale: (scope, key) => ipcRenderer.invoke("cache:get-scoped-with-stale", scope, key),
  setCache: (scope, key, value, ttlMs, category) =>
    ipcRenderer.invoke("cache:set-scoped", scope, key, value, ttlMs, category),
  deleteCache: (scope, key) => ipcRenderer.invoke("cache:delete-scoped", scope, key),
  getCacheStats: () => ipcRenderer.invoke("cache:get-all-stats"),
  listCacheItems: (request) => ipcRenderer.invoke("cache:list-items", request),
  deleteCacheItem: (request) => ipcRenderer.invoke("cache:delete-item", request),
  revealCacheItem: (request) => ipcRenderer.invoke("cache:reveal-item", request),
  listCacheByPrefix: (scope, prefix) =>
    ipcRenderer.invoke("cache:list-scoped-prefix", scope, prefix),
  syncCacheByPrefix: (scope, prefix, entries, removeLegacyKeys) =>
    ipcRenderer.invoke("cache:sync-scoped-prefix", scope, prefix, entries, removeLegacyKeys),
  clearCache: (request) => ipcRenderer.invoke("cache:clear-selected", request),
  clearCacheByKind: (kind) => ipcRenderer.invoke("cache:clear-by-kind", kind),
  pickCacheDirectory: () => ipcRenderer.invoke("cache:pick-dir"),
  resetCacheDirectory: () => ipcRenderer.invoke("cache:reset-dir"),
  openCacheDirectory: () => ipcRenderer.invoke("cache:open-dir"),
  getLyricOverride: (songKey) => ipcRenderer.invoke("user-data:get-lyric-override", songKey),
  setLyricMatch: (songKey, matchJson) =>
    ipcRenderer.invoke("user-data:set-lyric-match", songKey, matchJson),
  clearLyricMatch: (songKey) => ipcRenderer.invoke("user-data:clear-lyric-match", songKey),
  setImportedLyric: (songKey, importedJson) =>
    ipcRenderer.invoke("user-data:set-imported-lyric", songKey, importedJson),
  clearImportedLyric: (songKey) => ipcRenderer.invoke("user-data:clear-imported-lyric", songKey),
  setLyricSource: (songKey, sourceSelection) =>
    ipcRenderer.invoke("user-data:set-lyric-source", songKey, sourceSelection),
  clearLyricSource: (songKey) => ipcRenderer.invoke("user-data:clear-lyric-source", songKey),
  resolveMotionCover: (query) => ipcRenderer.invoke("motion-cover:resolve", query),
  invalidateMotionCover: (url) => ipcRenderer.invoke("motion-cover:invalidate", url),
  getUpdateStatus: () => ipcRenderer.invoke("updater:get-status"),
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  downloadUpdate: () => ipcRenderer.invoke("updater:download"),
  quitAndInstallUpdate: () => ipcRenderer.send("updater:quit-and-install"),
  setCookie: (cookieStr: string, backendOrigin: string) =>
    ipcRenderer.invoke("set-music-cookie", cookieStr, backendOrigin),
  setDesktopIconVisibility: (visible: boolean): Promise<DesktopIconVisibilityState> =>
    ipcRenderer.invoke("desktop-icons:set-visibility", visible),
  navigateTo: (path: string) => ipcRenderer.send("navigate-main-window", path),
  onNavigate: (callback: (path: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, path: string) => callback(path);
    ipcRenderer.on("navigate-to", listener);
    return () => ipcRenderer.removeListener("navigate-to", listener);
  },
  loginSuccess: () => ipcRenderer.send("login-success"),
  onControlAudio: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: "next" | "prev" | "toggle-play") =>
      callback(action);
    ipcRenderer.on("control-audio", listener);
    return () => ipcRenderer.removeListener("control-audio", listener);
  },
  onUpdateStatusChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      status: Parameters<typeof callback>[0],
    ) => {
      callback(status);
    };
    ipcRenderer.on("updater:status-changed", listener);
    return () => ipcRenderer.removeListener("updater:status-changed", listener);
  },
  onBackendStatusChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: DesktopBackendStatus) => {
      callback(status);
    };
    ipcRenderer.on("backend:status-changed", listener);
    return () => ipcRenderer.removeListener("backend:status-changed", listener);
  },
  onQqBackendStatusChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: DesktopBackendStatus) => {
      callback(status);
    };
    ipcRenderer.on("qq-backend:status-changed", listener);
    return () => ipcRenderer.removeListener("qq-backend:status-changed", listener);
  },
  closeDesktopLyric: () => ipcRenderer.invoke("desktop-lyric:close"),
  openDesktopLyric: () => ipcRenderer.invoke("desktop-lyric:open"),
  toggleDesktopLyric: () => ipcRenderer.invoke("desktop-lyric:toggle"),
  closeDesktopPlaybackController: () => ipcRenderer.invoke("desktop-playback-controller:close"),
  isDesktopPlaybackControllerOpen: () => ipcRenderer.invoke("desktop-playback-controller:is-open"),
  toggleDesktopPlaybackController: () => ipcRenderer.invoke("desktop-playback-controller:toggle"),
  setDesktopPlaybackControllerLayout: (layout: DesktopPlaybackControllerLayout) =>
    ipcRenderer.invoke("desktop-playback-controller:set-layout", layout),
  getDesktopLyricPreferences: () => ipcRenderer.invoke("desktop-lyric:get-preferences"),
  updateDesktopLyricPreferences: (update: DesktopLyricPreferencesUpdate) =>
    ipcRenderer.invoke("desktop-lyric:update-preferences", update),
  onDesktopLyricPreferencesChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, preferences: DesktopLyricPreferences) => {
      callback(preferences);
    };
    ipcRenderer.on("desktop-lyric:preferences", listener);
    return () => ipcRenderer.removeListener("desktop-lyric:preferences", listener);
  },
  sendDesktopLyricCommand: (command: DesktopLyricCommand) =>
    ipcRenderer.send("desktop-lyric:command", command),
  onDesktopLyricCommand: (callback: (command: DesktopLyricCommand) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, command: DesktopLyricCommand) => {
      callback(command);
    };
    ipcRenderer.on("desktop-lyric:command", listener);
    return () => ipcRenderer.removeListener("desktop-lyric:command", listener);
  },
  onDesktopLyricCursorInsideChanged: (callback) =>
    subscribeChannel("desktop-lyric:cursor-inside", callback),
  closeDynamicIsland: () => ipcRenderer.invoke("dynamic-island:close"),
  openDynamicIsland: () => ipcRenderer.invoke("dynamic-island:open"),
  toggleDynamicIsland: () => ipcRenderer.invoke("dynamic-island:toggle"),
  getDynamicIslandMode: () => ipcRenderer.invoke("dynamic-island:get-mode"),
  getDynamicIslandPreferences: () => ipcRenderer.invoke("dynamic-island:get-preferences"),
  updateDynamicIslandPreferences: (update: DynamicIslandPreferencesUpdate) =>
    ipcRenderer.invoke("dynamic-island:update-preferences", update),
  onDynamicIslandPreferencesChanged: (callback) =>
    subscribeChannel("dynamic-island:preferences", callback),
  onDynamicIslandModeChanged: (callback) => subscribeChannel("dynamic-island:mode", callback),
  onDynamicIslandCursorInsideChanged: (callback) =>
    subscribeChannel("dynamic-island:cursor-inside", callback),
  sendDynamicIslandCommand: (command: DynamicIslandCommand) =>
    ipcRenderer.send("dynamic-island:command", command),
  closeTaskbarLyric: () => ipcRenderer.invoke("taskbar-lyric:close"),
  openTaskbarLyric: () => ipcRenderer.invoke("taskbar-lyric:open"),
  toggleTaskbarLyric: () => ipcRenderer.invoke("taskbar-lyric:toggle"),
  getTaskbarLyricLayout: () => ipcRenderer.invoke("taskbar-lyric:get-layout"),
  getTaskbarLyricPreferences: () => ipcRenderer.invoke("taskbar-lyric:get-preferences"),
  updateTaskbarLyricPreferences: (update: TaskbarLyricPreferencesUpdate) =>
    ipcRenderer.invoke("taskbar-lyric:update-preferences", update),
  onTaskbarLyricPreferencesChanged: (callback) =>
    subscribeChannel("taskbar-lyric:preferences", callback),
  onTaskbarLyricLayoutChanged: (callback) => subscribeChannel("taskbar-lyric:layout", callback),
  sendTaskbarLyricCommand: (command: TaskbarLyricCommand) =>
    ipcRenderer.send("taskbar-lyric:command", command),
  onDiscordPresenceStatusChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      status: Parameters<typeof callback>[0],
    ) => {
      callback(status);
    };
    ipcRenderer.on("discord-presence:status-changed", listener);
    return () => ipcRenderer.removeListener("discord-presence:status-changed", listener);
  },
  publishDiscordPresenceSnapshot: (snapshot) =>
    ipcRenderer.invoke("discord-presence:publish", snapshot),
  getDesktopPlaybackWallpaperModel: () =>
    ipcRenderer.invoke("desktop-playback-wallpaper:get-model"),
  updateDesktopPlaybackWallpaperPreferences: (update: DesktopPlaybackWallpaperPreferencesUpdate) =>
    ipcRenderer.invoke("desktop-playback-wallpaper:configure", update),
  retryDesktopPlaybackWallpaper: () => ipcRenderer.invoke("desktop-playback-wallpaper:retry"),
  showDesktopPlaybackController: () => ipcRenderer.invoke("desktop-playback-controller:show"),
  onDesktopPlaybackWallpaperModelChanged: (
    callback: (model: DesktopPlaybackWallpaperModel) => void,
  ) => {
    const listener = (_event: Electron.IpcRendererEvent, model: DesktopPlaybackWallpaperModel) =>
      callback(model);
    ipcRenderer.on("desktop-playback-wallpaper:model-changed", listener);
    return () => ipcRenderer.removeListener("desktop-playback-wallpaper:model-changed", listener);
  },
};

try {
  contextBridge.exposeInMainWorld("electronAPI", electronAPI);
} catch (error) {
  try {
    const metadata =
      error instanceof Error
        ? {
            error: {
              message: error.message,
              name: error.name,
              ...(error.stack ? { stack: error.stack } : {}),
            },
          }
        : { error: String(error) };
    ipcRenderer.send("logger:preload-error", {
      event: "preload.bridge_expose_failed",
      level: "error",
      message: "Failed to expose Electron bridge from preload",
      metadata,
      source: "runtime",
      timestamp: new Date().toISOString(),
    } satisfies RendererLogEvent);
  } catch {
    // The IPC transport itself may be unavailable; there is no reliable Main sink left.
  }
}
