import { describe, expect, it } from "vitest";

import {
  AudioHistory,
  FRAME_RATE,
  HISTORY_COLUMNS,
  HISTORY_ROWS,
  ROW_BYTES,
} from "@/lib/audioRecognition/audioHistory";
import { AFP_CLIP_SAMPLE_COUNT } from "@/lib/audioRecognition/pcmResampler";

function channel(history: AudioHistory, row: number, component: number) {
  return Array.from(
    { length: HISTORY_COLUMNS },
    (_, x) => history.data[row * ROW_BYTES + x * 4 + component],
  );
}

describe("AudioHistory", () => {
  it("distinguishes phase and frequency at the same RMS level", () => {
    const history = new AudioHistory();
    const wave = Float32Array.from({ length: 2048 }, (_, i) => Math.sin(i * 0.07) * 0.2);
    const bins = new Uint8Array(1024);
    bins[10] = 255;
    history.append(wave, bins, 48_000);
    const first = history.data.slice(0, ROW_BYTES);

    // 模拟 AnalyserNode 原地复用缓冲区，先前的声纹必须保持不变。
    wave.forEach((value, i) => {
      wave[i] = -value;
    });
    bins.fill(0);
    bins[40] = 255;
    history.append(wave, bins, 48_000);
    expect(history.data.subarray(0, ROW_BYTES)).toEqual(first);
    const original = channel(history, 0, 0);
    const inverted = channel(history, 1, 0);
    expect(Math.max(...original)).toBeGreaterThan(200);
    expect(inverted).toEqual(original.map((sample) => 256 - sample));
    const low = channel(history, 0, 1);
    const high = channel(history, 1, 1);
    expect(low.indexOf(Math.max(...low))).toBeGreaterThan(0);
    expect(high.indexOf(Math.max(...high))).toBeGreaterThan(low.indexOf(Math.max(...low)));
  });

  it("keeps twelve seconds and overwrites only the oldest row on wrap", () => {
    const history = new AudioHistory();
    const silence = new Float32Array(320);
    for (let i = 0; i < 12 * FRAME_RATE; i++) history.append(silence);
    expect(history.written).toBe(HISTORY_ROWS);
    const silentRow = history.data.slice(0, ROW_BYTES);
    expect(channel(history, 0, 0).every((sample) => sample === 128)).toBe(true);
    expect(channel(history, HISTORY_ROWS - 1, 2).every((sample) => sample === 0)).toBe(true);

    history.append(new Float32Array(320).fill(0.1));
    expect(history.data.subarray(0, ROW_BYTES)).not.toEqual(silentRow);
    expect(history.data.subarray(ROW_BYTES, ROW_BYTES * 2)).toEqual(silentRow);
    expect(history.data.length).toBe(ROW_BYTES * HISTORY_ROWS);
  });

  it("preserves a narrow high-frequency peak between logarithmic sample points", () => {
    const history = new AudioHistory();
    const bins = new Uint8Array(1024);
    bins[403] = 255;
    history.append(new Float32Array(2048), bins, 48_000);
    expect(Math.max(...channel(history, 0, 1))).toBe(255);
  });

  it("replaces equally long file clips without leaking the previous signal or listeners", () => {
    const history = new AudioHistory();
    let notifications = 0;
    const unsubscribe = history.subscribe(() => {
      notifications++;
    });
    history.loadClip(new Float32Array(AFP_CLIP_SAMPLE_COUNT).fill(0.1));
    const generation = history.generation;
    const calls = notifications;
    expect(calls).toBeGreaterThan(0);
    unsubscribe();
    history.loadClip(new Float32Array(AFP_CLIP_SAMPLE_COUNT));
    expect(history.generation).toBeGreaterThan(generation);
    expect(history.written).toBe(3 * FRAME_RATE);
    expect(channel(history, 0, 3).every((sample) => sample === 0)).toBe(true);
    expect(notifications).toBe(calls);
  });
});
