import { describe, expect, it } from "bun:test";
import type { Line } from "@/components/lyrics/folia/src/types";
import { hasVisualizerTuningMode } from "@/components/lyrics/folia/src/components/visualizer/tuningRegistry";
import { normalizeFoliaStageSettings } from "@/lib/lyrics/foliaStageSettings";
import { extractZiluxKeywords, matchZiluxKeyword } from "@/lib/lyrics/zilux/keywords";
import { poemActiveIndex, poemCamera } from "@/lib/lyrics/zilux/poemMotion";
import { DEFAULT_POEM_TUNING, normalizePoemTuning } from "@/lib/lyrics/zilux/poemTuning";
import { DEFAULT_ROOM_TUNING, normalizeRoomTuning } from "@/lib/lyrics/zilux/roomTuning";
import { adaptFoliaLinesToZiluxSong, normalizeAudioEnergy } from "@/lib/lyrics/zilux/songAdapter";
import { DEFAULT_VINYL_TUNING, normalizeVinylTuning } from "@/lib/lyrics/zilux/vinylTuning";

describe("Zilux visualizers registration", () => {
  it("registers room, vinyl, and poem in tuning registry", () => {
    for (const mode of ["room", "vinyl", "poem"] as const) {
      expect(hasVisualizerTuningMode(mode)).toBe(true);
    }
  });
});

describe("Zilux keyword extraction", () => {
  it("extracts recurring Latin and CJK keywords while skipping stopwords", () => {
    const keywords = extractZiluxKeywords(
      [
        { text: "星光落在你眉眼之间", words: [] },
        { text: "星光再次照亮黑夜", words: [] },
        { text: "Midnight echo across the skyline", words: [] },
        { text: "Midnight echo returns again", words: [] },
      ],
      ["#ffaa55", "#55ccff"],
    );

    expect(keywords.some((k) => k.text.includes("星光"))).toBe(true);
    expect(keywords.some((k) => k.text === "midnight")).toBe(true);
    expect(keywords.some((k) => k.text === "the")).toBe(false);

    const matched = matchZiluxKeyword("Midnight,", keywords);
    expect(matched?.text).toBe("midnight");
  });
});

describe("Poem deterministic motion", () => {
  it("resolves active index and deterministic seek camera without overlapping windows", () => {
    const starts = [1000, 4000, 4400, 9000];
    expect(poemActiveIndex(starts, 500)).toBe(-1);
    expect(poemActiveIndex(starts, 4000)).toBe(1);
    expect(poemActiveIndex(starts, 4500)).toBe(2);

    const atStart = poemCamera(starts, 1200);
    expect(atStart).toBe(0);

    const seekFirst = poemCamera(starts, 4200);
    const seekSecond = poemCamera(starts, 4200);
    expect(seekFirst).toBe(seekSecond);
    expect(seekFirst).toBeGreaterThanOrEqual(1);
    expect(seekFirst).toBeLessThanOrEqual(2);
  });
});

