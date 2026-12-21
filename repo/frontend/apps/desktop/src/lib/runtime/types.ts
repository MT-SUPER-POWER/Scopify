import type {
  AutoMixConfig,
  AutoMixConfigPatch,
  AutoMixLookaheadRequest,
  AutoMixStatus,
  AutoMixSyncResult,
} from "@shared/contract/automix";
import type {
  AiModelDeleteResult,
  AiModelDownloadResult,
  AiModelId,
  AiModelsSnapshot,
  AudioFeatureConnectionArgs,
  AudioFeatureFrameV1,
  DesktopBackendStatus,
  DesktopBridgeCapability,
  DesktopIconVisibilityState,
  McpClientConfiguration,
  McpConnectionTestResult,
  McpStatus,
  DesktopPlaybackControllerLayout,
  DesktopPlaybackControllerOpenResult,
  DesktopPlaybackWallpaperModel,
  DesktopPlaybackWallpaperPreferencesUpdate,
  DesktopVideoExportSaveRequest,
  DesktopVideoExportSource,
  DesktopHostConfig,
  DiscordPresenceSnapshot,
  DiscordPresenceStatus,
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
  MotionCoverResolveResult,
  MotionCoverTrackQuery,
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
  PageCacheStats,
  PlaybackTransportPayload,
  PlaybackTransportRole,
  RendererLogEvent,
  SwitchCacheRootResult,
  UserLyricOverrideRecord,
  UserLyricSourceSelection,
} from "@shared/contract";

import type {
  DesktopLyricCommand,
  DesktopLyricPreferences,
  DesktopLyricPreferencesUpdate,
} from "@/types/desktop/lyric";
import type {
  DynamicIslandCommand,
  DynamicIslandMode,
  DynamicIslandPreferences,
  DynamicIslandPreferencesUpdate,
} from "@/types/desktop/dynamicIsland";
import type {
  TaskbarLyricCommand,
  TaskbarLyricLayout,
  TaskbarLyricPreferences,
  TaskbarLyricPreferencesUpdate,
} from "@/types/desktop/taskbarLyric";
import type { AppUpdateState } from "@/types/desktop/updater";
import type { LyricData } from "@/types/lyrics/model";
import type { CachePreferences } from "@/types/cache/model";

export type RuntimeUnsubscribe = () => void;
export type RuntimeKind = "desktop";
export type MediaControlCommand = "next" | "prev" | "toggle-play";
export type AppCloseAction = "exit" | "minimize" | "cancel";

export interface RuntimeAppLifecycle {
  exit(): void;
  relaunch(): void;
  submitCloseAction(action: AppCloseAction, remember: boolean): void;
  getHostname(): Promise<string>;
}

export interface RuntimeAuthentication {
  clearMusicSession(backendOrigin: string): Promise<boolean>;
  completeLogin(): boolean;
  importMusicSession(cookie: string, backendOrigin: string): Promise<boolean>;
  openLoginWindow(): boolean;
}

/** Bounded high-frequency audio feature transport; payload delivery is best-effort. */
export interface RuntimeAudioFeature {
  connect(...args: AudioFeatureConnectionArgs): RuntimeUnsubscribe;
  publish(frame: AudioFeatureFrameV1): boolean;
}

export interface RuntimeCache {
  clear(): Promise<PageCacheStats>;
  clearByKind(kind: CacheMediaKind): Promise<DesktopCacheStats>;
  clearSelected(request: ClearDesktopCacheRequest): Promise<DesktopCacheStats>;
  delete(key: string): Promise<void>;
  deleteItem(request: CacheDeleteItemRequest): Promise<DesktopCacheStats | null>;
  deleteScoped(scope: CacheScope, key: string): Promise<void>;
  get<T = unknown>(key: string): Promise<T | null>;
  getPreferences(): Promise<CachePreferences>;
  getScoped<T = unknown>(scope: CacheScope, key: string): Promise<T | null>;
  getScopedWithStale<T = unknown>(
    scope: CacheScope,
    key: string,
  ): Promise<CacheStaleLookupResult<T> | null>;
  listItems(request: CacheListItemsRequest): Promise<CacheListItemsResult | null>;
  listScopedPrefix<T = unknown>(
    scope: CacheScope,
    prefix: string,
  ): Promise<CacheScopedPrefixEntry<T>[]>;
  pickDirectory(): Promise<SwitchCacheRootResult | null>;
  resetDirectory(): Promise<SwitchCacheRootResult>;
  revealItem(request: CacheRevealItemRequest): Promise<boolean>;
  openDirectory(): Promise<boolean>;
  savePreferences(preferences: CachePreferences): Promise<CachePreferences>;
  set<T = unknown>(key: string, value: T, ttlMs: number): Promise<void>;
  setScoped<T = unknown>(
    scope: CacheScope,
    key: string,
    value: T,
    ttlMs: number,
    category?: CacheCategory,
  ): Promise<void>;
  syncScopedPrefix(
    scope: CacheScope,
    prefix: string,
    entries: readonly CacheSyncPrefixEntry[],
    removeLegacyKeys?: readonly string[],
  ): Promise<boolean>;
  stats(): Promise<PageCacheStats>;
  statsAll(): Promise<DesktopCacheStats>;
}

