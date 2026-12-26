import { AFP_SAMPLE_RATE, downsampleToTargetRate } from "@/lib/audioRecognition/pcmResampler";
import { AudioRecognitionError } from "@/types/audioRecognition/model";

interface WorkletPcmMessage {
  chunk?: Float32Array;
  rms?: number;
}

export interface PcmCaptureHandlers {
  onLevel: (rms: number) => void;
  onSamples: (samples8k: Float32Array) => void;
}

export interface PcmCaptureSession {
  stop: () => Promise<void>;
}

function resolveWorkletUrl(): URL {
  if (window.location.protocol === "file:") {
    return new URL("./audio-recognition/pcmRecorder.worklet.js", window.location.href);
  }
  return new URL("/audio-recognition/pcmRecorder.worklet.js", window.location.origin);
}

function mapMediaError(error: unknown, mode: "system" | "microphone"): AudioRecognitionError {
  if (error instanceof AudioRecognitionError) return error;
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return new AudioRecognitionError("permission-denied");
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return new AudioRecognitionError("no-audio-input");
  }
  if (name === "NotSupportedError" || name === "AbortError") {
    return new AudioRecognitionError(mode === "system" ? "loopback-unavailable" : "no-audio-input");
  }
  return new AudioRecognitionError(mode === "system" ? "loopback-unavailable" : "no-audio-input");
}

function stopStreamTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

/**
 * 获取用于听歌识曲的音频流：系统内录通过 Electron 受控的 displayMedia loopback 获取，
 * 麦克风输入关闭回声消除/自动增益/降噪以避免过滤音乐信号。
 */
export async function acquireAudioStream(mode: "system" | "microphone"): Promise<MediaStream> {
  if (!navigator.mediaDevices) {
    throw new AudioRecognitionError(mode === "system" ? "loopback-unavailable" : "no-audio-input");
  }

  try {
    if (mode === "system") {
      if (typeof navigator.mediaDevices.getDisplayMedia !== "function") {
        throw new AudioRecognitionError("loopback-unavailable");
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: true,
      });
      // 系统内录只需要音频轨道，立即停止并移除视频轨道避免持续占用采集管线。
      for (const videoTrack of stream.getVideoTracks()) {
        videoTrack.stop();
        stream.removeTrack(videoTrack);
      }
      if (stream.getAudioTracks().length === 0) {
        stopStreamTracks(stream);
        throw new AudioRecognitionError("loopback-unavailable");
      }
      return stream;
    }

    if (typeof navigator.mediaDevices.getUserMedia !== "function") {
      throw new AudioRecognitionError("no-audio-input");
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        autoGainControl: false,
        noiseSuppression: false,
      },
    });
    if (stream.getAudioTracks().length === 0) {
      stopStreamTracks(stream);
      throw new AudioRecognitionError("no-audio-input");
    }
    return stream;
  } catch (error) {
    throw mapMediaError(error, mode);
  }
}

/**
 * 通过 AudioWorklet 将音频流实时重采样为 8kHz 单声道 PCM，并回调实时 RMS 电平。
 */
export async function startPcmCapture(
  stream: MediaStream,
  handlers: PcmCaptureHandlers,
): Promise<PcmCaptureSession> {
  const audioContext = new AudioContext();
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let stopped = false;

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    try {
      workletNode?.port.close();
    } catch {
      // 忽略已关闭的端口
    }
    try {
      sourceNode?.disconnect();
      workletNode?.disconnect();
    } catch {
      // 忽略断开异常
    }
    stopStreamTracks(stream);
    try {
      await audioContext.close();
    } catch {
      // 忽略重复关闭异常
    }
  };

  try {
    await audioContext.audioWorklet.addModule(resolveWorkletUrl().href);
    await audioContext.resume();
    sourceNode = audioContext.createMediaStreamSource(stream);
    workletNode = new AudioWorkletNode(audioContext, "scopify-pcm-recorder");
    workletNode.port.onmessage = (event: MessageEvent<WorkletPcmMessage>) => {
      if (stopped) return;
      const { chunk, rms } = event.data ?? {};
      if (typeof rms === "number" && Number.isFinite(rms)) {
        handlers.onLevel(rms);
      }
      if (chunk instanceof Float32Array && chunk.length > 0) {
        handlers.onSamples(downsampleToTargetRate(chunk, audioContext.sampleRate, AFP_SAMPLE_RATE));
      }
    };
    sourceNode.connect(workletNode);
    return { stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