describe("Zilux song adapter & audio normalization", () => {
  it("converts Folia lines (seconds) to ms and synthesizes words for plain LRC", () => {
    const lines: Line[] = [
      {
        startTime: 1,
        endTime: 3.5,
        fullText: "Hello world again",
        translation: "你好世界",
        words: [],
      },
      {
        startTime: 4,
        endTime: 6,
        fullText: "Fly away",
        translation: "飞向远方",
        words: [
          { text: "Fly", startTime: 4, endTime: 4.8 },
          { text: "away", startTime: 4.8, endTime: 6 },
        ],
      },
    ];

    const adapted = adaptFoliaLinesToZiluxSong({
      lines,
      songTitle: "Test Song",
      songArtist: "Test Artist",
      subtitleContentMode: "translation",
    });

    expect(adapted.lines).toHaveLength(2);
    expect(adapted.lines[0]?.timeMs).toBe(1000);
    expect(adapted.lines[0]?.durationMs).toBe(2500);
    expect(adapted.lines[0]?.translation).toBe("你好世界");
    expect(adapted.lines[0]?.words.length).toBeGreaterThanOrEqual(3);
    expect(adapted.lines[1]?.words[1]?.spaceBefore).toBe(true);

    const hiddenSubs = adaptFoliaLinesToZiluxSong({
      lines,
      hideTranslationSubtitle: true,
    });
    expect(hiddenSubs.lines[0]?.translation).toBe("");
  });

  it("prefers real songDurationSeconds and switches subtitle text between translation and romanization", () => {
    const lines: Line[] = [
      {
        startTime: 2,
        endTime: 6,
        fullText: "夢の続き",
        translation: "梦的延续",
        romanization: "yume no tsuzuki",
        words: [],
      },
    ];

    const withTranslation = adaptFoliaLinesToZiluxSong({
      lines,
      songDurationSeconds: 215.5,
      subtitleContentMode: "translation",
    });
    const withRomanization = adaptFoliaLinesToZiluxSong({
      lines,
      songDurationSeconds: 215.5,
      subtitleContentMode: "romanization",
    });
    const instrumental = adaptFoliaLinesToZiluxSong({
      lines: [],
      songDurationSeconds: 180,
    });
    const fallbackDuration = adaptFoliaLinesToZiluxSong({
      lines,
      songDurationSeconds: 0,
    });

    expect(withTranslation.durationMs).toBe(215_500);
    expect(withTranslation.lines[0]?.translation).toBe("梦的延续");
    expect(withRomanization.lines[0]?.translation).toBe("yume no tsuzuki");
    expect(withRomanization.lines[0]?.timeMs).toBe(withTranslation.lines[0]?.timeMs);
    expect(withRomanization.lines[0]?.durationMs).toBe(withTranslation.lines[0]?.durationMs);
    expect(instrumental.durationMs).toBe(180_000);
    expect(fallbackDuration.durationMs).toBe(60_000);
  });

  it("normalizes both 0..1 and 0..255 audio energy scales", () => {
    expect(normalizeAudioEnergy(0.35)).toBeCloseTo(0.35, 4);
    expect(normalizeAudioEnergy(127.5)).toBeCloseTo(0.5, 4);
    expect(normalizeAudioEnergy(-1)).toBe(0);
  });
});

describe("Zilux tuning & stage settings normalization", () => {
  it("clamps invalid Room, Vinyl, and Poem tuning inputs to safe bounds", () => {
    expect(
      normalizeRoomTuning({ preset: "invalid", spread: 99, neighborLines: 5, rugVisible: "no" }),
    ).toEqual({
      ...DEFAULT_ROOM_TUNING,
      spread: 1.5,
    });

    expect(
      normalizeVinylTuning({ preset: "wine", lyricMotion: "spin", rpm: 200, dust: -10 }),
    ).toEqual({
      ...DEFAULT_VINYL_TUNING,
      preset: "wine",
      lyricMotion: "spin",
      rpm: 78,
      dust: 0,
    });

    expect(
      normalizePoemTuning({ paletteMode: "dusk", silkIntensity: 5, lineSpacing: 0.1 }),
    ).toEqual({
      ...DEFAULT_POEM_TUNING,
      paletteMode: "dusk",
      silkIntensity: 1.5,
      lineSpacing: 0.75,
    });
  });

  it("persists and normalizes room, vinyl, and poem modes inside FoliaStageSettings", () => {
    const normalized = normalizeFoliaStageSettings({
      mode: "vinyl",
      tunings: {
        room: { preset: "sakura", spread: 1.3 },
        vinyl: { preset: "midnight", lyricMotion: "wave", rpm: 45 },
        poem: { paletteMode: "theme", glow: 1.1 },
      },
    });

    expect(normalized.mode).toBe("vinyl");
    expect(normalized.tunings.room?.preset).toBe("sakura");
    expect(normalized.tunings.room?.spread).toBe(1.3);
    expect(normalized.tunings.vinyl?.preset).toBe("midnight");
    expect(normalized.tunings.vinyl?.lyricMotion).toBe("wave");
    expect(normalized.tunings.vinyl?.rpm).toBe(45);
    expect(normalized.tunings.poem?.paletteMode).toBe("theme");
    expect(normalized.tunings.poem?.glow).toBe(1.1);
  });
});
