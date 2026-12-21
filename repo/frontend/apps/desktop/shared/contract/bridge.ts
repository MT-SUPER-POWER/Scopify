import type {
  AutoMixConfig,
  AutoMixConfigPatch,
  AutoMixLookaheadRequest,
  AutoMixStatus,
  AutoMixSyncResult,
} from "./automix";
import type { AudioFeatureConnectionArgs, AudioFeatureFrameV1 } from "./audioFeature";
import type {
  DesktopLyricCommand,
  DesktopLyricPreferences,
  DesktopLyricPreferencesUpdate,
} from "./desktopLyrics";
import type { DesktopIconVisibilityState } from "./desktopIcons";
import type {
  DynamicIslandCommand,
  DynamicIslandMode,
  DynamicIslandPreferences,
  DynamicIslandPreferencesUpdate,
} from "./dynamicIsland";
import type {
  TaskbarLyricCommand,
  TaskbarLyricLayout,
  TaskbarLyricPreferences,
  TaskbarLyricPreferencesUpdate,
} from "./taskbarLyric";
import type {
  DesktopPlaybackControllerLayout,
  DesktopPlaybackControllerOpenResult,
  DesktopPlaybackWallpaperModel,
  DesktopPlaybackWallpaperPreferencesUpdate,
} from "./desktopPlaybackWallpaper";
import type { RendererLogEvent } from "./logging";
import type { AppUpdateState } from "./updater";
import type {
  NotificationPreferences,
  NotificationSession,
  NotificationSnapshot,
} from "./notifications";
import type { DesktopHostConfig } from "./config";
import type { DesktopBackendStatus } from "./backend";
import type { DiscordPresenceSnapshot, DiscordPresenceStatus } from "./discord";
import type { PlaybackTransportPayload, PlaybackTransportRole } from "./playback";
import type { McpClientConfiguration, McpConnectionTestResult, McpStatus } from "./mcp";
import type {
  CacheCategory,
  CacheDeleteItemRequest,
  CacheListItemsRequest,
  CacheListItemsResult,
  CacheMediaKind,
  CacheRevealItemRequest,
  CacheScope,
  CacheScopedPrefixEntry,
  CacheStaleLookupResult,
  CacheSyncPrefixEntry,
  ClearDesktopCacheRequest,
  DesktopCacheStats,
  SwitchCacheRootResult,
} from "./cache";
import type { MotionCoverResolveResult, MotionCoverTrackQuery } from "./motionCover";
import type {
  NativeAudioAvailability,
  NativeAudioDevice,
  NativeAudioEvent,
  NativeAudioFftData,
  NativeAudioLoadRequest,
  NativeAudioOperationResult,
  NativeAudioPrepareNextRequest,
  NativeAudioPrepareResult,
  NativeAudioSnapshot,
  NativeAudioStreamInfo,
  NativeAudioTailAnalysisResult,
  NativeAudioTransitionRequest,
  NativeAudioTransitionResult,
} from "./nativeAudio";
import type {
  AiModelDeleteResult,
  AiModelDownloadResult,
  AiModelId,
  AiModelsSnapshot,
} from "./aiModels";
import type { UserLyricOverrideRecord, UserLyricSourceSelection } from "./userData";

export const DESKTOP_BRIDGE_PROTOCOL_VERSION = 30;

export interface DesktopVideoExportSource {
  id: string;
  name: string;
}

export interface DesktopVideoExportSaveRequest {
  defaultPath: string;
  extension: "mp4" | "webm";
  formatName: string;
}

export type DesktopBridgeCapability =
  | "app-lifecycle"
  | "backend"
  | "audio-feature-transport"
  | "cache"
  | "config"
  | "developer-tools"
  | "desktop-icons"
  | "desktop-lyrics"
  | "desktop-playback-wallpaper"
  | "discord-presence"
  | "dynamic-island"
  | "login"
  | "logs"
  | "media-controls"
  | "mcp"
  | "motion-cover"
  | "native-audio"
  | "navigation"
  | "notifications"
  | "playback-transport"
  | "renderer-logging"
  | "taskbar-lyric"
  | "updates"
  | "user-data"
  | "video-export"
  | "window-controls";