export interface RuntimeAiModels {
  getSnapshot(): Promise<AiModelsSnapshot>;
  download(id: AiModelId): Promise<AiModelDownloadResult>;
  cancel(id: AiModelId): Promise<void>;
  remove(id: AiModelId): Promise<AiModelDeleteResult>;
  removeAll(): Promise<AiModelDeleteResult>;
  rescan(): Promise<AiModelsSnapshot>;
  openDirectory(): Promise<boolean>;
  onChanged(callback: (snapshot: AiModelsSnapshot) => void): () => void;
}

export interface RuntimeUserData {
  getLyricOverride(songKey: string): Promise<UserLyricOverrideRecord | null>;
  setLyricMatch(songKey: string, matchJson: string): Promise<boolean>;
  clearLyricMatch(songKey: string): Promise<boolean>;
  setImportedLyric(songKey: string, importedJson: string): Promise<boolean>;
  clearImportedLyric(songKey: string): Promise<boolean>;
  setLyricSource(songKey: string, sourceSelection: UserLyricSourceSelection): Promise<boolean>;
  clearLyricSource(songKey: string): Promise<boolean>;
}

export interface RuntimeMotionCover {
  resolve(query: MotionCoverTrackQuery): Promise<MotionCoverResolveResult>;
  invalidate(url: string): Promise<void>;
}

export interface RuntimeConfiguration {
  loadHostConfig(): Promise<DesktopHostConfig | null>;
  saveHostConfig(config: DesktopHostConfig): Promise<DesktopHostConfig | null>;
  selectDirectory(defaultPath?: string): Promise<string | null>;
}

export interface RuntimeBackend {
  getStatus(): Promise<DesktopBackendStatus>;
  onStatusChanged(callback: (status: DesktopBackendStatus) => void): RuntimeUnsubscribe;
  restart(): Promise<DesktopBackendStatus>;
  /** Stops the built-in API until the next restart or app launch; config is unchanged. */
  stop(): Promise<DesktopBackendStatus>;
}

export interface RuntimeDesktopLyrics {
  close(): Promise<boolean>;
  getPreferences(): Promise<DesktopLyricPreferences | null>;
  onCommand(callback: (command: DesktopLyricCommand) => void): RuntimeUnsubscribe;
  onCursorInsideChanged(callback: (inside: boolean) => void): RuntimeUnsubscribe;
  onPreferencesChanged(
    callback: (preferences: DesktopLyricPreferences) => void,
  ): RuntimeUnsubscribe;
  open(): Promise<boolean>;
  sendCommand(command: DesktopLyricCommand): void;
  toggle(): Promise<boolean>;
  updatePreferences(update: DesktopLyricPreferencesUpdate): Promise<DesktopLyricPreferences | null>;
}

export interface RuntimeDynamicIsland {
  close(): Promise<boolean>;
  getMode(): Promise<DynamicIslandMode>;
  getPreferences(): Promise<DynamicIslandPreferences | null>;
  onCursorInsideChanged(callback: (inside: boolean) => void): RuntimeUnsubscribe;
  onModeChanged(callback: (mode: DynamicIslandMode) => void): RuntimeUnsubscribe;
  onPreferencesChanged(
    callback: (preferences: DynamicIslandPreferences) => void,
  ): RuntimeUnsubscribe;
  open(): Promise<boolean>;
  sendCommand(command: DynamicIslandCommand): void;
  toggle(): Promise<boolean>;
  updatePreferences(
    update: DynamicIslandPreferencesUpdate,
  ): Promise<DynamicIslandPreferences | null>;
}

