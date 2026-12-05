import type { Line } from "@/components/lyrics/folia/src/types";
import {
  buildLineGraphemeTimeline,
  splitLyricGraphemes,
} from "@/components/lyrics/folia/src/utils/lyrics/graphemeTiming";
import { getLineRenderEndTime } from "@/components/lyrics/folia/src/utils/lyrics/renderHints";
import {
  resolveTemperaShotCandidates,
  resolveTemperaShotProfile,
} from "@/components/lyrics/folia/src/components/visualizer/tempera/temperaShotProfiles";
import { TEMPERA_DECOR_MOTIFS, TEMPERA_TRANSITION_KINDS } from "./wenflashTypes";
import type {
  TemperaCameraKey,
  TemperaCompiledLine,
  TemperaShotSlice,
  TemperaDecorFragment,
  TemperaDecorMotif,
  TemperaDecorSpec,
  TemperaDecorWatermark,
  TemperaParagraph,
  TemperaParagraphBoundary,
  TemperaParagraphKind,
  TemperaProgram,
  TemperaSegment,
  TemperaShot,
  TemperaShotKind,
  TemperaTransitionKind,
} from "./wenflashTypes";
import {
  chooseWithoutRepeat,
  hashTemperaSeed,
  mixTemperaSeed,
  temperaHash01,
} from "./wenflashRandom";
import { segmentLyricWords } from "@/components/lyrics/folia/src/utils/lyrics/wordSegmentation";

export { TEMPERA_SHOT_KINDS } from "@/components/lyrics/folia/src/components/visualizer/tempera/types";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const median = (values: number[]) => {
  if (values.length === 0) return 0.5;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? sorted[middle]) + sorted[middle]) / 2
    : sorted[middle];
};

export const resolveTemperaParagraphGapThreshold = (lines: Line[]) => {
  const gaps = lines
    .slice(1)
    .map(
      (line, index) =>
        line.startTime - Math.min(getLineRenderEndTime(lines[index]), line.startTime),
    )
    .filter((gap) => gap > 0);
  return clamp(median(gaps) * 2.5, 1.25, 3.5);
};

const PUNCTUATION_ONLY = /^[\s\p{P}\p{S}]+$/u;

const metadataChanged = (previous: Line, next: Line) =>
  (previous.blockIndex !== undefined &&
    next.blockIndex !== undefined &&
    previous.blockIndex !== next.blockIndex) ||
  (previous.songPart !== undefined &&
    next.songPart !== undefined &&
    previous.songPart !== next.songPart);

const isTimedGlyphChar = (char: string) => /[\p{L}\p{N}]/u.test(char);

const shuffleTemperaGraphemeTimes = (segment: TemperaSegment, seed: number) => {
  const timed = segment.graphemes
    .map((grapheme, index) => (isTimedGlyphChar(grapheme.char) ? index : -1))
    .filter((index) => index >= 0);
  if (timed.length < 2) return;
  const windows = timed.map((index) => ({
    startTime: segment.graphemes[index]!.startTime,
    endTime: segment.graphemes[index]!.endTime,
  }));
  for (let index = windows.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(temperaHash01(seed, index, 619) * (index + 1));
    [windows[index], windows[swap]] = [windows[swap]!, windows[index]!];
  }
  segment.graphemes = segment.graphemes.map((grapheme, index) => {
    const slot = timed.indexOf(index);
    return slot >= 0
      ? { ...grapheme, startTime: windows[slot]!.startTime, endTime: windows[slot]!.endTime }
      : grapheme;
  });
};

