import { describe, expect, it } from "bun:test";
import type { Line } from "@/components/lyrics/folia/src/types";
import { hasVisualizerTuningMode } from "@/components/lyrics/folia/src/components/visualizer/tuningRegistry";
import { normalizeFoliaStageSettings } from "@/lib/lyrics/foliaStageSettings";
import { extractZiluxKeywords, matchZiluxKeyword } from "@/lib/lyrics/zilux/keywords";
import {
  buildHuayuShapeSequence,
  DEFAULT_HUAYU_TUNING,
  normalizeHuayuTuning,
} from "@/lib/lyrics/zilux/huayuTuning";
import { poemActiveIndex, poemCamera } from "@/lib/lyrics/zilux/poemMotion";
import { DEFAULT_POEM_TUNING, normalizePoemTuning } from "@/lib/lyrics/zilux/poemTuning";
import { DEFAULT_ROOM_TUNING, normalizeRoomTuning } from "@/lib/lyrics/zilux/roomTuning";
import { adaptFoliaLinesToZiluxSong, normalizeAudioEnergy } from "@/lib/lyrics/zilux/songAdapter";
import { impactSpringDamping } from "@/lib/lyrics/zilux/wenflash/impactSpeedDamping";
import {
  DEFAULT_WENFLASH_TUNING,
  normalizeWenflashTuning,
  wenflashArrangement,
  wenflashStructureSignature,
  withWenflashConfig,
} from "@/lib/lyrics/zilux/wenflash/wenflashConfig";
import { wenflashEasedCycles } from "@/lib/lyrics/zilux/wenflash/wenflashPhase";
import { compileTemperaProgram } from "@/lib/lyrics/zilux/wenflash/wenflashProgram";
import {
  buildWenflashRollTrack,
  sampleWenflashRoll,
} from "@/lib/lyrics/zilux/wenflash/wenflashRollTrack";

