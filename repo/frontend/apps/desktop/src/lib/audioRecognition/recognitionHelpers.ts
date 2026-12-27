import type { AudioPulse } from "@/types/audioRecognition/model";
import type { PlayerTrack } from "@/types/player/model";

const SILENCE_THRESHOLD = 0.012;
const STEADY_THRESHOLD = 0.016;
const BEAT_MIN_INTERVAL_MS = 220;
const STEADY_MIN_INTERVAL_MS = 520;
const EMA_ALPHA = 0.16;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 将识曲命中的曲目拼接为搜索关键词（歌名 + 首位非空歌手名）。
 */
export function buildMatchSearchKeyword(track: Pick<PlayerTrack, "title" | "artists">): string {
  const title = track.title.replace(/\s+/g, " ").trim();
  const primaryArtist =
    track.artists
      .map((artist) => artist.name.replace(/\s+/g, " ").trim())
      .find((name) => name.length > 0) ?? "";
  return primaryArtist ? `${title} ${primaryArtist}` : title;
}

/**
 * 根据每帧 PCM 均方根能量与节流间隔，将声音起搏转化为海面水滴参数。
 */
export function createAudioPulseTracker() {
  let ema = 0;
  let lastDropMs = -Infinity;

  return {
    push(rms: number, nowMs: number): AudioPulse | null {
      if (!Number.isFinite(rms) || !Number.isFinite(nowMs)) return null;
      const previousEma = ema;
      ema = ema === 0 ? rms : ema + EMA_ALPHA * (rms - ema);

      if (rms <= SILENCE_THRESHOLD) {
        return null;
      }

      const elapsed = nowMs - lastDropMs;
      const isPeak = rms > previousEma * 1.28 + 0.006;

      if (isPeak && elapsed >= BEAT_MIN_INTERVAL_MS) {
        lastDropMs = nowMs;
        const intensity = clamp((rms - SILENCE_THRESHOLD) / 0.14, 0, 1);
        return {
          radius: 0.032 + intensity * 0.02,
          strength: 0.48 + intensity * 0.57,
        };
      }

      if (rms > STEADY_THRESHOLD && elapsed >= STEADY_MIN_INTERVAL_MS) {
        lastDropMs = nowMs;
        const intensity = clamp((rms - STEADY_THRESHOLD) / 0.14, 0, 1);
        return {
          radius: 0.028 + intensity * 0.012,
          strength: 0.34 + intensity * 0.28,
        };
      }

      return null;
    },
    reset() {
      ema = 0;
      lastDropMs = -Infinity;
    },
  };
}