export const buildTemperaSegments = (
  line: Line,
  shortPhrases = false,
  glyphOrder: "time" | "random" | "all-random" = "time",
  seed = "",
  lineKey: string | number = 0,
  phraseSize = 3,
): TemperaSegment[] => {
  if (!line.fullText) return [];
  const timeline = buildLineGraphemeTimeline(line);
  let cursor = 0;
  const ranges = splitLyricGraphemes(line.fullText).map((grapheme) => {
    const range = { start: cursor, end: cursor + grapheme.length };
    cursor = range.end;
    return range;
  });
  const hanChunk = Math.max(1, Math.min(8, Math.round(phraseSize)));
  const dense =
    "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}\\p{Script=Tibetan}]";
  const word = `(?:(?!${dense})[\\p{L}\\p{M}\\p{N}])+`;
  const phrasePattern = new RegExp(
    `${dense}{1,${hanChunk}}|${word}(?:\\s+${word}){0,${hanChunk - 1}}|\\s+|[^\\p{L}\\p{M}\\p{N}\\s]+`,
    "gu",
  );
  const parts = shortPhrases
    ? Array.from(line.fullText.matchAll(phrasePattern), (match) => ({
        index: match.index!,
        isWordLike: /[\p{L}\p{N}]/u.test(match[0]),
      }))
    : segmentLyricWords(line);
  const segments = parts.map((part, index) => {
    const startOffset = part.index;
    const endOffset = parts[index + 1]?.index ?? line.fullText.length;
    const indices = ranges.flatMap((range, rangeIndex) =>
      range.end > startOffset && range.start < endOffset ? [rangeIndex] : [],
    );
    const graphemes = indices.map((graphemeIndex) => timeline[graphemeIndex]).filter(Boolean);
    return {
      text: line.fullText.slice(startOffset, endOffset),
      startOffset,
      endOffset,
      graphemes,
      startTime: graphemes[0]?.startTime ?? line.startTime,
      endTime: graphemes[graphemes.length - 1]?.endTime ?? line.endTime,
      isWordLike: part.isWordLike,
    };
  });

  const sticky: TemperaSegment[] = [];
  for (const segment of segments) {
    const previous = sticky[sticky.length - 1];
    if (previous && !segment.isWordLike && !/^\s+$/u.test(segment.text)) {
      previous.text += segment.text;
      previous.endOffset = segment.endOffset;
      const tail = previous.endTime;
      const merged = segment.graphemes.map((grapheme) =>
        grapheme.endTime > grapheme.startTime
          ? grapheme
          : { ...grapheme, startTime: tail, endTime: tail },
      );
      previous.graphemes.push(...merged);
      previous.endTime = Math.max(previous.endTime, ...merged.map((grapheme) => grapheme.endTime));
    } else {
      sticky.push({ ...segment, graphemes: [...segment.graphemes] });
    }
  }
  if (glyphOrder === "all-random" || (shortPhrases && glyphOrder === "random")) {
    sticky.forEach((segment, index) => {
      shuffleTemperaGraphemeTimes(
        segment,
        hashTemperaSeed(`${seed}:${lineKey}:${index}:glyph-order`),
      );
    });
  }
  return sticky;
};

interface ParagraphDraft {
  lines: TemperaCompiledLine[];
  boundary: TemperaParagraphBoundary;
}

const splitOversizedDraft = (draft: ParagraphDraft, maxLines = 6): ParagraphDraft[] => {
  const output: ParagraphDraft[] = [];
  let remaining = draft.lines;
  let boundary = draft.boundary;
  let loopGuard = 0;
  while (
    remaining.length > maxLines ||
    (remaining.length > 1 && remaining.at(-1)!.renderEndTime - remaining[0].line.startTime > 18)
  ) {
    if (loopGuard++ > 1000) {
      break;
    }
    const candidates = remaining.slice(2, -1).map((line, offset) => ({
      splitIndex: offset + 2,
      gap: line.line.startTime - remaining[offset + 1].renderEndTime,
    }));
    const validCandidates = candidates.filter((candidate) => !Number.isNaN(candidate.gap));
    const rawSplitIndex =
      validCandidates.sort((a, b) => b.gap - a.gap)[0]?.splitIndex ??
      Math.min(4, remaining.length - 1);
    const splitIndex = Math.max(1, rawSplitIndex);

    output.push({ lines: remaining.slice(0, splitIndex), boundary });
    remaining = remaining.slice(splitIndex);
    boundary = output.at(-1)!.lines.length >= 6 ? "line-cap" : "duration-cap";
  }
  output.push({ lines: remaining, boundary });
  return output;
};

