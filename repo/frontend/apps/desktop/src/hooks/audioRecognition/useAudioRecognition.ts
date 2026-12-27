import { useCallback, useEffect, useRef, useState } from "react";

import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import {
  disposeAudioFingerprintWorker,
  generateAudioFingerprint,
} from "@/lib/audioRecognition/afpClient";
import {
  acquireAudioStream,
  decodeRecognitionFile,
  startPcmCapture,
} from "@/lib/audioRecognition/audioCapture";
import { AUDIO_CAPTURE_MAX_MS, AudioHistory } from "@/lib/audioRecognition/audioHistory";
import {
  AFP_CLIP_DURATION_SEC,
  AFP_CLIP_SAMPLE_COUNT,
  AFP_SAMPLE_RATE,
  computeRms,
  extractRecognitionClips,
} from "@/lib/audioRecognition/pcmResampler";
import { usePlayerStore } from "@/store/module/player";
import {
  AudioRecognitionError,
  type AudioRecognitionErrorCode,
  type AudioRecognitionHistoryEntry,
  type AudioRecognitionInputMode,
  type AudioRecognitionPhase,
  type AudioRecognitionResult,
  type MicrophoneRecording,
} from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

export const AUDIO_CAPTURE_MIN_MS = AFP_CLIP_DURATION_SEC * 1000;
const MAX_CAPTURE_SAMPLES = Math.round((AUDIO_CAPTURE_MAX_MS / 1000) * AFP_SAMPLE_RATE);
const FRAME_DELIVERY_GRACE_MS = 250;
const SILENCE_RMS_THRESHOLD = 0.003;
const SILENCE_WARNING_AFTER_MS = 2_400;
export const WAVEFORM_BAR_COUNT = 100;
const SAMPLES_PER_BAR = MAX_CAPTURE_SAMPLES / WAVEFORM_BAR_COUNT;
const MAX_MIC_CANDIDATE_CLIPS = 3;
const MAX_FILE_CANDIDATE_CLIPS = 2;
const HISTORY_STORAGE_KEY = "scopify:audio-recognition-history:v1";
const MAX_HISTORY_ENTRIES = 15;

function readHistory(): AudioRecognitionHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_HISTORY_ENTRIES) as AudioRecognitionHistoryEntry[];
  } catch {
    return [];
  }
}

function writeHistory(entries: readonly AudioRecognitionHistoryEntry[]): void {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_ENTRIES)),
    );
  } catch {
    // 存储配额不足或受限时跳过持久化
  }
}

function releaseInput(recording: MicrophoneRecording) {
  clearTimeout(recording.timer);
  const capture = recording.capture;
  recording.capture = undefined;
  return capture?.stop();
}

