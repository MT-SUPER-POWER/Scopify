import { ipcMain, type BrowserWindow } from "electron";

import type {
  NativeAudioLoadRequest,
  NativeAudioPrepareNextRequest,
  NativeAudioTransitionRequest,
} from "@shared/contract/nativeAudio";
import type { NativeAudioHost } from "@/types/nativeAudio";
import { isMainRenderer } from "./sender";

export const NATIVE_AUDIO_EVENT_CHANNEL = "native-audio:event";
export const NATIVE_AUDIO_FFT_CHANNEL = "native-audio:fft";

/** Registers Main-process IPC handlers forwarding native audio controls and events to the main renderer. */
export function registerNativeAudioIpc(
  mainWindow: BrowserWindow | null,
  host: NativeAudioHost,
): () => void {
  function handle<TArgs extends unknown[], TResult>(
    channel: string,
    run: (...args: TArgs) => TResult,
  ) {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, ...args) => {
      if (!isMainRenderer(event, mainWindow)) throw new Error("Unauthorized sender");
      return run(...(args as TArgs));
    });
  }

  handle("native-audio:get-availability", () => host.getAvailability());
  handle("native-audio:get-snapshot", () => host.getSnapshot());
  handle("native-audio:get-stream-info", () => host.getStreamInfo());
  handle("native-audio:load", (request: NativeAudioLoadRequest) => host.load(request));
  handle("native-audio:prepare-next", (request: NativeAudioPrepareNextRequest) =>
    host.prepareNext(request),
  );
  handle("native-audio:cancel-prepared", (preparedId: string) => host.cancelPrepared(preparedId));
  handle("native-audio:transition-to-prepared", (request: NativeAudioTransitionRequest) =>
    host.transitionToPrepared(request),
  );
  handle("native-audio:analyze-tail", (startMs: number, endMs: number) =>
    host.analyzeTail(startMs, endMs),
  );
  handle("native-audio:play", () => host.play());
  handle("native-audio:pause", () => host.pause());
  handle("native-audio:stop", () => host.stop());
  handle("native-audio:seek", (positionMs: number) => host.seek(positionMs));
  handle("native-audio:set-volume", (volume: number) => host.setVolume(volume));
  handle("native-audio:set-speed", (speed: number) => host.setSpeed(speed));
  handle("native-audio:set-pitch", (semitones: number) => host.setPitch(semitones));
  handle("native-audio:set-pitch-sync", (sync: boolean) => host.setPitchSync(sync));
  handle("native-audio:set-fade-duration", (durationMs: number) =>
    host.setFadeDuration(durationMs),
  );
  handle("native-audio:set-normalization-enabled", (enabled: boolean) =>
    host.setNormalizationEnabled(enabled),
  );
  handle("native-audio:set-equalizer-enabled", (enabled: boolean) =>
    host.setEqualizerEnabled(enabled),
  );
  handle("native-audio:set-equalizer-bands", (gainsDb: number[]) =>
    host.setEqualizerBands(gainsDb),
  );
  handle("native-audio:set-preamp-gain", (preampDb: number) => host.setPreampGain(preampDb));
  handle("native-audio:set-fft-enabled", (enabled: boolean) => host.setFftEnabled(enabled));
  handle("native-audio:get-output-devices", () => host.getOutputDevices());
  handle("native-audio:set-output-device", (deviceId: string | null) =>
    host.setOutputDevice(deviceId),
  );
  handle("native-audio:set-exclusive-mode", (enabled: boolean) => host.setExclusiveMode(enabled));
  handle("native-audio:reinit-output", () => host.reinitOutput());

  const unsubscribeEvents = host.subscribe((payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(NATIVE_AUDIO_EVENT_CHANNEL, payload);
    }
  });
  const unsubscribeFft = host.subscribeFft((data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(NATIVE_AUDIO_FFT_CHANNEL, data);
    }
  });

  return () => {
    unsubscribeEvents();
    unsubscribeFft();
  };
}
