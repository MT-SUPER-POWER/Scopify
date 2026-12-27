import { useCallback, useEffect, useRef, useState } from "react";

import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import {
  generateAudioFingerprint,
  warmAudioFingerprintWorker,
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
import { createAudioPulseTracker } from "@/lib/audioRecognition/recognitionHelpers";
import { usePlayerStore } from "@/store/module/player";
import {
  AudioRecognitionError,
  type AudioRecognitionErrorCode,
  type AudioRecognitionHistoryEntry,
  type AudioRecognitionInputMode,
  type AudioRecognitionPhase,
  type AudioRecognitionResult,
  type MicrophoneRecording,
  type RollingMatchStatus,
  type UseAudioRecognitionOptions,
} from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

export const AUDIO_CAPTURE_MIN_MS = AFP_CLIP_DURATION_SEC * 1000;
const MAX_CAPTURE_SAMPLES = Math.round((AUDIO_CAPTURE_MAX_MS / 1000) * AFP_SAMPLE_RATE);
const ROLLING_MATCH_INTERVAL_SAMPLES = Math.round(2.5 * AFP_SAMPLE_RATE);
const MIN_MATCH_FEEDBACK_MS = 450;
const ELAPSED_UPDATE_INTERVAL_MS = 200;
const FRAME_DELIVERY_GRACE_MS = 250;
const SILENCE_RMS_THRESHOLD = 0.003;
const SILENCE_WARNING_AFTER_MS = 2_400;
const MAX_MIC_CANDIDATE_CLIPS = 2;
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

/** 只为很快返回的空结果留出可见的处理反馈，命中时立即展示歌曲。 */
async function waitForMatchFeedback(startedAt: number, signal: AbortSignal) {
  const remaining = MIN_MATCH_FEEDBACK_MS - (performance.now() - startedAt);
  if (remaining > 0) await new Promise<void>((resolve) => setTimeout(resolve, remaining));
  signal.throwIfAborted();
}

/** 弹窗挂载仅静默预热 AFP Worker 并保持待机，用户点击开始后再开麦并滚动窗口自动匹配。 */
export function useAudioRecognition(options?: UseAudioRecognitionOptions) {
  const provider = useActiveProvider();
  const supported =
    provider.capabilities.has("search.audioMatch") && typeof provider.matchAudio === "function";
  const [inputMode, setInputMode] = useState<AudioRecognitionInputMode>("microphone");
  const [phase, setPhase] = useState<AudioRecognitionPhase>("idle");
  const [rollingStatus, setRollingStatus] = useState<RollingMatchStatus>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [results, setResults] = useState<AudioRecognitionResult[]>([]);
  const [errorCode, setErrorCode] = useState<AudioRecognitionErrorCode | null>(null);
  const [history, setHistory] = useState(readHistory);
  const [soundHistory] = useState(() => new AudioHistory());
  const recordingRef = useRef<MicrophoneRecording | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onAudioPulseRef = useRef(options?.onAudioPulse);

  useEffect(() => {
    onAudioPulseRef.current = options?.onAudioPulse;
  }, [options?.onAudioPulse]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (recordingRef.current) void releaseInput(recordingRef.current);
    recordingRef.current = null;
  }, []);

  const begin = useCallback(
    (mode: AudioRecognitionInputMode) => {
      cancel();
      soundHistory.reset();
      setInputMode(mode);
      setRollingStatus("idle");
      setElapsedMs(0);
      setResults([]);
      setSilenceWarning(false);
      if (!supported) {
        setErrorCode("unsupported-provider");
        setPhase("error");
        return;
      }
      setErrorCode(null);
      setPhase(mode === "file" ? "matching" : "preparing");
      const controller = new AbortController();
      abortRef.current = controller;
      return controller.signal;
    },
    [cancel, soundHistory, supported],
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

  const matchClip = useCallback(
    async (
      clip: Float32Array,
      signal: AbortSignal,
      misses?: Set<string>,
    ): Promise<AudioRecognitionResult[]> => {
      if (!provider.matchAudio) throw new AudioRecognitionError("unsupported-provider");
      const fingerprint = await generateAudioFingerprint(clip, signal);
      signal.throwIfAborted();
      // 点停后选中的片段可能刚刚比对过，只复用本轮明确返回的空结果。
      if (misses?.has(fingerprint)) return [];
      const candidates = await provider.matchAudio(
        { fingerprint, durationSec: AFP_CLIP_DURATION_SEC },
        signal,
      );
      signal.throwIfAborted();
      if (candidates.length === 0) misses?.add(fingerprint);
      return candidates.map<AudioRecognitionResult>((candidate) => ({
        track: candidate.track as PlayerTrack,
        startTimeMs: candidate.startTimeMs,
      }));
    },
    [provider],
  );

  const startCapture = useCallback(async () => {
    const signal = begin("microphone");
    if (!signal) return;
    warmAudioFingerprintWorker();
    const player = usePlayerStore.getState();
    if (player.isPlaying) player.setIsPlaying(false);

    const recording: MicrophoneRecording = {
      samples: new Float32Array(MAX_CAPTURE_SAMPLES),
      length: 0,
      finish: () => freeze(true),
    };
    recordingRef.current = recording;
    const pulseTracker = createAudioPulseTracker();
    let silentMs = 0;
    let lastElapsedUpdateAt = -Infinity;
    let nextMatchAtSamples = AFP_CLIP_SAMPLE_COUNT;
    let matched = false;
    const misses = new Set<string>();
    let activeAttempt: Promise<void> | null = null;

    const finalizeMatch = (matches: AudioRecognitionResult[]) => {
      if (signal.aborted || matched) return;
      matched = true;
      recordingRef.current = null;
      void releaseInput(recording);
      setRollingStatus("idle");
      setSilenceWarning(false);
      setElapsedMs(Math.round((recording.length * 1000) / AFP_SAMPLE_RATE));
      setResults(matches);
      setPhase("matched");
      appendHistory(matches[0]);
    };

    const runRollingMatch = async (clip: Float32Array) => {
      const startedAt = performance.now();
      setRollingStatus("matching");
      try {
        const matches = await matchClip(clip, signal, misses);
        if (matches.length > 0) {
          finalizeMatch(matches);
          return;
        }
        await waitForMatchFeedback(startedAt, signal);
        if (recordingRef.current === recording) setRollingStatus("no-match");
      } catch {
        if (!signal.aborted && recordingRef.current === recording) setRollingStatus("failed");
      } finally {
        activeAttempt = null;
      }
    };

    // 手动结束和录满共用同一条收尾路径。这里只关麦，保留已经在途的比对。
    const freeze = (manual = false) => {
      if (signal.aborted || matched || recordingRef.current !== recording) return;
      recordingRef.current = null;
      void releaseInput(recording);
      setRollingStatus("idle");
      setSilenceWarning(false);
      if (recording.length < AFP_CLIP_SAMPLE_COUNT) {
        setErrorCode(manual || recording.length > 0 ? "recording-too-short" : "no-audio-input");
        setPhase("error");
        return;
      }
      const startedAt = performance.now();
      const recordedLength = recording.length;
      setElapsedMs(Math.round((recordedLength * 1000) / AFP_SAMPLE_RATE));
      setPhase("matching");

      void (async () => {
        if (activeAttempt) await activeAttempt;
        if (signal.aborted || matched) return;
        try {
          const clips = extractRecognitionClips(
            recording.samples.subarray(0, recordedLength),
            MAX_MIC_CANDIDATE_CLIPS,
          ).filter((clip) => computeRms(clip) >= SILENCE_RMS_THRESHOLD);
          if (clips.length === 0 && misses.size === 0) {
            setErrorCode("audio-too-quiet");
            setPhase("error");
            return;
          }
          for (const clip of clips) {
            signal.throwIfAborted();
            const matches = await matchClip(clip, signal, misses);
            if (matches.length > 0) {
              finalizeMatch(matches);
              return;
            }
          }
          await waitForMatchFeedback(startedAt, signal);
          setPhase("no-match");
        } catch (error) {
          if (signal.aborted || matched) return;
          setErrorCode(error instanceof AudioRecognitionError ? error.code : "network-failed");
          setPhase("error");
        }
      })();
    };

    try {
      const stream = await acquireAudioStream("microphone");
      const capture = await startPcmCapture(stream, {
        signal,
        onEnded: () => freeze(),
        onFrame: (samples, wave, spectrum, rate) => {
          if (signal.aborted || matched || !recording.capture) return;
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
          const nowMs = performance.now();
          const pulse = pulseTracker.push(rms, nowMs);
          if (pulse) onAudioPulseRef.current?.(pulse);

          silentMs =
            rms < SILENCE_RMS_THRESHOLD ? silentMs + (accepted.length * 1000) / AFP_SAMPLE_RATE : 0;
          const checkWindow =
            recording.length >= nextMatchAtSamples &&
            recording.length < MAX_CAPTURE_SAMPLES &&
            !activeAttempt;
          // 到达比对窗口时立刻同步计时和操作提示，不等下一次节流刷新。
          if (checkWindow || nowMs - lastElapsedUpdateAt >= ELAPSED_UPDATE_INTERVAL_MS) {
            lastElapsedUpdateAt = nowMs;
            setElapsedMs(Math.round((recording.length * 1000) / AFP_SAMPLE_RATE));
            setSilenceWarning(silentMs >= SILENCE_WARNING_AFTER_MS);
          }

          if (checkWindow) {
            const clip = new Float32Array(
              recording.samples.subarray(
                recording.length - AFP_CLIP_SAMPLE_COUNT,
                recording.length,
              ),
            );
            nextMatchAtSamples = recording.length + ROLLING_MATCH_INTERVAL_SAMPLES;
            if (computeRms(clip) >= SILENCE_RMS_THRESHOLD) {
              activeAttempt = runRollingMatch(clip);
            }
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
  }, [appendHistory, begin, matchClip, soundHistory]);

  const recognizeFile = async (file: File) => {
    const signal = begin("file");
    if (!signal) return;
    const startedAt = performance.now();
    let samples: Float32Array;
    try {
      samples = await decodeRecognitionFile(file, signal);
    } catch {
      if (signal.aborted) return;
      setErrorCode("decode-failed");
      setPhase("error");
      return;
    }
    if (signal.aborted) return;
    try {
      for (const clip of extractRecognitionClips(samples, MAX_FILE_CANDIDATE_CLIPS)) {
        signal.throwIfAborted();
        soundHistory.loadClip(clip);
        setElapsedMs(AUDIO_CAPTURE_MIN_MS);
        const matches = await matchClip(clip, signal);
        if (matches.length === 0) continue;
        setResults(matches);
        setPhase("matched");
        appendHistory(matches[0]);
        return;
      }
      await waitForMatchFeedback(startedAt, signal);
      setPhase("no-match");
    } catch (error) {
      if (signal.aborted) return;
      setErrorCode(error instanceof AudioRecognitionError ? error.code : "network-failed");
      setPhase("error");
    }
  };

  const stopCapture = useCallback(() => {
    recordingRef.current?.finish();
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // 忽略存储异常
    }
  }, []);

  useEffect(() => {
    // 仅预热常驻 AFP Worker，不擅自申请麦克风权限或打断当前播放。
    warmAudioFingerprintWorker();
    return cancel;
  }, [cancel]);

  return {
    clearHistory,
    elapsedMs,
    errorCode,
    history,
    inputMode,
    maxDurationMs: AUDIO_CAPTURE_MAX_MS,
    minDurationMs: AUDIO_CAPTURE_MIN_MS,
    phase,
    rollingStatus,
    recognizeFile,
    results,
    silenceWarning,
    soundHistory,
    startCapture,
    stopCapture,
  };
}
