import type {
  NativeAudioAutoMixAnalysisRequest,
  NativeAudioAutoMixAnalysisResult,
  NativeAudioAutoMixPlan,
  NativeAudioAvailability,
  NativeAudioDevice,
  NativeAudioEvent,
  NativeAudioFftData,
  NativeAudioLoadRequest,
  NativeAudioOperationResult,
  NativeAudioPcmExportResult,
  NativeAudioPrepareNextRequest,
  NativeAudioPrepareResult,
  NativeAudioSnapshot,
  NativeAudioSource,
  NativeAudioStreamInfo,
  NativeAudioTailAnalysisResult,
  NativeAudioTransitionRequest,
  NativeAudioTransitionResult,
} from "@shared/contract/nativeAudio";

export type {
  NativeAudioAutoMixAnalysisRequest,
  NativeAudioAutoMixAnalysisResult,
  NativeAudioAutoMixEnvelope,
  NativeAudioAutoMixFeatures,
  NativeAudioAutoMixForm,
  NativeAudioAutoMixPlan,
  NativeAudioAvailability,
  NativeAudioDevice,
  NativeAudioEvent,
  NativeAudioFailure,
  NativeAudioFailureKind,
  NativeAudioFftData,
  NativeAudioFilterSweepLeg,
  NativeAudioFilterSweepMode,
  NativeAudioFilterSweepSpec,
  NativeAudioLoadRequest,
  NativeAudioMixGlideSpec,
  NativeAudioOperationResult,
  NativeAudioPcmExportResult,
  NativeAudioPhase,
  NativeAudioPrepareNextRequest,
  NativeAudioPrepareResult,
  NativeAudioReverbTailSpec,
  NativeAudioSnapshot,
  NativeAudioSource,
  NativeAudioStreamInfo,
  NativeAudioTailAnalysisResult,
  NativeAudioTransitionMode,
  NativeAudioTransitionPreference,
  NativeAudioTransitionReason,
  NativeAudioTransitionRequest,
  NativeAudioTransitionResult,
} from "@shared/contract/nativeAudio";

export interface NativeAudioHost {
  analyzeAutoMix(
    request: NativeAudioAutoMixAnalysisRequest,
  ): Promise<NativeAudioAutoMixAnalysisResult>;
  analyzeTail(startMs: number, endMs: number): Promise<NativeAudioTailAnalysisResult>;
  cancelPrepared(preparedId: string): Promise<NativeAudioOperationResult>;
  dispose(): Promise<void>;
  /** Internal Main-only stereo 44.1 kHz PCM export (never exposed over IPC). */
  exportAutoMixWindow(
    source: NativeAudioSource,
    startSeconds: number,
    endSeconds: number | null | undefined,
    tail: boolean,
    targetPath: string,
  ): Promise<NativeAudioPcmExportResult>;
  /** Internal Main-only mono PCM export (never exposed over IPC). */
  exportMonoPcm(
    source: NativeAudioSource,
    targetSampleRate: number,
    maxSeconds: number,
    targetPath: string,
  ): Promise<NativeAudioPcmExportResult>;
  getAvailability(): NativeAudioAvailability;
  getOutputDevices(): NativeAudioDevice[];
  getSnapshot(): NativeAudioSnapshot;
  getStreamInfo(): NativeAudioStreamInfo | null;
  load(request: NativeAudioLoadRequest): Promise<NativeAudioOperationResult>;
  pause(): Promise<NativeAudioOperationResult>;
  play(): Promise<NativeAudioOperationResult>;
  prepareNext(request: NativeAudioPrepareNextRequest): Promise<NativeAudioPrepareResult>;
  reinitOutput(): Promise<NativeAudioOperationResult>;
  seek(positionMs: number): Promise<NativeAudioOperationResult>;
  setEqualizerBands(gainsDb: number[]): Promise<NativeAudioOperationResult>;
  setEqualizerEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setExclusiveMode(enabled: boolean): Promise<NativeAudioOperationResult>;
  setFadeDuration(durationMs: number): Promise<NativeAudioOperationResult>;
  setFftDemand(consumer: string, active: boolean): void;
  setFftEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setNormalizationEnabled(enabled: boolean): Promise<NativeAudioOperationResult>;
  setOutputDevice(deviceId: string | null): Promise<NativeAudioOperationResult>;
  setPitch(semitones: number): Promise<NativeAudioOperationResult>;
  setPitchSync(sync: boolean): Promise<NativeAudioOperationResult>;
  setPreampGain(preampDb: number): Promise<NativeAudioOperationResult>;
  setSpeed(speed: number): Promise<NativeAudioOperationResult>;
  setVolume(volume: number): Promise<NativeAudioOperationResult>;
  stop(): Promise<NativeAudioOperationResult>;
  subscribe(listener: (event: NativeAudioEvent) => void): () => void;
  subscribeFft(listener: (data: NativeAudioFftData) => void): () => void;
  transitionToPrepared(request: NativeAudioTransitionRequest): Promise<NativeAudioTransitionResult>;
}