describe("Zilux visualizers registration", () => {
  it("registers huayu, room, poem, and wenflash in tuning registry", () => {
    for (const mode of ["huayu", "room", "poem", "wenflash"] as const) {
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
  it("clamps invalid Room and Poem tuning inputs to safe bounds", () => {
    expect(
      normalizeRoomTuning({ preset: "invalid", spread: 99, neighborLines: 5, rugVisible: "no" }),
    ).toEqual({
      ...DEFAULT_ROOM_TUNING,
      spread: 1.5,
    });

    expect(
      normalizePoemTuning({ paletteMode: "dusk", silkIntensity: 5, lineSpacing: 0.1 }),
    ).toEqual({
      ...DEFAULT_POEM_TUNING,
      paletteMode: "dusk",
      silkIntensity: 1.5,
      lineSpacing: 0.75,
    });
    expect(
      normalizeHuayuTuning({
        fontScale: 9,
        visibleCount: 1,
        bubbleStyle: "invalid",
        avatarLeftText: "话语测试",
        avatarLeftImage: "http://evil.example/a.png",
        randomShapes: undefined,
      }),
    ).toEqual({
      ...DEFAULT_HUAYU_TUNING,
      fontScale: 1.7,
      visibleCount: 3,
      avatarLeftText: "话语",
      avatarLeftImage: "",
      randomShapes: true,
    });
  });

  it("generates deterministic huayu shape sequences from randomShapes pool", () => {
    const seqA = buildHuayuShapeSequence(DEFAULT_HUAYU_TUNING, 8, () => 0.42);
    const seqB = buildHuayuShapeSequence(DEFAULT_HUAYU_TUNING, 8, () => 0.42);
    expect(seqA).toHaveLength(8);
    expect(seqA).toEqual(seqB);
  });

  it("preserves a legacy random pool when Huayu replaces Cappella", () => {
    const single = normalizeFoliaStageSettings({ randomVisualizerModes: ["cappella"] });
    expect(single.randomVisualizerModes).toEqual(["huayu"]);
    const mixed = normalizeFoliaStageSettings({
      randomVisualizerModes: ["poem", "cappella", "huayu", "room"],
    });
    expect(mixed.randomVisualizerModes).toEqual(["poem", "huayu", "room"]);
  });

  it("persists and normalizes huayu, room, and poem modes and migrates legacy cappella", () => {
    const normalized = normalizeFoliaStageSettings({
      mode: "huayu",
      tunings: {
        huayu: { bubbleStyle: "cream", visibleCount: 8, chatWindow: false },
        room: { preset: "sakura", spread: 1.3 },
        poem: { paletteMode: "theme", glow: 1.1 },
      },
    });

    expect(normalized.mode).toBe("huayu");
    expect(normalized.tunings.huayu?.bubbleStyle).toBe("cream");
    expect(normalized.tunings.huayu?.visibleCount).toBe(8);
    expect(normalized.tunings.huayu?.chatWindow).toBe(false);
    expect(normalized.tunings.room?.preset).toBe("sakura");
    expect(normalized.tunings.room?.spread).toBe(1.3);
    expect(normalized.tunings.poem?.paletteMode).toBe("theme");
    expect(normalized.tunings.poem?.glow).toBe(1.1);

    const legacyCappella = normalizeFoliaStageSettings({ mode: "cappella" });
    expect(legacyCappella.mode).toBe("huayu");

    const legacyVinyl = normalizeFoliaStageSettings({ mode: "vinyl" });
    expect(legacyVinyl.mode).toBe("classic");

    const wenflashStage = normalizeFoliaStageSettings({
      mode: "wenflash",
      tunings: {
        wenflash: { arrangement: "vertical", chance: 65, letterboxPercent: 18 },
      },
    });
    expect(wenflashStage.mode).toBe("wenflash");
    expect(wenflashStage.tunings.wenflash?.arrangement).toBe("vertical");
    expect(wenflashStage.tunings.wenflash?.chance).toBe(65);
    expect(wenflashStage.tunings.wenflash?.letterboxPercent).toBe(18);
  });
});

describe("Wenflash tuning, isolation, and motion math", () => {
  it("normalizes bounds and enforces coupled Wenflash tuning invariants", () => {
    const normalized = normalizeWenflashTuning({
      sizeMin: 2.5,
      sizeMax: 1.5,
      mixedLyrics: true,
      splitLyrics: false,
      invertEveryMin: 8,
      invertEveryMax: 3,
      letterboxPercent: 90,
      phraseSize: 20,
      chance: -15,
    });
    expect(normalized.sizeMin).toBe(2.5);
    expect(normalized.sizeMax).toBe(2.5);
    expect(normalized.mixedLyrics).toBe(true);
    expect(normalized.splitLyrics).toBe(true);
    expect(normalized.invertEveryMin).toBe(8);
    expect(normalized.invertEveryMax).toBe(8);
    expect(normalized.letterboxPercent).toBe(30);
    expect(normalized.phraseSize).toBe(8);
    expect(normalized.chance).toBe(0);
  });

  it("keeps structural signature stable for live-only edits and sensitive to layout changes", () => {
    const liveOnly = normalizeWenflashTuning({
      ...DEFAULT_WENFLASH_TUNING,
      chance: 12,
      flashCount: 6,
      glowStrength: 150,
      cameraSteps: 12,
    });
    const layoutEdit = normalizeWenflashTuning({
      ...DEFAULT_WENFLASH_TUNING,
      arrangement: "graphic",
    });
    expect(wenflashStructureSignature(liveOnly)).toBe(
      wenflashStructureSignature(DEFAULT_WENFLASH_TUNING),
    );
    expect(wenflashStructureSignature(layoutEdit)).not.toBe(
      wenflashStructureSignature(DEFAULT_WENFLASH_TUNING),
    );
  });

  it("isolates active Wenflash config per invocation scope", () => {
    const first = normalizeWenflashTuning({ ...DEFAULT_WENFLASH_TUNING, arrangement: "vertical" });
    const second = normalizeWenflashTuning({ ...DEFAULT_WENFLASH_TUNING, arrangement: "graphic" });
    const seen = withWenflashConfig(first, 1, () => {
      const inner = withWenflashConfig(second, 2, () => wenflashArrangement());
      return { outerAfter: wenflashArrangement(), inner };
    });
    expect(seen).toEqual({ outerAfter: "vertical", inner: "graphic" });
  });

  it("computes deterministic eased cycles, impact damping, and roll tracks", () => {
    const running = wenflashEasedCycles(0.5, 1, 1, 1);
    const braked = wenflashEasedCycles(3, 1, 1, 1);
    const settled = wenflashEasedCycles(10, 1, 1, 1);
    expect(running).toBeCloseTo(0.5, 5);
    expect(braked).toBeCloseTo(1 + 1 / 3, 5);
    expect(settled).toBeCloseTo(braked, 5);

    const lowSpeed = impactSpringDamping(100, 62, 700);
    const highSpeed = impactSpringDamping(3000, 62, 700);
    expect(lowSpeed.amplitude).toBe(1);
    expect(highSpeed.amplitude).toBeLessThan(lowSpeed.amplitude);

    const lines: Line[] = [
      {
        startTime: 1,
        endTime: 3,
        fullText: "闪烁的光",
        words: [
          { text: "闪", startTime: 1, endTime: 1.5 },
          { text: "烁", startTime: 1.5, endTime: 2 },
          { text: "的", startTime: 2, endTime: 2.5 },
          { text: "光", startTime: 2.5, endTime: 3 },
        ],
      },
      {
        startTime: 3.5,
        endTime: 5.5,
        fullText: "落在夜空",
        words: [
          { text: "落", startTime: 3.5, endTime: 4 },
          { text: "在", startTime: 4, endTime: 4.5 },
          { text: "夜", startTime: 4.5, endTime: 5 },
          { text: "空", startTime: 5, endTime: 5.5 },
        ],
      },
    ];
    const program = compileTemperaProgram(lines, "wenflash-test", {
      shortPhrases: true,
      phraseSize: 2,
    });
    expect(program.paragraphs.length).toBeGreaterThan(0);
    const track = buildWenflashRollTrack(program, 0.4, 0.2);
    expect(track.length).toBeGreaterThan(1);
    expect(Number.isFinite(sampleWenflashRoll(track, 2.2))).toBe(true);
  });
});