const classifyParagraph = (
  lines: TemperaCompiledLine[],
  index: number,
  total: number,
): TemperaParagraphKind => {
  if (lines.some((item) => item.line.isChorus || /chorus|副歌/i.test(item.line.songPart ?? ""))) {
    return "chorus";
  }
  if (lines.some((item) => /bridge|break|間奏|ブリッジ/i.test(item.line.songPart ?? ""))) {
    return "break";
  }
  if (index === total - 1) return "outro";
  const duration = lines.at(-1)!.renderEndTime - lines[0].line.startTime;
  const segmentCount = lines.reduce(
    (sum, line) => sum + line.segments.filter((segment) => segment.isWordLike).length,
    0,
  );
  const punctuationCount = lines.reduce(
    (sum, line) => sum + (line.line.fullText.match(/[!?！？…]/g)?.length ?? 0),
    0,
  );
  if (duration <= 3.5 || segmentCount <= 3) return "breath";
  if (punctuationCount >= 2 || segmentCount / Math.max(duration, 1) > 2.5) return "lift";
  return "verse";
};

interface ShotChunk {
  lineIndex: number;
  segmentStart: number;
  segmentEnd: number;
  startTime: number;
  endTime: number;
  lyricEndTime: number;
}

export interface TemperaProgramOptions {
  wholeLineLyrics?: boolean;
  shortPhrases?: boolean;
  mixedPhrases?: boolean;
  phraseSize?: number;
  glyphOrder?: "time" | "random" | "all-random";
}

const isRenderableSegment = (segment: TemperaSegment) =>
  segment.text.trim().length > 0 && segment.graphemes.length > 0;

const SINGLE_HAN = /^\p{Script=Han}$/u;
const SINGLE_HAN_GLUE_MAX_SECONDS = 3.2;

const isSingleHanWord = (segment: TemperaSegment) =>
  segment.isWordLike && SINGLE_HAN.test(segment.text);

const buildShotChunks = (lines: TemperaCompiledLine[], wholeLineLyrics: boolean): ShotChunk[] => {
  const chunks: ShotChunk[] = [];
  lines.forEach((line) => {
    const lineChunks: ShotChunk[] = [];
    const shortPhrases = line.splitPhrases && !wholeLineLyrics;
    const usable = line.segments
      .map((segment, index) => ({ segment, index }))
      .filter((entry) => isRenderableSegment(entry.segment));
    if (usable.length === 0) return;

    if (!shortPhrases) {
      const first = usable[0];
      const last = usable.at(-1)!;
      lineChunks.push({
        lineIndex: line.sourceIndex,
        segmentStart: first.index,
        segmentEnd: last.index + 1,
        startTime: first.segment.startTime,
        endTime: Math.max(last.segment.endTime, first.segment.startTime + 0.2),
        lyricEndTime: Math.max(last.segment.endTime, first.segment.startTime + 0.2),
      });
    } else {
      let segmentStart = usable[0].index;
      let startTime = usable[0].segment.startTime;
      let words = 0;
      usable.forEach((entry, order) => {
        words += 1;
        const target = line.wenflashPhrases ? 1 : Math.max(2, Math.ceil(usable.length / 6));
        const spent = entry.segment.endTime - startTime;
        const isLast = order === usable.length - 1;
        if (!isLast && words < target && spent < 2.2) return;
        const next = usable[order + 1];
        if (
          !line.wenflashPhrases &&
          !isLast &&
          spent < SINGLE_HAN_GLUE_MAX_SECONDS &&
          next &&
          isSingleHanWord(entry.segment) &&
          isSingleHanWord(next.segment) &&
          next.segment.startOffset === entry.segment.endOffset
        ) {
          return;
        }

        lineChunks.push({
          lineIndex: line.sourceIndex,
          segmentStart,
          segmentEnd: entry.index + 1,
          startTime,
          endTime: Math.max(entry.segment.endTime, startTime + 0.2),
          lyricEndTime: Math.max(entry.segment.endTime, startTime + 0.2),
        });
        if (next) {
          segmentStart = next.index;
          startTime = next.segment.startTime;
          words = 0;
        }
      });
    }
    chunks.push(...lineChunks);
  });
  return chunks.map((chunk, index) => ({
    ...chunk,
    endTime: Math.max(chunk.startTime + 0.2, chunks[index + 1]?.startTime ?? chunk.endTime),
  }));
};