export interface RuntimeTaskbarLyric {
  close(): Promise<boolean>;
  getLayout(): Promise<TaskbarLyricLayout | null>;
  getPreferences(): Promise<TaskbarLyricPreferences | null>;
  onLayoutChanged(callback: (layout: TaskbarLyricLayout) => void): RuntimeUnsubscribe;
  onPreferencesChanged(
    callback: (preferences: TaskbarLyricPreferences) => void,
  ): RuntimeUnsubscribe;
  open(): Promise<boolean>;
  sendCommand(command: TaskbarLyricCommand): void;
  toggle(): Promise<boolean>;
  updatePreferences(update: TaskbarLyricPreferencesUpdate): Promise<TaskbarLyricPreferences | null>;
}

export interface RuntimeDesktopIcons {
  getVisibility(): Promise<DesktopIconVisibilityState>;
  setVisibility(visible: boolean): Promise<DesktopIconVisibilityState>;
}

export interface RuntimeDiscordPresence {
  getStatus(): Promise<DiscordPresenceStatus | null>;
  onStatusChanged(callback: (status: DiscordPresenceStatus) => void): RuntimeUnsubscribe;
  publish(snapshot: DiscordPresenceSnapshot): Promise<DiscordPresenceStatus | null>;
  testConnection(): Promise<DiscordPresenceStatus | null>;
}

export interface RuntimeDesktopPlaybackWallpaper {
  closeController(): Promise<boolean>;
  configure(
    update: DesktopPlaybackWallpaperPreferencesUpdate,
  ): Promise<DesktopPlaybackWallpaperModel>;
  getModel(): Promise<DesktopPlaybackWallpaperModel>;
  isControllerOpen(): Promise<boolean>;
  onModelChanged(callback: (model: DesktopPlaybackWallpaperModel) => void): RuntimeUnsubscribe;
  retry(): Promise<DesktopPlaybackWallpaperModel>;
  setControllerLayout(layout: DesktopPlaybackControllerLayout): Promise<boolean>;
  showController(): Promise<DesktopPlaybackControllerOpenResult>;
  toggleController(): Promise<boolean>;
}

export interface RuntimeLogging {
  getDirectory(): Promise<string | null>;
  openCurrentFile(): Promise<boolean>;
  openDirectory(): Promise<boolean>;
  write(event: RendererLogEvent): Promise<boolean>;
}

/**
 * The Renderer can explicitly test and administer the local MCP runtime.
 * Credential material is returned only from explicit view/rotation actions.
 */
export interface RuntimeMcp {
  getClientConfiguration(): Promise<McpClientConfiguration | null>;
  getStatus(): Promise<McpStatus | null>;
  restart(): Promise<McpStatus | null>;
  rotateCredential(): Promise<McpClientConfiguration | null>;
  testConnection(): Promise<McpConnectionTestResult | null>;
}

export interface RuntimeMediaControls {
  onCommand(callback: (command: MediaControlCommand) => void): RuntimeUnsubscribe;
  setPlaying(isPlaying: boolean): void;
}

export interface RuntimePlaybackTransport<TLyrics = LyricData> {
  connect(
    role: PlaybackTransportRole,
    connectionId: string,
    onPayload: (payload: PlaybackTransportPayload<TLyrics>) => void,
    onClose: () => void,
  ): RuntimeUnsubscribe;
  send(payload: PlaybackTransportPayload<TLyrics>): boolean;
}

export interface RuntimeAutoMix {
  cancel(reason?: string): Promise<AutoMixStatus>;
  getStatus(): Promise<AutoMixStatus>;
  onStatusChanged(callback: (status: AutoMixStatus) => void): RuntimeUnsubscribe;
  syncLookahead(request: AutoMixLookaheadRequest): Promise<AutoMixSyncResult>;
  updateConfig(patch: AutoMixConfigPatch): Promise<AutoMixConfig>;
}

