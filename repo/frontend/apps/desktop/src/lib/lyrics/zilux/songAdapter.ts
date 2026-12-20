import type { Line } from "@/components/lyrics/folia/src/types";
import {
  resolveLyricAlternateText,
  resolveSingleTrackSubtitleMode,
  resolveSubtitleContentMode,
} from "@/components/lyrics/folia/src/utils/lyrics/alternateText";
import type {
  AdaptFoliaSongParams,
  ZiluxLineTiming,
  ZiluxSongInput,
  ZiluxWordTiming,
} from "@/types/lyrics/zilux/song";

const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const LATIN_WORD_TOKEN_RE = /[A-Za-z0-9'’-]+|[^\sA-Za-z0-9'’-]/g;

function segmentPlainLine(text: string, timeMs: number, durationMs: number): ZiluxWordTiming[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const tokens: Array<{ spaceBefore: boolean; text: string }> = [];
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
    let pendingSpace = false;
    for (const part of segmenter.segment(trimmed)) {
      const seg = part.segment;
      if (/^\s+$/.test(seg)) {
        pendingSpace = true;
        continue;
      }
      tokens.push({ text: seg, spaceBefore: tokens.length > 0 && pendingSpace });
      pendingSpace = false;
    }
  } else {
    const matches = trimmed.matchAll(/\s*([^\s]+)/g);
    for (const match of matches) {
      const raw = match[0] ?? "";
      const tokenText = match[1] ?? "";
      if (!tokenText) continue;
      for (const piece of tokenText.match(LATIN_WORD_TOKEN_RE) ?? [tokenText]) {
        tokens.push({
          text: piece,
          spaceBefore: tokens.length > 0 && /^\s/.test(raw) && tokenText.startsWith(piece),
        });
      }
    }
  }

  if (tokens.length === 0) {
    return [{ text: trimmed, startMs: timeMs, endMs: timeMs + Math.max(240, durationMs) }];
  }

  const totalMs = Math.max(240, durationMs);
  const weights = tokens.map((token) => Math.max(1, Array.from(token.text).length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let cursor = timeMs;

  return tokens.map((token, index) => {
    const span = (totalMs * (weights[index] ?? 1)) / totalWeight;
    const startMs = cursor;
    cursor += span;
    const endMs = index === tokens.length - 1 ? timeMs + totalMs : cursor;
    return {
      text: token.text,
      startMs,
      endMs: Math.max(startMs + 20, endMs),
      spaceBefore: token.spaceBefore,
    };
  });
}

function adaptWords(line: Line, timeMs: number, durationMs: number): ZiluxWordTiming[] {
  if (!line.words || line.words.length === 0) {
    return segmentPlainLine(line.fullText, timeMs, durationMs);
  }

  const fullText = line.fullText ?? "";
  let searchPos = 0;
  const result: ZiluxWordTiming[] = [];

  for (const word of line.words) {
    const rawText = word.text;
    const trimmed = rawText.trim();
    if (!trimmed) continue;

    const matchIndex = fullText.indexOf(trimmed, searchPos);
    let spaceBefore = false;
    if (matchIndex > searchPos) {
      const gap = fullText.slice(searchPos, matchIndex);
      if (/\s/.test(gap)) spaceBefore = true;
    } else if (matchIndex < 0 && result.length > 0) {
      // Adjacent matches in fullText can be syllables of one word. Infer a
      // missing separator only when the source text cannot locate this token.
      if (/^\s/.test(rawText)) {
        spaceBefore = true;
      } else {
        const prevText = result[result.length - 1]?.text ?? "";
        const prevLast = prevText.slice(-1);
        const curFirst = trimmed.slice(0, 1);
        if (
          /[A-Za-z0-9'’]/.test(prevLast) &&
          /[A-Za-z0-9]/.test(curFirst) &&
          !CJK_CHAR_RE.test(prevLast) &&
          !CJK_CHAR_RE.test(curFirst)
        ) {
          spaceBefore = true;
        }
      }
    }
    if (matchIndex >= 0) {
      searchPos = matchIndex + trimmed.length;
    }

    const startMs = Number.isFinite(word.startTime) ? word.startTime * 1000 : timeMs;
    const endMs = Number.isFinite(word.endTime)
      ? Math.max(startMs + 20, word.endTime * 1000)
      : startMs + 240;

    result.push({
      text: trimmed,
      startMs,
      endMs,
      spaceBefore: result.length > 0 ? spaceBefore : false,
    });
  }

  return result.length > 0 ? result : segmentPlainLine(line.fullText, timeMs, durationMs);
}

/**
 * Converts Scopify's Folia Line[] (seconds) and presentation metadata into the
 * millisecond-based ZiluxSongInput consumed by Room and Poem scenes.
 */
export function adaptFoliaLinesToZiluxSong(params: AdaptFoliaSongParams): ZiluxSongInput {
  const {
    coverUrl,
    hideTranslationSubtitle = false,
    lines,
    seed,
    showSubtitleTranslation = true,
    songAlbum,
    songArtist,
    songDurationSeconds,
    songTitle,
    subtitleContentMode,
  } = params;

  const resolvedSubtitleMode = hideTranslationSubtitle
    ? "none"
    : resolveSingleTrackSubtitleMode(
        resolveSubtitleContentMode(subtitleContentMode, showSubtitleTranslation),
      );

  const adaptedLines: ZiluxLineTiming[] = [];
  let maxEndMs = 0;

  for (const line of lines) {
    const startMs = Number.isFinite(line.startTime) ? Math.max(0, line.startTime * 1000) : 0;
    const endMs = Number.isFinite(line.endTime)
      ? Math.max(startMs + 240, line.endTime * 1000)
      : startMs + 2400;
    const durationMs = Math.max(240, endMs - startMs);
    if (endMs > maxEndMs) maxEndMs = endMs;

    const translation =
      resolvedSubtitleMode === "none"
        ? ""
        : (resolveLyricAlternateText(line, resolvedSubtitleMode) ?? "");

    const text =
      line.fullText?.trim() ||
      line.words
        .map((w) => w.text)
        .join("")
        .trim();
    if (!text) continue;

    adaptedLines.push({
      timeMs: startMs,
      durationMs,
      text,
      translation,
      subtitleSyllables: translation
        ? line.alternateTexts?.find(
            (track) => track.role === resolvedSubtitleMode && track.text.trim() === translation,
          )?.syllables
        : undefined,
      words: adaptWords(line, startMs, durationMs),
    });
  }

  const title = songTitle?.trim() || "";
  const artist = songArtist?.trim() || "";
  const album = songAlbum?.trim() || "";
  const trackKey = `${seed ?? ""}|${title}|${artist}|${adaptedLines.length}`;
  const explicitDurationMs =
    typeof songDurationSeconds === "number" &&
    Number.isFinite(songDurationSeconds) &&
    songDurationSeconds > 0
      ? Math.round(songDurationSeconds * 1000)
      : 0;
  const fallbackDurationMs = adaptedLines.length > 0 ? Math.max(60_000, maxEndMs + 2000) : 0;
  const durationMs = explicitDurationMs > 0 ? explicitDurationMs : fallbackDurationMs;

  return {
    trackKey,
    title,
    artist,
    album,
    coverUrl: coverUrl ?? undefined,
    durationMs,
    lines: adaptedLines,
    lyricOffsetMs: 0,
  };
}

/**
 * Normalizes audio energy from either Folia's 0..255 FFT range or
 * preview thumbnail's 0..1 normalized range into a clamped 0..1 float.
 */
export function normalizeAudioEnergy(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const scaled = raw > 1 ? raw / 255 : raw;
  return Math.min(1, Math.max(0, scaled));
}