const buildCameraKeys = (
  kind: TemperaShotKind,
  seed: number,
  flowAngle: number,
): { start: TemperaCameraKey; end: TemperaCameraKey } => {
  const jitterX = (temperaHash01(seed, 1, 11) - 0.5) * 0.02;
  const jitterY = (temperaHash01(seed, 2, 23) - 0.5) * 0.02;
  const jitterZoom = temperaHash01(seed, 3, 37) * 0.025;
  const jitterRotation = (temperaHash01(seed, 4, 51) - 0.5) * 0.012;
  const { camera } = resolveTemperaShotProfile(kind);
  const travelX = Math.cos(flowAngle) * camera.travel;
  const travelY = Math.sin(flowAngle) * camera.travel;
  return {
    start: {
      x: -travelX / 2 + jitterX,
      y: -travelY / 2 + jitterY,
      zoom: camera.zoomStart + jitterZoom,
      rotation: jitterRotation,
    },
    end: {
      x: travelX / 2 + jitterX,
      y: travelY / 2 + jitterY,
      zoom: camera.zoomEnd + jitterZoom,
      rotation: -jitterRotation,
    },
  };
};

const buildDecorFragments = (pool: string, count: number, seed: number): TemperaDecorFragment[] => {
  const chars = Array.from(pool).filter(
    (char) => char.trim().length > 0 && !PUNCTUATION_ONLY.test(char),
  );
  if (chars.length === 0 || count <= 0) return [];
  return Array.from({ length: count }, (_, index) => {
    const char = chars[Math.floor(temperaHash01(seed, index, 13) * chars.length) % chars.length];
    const onLeft = temperaHash01(seed, index, 29) > 0.5;
    const edge = 0.03 + temperaHash01(seed, index, 41) * 0.13;
    return {
      char,
      x: onLeft ? edge : 1 - edge,
      y: 0.08 + temperaHash01(seed, index, 53) * 0.84,
      rotation: (temperaHash01(seed, index, 67) - 0.5) * 0.5,
      scale: 0.26 + temperaHash01(seed, index, 71) * 0.2,
    };
  });
};

const buildDecorWatermark = (
  pool: string[],
  seed: number,
  allowed: boolean,
): TemperaDecorWatermark | null => {
  const words = pool
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && word.length <= 12);
  if (!allowed || words.length === 0 || temperaHash01(seed, 4, 107) > 0.62) return null;
  return {
    text: words[Math.floor(temperaHash01(seed, 5, 109) * words.length) % words.length],
    x: 0.28 + temperaHash01(seed, 6, 113) * 0.44,
    y: 0.26 + temperaHash01(seed, 7, 127) * 0.48,
    rotation: (temperaHash01(seed, 8, 131) - 0.5) * 0.5,
    scale: 2.6 + temperaHash01(seed, 9, 137) * 1.9,
  };
};

const buildDecorSpec = (
  paragraphKind: TemperaParagraphKind,
  shotKind: TemperaShotKind,
  seedKey: string,
  fragmentPool: string,
  watermarkPool: string[],
  previousMotif: TemperaDecorMotif | null,
): TemperaDecorSpec => {
  const seed = hashTemperaSeed(seedKey);
  const motif = chooseWithoutRepeat(TEMPERA_DECOR_MOTIFS, seedKey, previousMotif);
  const sparse =
    resolveTemperaShotProfile(shotKind).mood === "quiet" ||
    paragraphKind === "break" ||
    paragraphKind === "outro";
  return {
    motif,
    hatchAngle: (temperaHash01(seed, 1, 83) - 0.5) * (Math.PI / 2),
    crossCount: 1 + Math.floor(temperaHash01(seed, 2, 89) * 3),
    scribbleSeed: mixTemperaSeed(seed, 97),
    fragments: sparse
      ? buildDecorFragments(fragmentPool, 3 + Math.floor(temperaHash01(seed, 3, 101) * 3), seed)
      : [],
    watermark: buildDecorWatermark(
      watermarkPool,
      seed,
      resolveTemperaShotProfile(shotKind).mood !== "loud",
    ),
  };
};

