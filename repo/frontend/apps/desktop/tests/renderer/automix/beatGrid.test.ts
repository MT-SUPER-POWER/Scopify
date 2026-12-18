import { describe, expect, it } from "vitest";
import {
  aggregateChunks,
  BEAT_THIS_FPS,
  beatsFromLogits,
  gridFromBeats,
  MODEL_CHUNK_FRAMES,
  splitForModel,
  type ChunkPrediction,
} from "@/lib/player/automix/beatThis";

// tests/renderer/automix/beatGrid.test.ts
// Beat This! post-processing on synthetic logits and beat lists: peak picking, chunk split and
// stitch, and the fold of real beat times into the uniform grid the profile carries.

const logitsWithPeaks = (length: number, peaks: number[], value = 5): Float32Array => {
  const out = new Float32Array(length).fill(-5);
  for (const peak of peaks) out[peak] = value;
  return out;
};

const regularBeats = (count: number, period: number, first = 0.3): number[] =>
  Array.from({ length: count }, (_, index) => first + index * period);

describe("beatsFromLogits", () => {
  it("turns positive local maxima into beat times at the model frame rate", () => {
    const grid = beatsFromLogits(logitsWithPeaks(200, [25, 50, 75]), logitsWithPeaks(200, [25]));
    expect(grid.beats).toEqual([25 / BEAT_THIS_FPS, 50 / BEAT_THIS_FPS, 75 / BEAT_THIS_FPS]);
    expect(grid.downbeats).toEqual([25 / BEAT_THIS_FPS]);
  });

  it("ignores a maximum that is not positive", () => {
    const grid = beatsFromLogits(logitsWithPeaks(100, [40], -0.5), logitsWithPeaks(100, []));
    expect(grid.beats).toEqual([]);
    expect(grid.downbeats).toEqual([]);
  });

  it("keeps only the highest of peaks closer than seven frames", () => {
    const logits = logitsWithPeaks(100, [40], 5);
    logits[43] = 3;
    expect(beatsFromLogits(logits, logitsWithPeaks(100, [])).beats).toEqual([40 / BEAT_THIS_FPS]);
  });

  it("merges two adjacent frames firing on one beat into one beat at their mean", () => {
    const logits = logitsWithPeaks(100, [40, 41], 5);
    const { beats } = beatsFromLogits(logits, logitsWithPeaks(100, []));
    expect(beats).toHaveLength(1);
    // Round(40.5) is 41: the merged beat is a frame, never a half-frame.
    expect(beats[0]).toBeCloseTo(41 / BEAT_THIS_FPS, 10);
  });

  it("snaps each downbeat onto the nearest beat, so the bar line is always a subset of the beats", () => {
    const grid = beatsFromLogits(logitsWithPeaks(200, [20, 70, 120]), logitsWithPeaks(200, [72]));
    expect(grid.downbeats).toEqual([70 / BEAT_THIS_FPS]);
    for (const downbeat of grid.downbeats) expect(grid.beats).toContain(downbeat);
  });

  it("has no downbeats when there are no beats to put them on", () => {
    const grid = beatsFromLogits(logitsWithPeaks(100, []), logitsWithPeaks(100, [50]));
    expect(grid).toEqual({ beats: [], downbeats: [] });
  });

  it("collapses two downbeat peaks that snap to the same beat into one", () => {
    const grid = beatsFromLogits(logitsWithPeaks(200, [20, 100]), logitsWithPeaks(200, [18, 24]));
    expect(grid.downbeats).toEqual([20 / BEAT_THIS_FPS]);
  });
});

describe("splitForModel", () => {
  const mel = (frames: number) => ({
    frames,
    data: Float32Array.from({ length: frames * 128 }, (_, index) => Math.floor(index / 128) + 1),
  });

  it("returns nothing for an empty spectrogram", () => {
    expect(splitForModel({ data: new Float32Array(0), frames: 0 })).toEqual([]);
  });

  it("gives a short piece one chunk with the left border zero-padded", () => {
    const chunks = splitForModel(mel(100));
    expect(chunks).toHaveLength(1);
    expect(chunks[0].start).toBe(-6);
    // 6 zero rows, 100 real rows, 6 zero rows on the right.
    expect(chunks[0].frames).toBe(112);
    expect(chunks[0].data[0]).toBe(0);
    expect(chunks[0].data[6 * 128]).toBe(1);
    expect(chunks[0].data[105 * 128]).toBe(100);
    expect(chunks[0].data[106 * 128]).toBe(0);
  });

  it("never hands the model more frames than it accepts", () => {
    for (const frames of [1499, 1500, 1501, 3000, 7777]) {
      for (const chunk of splitForModel(mel(frames))) {
        expect(chunk.frames).toBeLessThanOrEqual(MODEL_CHUNK_FRAMES);
        expect(chunk.data.length).toBe(chunk.frames * 128);
      }
    }
  });

  it("covers every frame of a long piece with the confident middle of some chunk", () => {
    const frames = 7777;
    const covered = new Uint8Array(frames);
    for (const chunk of splitForModel(mel(frames))) {
      const from = chunk.frames >= 12 ? 6 : 0;
      const to = chunk.frames >= 12 ? chunk.frames - 6 : chunk.frames;
      for (let offset = from; offset < to; offset += 1) {
        const target = chunk.start + offset;
        if (target >= 0 && target < frames) covered[target] = 1;
      }
    }
    expect(covered.every(Boolean)).toBe(true);
  });

  it("pulls the last chunk back to end flush with the piece instead of leaving a stub", () => {
    const frames = 3000;
    const chunks = splitForModel(mel(frames));
    const last = chunks[chunks.length - 1];
    expect(last.start).toBe(frames - (MODEL_CHUNK_FRAMES - 6));
    expect(last.frames).toBe(MODEL_CHUNK_FRAMES);
  });
});

