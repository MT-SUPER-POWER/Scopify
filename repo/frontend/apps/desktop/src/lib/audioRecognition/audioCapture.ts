import { FRAME_RATE, HISTORY_ROWS } from "@/lib/audioRecognition/audioHistory";
import {
  AFP_SAMPLE_RATE,
  downsampleToTargetRate,
  mixChannelsToMono,
} from "@/lib/audioRecognition/pcmResampler";
import {
  AudioRecognitionError,
  type PcmCaptureHandlers,
  type PcmCaptureSession,
  type WorkletPcmMessage,
} from "@/types/audioRecognition/model";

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

/** 文件只扫描前 30 秒，解码完成后立即释放音频上下文。 */
export async function decodeRecognitionFile(file: File, signal: AbortSignal) {
  const buffer = await file.arrayBuffer();
  signal.throwIfAborted();
  const context = new AudioContext();
  const close = () => void context.close().catch(() => {});
  signal.addEventListener("abort", close, { once: true });
  try {
    const audio = await context.decodeAudioData(buffer);
    signal.throwIfAborted();
    const channels = Array.from({ length: audio.numberOfChannels }, (_, channel) =>
      audio.getChannelData(channel).subarray(0, 30 * audio.sampleRate),
    );
    return downsampleToTargetRate(mixChannelsToMono(channels), audio.sampleRate);
  } finally {
    signal.removeEventListener("abort", close);
    if (!signal.aborted) close();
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

/** 同一条静音输出的采集链路，Worklet 提供识曲 PCM，分析器保留原采样率的细节。 */
export async function startPcmCapture(
  stream: MediaStream,
  { signal, onFrame, onEnded }: PcmCaptureHandlers,
): Promise<PcmCaptureSession> {
  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  let worklet: AudioWorkletNode | undefined;
  let stopped = false;

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    signal.removeEventListener("abort", stop);
    for (const track of stream.getAudioTracks()) {
      track.removeEventListener("ended", onEnded);
    }
    stopStreamTracks(stream);
    if (worklet) {
      worklet.port.onmessage = null;
      worklet.port.close();
      worklet.onprocessorerror = null;
      worklet.disconnect();
    }
    source?.disconnect();
    analyser?.disconnect();
    await context?.close().catch(() => {});
  };

  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    context = new AudioContext();
    await context.audioWorklet.addModule(resolveWorkletUrl().href);
    signal.throwIfAborted();
    await context.resume();
    signal.throwIfAborted();

    const rate = context.sampleRate;
    const frameSize = Math.round(rate / FRAME_RATE);
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    // 取能覆盖一帧的最小二次幂，48 kHz 下为 2048 个时域点和 1024 个频率格。
    analyser.fftSize = Math.min(32768, 2 ** Math.ceil(Math.log2(frameSize)));
    analyser.smoothingTimeConstant = 0.46;
    analyser.minDecibels = -90;
    analyser.maxDecibels = -16;
    const wave = new Float32Array(analyser.fftSize);
    const spectrum = new Uint8Array(analyser.frequencyBinCount);
    worklet = new AudioWorkletNode(context, "scopify-pcm-recorder", {
      processorOptions: { frameSize, frameCount: HISTORY_ROWS },
    });
    worklet.port.onmessage = ({ data }: MessageEvent<WorkletPcmMessage>) => {
      if (stopped || !analyser) return;
      analyser.getFloatTimeDomainData(wave);
      analyser.getByteFrequencyData(spectrum);
      // 主线程阻塞时分析器只能给出最新帧，滞后的消息改用对应时刻的原始波形。
      const lag = analyser.context.currentTime - data.endTime;
      const samples = downsampleToTargetRate(data.chunk, rate, AFP_SAMPLE_RATE);
      onFrame(samples, lag > 1 / FRAME_RATE ? data.chunk : wave, spectrum, rate);
    };
    worklet.onprocessorerror = onEnded;
    for (const track of stream.getAudioTracks()) {
      if (track.readyState === "ended") throw new AudioRecognitionError("no-audio-input");
      track.addEventListener("ended", onEnded, { once: true });
    }
    source.connect(analyser).connect(worklet);
    return { stop };
  } catch (error) {
    await stop();
    throw mapMediaError(error, "microphone");
  }
}