const resolveFlowAngle = (previous: number | null, seed: number) => {
  if (previous === null) {
    const sign = temperaHash01(seed, 6, 71) > 0.5 ? 1 : -1;
    return (sign * Math.PI) / 2 + (temperaHash01(seed, 8, 79) - 0.5) * 0.4;
  }
  const axis = ((Math.sin(previous) >= 0 ? 1 : -1) * Math.PI) / 2;
  return previous + (axis - previous) * 0.3 + (temperaHash01(seed, 7, 73) - 0.5) * 0.5;
};

const buildShots = (
  lines: TemperaCompiledLine[],
  songLines: TemperaCompiledLine[],
  kind: TemperaParagraphKind,
  paragraphIndex: number,
  seed: string,
  previousKind: TemperaShotKind | null,
  previousMotif: TemperaDecorMotif | null,
  previousFlow: number | null,
  wholeLineLyrics: boolean,
): TemperaShot[] => {
  let lastKind = previousKind;
  let lastMotif = previousMotif;
  let lastFlow = previousFlow;
  const paragraphEnd = lines.at(-1)?.renderEndTime ?? 0;
  const chunks = buildShotChunks(lines, wholeLineLyrics);
  const byIndex = new Map(lines.map((line) => [line.sourceIndex, line]));

  return chunks.map((chunk, shotIndex) => {
    const line = byIndex.get(chunk.lineIndex);
    const sliceSegments = line?.segments.slice(chunk.segmentStart, chunk.segmentEnd) ?? [];
    const sliceText = sliceSegments.map((segment) => segment.text).join("");
    const wordCount = sliceSegments.filter((segment) => segment.isWordLike).length;
    const sparse = kind === "breath" || (kind !== "chorus" && wordCount <= 2);
    const moods = sparse
      ? (["quiet"] as const)
      : kind === "chorus"
        ? (["neutral", "loud"] as const)
        : (["quiet", "neutral", "loud"] as const);
    const shotKind = chooseWithoutRepeat(
      resolveTemperaShotCandidates(moods),
      `${seed}:${paragraphIndex}:${shotIndex}:${sliceText}`,
      lastKind,
    );
    lastKind = shotKind;

    const cameraSeed = hashTemperaSeed(`${seed}:${paragraphIndex}:${shotIndex}:camera`);
    const flowAngle = resolveFlowAngle(lastFlow, cameraSeed);
    lastFlow = flowAngle;
    const { start, end } = buildCameraKeys(shotKind, cameraSeed, flowAngle);

    const outsideSlice = lines.flatMap((item) =>
      item.sourceIndex === chunk.lineIndex
        ? item.segments.filter(
            (_, index) => index < chunk.segmentStart || index >= chunk.segmentEnd,
          )
        : item.segments,
    );
    const decorPool =
      outsideSlice.length > 0
        ? outsideSlice
        : songLines.flatMap((item) => (item.sourceIndex === chunk.lineIndex ? [] : item.segments));
    const fragmentPool = decorPool.map((segment) => segment.text).join("");
    const watermarkPool = decorPool
      .filter((segment) => segment.isWordLike)
      .map((segment) => segment.text);
    const decor = buildDecorSpec(
      kind,
      shotKind,
      `${seed}:${paragraphIndex}:${shotIndex}:decor`,
      fragmentPool,
      watermarkPool,
      lastMotif,
    );
    lastMotif = decor.motif;

    const slices: TemperaShotSlice[] = [
      {
        lineIndex: chunk.lineIndex,
        segmentStart: chunk.segmentStart,
        segmentEnd: chunk.segmentEnd,
      },
    ];
    return {
      id: `p${paragraphIndex}-s${shotIndex}`,
      kind: shotKind,
      startTime: chunk.startTime,
      endTime:
        shotIndex === chunks.length - 1 ? Math.max(chunk.endTime, paragraphEnd) : chunk.endTime,
      lyricEndTime: chunk.lyricEndTime,
      slices,
      isBridge: false,
      camera: start,
      cameraEnd: end,
      flowAngle,
      decor,
    };
  });
};

const BRIDGE_MIN_GAP = 1.2;
const BRIDGE_MAX_LENGTH = 5;