describe("aggregateChunks", () => {
  const prediction = (
    start: number,
    frames: number,
    beat: number,
    downbeat = beat,
  ): ChunkPrediction => ({
    start,
    frames,
    beat: new Float32Array(frames).fill(beat),
    downbeat: new Float32Array(frames).fill(downbeat),
  });

  it("drops six frames from each end of a chunk and keeps the middle", () => {
    const { beat } = aggregateChunks([prediction(0, 40, 2)], 40);
    expect(beat[5]).toBe(-1000);
    expect(beat[6]).toBe(2);
    expect(beat[33]).toBe(2);
    expect(beat[34]).toBe(-1000);
  });

  it("lets the earlier chunk win where two overlap", () => {
    const { beat, downbeat } = aggregateChunks(
      [prediction(0, 40, 1, 7), prediction(20, 40, 2, 8)],
      60,
    );
    expect(beat[30]).toBe(1);
    expect(downbeat[30]).toBe(7);
    // Past the first chunk's confident middle only the second chunk has an answer.
    expect(beat[40]).toBe(2);
    expect(downbeat[40]).toBe(8);
  });

  it("leaves a frame no chunk covered below any peak threshold", () => {
    const { beat } = aggregateChunks([prediction(0, 40, 2)], 100);
    expect(beat[80]).toBeLessThan(-100);
  });

  it("ignores rows that fall before the start or past the end of the piece", () => {
    const { beat } = aggregateChunks([prediction(-6, 40, 3)], 20);
    expect(beat).toHaveLength(20);
    expect(beat[0]).toBe(3);
    expect(beat[19]).toBe(3);
  });

  it("keeps the whole of a chunk narrower than both borders", () => {
    const { beat } = aggregateChunks([prediction(0, 8, 4)], 8);
    expect(Array.from(beat)).toEqual(Array(8).fill(4));
  });
});

describe("gridFromBeats", () => {
  it("is null with too few beats for a tempo", () => {
    expect(gridFromBeats({ beats: regularBeats(7, 0.5), downbeats: [] })).toBeNull();
  });

  it("reads the tempo from the median interval and anchors the offset on the last beat", () => {
    const beats = regularBeats(64, 0.5);
    const grid = gridFromBeats({ beats, downbeats: [] });
    expect(grid?.bpm).toBeCloseTo(120, 6);
    const last = beats[beats.length - 1];
    expect(grid?.beatOffset).toBeCloseTo(((last % 0.5) + 0.5) % 0.5, 9);
    expect(grid?.downbeatOffset).toBeNull();
    expect(grid?.headDownbeatOffset).toBeNull();
    expect(grid?.beatsPerBar).toBe(4);
  });

  it("is not thrown by a missed beat, which a mean would spread over the whole track", () => {
    const beats = regularBeats(64, 0.5).filter((_, index) => index !== 30);
    expect(gridFromBeats({ beats, downbeats: [] })?.bpm).toBeCloseTo(120, 6);
  });

  it("counts the beats per bar from the downbeat spacing instead of assuming four", () => {
    const beats = regularBeats(60, 0.5);
    const downbeats = beats.filter((_, index) => index % 3 === 0);
    expect(gridFromBeats({ beats, downbeats })?.beatsPerBar).toBe(3);
  });

  it("puts the bar line of each end modulo the bar length", () => {
    const beats = regularBeats(64, 0.5);
    const downbeats = beats.filter((_, index) => index % 4 === 0);
    const grid = gridFromBeats({ beats, downbeats });
    const bar = 2;
    expect(grid?.headDownbeatOffset).toBeCloseTo(downbeats[0] % bar, 9);
    expect(grid?.downbeatOffset).toBeCloseTo(downbeats[downbeats.length - 1] % bar, 9);
  });

  it("reads the outgoing tempo from the last thirty seconds, which can differ from the whole track", () => {
    const slow = regularBeats(40, 0.6, 0);
    const fast = regularBeats(100, 0.5, slow[slow.length - 1] + 0.5);
    const grid = gridFromBeats({ beats: [...slow, ...fast], downbeats: [] });
    expect(grid?.bpm).toBeCloseTo(120, 6);
    expect(grid?.outroBpm).toBeCloseTo(120, 6);
  });

  it("gives no outro tempo on a partial profile, where the end describes the truncation", () => {
    const grid = gridFromBeats({ beats: regularBeats(64, 0.5), downbeats: [] }, { partial: true });
    expect(grid?.outroBpm).toBeNull();
    expect(grid?.bpm).toBeCloseTo(120, 6);
  });

  it("has no outro tempo when fewer than eight beats fall in the last thirty seconds", () => {
    const early = regularBeats(60, 0.5, 0);
    const tail = [early[early.length - 1] + 60, early[early.length - 1] + 60.5];
    expect(gridFromBeats({ beats: [...early, ...tail], downbeats: [] })?.outroBpm).toBeNull();
  });
});