const COMMON_CAPABILITIES = [
  "app-lifecycle",
  "backend",
  "audio-feature-transport",
  "cache",
  "config",
  "developer-tools",
  "desktop-lyrics",
  "desktop-playback-wallpaper",
  "discord-presence",
  "login",
  "logs",
  "media-controls",
  "mcp",
  "motion-cover",
  "navigation",
  "notifications",
  "playback-transport",
  "renderer-logging",
  "updates",
  "user-data",
  "video-export",
  "window-controls",
] satisfies DesktopBridgeCapability[];

/** Main 握手与 Preload 首屏共用同一份平台能力，避免先显示再隐藏不支持的入口。 */
export function getDesktopBridgeCapabilities(platform: string): DesktopBridgeCapability[] {
  const capabilities: DesktopBridgeCapability[] = [...COMMON_CAPABILITIES];
  if (platform === "win32") capabilities.push("desktop-icons", "taskbar-lyric");
  if (platform === "win32" || platform === "darwin") capabilities.push("native-audio");
  if (platform !== "darwin") capabilities.push("dynamic-island");
  return capabilities;
}

export interface DesktopBridgeInfo {
  capabilities: DesktopBridgeCapability[];
  desktopVersion: string;
  electronVersion: string;
  protocolVersion: number;
}

export interface PageCacheStats {
  dir: string;
  entryCount: number;
  sizeBytes: number;
}

export type Unsubscribe = () => void;