const buildBridgeShots = (
  paragraphKind: TemperaParagraphKind,
  paragraphIndex: number,
  seed: string,
  fragmentPool: string,
  gapStart: number,
  gapEnd: number,
  previousKind: TemperaShotKind | null,
  previousMotif: TemperaDecorMotif | null,
  previousFlow: number | null,
): TemperaShot[] => {
  const gap = gapEnd - gapStart;
  if (gap < BRIDGE_MIN_GAP) return [];
  const count = Math.min(3, Math.max(1, Math.ceil(gap / BRIDGE_MAX_LENGTH)));
  const step = gap / count;
  let lastKind = previousKind;
  let lastMotif = previousMotif;
  let lastFlow = previousFlow;

  return Array.from({ length: count }, (_, index) => {
    const shotKind = chooseWithoutRepeat(
      resolveTemperaShotCandidates(["quiet", "neutral"]),
      `${seed}:${paragraphIndex}:bridge${index}`,
      lastKind,
    );
    lastKind = shotKind;
    const cameraSeed = hashTemperaSeed(`${seed}:${paragraphIndex}:bridge${index}:camera`);
    const flowAngle = resolveFlowAngle(lastFlow, cameraSeed);
    lastFlow = flowAngle;
    const { start, end } = buildCameraKeys(shotKind, cameraSeed, flowAngle);
    const decor = buildDecorSpec(
      paragraphKind,
      shotKind,
      `${seed}:${paragraphIndex}:bridge${index}:decor`,
      fragmentPool,
      [],
      lastMotif,
    );
    lastMotif = decor.motif;
    return {
      id: `p${paragraphIndex}-b${index}`,
      kind: shotKind,
      startTime: gapStart + step * index,
      endTime: gapStart + step * (index + 1),
      lyricEndTime: gapStart + step * (index + 1),
      slices: [],
      isBridge: true,
      camera: start,
      cameraEnd: end,
      flowAngle,
      decor,
    };
  });
};

/**
 * 将逐字歌词编译为文闪确定性分段分镜节目表
 * @param lines - 歌词行数组
 * @param seed - 确定性随机种子
 * @param options - 分句、短语长度及入场顺序配置
 * @returns 编译后的分段节目表
 */