export interface RuntimeNativeAudio {
  analyzeTail(startMs: number, endMs: number): Promise<NativeAudioTailAnalysisResult>;
  cancelPrepared(preparedId: string): Promise<NativeAudioOperationResult>;
  getAvailability(): Promise<NativeAudioAvailability>;
  getOutputDevices(): Promise<NativeAudioDevice[]>;
  getSnapshot(): Promise<NativeAudioSnapshot>;
  getStreamInfo(): Promise<NativeAudioStreamInfo | null>;
  load(request: NativeAudioLoadRequest): Promise<NativeAudioOperationResult>;
  onEvent(callback: (event: NativeAudioEvent) => void): RuntimeUnsubscribe;
  onFftData(callback: (data: NativeAudioFftData) => void): RuntimeUnsubscribe;
  pause(): Promise<NativeAudioOperationResult>;
  play(): Promise<NativeAudioOperationResult>;
  prepareNext(request: NativeAudioPrepareNextRequest): Promise<NativeAudioPrepareResult>;
  reinitOutput(): Promise<NativeAudioOperationResult>;
  seek(positionMs: number): Promise<NativeAudioOperationResult>;
  setEqualizerBands(gainsDb: number[]): Promise<NativeAudioOperationResult>;
  setEqualizerEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setExclusiveMode(enabled: boolean): Promise<NativeAudioOperationResult>;
  setFadeDuration(durationMs: number): Promise<NativeAudioOperationResult>;
  setFftEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setNormalizationEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setOutputDevice(deviceId: string | null): Promise<NativeAudioOperationResult>;
  setPitch(semitones: number): Promise<NativeAudioOperationResult>;
  setPitchSync(sync: boolean): Promise<NativeAudioOperationResult>;
  setPreampGain(preampDb: number): Promise<NativeAudioOperationResult>;
  setSpeed(speed: number): Promise<NativeAudioOperationResult>;
  setVolume(volume: number): Promise<NativeAudioOperationResult>;
  stop(): Promise<NativeAudioOperationResult>;
  transitionToPrepared(request: NativeAudioTransitionRequest): Promise<NativeAudioTransitionResult>;
}

export interface RuntimeNavigation {
  navigateMainWindow(path: string): boolean;
  onNavigate(callback: (path: string) => void): RuntimeUnsubscribe;
}

export interface RuntimeUpdates {
  check(): Promise<AppUpdateState>;
  download(): Promise<AppUpdateState>;
  getStatus(): Promise<AppUpdateState>;
  install(): void;
  onStatusChanged(callback: (status: AppUpdateState) => void): RuntimeUnsubscribe;
}

export interface RuntimeWindowControls {
  /** System-reported refresh rate of the current desktop display. */
  getDisplayRefreshRate(): Promise<number | null>;
  /** 隐藏到系统托盘。 */
  minimize(): void;
  /** 缩到任务栏。 */
  minimizeToTaskbar(): void;
  reload(): void;
  onFullscreenChanged(callback: (isFullscreen: boolean) => void): RuntimeUnsubscribe;
  onVisibilityChanged(callback: (isVisible: boolean) => void): RuntimeUnsubscribe;
  setFullscreen(fullscreen: boolean): Promise<void>;
  /** 桌面端顶栏内系统窗口按钮的图标颜色。 */
  setTitleBarSymbolColor(color: string): void;
  toggleDeveloperTools(): Promise<boolean>;
}

export interface RuntimeVideoExport {
  getCaptureSource(): Promise<DesktopVideoExportSource | null>;
  prepareWindow(size: { width: number; height: number }): Promise<boolean>;
  restoreWindow(): Promise<boolean>;
  selectFile(request: DesktopVideoExportSaveRequest): Promise<string | null>;
  writeFile(filePath: string, data: ArrayBuffer): Promise<boolean>;
}

/**
 * The sole seam between renderer behaviour and the Electron host.
 * Callers depend on these intent-level modules, never on the preload bridge.
 */
export interface WebRuntime {
  readonly capabilities: ReadonlySet<DesktopBridgeCapability>;
  readonly notifications: import("@shared/contract").NotificationClient;
  readonly app: RuntimeAppLifecycle;
  readonly audioFeature: RuntimeAudioFeature;
  readonly automix: RuntimeAutoMix;
  readonly aiModels: RuntimeAiModels;
  readonly auth: RuntimeAuthentication;
  readonly backend: RuntimeBackend;
  /** QQ Music API hosted by Desktop. */
  readonly qqBackend: RuntimeBackend;
  readonly cache: RuntimeCache;
  readonly config: RuntimeConfiguration;
  readonly desktopIcons: RuntimeDesktopIcons;
  readonly discord: RuntimeDiscordPresence;
  readonly desktopLyrics: RuntimeDesktopLyrics;
  readonly desktopPlaybackWallpaper: RuntimeDesktopPlaybackWallpaper;
  readonly dynamicIsland: RuntimeDynamicIsland;
  readonly kind: RuntimeKind;
  readonly logging: RuntimeLogging;
  readonly mcp: RuntimeMcp;
  readonly media: RuntimeMediaControls;
  readonly motionCover: RuntimeMotionCover;
  readonly nativeAudio: RuntimeNativeAudio;
  readonly navigation: RuntimeNavigation;
  readonly playback: RuntimePlaybackTransport;
  readonly taskbarLyric: RuntimeTaskbarLyric;
  readonly updates: RuntimeUpdates;
  readonly userData: RuntimeUserData;
  readonly videoExport: RuntimeVideoExport;
  readonly window: RuntimeWindowControls;
}
