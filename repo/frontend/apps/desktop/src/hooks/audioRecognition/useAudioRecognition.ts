import { useCallback, useEffect, useRef, useState } from "react";

import { useActiveProvider } from "@/hooks/provider/useActiveProvider";
import { generateAudioFingerprint } from "@/lib/audioRecognition/afpClient";
import {
  acquireAudioStream,
  startPcmCapture,
  type PcmCaptureSession,
} from "@/lib/audioRecognition/audioCapture";
import {
  AFP_CLIP_DURATION_SEC,
  AFP_CLIP_SAMPLE_COUNT,
  extractFileRecognitionClip,
} from "@/lib/audioRecognition/pcmResampler";
import { usePlayerStore } from "@/store/module/player";
import {
  AudioRecognitionError,
  type AudioRecognitionErrorCode,
  type AudioRecognitionHistoryEntry,
  type AudioRecognitionInputMode,
  type AudioRecognitionPhase,
  type AudioRecognitionResult,
} from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

const MAX_RECOGNITION_ATTEMPTS = 4;
const SILENCE_RMS_THRESHOLD = 0.003;
const SILENCE_WARNING_AFTER_MS = 2_000;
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

function concatChunks(chunks: readonly Float32Array[], totalLength: number): Float32Array {
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function toErrorCode(error: unknown): AudioRecognitionErrorCode {
  if (error instanceof AudioRecognitionError) return error.code;
  return "network-failed";
}

/**
 * 管理听歌识曲的采集、声纹提取、滚窗重试、文件识别与本地历史状态。
 */
export function useAudioRecognition() {
  const provider = useActiveProvider();
  const supported =
    provider.capabilities.has("search.audioMatch") && typeof provider.matchAudio === "function";

  const [inputMode, setInputMode] = useState<AudioRecognitionInputMode>("system");
  const [phase, setPhase] = useState<AudioRecognitionPhase>("idle");
  const [attempt, setAttempt] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [results, setResults] = useState<AudioRecognitionResult[]>([]);
  const [errorCode, setErrorCode] = useState<AudioRecognitionErrorCode | null>(null);
  const [history, setHistory] = useState<AudioRecognitionHistoryEntry[]>(() => readHistory());

  const captureRef = useRef<PcmCaptureSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionIdRef = useRef(0);
  const isMatchingRef = useRef(false);
  const attemptRef = useRef(0);
  const chunksRef = useRef<Float32Array[]>([]);
  const bufferedSamplesRef = useRef(0);
  const silentSinceRef = useRef<number | null>(null);
  const levelRef = useRef(0);
  const providerRef = useRef(provider);
  providerRef.current = provider;

  const stopCaptureOnly = useCallback(async () => {
    const active = captureRef.current;
    captureRef.current = null;
    if (active) await active.stop();
  }, []);

  const appendHistory = useCallback((top: AudioRecognitionResult) => {
    const key = `${top.track.ref.provider}:${top.track.ref.id}`;
    const entry: AudioRecognitionHistoryEntry = {
      id: `${key}:${Date.now()}`,
      recognizedAt: Date.now(),
      startTimeMs: top.startTimeMs,
      track: top.track,
    };
    setHistory((prev) => {
      const deduped = prev.filter(
        (item) => `${item.track.ref.provider}:${item.track.ref.id}` !== key,
      );
      const next = [entry, ...deduped].slice(0, MAX_HISTORY_ENTRIES);
      writeHistory(next);
      return next;
    });
  }, []);

  const stop = useCallback(
    (preserveMatched = true) => {
      sessionIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      isMatchingRef.current = false;
      chunksRef.current = [];
      bufferedSamplesRef.current = 0;
      silentSinceRef.current = null;
      levelRef.current = 0;
      setAudioLevel(0);
      setSilenceWarning(false);
      void stopCaptureOnly();
      setPhase((current) => {
        if (preserveMatched && current === "matched") return current;
        if (current === "listening" || current === "matching") return "idle";
        return current;
      });
    },
    [stopCaptureOnly],
  );

  const reset = useCallback(() => {
    stop(false);
    setAttempt(0);
    setResults([]);
    setErrorCode(null);
    setPhase("idle");
  }, [stop]);

  const matchClip = useCallback(
    async (clip: Float32Array, sessionId: number, signal: AbortSignal) => {
      const activeProvider = providerRef.current;
      if (!activeProvider.matchAudio) {
        throw new AudioRecognitionError("unsupported-provider");
      }
      const fingerprint = await generateAudioFingerprint(clip, signal);
      if (sessionId !== sessionIdRef.current || signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      const candidates = await activeProvider.matchAudio(
        {
          fingerprint,
          durationSec: AFP_CLIP_DURATION_SEC,
        },
        signal,
      );
      if (sessionId !== sessionIdRef.current || signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return candidates.map<AudioRecognitionResult>((candidate) => ({
        track: candidate.track as PlayerTrack,
        startTimeMs: candidate.startTimeMs,
      }));
    },
    [],
  );

  const start = useCallback(
    async (modeOverride?: "system" | "microphone") => {
      const mode = modeOverride ?? (inputMode === "file" ? "system" : inputMode);
      if (!supported) {
        setErrorCode("unsupported-provider");
        setPhase("error");
        return;
      }

      stop(false);
      const sessionId = sessionIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      attemptRef.current = 0;
      isMatchingRef.current = false;
      chunksRef.current = [];
      bufferedSamplesRef.current = 0;
      silentSinceRef.current = Date.now();

      setInputMode(mode);
      setAttempt(0);
      setResults([]);
      setErrorCode(null);
      setSilenceWarning(false);
      setPhase("listening");

      // 识曲开始前暂停应用自身播放，避免系统内录或麦克风录到当前正在放的歌。
      if (usePlayerStore.getState().isPlaying) {
        usePlayerStore.getState().setIsPlaying(false);
      }

      try {
        const stream = await acquireAudioStream(mode);
        if (sessionId !== sessionIdRef.current || controller.signal.aborted) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        const capture = await startPcmCapture(stream, {
          onLevel: (rms) => {
            if (sessionId !== sessionIdRef.current) return;
            const normalized = Math.min(1, rms * 6);
            const smoothed = levelRef.current * 0.65 + normalized * 0.35;
            levelRef.current = smoothed;
            setAudioLevel(smoothed);

            const now = Date.now();
            if (rms >= SILENCE_RMS_THRESHOLD) {
              silentSinceRef.current = null;
              setSilenceWarning(false);
            } else {
              silentSinceRef.current ??= now;
              if (now - silentSinceRef.current >= SILENCE_WARNING_AFTER_MS) {
                setSilenceWarning(true);
              }
            }
          },
          onSamples: (samples8k) => {
            if (sessionId !== sessionIdRef.current || isMatchingRef.current) return;
            chunksRef.current.push(samples8k);
            bufferedSamplesRef.current += samples8k.length;
            if (bufferedSamplesRef.current < AFP_CLIP_SAMPLE_COUNT) return;

            const merged = concatChunks(chunksRef.current, bufferedSamplesRef.current);
            const clip = merged.subarray(0, AFP_CLIP_SAMPLE_COUNT);
            chunksRef.current = [];
            bufferedSamplesRef.current = 0;

            const nextAttempt = attemptRef.current + 1;
            attemptRef.current = nextAttempt;
            isMatchingRef.current = true;
            setAttempt(nextAttempt);
            setPhase("matching");

            void matchClip(clip, sessionId, controller.signal)
              .then(async (matchedResults) => {
                if (sessionId !== sessionIdRef.current || controller.signal.aborted) return;
                if (matchedResults.length > 0) {
                  await stopCaptureOnly();
                  setResults(matchedResults);
                  setPhase("matched");
                  setAudioLevel(0);
                  setSilenceWarning(false);
                  appendHistory(matchedResults[0]);
                  return;
                }
                if (nextAttempt >= MAX_RECOGNITION_ATTEMPTS) {
                  await stopCaptureOnly();
                  setPhase("no-match");
                  setAudioLevel(0);
                  setSilenceWarning(false);
                  return;
                }
                isMatchingRef.current = false;
                setPhase("listening");
              })
              .catch(async (error: unknown) => {
                if (
                  sessionId !== sessionIdRef.current ||
                  controller.signal.aborted ||
                  isAbortError(error)
                ) {
                  return;
                }
                await stopCaptureOnly();
                setErrorCode(toErrorCode(error));
                setPhase("error");
                setAudioLevel(0);
                setSilenceWarning(false);
              });
          },
        });

        if (sessionId !== sessionIdRef.current || controller.signal.aborted) {
          await capture.stop();
          return;
        }
        captureRef.current = capture;
      } catch (error) {
        if (sessionId !== sessionIdRef.current || controller.signal.aborted) return;
        setErrorCode(toErrorCode(error));
        setPhase("error");
      }
    },
    [appendHistory, inputMode, matchClip, stop, stopCaptureOnly, supported],
  );

  const recognizeFile = useCallback(
    async (file: File) => {
      if (!supported) {
        setErrorCode("unsupported-provider");
        setPhase("error");
        return;
      }

      stop(false);
      const sessionId = sessionIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setInputMode("file");
      setAttempt(1);
      setResults([]);
      setErrorCode(null);
      setSilenceWarning(false);
      setPhase("matching");

      const audioContext = new AudioContext();
      try {
        const buffer = await file.arrayBuffer();
        const audioBuffer = await audioContext.decodeAudioData(buffer);
        const channels: Float32Array[] = [];
        for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
          channels.push(audioBuffer.getChannelData(ch));
        }
        const clip = extractFileRecognitionClip(channels, audioBuffer.sampleRate);
        const matchedResults = await matchClip(clip, sessionId, controller.signal);
        if (sessionId !== sessionIdRef.current || controller.signal.aborted) return;
        if (matchedResults.length > 0) {
          setResults(matchedResults);
          setPhase("matched");
          appendHistory(matchedResults[0]);
        } else {
          setPhase("no-match");
        }
      } catch (error) {
        if (
          sessionId !== sessionIdRef.current ||
          controller.signal.aborted ||
          isAbortError(error)
        ) {
          return;
        }
        if (error instanceof AudioRecognitionError) {
          setErrorCode(error.code);
        } else if (error instanceof DOMException && error.name === "EncodingError") {
          setErrorCode("decode-failed");
        } else {
          setErrorCode("network-failed");
        }
        setPhase("error");
      } finally {
        void audioContext.close().catch(() => {});
      }
    },
    [appendHistory, matchClip, stop, supported],
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // 忽略存储异常
    }
  }, []);

  const changeInputMode = useCallback(
    (nextMode: AudioRecognitionInputMode) => {
      if (nextMode === inputMode) return;
      stop(false);
      setInputMode(nextMode);
      setAttempt(0);
      setResults([]);
      setErrorCode(null);
      setPhase("idle");
    },
    [inputMode, stop],
  );

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      abortRef.current?.abort();
      void captureRef.current?.stop();
      captureRef.current = null;
    };
  }, []);

  return {
    attempt,
    audioLevel,
    changeInputMode,
    clearHistory,
    errorCode,
    history,
    inputMode,
    maxAttempts: MAX_RECOGNITION_ATTEMPTS,
    phase,
    recognizeFile,
    reset,
    results,
    silenceWarning,
    start,
    stop,
    supported,
  };
}