/** 对话框挂载即采录。取消信号贯穿授权、解码、AFP 和网络请求。 */
export function useAudioRecognition() {
  const provider = useActiveProvider();
  const supported =
    provider.capabilities.has("search.audioMatch") && typeof provider.matchAudio === "function";
  const [inputMode, setInputMode] = useState<AudioRecognitionInputMode>("microphone");
  const [phase, setPhase] = useState<AudioRecognitionPhase>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>([]);
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [results, setResults] = useState<AudioRecognitionResult[]>([]);
  const [errorCode, setErrorCode] = useState<AudioRecognitionErrorCode | null>(null);
  const [history, setHistory] = useState(readHistory);
  const [soundHistory] = useState(() => new AudioHistory());
  const recordingRef = useRef<MicrophoneRecording | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (recordingRef.current) void releaseInput(recordingRef.current);
    recordingRef.current = null;
  }, []);

  const begin = useCallback(
    (mode: AudioRecognitionInputMode) => {
      stop();
      soundHistory.reset();
      setInputMode(mode);
      setElapsedMs(0);
      setWaveformBars([]);
      setResults([]);
      setSilenceWarning(false);
      if (!supported) {
        setErrorCode("unsupported-provider");
        setPhase("error");
        return;
      }
      setErrorCode(null);
      setPhase(mode === "file" ? "matching" : "idle");
      const controller = new AbortController();
      abortRef.current = controller;
      return controller.signal;
    },
    [soundHistory, stop, supported],
  );

  useEffect(() => {
    if (history.length > 0) writeHistory(history);
  }, [history]);

  const appendHistory = useCallback((top: AudioRecognitionResult) => {
    const { ref } = top.track;
    const now = Date.now();
    const entry = { ...top, id: `${ref.provider}:${ref.id}:${now}`, recognizedAt: now };
    setHistory((previous) => {
      const rest = previous.filter(
        ({ track }) => track.ref.provider !== ref.provider || track.ref.id !== ref.id,
      );
      return [entry, ...rest].slice(0, MAX_HISTORY_ENTRIES);
    });
  }, []);

  const match = useCallback(
    async (samples: Float32Array, mode: AudioRecognitionInputMode, signal: AbortSignal) => {
      try {
        if (!provider.matchAudio) throw new AudioRecognitionError("unsupported-provider");
        const limit = mode === "file" ? MAX_FILE_CANDIDATE_CLIPS : MAX_MIC_CANDIDATE_CLIPS;
        for (const clip of extractRecognitionClips(samples, limit)) {
          signal.throwIfAborted();
          if (mode === "file") {
            soundHistory.loadClip(clip);
            setElapsedMs(AUDIO_CAPTURE_MIN_MS);
            const bars = [];
            for (let i = 0; i < clip.length; i += SAMPLES_PER_BAR) {
              const rms = computeRms(clip.subarray(i, i + SAMPLES_PER_BAR));
              bars.push(Math.min(1, Math.sqrt(rms * 6)));
            }
            setWaveformBars(bars);
          }
          const fingerprint = await generateAudioFingerprint(clip, signal);
          signal.throwIfAborted();
          const candidates = await provider.matchAudio(
            { fingerprint, durationSec: AFP_CLIP_DURATION_SEC },
            signal,
          );
          signal.throwIfAborted();
          if (candidates.length === 0) continue;
          const matches = candidates.map<AudioRecognitionResult>((candidate) => ({
            track: candidate.track as PlayerTrack,
            startTimeMs: candidate.startTimeMs,
          }));
          setResults(matches);
          setPhase("matched");
          appendHistory(matches[0]);
          return;
        }
        setPhase("no-match");
      } catch (error) {
        if (signal.aborted) return;
        setErrorCode(error instanceof AudioRecognitionError ? error.code : "network-failed");
        setPhase("error");
      }
    },
    [appendHistory, provider, soundHistory],
  );

  const startCapture = useCallback(async () => {
    const signal = begin("microphone");
    if (!signal) return;
    const player = usePlayerStore.getState();
    if (player.isPlaying) player.setIsPlaying(false);

    const recording: MicrophoneRecording = {
      samples: new Float32Array(MAX_CAPTURE_SAMPLES),
      length: 0,
    };
    recordingRef.current = recording;
    let silentMs = 0;
    let peak = 0;
    const bars: number[] = [];

    const freeze = () => {
      if (signal.aborted || recordingRef.current !== recording) return;
      void releaseInput(recording);
      setSilenceWarning(false);
      if (recording.length < AFP_CLIP_SAMPLE_COUNT) {
        recordingRef.current = null;
        setErrorCode("no-audio-input");
        setPhase("error");
        return;
      }
      setElapsedMs(Math.round((recording.length * 1000) / AFP_SAMPLE_RATE));
      setPhase("captured");
    };

    try {
      const stream = await acquireAudioStream("microphone");
      const capture = await startPcmCapture(stream, {
        signal,
        onEnded: freeze,
        onFrame: (samples, wave, spectrum, rate) => {
          if (signal.aborted || !recording.capture) return;
          if (recording.length === 0) {
            // 设备可能晚于授权开始送样，按首帧校准断流保护，录音上限由音频线程执行。
            clearTimeout(recording.timer);
            const firstFrameMs = (samples.length * 1000) / AFP_SAMPLE_RATE;
            recording.timer = setTimeout(
              freeze,
              AUDIO_CAPTURE_MAX_MS - firstFrameMs + FRAME_DELIVERY_GRACE_MS,
            );
          }
          soundHistory.append(wave, spectrum, rate);
          const accepted = samples.subarray(0, MAX_CAPTURE_SAMPLES - recording.length);
          recording.samples.set(accepted, recording.length);
          recording.length += accepted.length;

          const rms = computeRms(accepted);
          silentMs =
            rms < SILENCE_RMS_THRESHOLD ? silentMs + (accepted.length * 1000) / AFP_SAMPLE_RATE : 0;
          peak = Math.max(peak, rms);
          // 表头每 120 ms 刷新一次，盘面直接读取每一帧，不经 React。
          if (recording.length >= (bars.length + 1) * SAMPLES_PER_BAR) {
            bars.push(Math.min(1, Math.sqrt(peak * 6)));
            peak = 0;
            setWaveformBars([...bars]);
            setElapsedMs(Math.round((recording.length * 1000) / AFP_SAMPLE_RATE));
            setSilenceWarning(silentMs >= SILENCE_WARNING_AFTER_MS);
          }
          if (recording.length >= MAX_CAPTURE_SAMPLES) freeze();
        },
      });
      if (signal.aborted || recordingRef.current !== recording) {
        await capture.stop();
        return;
      }
      recording.capture = capture;
      // 即使驱动没有送出首帧也会释放麦克风。
      recording.timer = setTimeout(freeze, AUDIO_CAPTURE_MAX_MS);
      setPhase("listening");
    } catch (error) {
      if (signal.aborted) return;
      recordingRef.current = null;
      setErrorCode(error instanceof AudioRecognitionError ? error.code : "no-audio-input");
      setPhase("error");
    }
  }, [begin, soundHistory]);

  const confirmCapture = async () => {
    const recording = recordingRef.current;
    const signal = abortRef.current?.signal;
    if (!signal || !recording || recording.length < AFP_CLIP_SAMPLE_COUNT) return;
    recordingRef.current = null;
    setPhase("matching");
    setSilenceWarning(false);
    setElapsedMs(Math.round((recording.length * 1000) / AFP_SAMPLE_RATE));
    await releaseInput(recording);
    if (signal.aborted) return;
    await match(recording.samples.subarray(0, recording.length), "microphone", signal);
  };

  const recognizeFile = async (file: File) => {
    const signal = begin("file");
    if (!signal) return;
    try {
      const samples = await decodeRecognitionFile(file, signal);
      if (!signal.aborted) await match(samples, "file", signal);
    } catch {
      if (signal.aborted) return;
      setErrorCode("decode-failed");
      setPhase("error");
    }
  };

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // 忽略存储异常
    }
  }, []);

  useEffect(() => {
    // StrictMode 试挂载时不重复请求麦克风权限。
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) void startCapture();
    });
    return () => {
      mounted = false;
      stop();
      disposeAudioFingerprintWorker();
    };
  }, [startCapture, stop]);

  return {
    canConfirm:
      phase === "captured" || (phase === "listening" && elapsedMs >= AUDIO_CAPTURE_MIN_MS),
    clearHistory,
    confirmCapture,
    elapsedMs,
    errorCode,
    history,
    inputMode,
    maxDurationMs: AUDIO_CAPTURE_MAX_MS,
    minDurationMs: AUDIO_CAPTURE_MIN_MS,
    phase,
    recognizeFile,
    results,
    silenceWarning,
    soundHistory,
    startCapture,
    waveformBars,
  };
}
