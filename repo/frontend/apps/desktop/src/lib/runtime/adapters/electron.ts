import type { DesktopBridge, DesktopHostConfig } from "@shared/contract";

import type { LyricData } from "@/types/lyrics/model";

import type { WebRuntime } from "../types";

export type ScopifyDesktopBridge = DesktopBridge<LyricData>;

export function createElectronRuntime(bridge: ScopifyDesktopBridge): WebRuntime {
  let cachedHostConfig: DesktopHostConfig | null = null;

  return {
    capabilities: new Set(bridge.capabilities),
    aiModels: {
      getSnapshot: () => bridge.getAiModelsSnapshot(),
      download: (id) => bridge.downloadAiModel(id),
      cancel: (id) => bridge.cancelAiModelDownload(id),
      remove: (id) => bridge.deleteAiModel(id),
      removeAll: () => bridge.deleteAllAiModels(),
      rescan: () => bridge.rescanAiModels(),
      openDirectory: () => bridge.openAiModelsDirectory(),
      onChanged: (callback) => bridge.onAiModelsChanged(callback),
    },
    notifications: {
      configure: (session) => bridge.configureNotifications(session),
      getSnapshot: () => bridge.getNotifications(),
      refresh: () => bridge.refreshNotifications(),
      markRead: (ids) => bridge.markNotificationsRead(ids),
      updatePreferences: (preferences) => bridge.updateNotificationPreferences(preferences),
      testDesktop: () => bridge.testDesktopNotification(),
      onChanged: (callback) => bridge.onNotificationsChanged(callback),
    },
    app: {
      exit: () => bridge.exitApp(),
      relaunch: () => bridge.relaunchApp(),
      submitCloseAction: (action, remember) => bridge.sendAppCloseAction(action, remember),
      getHostname: () => bridge.getHostname(),
    },
    audioFeature: {
      connect: (...args) => bridge.connectAudioFeatureTransport(...args),
      publish: (frame) => bridge.publishAudioFeatureFrame(frame),
    },
    automix: {
      cancel: (reason) => bridge.cancelAutoMix(reason),
      getStatus: () => bridge.getAutoMixStatus(),
      onStatusChanged: (callback) => bridge.onAutoMixStatusChanged(callback),
      syncLookahead: (request) => bridge.syncAutoMixLookahead(request),
      updateConfig: (patch) => bridge.updateAutoMixConfig(patch),
    },
    auth: {
      clearMusicSession: (backendOrigin) => bridge.setCookie("", backendOrigin),
      completeLogin: () => {
        bridge.loginSuccess();
        return true;
      },
      openLoginWindow: () => {
        bridge.openLoginWindow();
        return true;
      },
      importMusicSession: (cookie, backendOrigin) => bridge.setCookie(cookie, backendOrigin),
    },
    backend: {
      getStatus: () => bridge.getBackendStatus(),
      onStatusChanged: (callback) => bridge.onBackendStatusChanged(callback),
      restart: () => bridge.restartBackend(),
      stop: () => bridge.stopBackend(),
    },
    qqBackend: {
      getStatus: () => bridge.getQqBackendStatus(),
      onStatusChanged: (callback) => bridge.onQqBackendStatusChanged(callback),
      restart: () => bridge.restartQqBackend(),
      stop: () => bridge.stopQqBackend(),
    },
    cache: {
      clear: () => bridge.clearPageCache(),
      delete: async (key) => {
        await bridge.deletePageCache(key);
      },
      get: <T>(key: string) => bridge.getPageCache<T>(key),
      set: async (key, value, ttlMs) => {
        await bridge.setPageCache(key, value, ttlMs);
      },
      stats: () => bridge.getPageCacheStats(),
      getScoped: (scope, key) => bridge.getCache(scope, key),
      getScopedWithStale: (scope, key) => bridge.getCacheWithStale(scope, key),
      setScoped: async (scope, key, value, ttlMs, category) => {
        await bridge.setCache(scope, key, value, ttlMs, category);
      },
      deleteScoped: async (scope, key) => {
        await bridge.deleteCache(scope, key);
      },
      statsAll: () => bridge.getCacheStats(),
      listItems: (request) => bridge.listCacheItems(request),
      deleteItem: (request) => bridge.deleteCacheItem(request),
      revealItem: (request) => bridge.revealCacheItem(request),
      listScopedPrefix: (scope, prefix) => bridge.listCacheByPrefix(scope, prefix),
      syncScopedPrefix: (scope, prefix, entries, removeLegacyKeys) =>
        bridge.syncCacheByPrefix(scope, prefix, entries, removeLegacyKeys),
      clearSelected: (request) => bridge.clearCache(request),
      clearByKind: (kind) => bridge.clearCacheByKind(kind),
      pickDirectory: async () => {
        const result = await bridge.pickCacheDirectory();
        if (result?.ok) cachedHostConfig = null;
        return result;
      },
      resetDirectory: async () => {
        const result = await bridge.resetCacheDirectory();
        if (result?.ok) cachedHostConfig = null;
        return result;
      },
      openDirectory: () => bridge.openCacheDirectory(),
      getPreferences: async () => {
        if (!cachedHostConfig) {
          cachedHostConfig = await bridge.getHostConfig();
        }
        return cachedHostConfig.cache;
      },
      savePreferences: async (preferences) => {
        const config = cachedHostConfig ?? (await bridge.getHostConfig());
        const saved = await bridge.updateHostConfig({
          ...config,
          cache: {
            ...config.cache,
            page: preferences.page,
            playback: preferences.playback,
            motionCover: preferences.motionCover ?? config.cache.motionCover,
          },
        });
        cachedHostConfig = saved;
        return saved.cache;
      },
    },
    userData: {
      getLyricOverride: (songKey) => bridge.getLyricOverride(songKey),
      setLyricMatch: (songKey, matchJson) => bridge.setLyricMatch(songKey, matchJson),
      clearLyricMatch: (songKey) => bridge.clearLyricMatch(songKey),
      setImportedLyric: (songKey, importedJson) => bridge.setImportedLyric(songKey, importedJson),
      clearImportedLyric: (songKey) => bridge.clearImportedLyric(songKey),
      setLyricSource: (songKey, sourceSelection) => bridge.setLyricSource(songKey, sourceSelection),
      clearLyricSource: (songKey) => bridge.clearLyricSource(songKey),
    },
    motionCover: {
      resolve: (query) => bridge.resolveMotionCover(query),
      invalidate: (url) => bridge.invalidateMotionCover(url),
    },
    config: {
      loadHostConfig: async () => {
        const config = await bridge.getHostConfig();
        cachedHostConfig = config;
        return config;
      },
      saveHostConfig: async (config) => {
        const saved = await bridge.updateHostConfig(config);
        cachedHostConfig = saved;
        return saved;
      },
      selectDirectory: (defaultPath) => bridge.selectDirectory(defaultPath),
    },
    desktopIcons: {
      getVisibility: () => bridge.getDesktopIconVisibility(),
      setVisibility: (visible) => bridge.setDesktopIconVisibility(visible),
    },
    discord: {
      getStatus: () => bridge.getDiscordPresenceStatus(),
      onStatusChanged: (callback) => bridge.onDiscordPresenceStatusChanged(callback),
      publish: (snapshot) => bridge.publishDiscordPresenceSnapshot(snapshot),
      testConnection: () => bridge.testDiscordPresenceConnection(),
    },
    desktopLyrics: {
      close: () => bridge.closeDesktopLyric(),
      getPreferences: () => bridge.getDesktopLyricPreferences(),
      onCommand: (callback) => bridge.onDesktopLyricCommand(callback),
      onCursorInsideChanged: (callback) => bridge.onDesktopLyricCursorInsideChanged(callback),
      onPreferencesChanged: (callback) => bridge.onDesktopLyricPreferencesChanged(callback),
      open: () => bridge.openDesktopLyric(),
      sendCommand: (command) => bridge.sendDesktopLyricCommand(command),
      toggle: () => bridge.toggleDesktopLyric(),
      updatePreferences: (update) => bridge.updateDesktopLyricPreferences(update),
    },
    dynamicIsland: {
      close: () => bridge.closeDynamicIsland(),
      getMode: () => bridge.getDynamicIslandMode(),
      getPreferences: () => bridge.getDynamicIslandPreferences(),
      onCursorInsideChanged: (callback) => bridge.onDynamicIslandCursorInsideChanged(callback),
      onModeChanged: (callback) => bridge.onDynamicIslandModeChanged(callback),
      onPreferencesChanged: (callback) => bridge.onDynamicIslandPreferencesChanged(callback),
      open: () => bridge.openDynamicIsland(),
      sendCommand: (command) => bridge.sendDynamicIslandCommand(command),
      toggle: () => bridge.toggleDynamicIsland(),
      updatePreferences: (update) => bridge.updateDynamicIslandPreferences(update),
    },
    taskbarLyric: {
      close: () => bridge.closeTaskbarLyric(),
      getLayout: () => bridge.getTaskbarLyricLayout(),
      getPreferences: () => bridge.getTaskbarLyricPreferences(),
      onLayoutChanged: (callback) => bridge.onTaskbarLyricLayoutChanged(callback),
      onPreferencesChanged: (callback) => bridge.onTaskbarLyricPreferencesChanged(callback),
      open: () => bridge.openTaskbarLyric(),
      sendCommand: (command) => bridge.sendTaskbarLyricCommand(command),
      toggle: () => bridge.toggleTaskbarLyric(),
      updatePreferences: (update) => bridge.updateTaskbarLyricPreferences(update),
    },
    desktopPlaybackWallpaper: {
      closeController: () => bridge.closeDesktopPlaybackController(),
      configure: (update) => bridge.updateDesktopPlaybackWallpaperPreferences(update),
      getModel: () => bridge.getDesktopPlaybackWallpaperModel(),
      isControllerOpen: () => bridge.isDesktopPlaybackControllerOpen(),
      onModelChanged: (callback) => bridge.onDesktopPlaybackWallpaperModelChanged(callback),
      retry: () => bridge.retryDesktopPlaybackWallpaper(),
      setControllerLayout: (layout) => bridge.setDesktopPlaybackControllerLayout(layout),
      showController: () => bridge.showDesktopPlaybackController(),
      toggleController: () => bridge.toggleDesktopPlaybackController(),
    },
    kind: "desktop",
    logging: {
      getDirectory: () => bridge.getLogDirectory(),
      openCurrentFile: () => bridge.openCurrentLog(),
      openDirectory: () => bridge.openLogDirectory(),
      write: (event) => bridge.writeLog(event),
    },
    mcp: {
      getClientConfiguration: () => bridge.getMcpClientConfiguration(),
      getStatus: () => bridge.getMcpStatus(),
      restart: () => bridge.restartMcp(),
      rotateCredential: () => bridge.rotateMcpCredential(),
      testConnection: () => bridge.testMcpConnection(),
    },
    media: {
      onCommand: (callback) => bridge.onControlAudio(callback),
      setPlaying: (isPlaying) => bridge.setPlayerPlaying(isPlaying),
    },
    nativeAudio: {
      analyzeTail: (startMs, endMs) => bridge.analyzeNativeAudioTail(startMs, endMs),
      cancelPrepared: (preparedId) => bridge.cancelPreparedNativeAudio(preparedId),
      getAvailability: () => bridge.getNativeAudioAvailability(),
      getOutputDevices: () => bridge.getNativeAudioOutputDevices(),
      getSnapshot: () => bridge.getNativeAudioSnapshot(),
      getStreamInfo: () => bridge.getNativeAudioStreamInfo(),
      load: (request) => bridge.loadNativeAudio(request),
      onEvent: (callback) => bridge.onNativeAudioEvent(callback),
      onFftData: (callback) => bridge.onNativeAudioFftData(callback),
      pause: () => bridge.pauseNativeAudio(),
      play: () => bridge.playNativeAudio(),
      prepareNext: (request) => bridge.prepareNextNativeAudio(request),
      reinitOutput: () => bridge.reinitNativeAudioOutput(),
      seek: (positionMs) => bridge.seekNativeAudio(positionMs),
      setEqualizerBands: (gainsDb) => bridge.setNativeAudioEqualizerBands(gainsDb),
      setEqualizerEnabled: (enabled) => bridge.setNativeAudioEqualizerEnabled(enabled),
      setExclusiveMode: (enabled) => bridge.setNativeAudioExclusiveMode(enabled),
      setFadeDuration: (durationMs) => bridge.setNativeAudioFadeDuration(durationMs),
      setFftEnabled: (enabled) => bridge.setNativeAudioFftEnabled(enabled),
      setNormalizationEnabled: (enabled) => bridge.setNativeAudioNormalizationEnabled(enabled),
      setOutputDevice: (deviceId) => bridge.setNativeAudioOutputDevice(deviceId),
      setPitch: (semitones) => bridge.setNativeAudioPitch(semitones),
      setPitchSync: (sync) => bridge.setNativeAudioPitchSync(sync),
      setPreampGain: (preampDb) => bridge.setNativeAudioPreampGain(preampDb),
      setSpeed: (speed) => bridge.setNativeAudioSpeed(speed),
      setVolume: (volume) => bridge.setNativeAudioVolume(volume),
      stop: () => bridge.stopNativeAudio(),
      transitionToPrepared: (request) => bridge.transitionToPreparedNativeAudio(request),
    },
    navigation: {
      navigateMainWindow: (path) => {
        bridge.navigateTo(path);
        return true;
      },
      onNavigate: (callback) => bridge.onNavigate(callback),
    },
    playback: {
      connect: (role, connectionId, onPayload, onClose) =>
        bridge.connectPlaybackTransport(role, connectionId, onPayload, onClose),
      send: (payload) => bridge.sendPlaybackTransportPayload(payload),
    },
    updates: {
      check: () => bridge.checkForUpdates(),
      download: () => bridge.downloadUpdate(),
      getStatus: () => bridge.getUpdateStatus(),
      install: () => bridge.quitAndInstallUpdate(),
      onStatusChanged: (callback) => bridge.onUpdateStatusChanged(callback),
    },
    videoExport: {
      getCaptureSource: () => bridge.getVideoExportCaptureSource(),
      prepareWindow: (size) => bridge.prepareVideoExportWindow(size),
      restoreWindow: () => bridge.restoreVideoExportWindow(),
      selectFile: (request) => bridge.selectVideoExportFile(request),
      writeFile: (filePath, data) => bridge.writeVideoExportFile(filePath, data),
    },
    window: {
      getDisplayRefreshRate: () => bridge.getDisplayRefreshRate(),
      minimize: () => bridge.minimizeApp(),
      minimizeToTaskbar: () => bridge.minimizeMainWindow(),
      reload: () => bridge.reloadMainWindow(),
      onFullscreenChanged: (callback) => bridge.onFullScreenChanged(callback),
      onVisibilityChanged: (callback) => bridge.onWindowVisibilityChanged(callback),
      setFullscreen: async (fullscreen) => {
        if (fullscreen) bridge.enterFullScreen();
        else bridge.exitFullScreen();
      },
      setTitleBarSymbolColor: (color) => bridge.setTitleBarSymbolColor(color),
      toggleDeveloperTools: () => bridge.toggleDeveloperTools(),
    },
  };
}