/** Shape received from the generated NAPI declaration of `@scopify/audio-engine`. */
export interface NativeAudioPlayerPort {
  analyzeTail?(startSeconds: number, endSeconds: number): Promise<number | null>;
  cancelPrepared?(id: string): void;
  getDefaultDeviceId?(): string | null;
  getDefaultDeviceName?(): string | null;
  getOutputDevices(): unknown;
  getPlaybackGeneration(): number;
  getSelectedDeviceName?(): string | null;
  getSpeed(): number;
  getStatus(): unknown;
  getStreamInfo(): unknown;
  getVolume(): number;
  load(
    source: string,
    autoPlay?: boolean,
    preparedId?: string | null,
    startPosition?: number | null,
  ): Promise<unknown>;
  onDeviceChange?(callback: (defaultChanged: boolean) => void): void;
  onEvent(callback: (event: unknown) => void): void;
  pause(): void;
  play(): Promise<void>;
  prepareNext?(
    id: string,
    source: string,
    startPosition?: number | null,
    stems?: { frames: number; path: string; startSeconds: number } | null,
  ): Promise<boolean>;
  reinitOutput(): Promise<void>;
  seek(position: number): Promise<void>;
  setCoverCacheDir(dir: string): void;
  setEqualizerBands(gainsDb: number[]): void;
  setEqualizerEnabled(enabled: boolean): void;
  setExclusiveMode(enabled: boolean): Promise<void>;
  setFadeDuration(durationMs: number): void;
  setFftEnabled(enabled: boolean): void;
  setNormalizationEnabled(enabled: boolean): void;
  setOutputDevice(deviceId?: string | null): Promise<void>;
  setPitch(semitones: number): void;
  setPitchSync(sync: boolean): void;
  setPreampGain(preampDb: number): void;
  setSpeed(speed: number): void;
  setVolume(volume: number): void;
  stop(): void;
  stopDeviceWatcher?(): void;
  supportsDeviceWatcher?(): boolean;
  transitionToPrepared?(
    id: string,
    source: string,
    remainingSeconds: number,
    preference: string,
    nextEndSeconds?: number | null,
    currentEndSeconds?: number | null,
    automix?: NativeAudioAutoMixPlan | null,
    gapless?: boolean | null,
  ): Promise<unknown>;
}

export interface NativeAudioModulePort {
  AudioPlayer: new () => NativeAudioPlayerPort;
  analyzeAutoMix?(
    source: string,
    startSeconds: number,
    endSeconds?: number | null,
    tail?: boolean,
  ): Promise<unknown>;
  exportAutoMixWindow?(
    source: string,
    startSeconds: number,
    endSeconds: number | null | undefined,
    tail: boolean,
    target: string,
  ): Promise<number>;
  exportMonoPcm?(
    source: string,
    targetSampleRate: number,
    maxSeconds: number,
    target: string,
  ): Promise<number>;
  initLogger?(logDir: string, isDev: boolean): void;
  setHttpProxy?(proxyUrl?: string | null): void;
}