export interface DesktopBridge<TLyrics = unknown> {
  readonly capabilities?: readonly DesktopBridgeCapability[];
  configureNotifications(session: NotificationSession): Promise<NotificationSnapshot>;
  getNotifications(): Promise<NotificationSnapshot>;
  refreshNotifications(): Promise<NotificationSnapshot>;
  markNotificationsRead(ids: string[]): Promise<NotificationSnapshot>;
  updateNotificationPreferences(
    preferences: NotificationPreferences,
  ): Promise<NotificationSnapshot>;
  testDesktopNotification(): Promise<boolean>;
  onNotificationsChanged(callback: (snapshot: NotificationSnapshot) => void): Unsubscribe;
  getAiModelsSnapshot(): Promise<AiModelsSnapshot>;
  downloadAiModel(id: AiModelId): Promise<AiModelDownloadResult>;
  cancelAiModelDownload(id: AiModelId): Promise<void>;
  deleteAiModel(id: AiModelId): Promise<AiModelDeleteResult>;
  deleteAllAiModels(): Promise<AiModelDeleteResult>;
  rescanAiModels(): Promise<AiModelsSnapshot>;
  openAiModelsDirectory(): Promise<boolean>;
  onAiModelsChanged(callback: (snapshot: AiModelsSnapshot) => void): Unsubscribe;
  getBackendStatus(): Promise<DesktopBackendStatus>;
  getQqBackendStatus(): Promise<DesktopBackendStatus>;
  checkForUpdates(): Promise<AppUpdateState>;
  clearCache(request: ClearDesktopCacheRequest): Promise<DesktopCacheStats>;
  clearCacheByKind(kind: CacheMediaKind): Promise<DesktopCacheStats>;
  clearPageCache(): Promise<PageCacheStats>;
  closeDesktopLyric(): Promise<boolean>;
  openDesktopLyric(): Promise<boolean>;
  toggleDesktopLyric(): Promise<boolean>;
  closeDesktopPlaybackController(): Promise<boolean>;
  closeDynamicIsland(): Promise<boolean>;
  openDynamicIsland(): Promise<boolean>;
  toggleDynamicIsland(): Promise<boolean>;
  closeTaskbarLyric(): Promise<boolean>;
  openTaskbarLyric(): Promise<boolean>;
  toggleTaskbarLyric(): Promise<boolean>;
  isDesktopPlaybackControllerOpen(): Promise<boolean>;
  toggleDesktopPlaybackController(): Promise<boolean>;
  connectAudioFeatureTransport(...args: AudioFeatureConnectionArgs): Unsubscribe;
  connectPlaybackTransport(
    role: PlaybackTransportRole,
    connectionId: string,
    onPayload: (payload: PlaybackTransportPayload<TLyrics>) => void,
    onClose: () => void,
  ): Unsubscribe;
  deletePageCache(key: string): Promise<boolean>;
  deleteCache(scope: CacheScope, key: string): Promise<boolean>;
  downloadUpdate(): Promise<AppUpdateState>;
  enterFullScreen(): void;
  exitApp(): void;
  exitFullScreen(): void;
  /** 顶栏内系统窗口按钮（最小化/最大化/关闭）的图标颜色，随渲染层明暗主题切换。 */
  setTitleBarSymbolColor(color: string): void;
  getDiscordPresenceStatus(): Promise<DiscordPresenceStatus>;
  getHostConfig(): Promise<DesktopHostConfig>;
  getHostname(): Promise<string>;
  getDisplayRefreshRate(): Promise<number | null>;
  getBridgeInfo(): Promise<DesktopBridgeInfo>;
  getLogDirectory(): Promise<string>;
  getMcpClientConfiguration(): Promise<McpClientConfiguration>;
  getMcpStatus(): Promise<McpStatus>;
  openCurrentLog(): Promise<boolean>;
  openLogDirectory(): Promise<boolean>;
  getDesktopIconVisibility(): Promise<DesktopIconVisibilityState>;
  getDesktopLyricPreferences(): Promise<DesktopLyricPreferences | null>;
  getDesktopPlaybackWallpaperModel(): Promise<DesktopPlaybackWallpaperModel>;
  getDynamicIslandMode(): Promise<DynamicIslandMode>;
  getDynamicIslandPreferences(): Promise<DynamicIslandPreferences | null>;
  getTaskbarLyricLayout(): Promise<TaskbarLyricLayout | null>;
  getTaskbarLyricPreferences(): Promise<TaskbarLyricPreferences | null>;
  getPageCache<T = unknown>(key: string): Promise<T | null>;
  getPageCacheStats(): Promise<PageCacheStats>;
  getCache<T = unknown>(scope: CacheScope, key: string): Promise<T | null>;
  getCacheWithStale<T = unknown>(
    scope: CacheScope,
    key: string,
  ): Promise<CacheStaleLookupResult<T> | null>;
  getCacheStats(): Promise<DesktopCacheStats>;
  listCacheItems(request: CacheListItemsRequest): Promise<CacheListItemsResult | null>;
  deleteCacheItem(request: CacheDeleteItemRequest): Promise<DesktopCacheStats | null>;
  revealCacheItem(request: CacheRevealItemRequest): Promise<boolean>;
  listCacheByPrefix<T = unknown>(
    scope: CacheScope,
    prefix: string,
  ): Promise<CacheScopedPrefixEntry<T>[]>;
  syncCacheByPrefix(
    scope: CacheScope,
    prefix: string,
    entries: readonly CacheSyncPrefixEntry[],
    removeLegacyKeys?: readonly string[],
  ): Promise<boolean>;
  pickCacheDirectory(): Promise<SwitchCacheRootResult | null>;
  resetCacheDirectory(): Promise<SwitchCacheRootResult>;
  openCacheDirectory(): Promise<boolean>;
  getLyricOverride(songKey: string): Promise<UserLyricOverrideRecord | null>;
  setLyricMatch(songKey: string, matchJson: string): Promise<boolean>;
  clearLyricMatch(songKey: string): Promise<boolean>;
  setImportedLyric(songKey: string, importedJson: string): Promise<boolean>;
  clearImportedLyric(songKey: string): Promise<boolean>;
  setLyricSource(songKey: string, sourceSelection: UserLyricSourceSelection): Promise<boolean>;
  clearLyricSource(songKey: string): Promise<boolean>;
  resolveMotionCover(query: MotionCoverTrackQuery): Promise<MotionCoverResolveResult>;
  invalidateMotionCover(url: string): Promise<void>;
  getNativeAudioAvailability(): Promise<NativeAudioAvailability>;
  getNativeAudioSnapshot(): Promise<NativeAudioSnapshot>;
  getNativeAudioStreamInfo(): Promise<NativeAudioStreamInfo | null>;
  loadNativeAudio(request: NativeAudioLoadRequest): Promise<NativeAudioOperationResult>;
  prepareNextNativeAudio(request: NativeAudioPrepareNextRequest): Promise<NativeAudioPrepareResult>;
  cancelPreparedNativeAudio(preparedId: string): Promise<NativeAudioOperationResult>;
  transitionToPreparedNativeAudio(
    request: NativeAudioTransitionRequest,
  ): Promise<NativeAudioTransitionResult>;
  analyzeNativeAudioTail(startMs: number, endMs: number): Promise<NativeAudioTailAnalysisResult>;
  playNativeAudio(): Promise<NativeAudioOperationResult>;
  pauseNativeAudio(): Promise<NativeAudioOperationResult>;
  stopNativeAudio(): Promise<NativeAudioOperationResult>;
  seekNativeAudio(positionMs: number): Promise<NativeAudioOperationResult>;
  setNativeAudioVolume(volume: number): Promise<NativeAudioOperationResult>;
  setNativeAudioSpeed(speed: number): Promise<NativeAudioOperationResult>;
  setNativeAudioPitch(semitones: number): Promise<NativeAudioOperationResult>;
  setNativeAudioPitchSync(sync: boolean): Promise<NativeAudioOperationResult>;
  setNativeAudioFadeDuration(durationMs: number): Promise<NativeAudioOperationResult>;
  setNativeAudioNormalizationEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setNativeAudioEqualizerEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setNativeAudioEqualizerBands(gainsDb: number[]): Promise<NativeAudioOperationResult>;
  setNativeAudioPreampGain(preampDb: number): Promise<NativeAudioOperationResult>;
  setNativeAudioFftEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  getNativeAudioOutputDevices(): Promise<NativeAudioDevice[]>;
  setNativeAudioOutputDevice(deviceId: string | null): Promise<NativeAudioOperationResult>;
  setNativeAudioExclusiveMode(enabled: boolean): Promise<NativeAudioOperationResult>;
  reinitNativeAudioOutput(): Promise<NativeAudioOperationResult>;
  onNativeAudioEvent(callback: (event: NativeAudioEvent) => void): Unsubscribe;
  onNativeAudioFftData(callback: (data: NativeAudioFftData) => void): Unsubscribe;
  getAutoMixStatus(): Promise<AutoMixStatus>;
  updateAutoMixConfig(patch: AutoMixConfigPatch): Promise<AutoMixConfig>;
  syncAutoMixLookahead(request: AutoMixLookaheadRequest): Promise<AutoMixSyncResult>;
  cancelAutoMix(reason?: string): Promise<AutoMixStatus>;
  onAutoMixStatusChanged(callback: (status: AutoMixStatus) => void): Unsubscribe;
  getMusicCookie?(): string | null;
  getUpdateStatus(): Promise<AppUpdateState>;
  getVideoExportCaptureSource(): Promise<DesktopVideoExportSource | null>;
  loginSuccess(): void;
  minimizeApp(): void;
  /** 缩到任务栏，区别于 `minimizeApp` 的隐藏到托盘。 */
  minimizeMainWindow(): void;
  navigateTo(path: string): void;
  onControlAudio(callback: (action: "next" | "prev" | "toggle-play") => void): Unsubscribe;
  onDesktopLyricCommand(callback: (command: DesktopLyricCommand) => void): Unsubscribe;
  /** 主进程按系统光标位置判定悬停，穿透状态下 DOM hover 不可靠。 */
  onDesktopLyricCursorInsideChanged(callback: (inside: boolean) => void): Unsubscribe;
  onDesktopLyricPreferencesChanged(
    callback: (preferences: DesktopLyricPreferences) => void,
  ): Unsubscribe;
  onDesktopPlaybackWallpaperModelChanged(
    callback: (model: DesktopPlaybackWallpaperModel) => void,
  ): Unsubscribe;
  onDiscordPresenceStatusChanged(callback: (status: DiscordPresenceStatus) => void): Unsubscribe;
  onDynamicIslandCursorInsideChanged(callback: (inside: boolean) => void): Unsubscribe;
  onDynamicIslandModeChanged(callback: (mode: DynamicIslandMode) => void): Unsubscribe;
  onDynamicIslandPreferencesChanged(
    callback: (preferences: DynamicIslandPreferences) => void,
  ): Unsubscribe;
  onTaskbarLyricLayoutChanged(callback: (layout: TaskbarLyricLayout) => void): Unsubscribe;
  onTaskbarLyricPreferencesChanged(
    callback: (preferences: TaskbarLyricPreferences) => void,
  ): Unsubscribe;
  onFullScreenChanged(callback: (isFullScreen: boolean) => void): Unsubscribe;
  onWindowVisibilityChanged(callback: (isVisible: boolean) => void): Unsubscribe;
  onNavigate(callback: (path: string) => void): Unsubscribe;
  onUpdateStatusChanged(callback: (status: AppUpdateState) => void): Unsubscribe;
  onBackendStatusChanged(callback: (status: DesktopBackendStatus) => void): Unsubscribe;
  onQqBackendStatusChanged(callback: (status: DesktopBackendStatus) => void): Unsubscribe;
  openLoginWindow(): void;
  publishAudioFeatureFrame(frame: AudioFeatureFrameV1): boolean;
  publishDiscordPresenceSnapshot(snapshot: DiscordPresenceSnapshot): Promise<DiscordPresenceStatus>;
  testDiscordPresenceConnection(): Promise<DiscordPresenceStatus>;
  toggleDeveloperTools(): Promise<boolean>;
  quitAndInstallUpdate(): void;
  relaunchApp(): void;
  reloadMainWindow(): void;
  restartMcp(): Promise<McpStatus>;
  restartBackend(): Promise<DesktopBackendStatus>;
  restartQqBackend(): Promise<DesktopBackendStatus>;
  /** Stops the built-in API for this session; the saved config is unchanged. */
  stopBackend(): Promise<DesktopBackendStatus>;
  stopQqBackend(): Promise<DesktopBackendStatus>;
  rotateMcpCredential(): Promise<McpClientConfiguration>;
  testMcpConnection(): Promise<McpConnectionTestResult>;
  retryDesktopPlaybackWallpaper(): Promise<DesktopPlaybackWallpaperModel>;
  sendAppCloseAction(action: "exit" | "minimize" | "cancel", remember: boolean): void;
  sendDesktopLyricCommand(command: DesktopLyricCommand): void;
  sendDynamicIslandCommand(command: DynamicIslandCommand): void;
  sendTaskbarLyricCommand(command: TaskbarLyricCommand): void;
  setDesktopPlaybackControllerLayout(layout: DesktopPlaybackControllerLayout): Promise<boolean>;
  showDesktopPlaybackController(): Promise<DesktopPlaybackControllerOpenResult>;
  setCookie(cookie: string, backendOrigin: string): Promise<boolean>;
  setDesktopIconVisibility(visible: boolean): Promise<DesktopIconVisibilityState>;
  setPageCache<T = unknown>(key: string, value: T, ttlMs: number): Promise<boolean>;
  setCache<T = unknown>(
    scope: CacheScope,
    key: string,
    value: T,
    ttlMs: number,
    category?: CacheCategory,
  ): Promise<boolean>;
  setPlayerPlaying(isPlaying: boolean): void;
  selectDirectory(defaultPath?: string): Promise<string | null>;
  prepareVideoExportWindow(size: { width: number; height: number }): Promise<boolean>;
  restoreVideoExportWindow(): Promise<boolean>;
  selectVideoExportFile(request: DesktopVideoExportSaveRequest): Promise<string | null>;
  writeVideoExportFile(filePath: string, data: ArrayBuffer): Promise<boolean>;
  sendPlaybackTransportPayload(payload: PlaybackTransportPayload<TLyrics>): boolean;
  updateHostConfig(config: DesktopHostConfig): Promise<DesktopHostConfig>;
  updateDesktopLyricPreferences(
    update: DesktopLyricPreferencesUpdate,
  ): Promise<DesktopLyricPreferences | null>;
  updateDesktopPlaybackWallpaperPreferences(
    update: DesktopPlaybackWallpaperPreferencesUpdate,
  ): Promise<DesktopPlaybackWallpaperModel>;
  updateDynamicIslandPreferences(
    update: DynamicIslandPreferencesUpdate,
  ): Promise<DynamicIslandPreferences | null>;
  updateTaskbarLyricPreferences(
    update: TaskbarLyricPreferencesUpdate,
  ): Promise<TaskbarLyricPreferences | null>;
  writeLog(event: RendererLogEvent): Promise<boolean>;
}