export const compileTemperaProgram = (
  lines: Line[],
  seed: string | number = "tempera",
  options: TemperaProgramOptions = {},
): TemperaProgram => {
  const resolvedSeed = String(seed);
  const mixedSeed = hashTemperaSeed(`${resolvedSeed}:mixed-lyrics`);
  const mixedSplitFlags = new Set<number>();
  if (options.mixedPhrases) {
    const order = lines.map((_, index) => index);
    const splitCount =
      lines.length <= 1
        ? temperaHash01(mixedSeed, 0, 421) < 0.5
          ? 1
          : 0
        : Math.max(1, Math.min(lines.length - 1, Math.ceil(lines.length / 2)));
    for (let index = 0; index < splitCount; index++) {
      const pick =
        index + Math.floor(temperaHash01(mixedSeed, index, 421) * (order.length - index));
      [order[index], order[pick]] = [order[pick], order[index]];
      mixedSplitFlags.add(order[index]);
    }
  }
  const compiled = lines.map((line, sourceIndex) => {
    const mixedSplit = !options.mixedPhrases || mixedSplitFlags.has(sourceIndex);
    const splitPhrases = (options.shortPhrases ?? !options.wholeLineLyrics) && mixedSplit;
    const wenflashPhrases = options.shortPhrases === true && mixedSplit;
    return {
      sourceIndex,
      line,
      renderEndTime: Math.max(
        line.startTime,
        Math.min(
          getLineRenderEndTime(line),
          lines[sourceIndex + 1]?.startTime ?? Number.POSITIVE_INFINITY,
        ),
      ),
      splitPhrases,
      wenflashPhrases,
      segments: buildTemperaSegments(
        line,
        wenflashPhrases,
        options.glyphOrder === "random"
          ? "random"
          : options.glyphOrder === "all-random"
            ? "all-random"
            : "time",
        resolvedSeed,
        sourceIndex,
        options.phraseSize,
      ),
    };
  });
  const paragraphGapThreshold = resolveTemperaParagraphGapThreshold(lines);
  const maxLinesPerParagraph = options.wholeLineLyrics ? 6 : 3;
  const drafts: ParagraphDraft[] = [];
  let current: ParagraphDraft = { lines: [], boundary: "song-start" };

  compiled.forEach((line, index) => {
    const previous = compiled[index - 1];
    const gap = previous ? line.line.startTime - previous.renderEndTime : 0;
    const boundary =
      previous && metadataChanged(previous.line, line.line)
        ? "metadata"
        : previous && gap >= paragraphGapThreshold
          ? "time-gap"
          : null;
    if (boundary && current.lines.length > 0) {
      drafts.push(...splitOversizedDraft(current, maxLinesPerParagraph));
      current = { lines: [], boundary };
    }
    current.lines.push(line);
  });
  if (current.lines.length > 0) drafts.push(...splitOversizedDraft(current, maxLinesPerParagraph));

  let previousShot: TemperaShotKind | null = null;
  let previousMotif: TemperaDecorMotif | null = null;
  let previousFlow: number | null = null;
  let previousTransition: TemperaTransitionKind | null = null;
  const paragraphs: TemperaParagraph[] = drafts.map((draft, index) => {
    const kind = classifyParagraph(draft.lines, index, drafts.length);
    const lyricShots = buildShots(
      draft.lines,
      compiled,
      kind,
      index,
      resolvedSeed,
      previousShot,
      previousMotif,
      previousFlow,
      options.wholeLineLyrics === true,
    );
    previousShot = lyricShots.at(-1)?.kind ?? previousShot;
    previousMotif = lyricShots.at(-1)?.decor.motif ?? previousMotif;
    previousFlow = lyricShots.at(-1)?.flowAngle ?? previousFlow;
    const next = drafts[index + 1];
    const endTime = draft.lines.at(-1)!.renderEndTime;
    const gap = next ? next.lines[0].line.startTime - endTime : 0;
    const bridgeShots = next
      ? buildBridgeShots(
          kind,
          index,
          resolvedSeed,
          draft.lines.map((item) => item.line.fullText).join(""),
          endTime,
          next.lines[0].line.startTime,
          previousShot,
          previousMotif,
          previousFlow,
        )
      : [];
    const shots = [...lyricShots, ...bridgeShots];
    previousShot = shots.at(-1)?.kind ?? previousShot;
    previousMotif = shots.at(-1)?.decor.motif ?? previousMotif;
    previousFlow = shots.at(-1)?.flowAngle ?? previousFlow;
    const transitionKind = next
      ? chooseWithoutRepeat(
          TEMPERA_TRANSITION_KINDS,
          `${resolvedSeed}:${index}:transition`,
          previousTransition,
        )
      : null;
    if (transitionKind) previousTransition = transitionKind;
    const transitionDuration = next ? Math.min(1, Math.max(0.35, Math.max(gap, 0) + 0.3)) : 0;
    const transitionEndTime = next?.lines[0].line.startTime ?? endTime;
    return {
      id: `tempera-p${index}`,
      kind,
      boundary: draft.boundary,
      startTime: draft.lines[0].line.startTime,
      endTime,
      lines: draft.lines,
      shots,
      transitionOut: transitionKind
        ? {
            kind: transitionKind,
            startTime: Math.max(
              draft.lines[0].line.startTime,
              transitionEndTime - transitionDuration,
            ),
            endTime: transitionEndTime,
          }
        : null,
    };
  });

  paragraphs.forEach((paragraph, index) => {
    const incoming = paragraph.shots[0];
    const transition = paragraphs[index - 1]?.transitionOut;
    if (!incoming || !transition || transition.kind === "block-wipe") return;
    incoming.startTime = Math.min(
      incoming.startTime,
      Math.max(transition.startTime, paragraphs[index - 1].endTime),
    );
  });

  return { version: 1, seed: resolvedSeed, paragraphGapThreshold, paragraphs };
};

export const findTemperaParagraphIndexAtTime = (program: TemperaProgram, time: number) => {
  for (let index = program.paragraphs.length - 1; index >= 0; index -= 1) {
    if (time >= program.paragraphs[index].startTime) return index;
  }
  return 0;
};
